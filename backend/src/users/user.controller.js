const pool = require("../db");
const AppError = require("../utils/AppError");
const { invalidateCollab } = require("../recommender/itemRecommender");
const { invalidateUserProfile } = require("../recommender/cache");
const { PENALTY_LABELS } = require("../reviews/review.controller");

const normalizeValue = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
};

const mapUserRow = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  phone: row.phone,
  avatarUrl: row.avatar_url,
  status: row.status,
  lastLoginAt: row.last_login_at,
  createdAt: row.created_at,
});

const resolveUserPayload = (authUser = {}, body = {}) => {
  const email = normalizeValue(authUser.email || body.email);
  if (!email) {
    throw new AppError("Email is required", 400, "EMAIL_REQUIRED");
  }

  return {
    name: normalizeValue(authUser.name || body.name),
    email,
    phone: normalizeValue(authUser.phone || body.phone),
    avatarUrl: normalizeValue(authUser.picture || body.photo || body.avatarUrl),
  };
};

const upsertAndLoadUser = async (authUser = {}, body = {}) => {
  const payload = resolveUserPayload(authUser, body);

  const [existingRows] = await pool.query(
    "SELECT id, status, block_reason FROM users WHERE email = ? LIMIT 1",
    [payload.email]
  );

  if (existingRows.length && existingRows[0].status === "blocked") {
    const [fullRow] = await pool.query(
      `SELECT u.*,
        (SELECT COUNT(*) FROM orders WHERE user_id = u.id) AS total_orders
       FROM users u WHERE u.id = ? LIMIT 1`,
      [existingRows[0].id]
    );
    const user = fullRow[0];
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatar_url,
      status: "blocked",
      blockReason: user.block_reason || null,
      blockedAt: user.blocked_at || null,
      lastLoginAt: user.last_login_at,
      createdAt: user.created_at,
    };
  }

  await pool.query(
    `INSERT INTO users
      (name, email, phone, avatar_url, status, last_login_at)
     VALUES (?, ?, ?, ?, 'active', NOW())
     ON DUPLICATE KEY UPDATE
       name = COALESCE(NULLIF(VALUES(name), ''), name),
       phone = COALESCE(NULLIF(VALUES(phone), ''), phone),
       avatar_url = COALESCE(NULLIF(VALUES(avatar_url), ''), avatar_url),
       status = CASE WHEN status = 'blocked' THEN status ELSE 'active' END,
       last_login_at = NOW()`,
    [
      payload.name,
      payload.email,
      payload.phone,
      payload.avatarUrl,
    ]
  );

  const [rows] = await pool.query(
    `SELECT id, name, email, phone, avatar_url, status, last_login_at, created_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [payload.email]
  );

  if (!rows.length) {
    throw new AppError("Failed to load user profile", 500, "USER_LOAD_FAILED");
  }

  return mapUserRow(rows[0]);
};

const getCurrentUser = async (req) => upsertAndLoadUser(req.authUser || {}, req.body || {});

const mapWishlistBook = (row) => ({
  _id: row.book_id,
  id: row.book_id,
  title: row.title,
  description: row.description,
  category: row.category,
  coverImage: row.cover_image,
  newPrice: Number(row.new_price || 0),
  trending: Boolean(row.trending),
  wishlistItemId: row.wishlist_item_id,
  savedAt: row.saved_at,
});

const syncUser = async (req, res) => {
  const user = await upsertAndLoadUser(req.authUser || {}, req.body || {});
  return res.status(200).json({ message: "User synced", user });
};

const getMyWishlist = async (req, res) => {
  const user = await getCurrentUser(req);

  const [rows] = await pool.query(
    `SELECT
       w.id AS wishlist_item_id,
       w.created_at AS saved_at,
       b.id AS book_id,
       b.title,
       b.description,
       b.category,
       b.cover_image,
       b.new_price,
       b.trending
     FROM wishlist_items w
     INNER JOIN books b ON b.id = w.book_id
     WHERE w.user_id = ?
     ORDER BY w.created_at DESC`,
    [user.id]
  );

  return res.status(200).json({
    user,
    items: rows.map(mapWishlistBook),
  });
};

const addToWishlist = async (req, res) => {
  const user = await getCurrentUser(req);
  const bookId = Number(req.params.bookId);

  if (!Number.isInteger(bookId) || bookId <= 0) {
    throw new AppError("Invalid book id", 400, "INVALID_BOOK_ID");
  }

  const [bookRows] = await pool.query("SELECT id FROM books WHERE id = ? LIMIT 1", [bookId]);
  if (!bookRows.length) {
    throw new AppError("Book not found", 404, "BOOK_NOT_FOUND");
  }

  await pool.query(
    `INSERT INTO wishlist_items (user_id, book_id)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE created_at = created_at`,
    [user.id, bookId]
  );

  invalidateCollab();
  invalidateUserProfile();

  return res.status(200).json({ message: "Book saved to wishlist", bookId });
};

const removeFromWishlist = async (req, res) => {
  const user = await getCurrentUser(req);
  const bookId = Number(req.params.bookId);

  if (!Number.isInteger(bookId) || bookId <= 0) {
    throw new AppError("Invalid book id", 400, "INVALID_BOOK_ID");
  }

  const [result] = await pool.query(
    "DELETE FROM wishlist_items WHERE user_id = ? AND book_id = ?",
    [user.id, bookId]
  );

  if (!result.affectedRows) {
    throw new AppError("Book is not in wishlist", 404, "WISHLIST_ITEM_NOT_FOUND");
  }

  invalidateCollab();
  invalidateUserProfile();

  return res.status(200).json({ message: "Book removed from wishlist", bookId });
};

const getProfile = async (req, res) => {
  const user = await getCurrentUser(req);

  const [[stats]] = await pool.query(
    `SELECT
       COALESCE(COUNT(o.id), 0) AS ordersCount,
       COALESCE(SUM(o.total_price), 0) AS totalSpent
     FROM orders o
     WHERE o.user_id = ?`,
    [user.id]
  );

  const [addresses] = await pool.query(
    `SELECT id, recipient_name, phone, line1, city, region, postal_code, country
     FROM shipping_addresses
     WHERE user_id = ?
     ORDER BY id DESC`,
    [user.id]
  );

  const [[repData]] = await pool.query(
    `SELECT COALESCE(reputation_points, 0) AS reputation_points,
            COALESCE(penalty_level, 0) AS penalty_level,
            review_banned_until
     FROM users WHERE id = ?`,
    [user.id]
  );

  const [[reviewStats]] = await pool.query(
    `SELECT
        COUNT(*) AS totalReviewCount,
        COALESCE(SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END), 0) AS publishedReviewCount,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingReviewCount,
        COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejectedReviewCount,
        COALESCE(SUM(helpful_count), 0) AS helpfulReceivedCount,
        COALESCE(SUM(CASE WHEN is_verified_purchase = 1 THEN 1 ELSE 0 END), 0) AS verifiedReviewCount
     FROM reviews
     WHERE user_id = ?`,
    [user.id]
  );

  const reputationPoints = Number(repData?.reputation_points || 0);
  const penaltyLevel = Number(repData?.penalty_level || 0);
  const reviewBannedUntil = repData?.review_banned_until || null;
  const isReviewBanned = reviewBannedUntil && new Date(reviewBannedUntil) > new Date();

  return res.status(200).json({
    ...user,
    ordersCount: Number(stats.ordersCount),
    totalSpent: Number(stats.totalSpent),
    reputationPoints,
    penaltyLevel,
    penaltyLabel: PENALTY_LABELS[penaltyLevel] || "None",
    reviewBannedUntil: isReviewBanned ? reviewBannedUntil : null,
    reviewCount: Number(reviewStats?.totalReviewCount || 0),
    publishedReviewCount: Number(reviewStats?.publishedReviewCount || 0),
    pendingReviewCount: Number(reviewStats?.pendingReviewCount || 0),
    rejectedReviewCount: Number(reviewStats?.rejectedReviewCount || 0),
    helpfulReceivedCount: Number(reviewStats?.helpfulReceivedCount || 0),
    verifiedReviewCount: Number(reviewStats?.verifiedReviewCount || 0),
    addresses: addresses.map((a) => ({
      id: a.id,
      recipientName: a.recipient_name,
      phone: a.phone,
      line1: a.line1,
      city: a.city,
      region: a.region,
      postalCode: a.postal_code,
      country: a.country,
    })),
  });
};

const updateProfile = async (req, res) => {
  const user = await getCurrentUser(req);

  const updates = [];
  const params = [];

  if (req.body.name !== undefined) {
    updates.push("name = ?");
    params.push(normalizeValue(req.body.name));
  }
  if (req.body.phone !== undefined) {
    updates.push("phone = ?");
    params.push(normalizeValue(req.body.phone));
  }
  if (req.body.avatarUrl !== undefined) {
    updates.push("avatar_url = ?");
    params.push(normalizeValue(req.body.avatarUrl));
  }

  if (!updates.length) {
    throw new AppError("No fields to update", 400, "NO_FIELDS");
  }

  params.push(user.id);
  await pool.query(
    `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
    params
  );

  const [rows] = await pool.query(
    `SELECT id, name, email, phone, avatar_url, status, last_login_at, created_at
     FROM users WHERE id = ? LIMIT 1`,
    [user.id]
  );

  return res.status(200).json({
    message: "Profile updated",
    user: mapUserRow(rows[0]),
  });
};

module.exports = {
  syncUser,
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
  getProfile,
  updateProfile,
};
