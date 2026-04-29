const pool = require("../db");
const AppError = require("../utils/AppError");
const { invalidateRatings, invalidatePopularity } = require("../recommender/itemRecommender");
const { getIo } = require("../socket");

const normalizeValue = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
};

const normalizeEmail = (value) => {
  const normalized = normalizeValue(value);
  return normalized ? normalized.toLowerCase() : null;
};

const mapReviewRow = (row) => ({
  id: row.id,
  bookId: row.book_id,
  userId: row.user_id ?? null,
  userName: row.user_name,
  userEmail: row.user_email,
  rating: row.rating,
  title: row.title,
  body: row.body,
  status: row.status,
  adminReply: row.admin_reply,
  moderationNote: row.moderation_note || null,
  createdAt: row.created_at,
  repliedAt: row.replied_at,
});

const mapPublicReviewRow = (row) => ({
  id: row.id,
  bookId: row.book_id,
  userName: row.user_name,
  rating: row.rating,
  title: row.title,
  body: row.body,
  status: row.status,
  adminReply: row.admin_reply,
  helpfulCount: row.helpful_count || 0,
  isVerifiedPurchase: !!row.is_verified_purchase,
  reviewerLevel: row.reviewer_level || null,
  reviewerReviewCount: row.reviewer_review_count || 0,
  reputationPoints: row.reputation_points != null ? Number(row.reputation_points) : 0,
  createdAt: row.created_at,
  repliedAt: row.replied_at,
});

const MAX_REVIEWS_PER_DAY = 3;

const REVIEWER_LEVELS = [
  { min: 20, label: "Top Reviewer" },
  { min: 5,  label: "Trusted Reviewer" },
  { min: 0,  label: "New Reviewer" },
];

const getReviewerLevel = (reviewCount) => {
  for (const level of REVIEWER_LEVELS) {
    if (reviewCount >= level.min) return level.label;
  }
  return "New Reviewer";
};

const APPROVED_REVIEW_POINTS = 3;
const VERIFIED_APPROVED_REVIEW_POINTS = 10;
const HELPFUL_VOTE_GAIN = 2;
const HELPFUL_VOTE_LOSS = -1;

const getApprovalRewardPoints = (isVerifiedPurchase) =>
  isVerifiedPurchase ? VERIFIED_APPROVED_REVIEW_POINTS : APPROVED_REVIEW_POINTS;

const resolveVerifiedPurchaseStatus = async (connection, userId, bookId) => {
  if (!userId || !bookId) return 0;
  const [purchaseRows] = await connection.query(
    `SELECT 1 FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = ? AND oi.book_id = ? AND o.status IN ('completed','shipped','confirmed')
     LIMIT 1`,
    [userId, bookId]
  );
  return purchaseRows.length > 0 ? 1 : 0;
};

const addReputationPoints = async (userId, points, connection = pool) => {
  if (!userId || !points) return;
  await connection.query(
    "UPDATE users SET reputation_points = GREATEST(reputation_points + ?, 0) WHERE id = ?",
    [points, userId]
  );
};

const PENALTY_LABELS = {
  0: "None",
  1: "Warning",
  2: "Review ban 30 days",
  3: "Review ban 1 year",
};

const getBookReviews = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.userId || null;
    const [rows] = await pool.query(
      `SELECT r.id, r.book_id, r.user_id, r.user_name, r.rating, r.title, r.body,
              r.status, r.admin_reply, r.created_at, r.replied_at,
              r.moderation_note,
              COALESCE(r.helpful_count, 0) AS helpful_count,
              r.is_verified_purchase,
              COALESCE(u.reputation_points, 0) AS reputation_points,
              ${userId ? `(SELECT vote FROM review_votes WHERE review_id = r.id AND user_id = ?) AS user_vote` : `NULL AS user_vote`},
              (SELECT COUNT(*) FROM reviews r2 WHERE r2.user_id = r.user_id AND r2.status = 'published') AS reviewer_review_count
       FROM reviews r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.book_id = ? AND r.status = 'published'
             AND (u.status IS NULL OR u.status != 'blocked')
       ORDER BY r.created_at DESC`,
      userId ? [userId, id] : [id]
    );
    const mapped = rows.map((row) => {
      const reviewCount = row.reviewer_review_count || 0;
      return {
        ...mapPublicReviewRow({ ...row, reviewer_level: getReviewerLevel(reviewCount), reviewer_review_count: reviewCount }),
        userVote: row.user_vote ?? null,
      };
    });
    res.status(200).send(mapped);
  } catch (error) {
    console.error("Error fetching reviews", error);
    res.status(500).send({ message: "Failed to fetch reviews" });
  }
};

const addBookReview = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const { id } = req.params;
    const { userName, userEmail, rating, title, body } = req.body;
    const authenticatedEmail = normalizeEmail(req.authUser?.email || "");
    const authenticatedName = normalizeValue(req.authUser?.name || "");

    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    if (userEmail && normalizeEmail(userEmail) !== authenticatedEmail) {
      throw new AppError("You can only submit reviews with your own account", 403, "REVIEW_ACCESS_DENIED");
    }

    const [[book]] = await connection.query("SELECT id FROM books WHERE id = ?", [id]);
    if (!book) {
      return res.status(404).send({ message: "Book not Found!" });
    }

    if (!userName || !userEmail || !body || !rating) {
      return res.status(400).send({ message: "Missing required fields" });
    }

    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).send({ message: "Invalid rating value" });
    }

    const email = authenticatedEmail;
    const name = normalizeValue(userName) || authenticatedName || authenticatedEmail.split("@")[0];
    let userId = null;

    await connection.beginTransaction();
    transactionOpen = true;

    if (email) {
      const [existingRows] = await connection.query(
        "SELECT id, status, review_banned_until, penalty_level, COALESCE(reputation_points, 0) AS reputation_points FROM users WHERE email = ? LIMIT 1 FOR UPDATE",
        [email]
      );
      if (existingRows.length && existingRows[0].status === "blocked") {
        throw new AppError("User is blocked", 403, "USER_BLOCKED");
      }

      if (existingRows.length && existingRows[0].review_banned_until) {
        const bannedUntil = new Date(existingRows[0].review_banned_until);
        if (bannedUntil > new Date()) {
          const penaltyLabel = PENALTY_LABELS[existingRows[0].penalty_level] || "Review ban";
          const banError = new AppError(
            `Your review privileges are suspended until ${bannedUntil.toLocaleDateString("en-GB")}. Reason: ${penaltyLabel}.`,
            403,
            "REVIEW_BANNED"
          );
          banError.extra = { bannedUntil: bannedUntil.toISOString() };
          throw banError;
        }
      }

      if (existingRows.length) {
        userId = existingRows[0].id;
      } else {
        const [insertResult] = await connection.query(
          `INSERT INTO users (name, email, status, last_login_at)
           VALUES (?, ?, 'active', NOW())`,
          [name, email]
        );
        userId = insertResult.insertId;
      }
    }

    if (userId) {
      const [[{ todayCount }]] = await connection.query(
        `SELECT COUNT(*) AS todayCount FROM reviews
         WHERE user_id = ? AND DATE(created_at) = CURDATE()`,
        [userId]
      );
      if (todayCount >= MAX_REVIEWS_PER_DAY) {
        throw new AppError(
          `You can only submit ${MAX_REVIEWS_PER_DAY} reviews per day. Please try again tomorrow.`,
          429,
          "REVIEW_RATE_LIMIT"
        );
      }

      const [[existingReview]] = await connection.query(
        "SELECT id, status FROM reviews WHERE book_id = ? AND user_id = ?",
        [id, userId]
      );
      if (existingReview) {
        const statusMsg = existingReview.status === "pending"
          ? "Your review for this book is pending approval."
          : existingReview.status === "rejected"
          ? "Your previous review was rejected. Please use the resubmit option from My Reviews."
          : "You have already reviewed this book.";
        throw new AppError(statusMsg, 409, "REVIEW_DUPLICATE");
      }
    }

    const isVerifiedPurchase = await resolveVerifiedPurchaseStatus(connection, userId, id);

    const [result] = await connection.query(
      `INSERT INTO reviews (book_id, user_id, user_name, user_email, rating, title, body, status, is_verified_purchase)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        id,
        userId,
        name,
        email,
        numericRating,
        title || null,
        body.trim(),
        isVerifiedPurchase,
      ]
    );

    await connection.commit();
    transactionOpen = false;

    const [rows] = await connection.query(
      `SELECT id, book_id, user_id, user_name, user_email, rating, title, body,
              status, admin_reply, created_at, replied_at, is_verified_purchase, moderation_note
       FROM reviews
       WHERE id = ?`,
      [result.insertId]
    );

    invalidateRatings();
    invalidatePopularity();

    try { getIo().to("admin-room").emit("new-review", { id: result.insertId, bookId: id }); } catch {}

    res.status(201).send({
      message: "Review submitted! It will appear once an admin approves it.",
      review: rows[0] ? mapReviewRow(rows[0]) : null,
      status: "pending",
    });
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    console.error("Error creating review", error);
    if (error?.extra?.bannedUntil) {
      error.bannedUntil = error.extra.bannedUntil;
    }
    throw error;
  } finally {
    connection.release();
  }
};

const resubmitRejectedReview = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const bookId = Number(req.params.id);
    const reviewId = Number(req.params.reviewId);
    const userId = Number(req.authUser?.uid);
    const { userName, userEmail, rating, title, body } = req.body;

    if (!userId) {
      return res.status(401).send({ message: "Login required" });
    }

    const authenticatedEmail = normalizeEmail(req.authUser?.email || "");
    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    if (normalizeEmail(userEmail) !== authenticatedEmail) {
      throw new AppError(
        "You can only resubmit reviews with your own account",
        403,
        "REVIEW_ACCESS_DENIED"
      );
    }

    const [[existingReview]] = await connection.query(
      `SELECT id, book_id, user_id, status
       FROM reviews
       WHERE id = ? AND user_id = ?`,
      [reviewId, userId]
    );

    if (!existingReview || Number(existingReview.book_id) !== bookId) {
      return res.status(404).send({ message: "Review not found" });
    }

    if (existingReview.status !== "rejected") {
      return res.status(409).send({
        message: "Only rejected reviews can be revised and resubmitted.",
        code: "REVIEW_RESUBMIT_NOT_ALLOWED",
      });
    }

    const [[user]] = await connection.query(
      "SELECT id, status, review_banned_until, penalty_level FROM users WHERE id = ? LIMIT 1",
      [userId]
    );

    if (!user || user.status === "blocked") {
      throw new AppError("User is blocked", 403, "USER_BLOCKED");
    }

    if (user.review_banned_until) {
      const bannedUntil = new Date(user.review_banned_until);
      if (bannedUntil > new Date()) {
        const penaltyLabel = PENALTY_LABELS[user.penalty_level] || "Review ban";
        const banError = new AppError(
          `Your review privileges are suspended until ${bannedUntil.toLocaleDateString("en-GB")}. Reason: ${penaltyLabel}.`,
          403,
          "REVIEW_BANNED"
        );
        banError.extra = { bannedUntil: bannedUntil.toISOString() };
        throw banError;
      }
    }

    const numericRating = Number(rating);
    if (!body || !body.trim()) {
      return res.status(400).send({ message: "Review body is required" });
    }
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5 || !Number.isInteger(numericRating)) {
      return res.status(400).send({ message: "Rating must be an integer between 1 and 5" });
    }

    const isVerifiedPurchase = await resolveVerifiedPurchaseStatus(connection, userId, bookId);

    await connection.beginTransaction();
    transactionOpen = true;
    await connection.query("DELETE FROM review_votes WHERE review_id = ?", [reviewId]);
    await connection.query(
      `UPDATE reviews
       SET user_name = ?,
           user_email = ?,
           rating = ?,
           title = ?,
           body = ?,
           status = 'pending',
           moderation_note = NULL,
           admin_reply = NULL,
           replied_at = NULL,
           helpful_count = 0,
           is_verified_purchase = ?,
           created_at = NOW()
       WHERE id = ?`,
      [
        normalizeValue(userName) || authenticatedEmail.split("@")[0],
        authenticatedEmail,
        numericRating,
        title || null,
        body.trim(),
        isVerifiedPurchase,
        reviewId,
      ]
    );
    await connection.commit();
    transactionOpen = false;

    const [rows] = await connection.query(
      `SELECT id, book_id, user_id, user_name, user_email, rating, title, body,
              status, admin_reply, moderation_note, created_at, replied_at
       FROM reviews
       WHERE id = ?`,
      [reviewId]
    );

    invalidateRatings();
    invalidatePopularity();

    res.status(200).send({
      message: "Review updated and sent back to admin moderation.",
      review: rows[0] ? mapReviewRow(rows[0]) : null,
      status: "pending",
    });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error resubmitting review", error);
    if (error?.extra?.bannedUntil) {
      error.bannedUntil = error.extra.bannedUntil;
    }
    throw error;
  } finally {
    connection.release();
  }
};

const voteReview = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    const reviewId = Number(req.params.reviewId);
    const { vote } = req.body;
    const userId = Number(req.authUser?.uid);

    if (!userId) {
      return res.status(401).send({ message: "Login required" });
    }

    if (vote !== 1 && vote !== -1) {
      return res.status(400).send({ message: "Vote must be 1 or -1" });
    }

    const [[review]] = await connection.query(
      "SELECT id, user_id FROM reviews WHERE id = ? AND status = 'published'",
      [reviewId]
    );
    if (!review) {
      return res.status(404).send({ message: "Review not found" });
    }

    if (review.user_id === userId) {
      return res.status(403).send({ message: "You cannot vote your own review" });
    }

    await connection.beginTransaction();
    transactionOpen = true;

    const [[existing]] = await connection.query(
      "SELECT vote FROM review_votes WHERE review_id = ? AND user_id = ? FOR UPDATE",
      [reviewId, userId]
    );

    const [[{ oldCnt }]] = await connection.query(
      "SELECT COALESCE(helpful_count, 0) AS oldCnt FROM reviews WHERE id = ? FOR UPDATE",
      [reviewId]
    );

    if (existing && existing.vote === vote) {
      await connection.query(
        "DELETE FROM review_votes WHERE review_id = ? AND user_id = ?",
        [reviewId, userId]
      );
    } else {
      await connection.query(
        `INSERT INTO review_votes (review_id, user_id, vote)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE vote = VALUES(vote)`,
        [reviewId, userId, vote]
      );
    }

    const [[{ cnt }]] = await connection.query(
      "SELECT COUNT(*) AS cnt FROM review_votes WHERE review_id = ? AND vote = 1",
      [reviewId]
    );
    await connection.query("UPDATE reviews SET helpful_count = ? WHERE id = ?", [cnt, reviewId]);

    if (cnt > oldCnt && review.user_id) {
      await addReputationPoints(review.user_id, HELPFUL_VOTE_GAIN, connection);
    }
    if (cnt < oldCnt && review.user_id) {
      await addReputationPoints(review.user_id, HELPFUL_VOTE_LOSS, connection);
    }

    const [[currentVote]] = await connection.query(
      "SELECT vote FROM review_votes WHERE review_id = ? AND user_id = ?",
      [reviewId, userId]
    );

    await connection.commit();
    transactionOpen = false;

    invalidateRatings();

    res.status(200).send({
      helpfulCount: cnt,
      userVote: currentVote?.vote ?? null,
    });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error voting review", error);
    res.status(500).send({ message: "Failed to vote" });
  } finally {
    connection.release();
  }
};

const getMyReviews = async (req, res) => {
  try {
    const userId = Number(req.authUser?.uid);
    if (!userId) {
      return res.status(401).send({ message: "Login required" });
    }

    const [rows] = await pool.query(
      `SELECT r.id, r.book_id, r.rating, r.title, r.body, r.status,
              r.admin_reply, r.moderation_note, r.created_at, r.replied_at,
              COALESCE(r.helpful_count, 0) AS helpful_count,
              b.title AS book_title, b.cover_image AS book_cover_image
       FROM reviews r
       LEFT JOIN books b ON b.id = r.book_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`,
      [userId]
    );

    const mapped = rows.map((row) => ({
      id: row.id,
      bookId: row.book_id,
      bookTitle: row.book_title,
      bookCoverImage: row.book_cover_image,
      rating: row.rating,
      title: row.title,
      body: row.body,
      status: row.status,
      adminReply: row.admin_reply,
      moderationNote: row.moderation_note || null,
      helpfulCount: row.helpful_count || 0,
      createdAt: row.created_at,
      repliedAt: row.replied_at,
    }));

    res.status(200).send(mapped);
  } catch (error) {
    console.error("Error fetching user reviews", error);
    res.status(500).send({ message: "Failed to fetch your reviews" });
  }
};

const editPublishedReview = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const bookId = Number(req.params.id);
    const reviewId = Number(req.params.reviewId);
    const userId = Number(req.authUser?.uid);
    const { userName, userEmail, rating, title, body } = req.body;

    if (!userId) {
      return res.status(401).send({ message: "Login required" });
    }

    const authenticatedEmail = normalizeEmail(req.authUser?.email || "");
    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    if (normalizeEmail(userEmail) !== authenticatedEmail) {
      throw new AppError(
        "You can only edit your own reviews",
        403,
        "REVIEW_ACCESS_DENIED"
      );
    }

    const [[existingReview]] = await connection.query(
      `SELECT id, book_id, user_id, status
       FROM reviews
       WHERE id = ? AND user_id = ?`,
      [reviewId, userId]
    );

    if (!existingReview || Number(existingReview.book_id) !== bookId) {
      return res.status(404).send({ message: "Review not found" });
    }

    if (existingReview.status !== "published") {
      return res.status(409).send({
        message: "Only published reviews can be edited. Use resubmit for rejected reviews.",
        code: "REVIEW_EDIT_NOT_ALLOWED",
      });
    }

    const [[user]] = await connection.query(
      "SELECT id, status, review_banned_until, penalty_level FROM users WHERE id = ? LIMIT 1",
      [userId]
    );

    if (!user || user.status === "blocked") {
      throw new AppError("User is blocked", 403, "USER_BLOCKED");
    }

    if (user.review_banned_until) {
      const bannedUntil = new Date(user.review_banned_until);
      if (bannedUntil > new Date()) {
        const penaltyLabel = PENALTY_LABELS[user.penalty_level] || "Review ban";
        const banError = new AppError(
          `Your review privileges are suspended until ${bannedUntil.toLocaleDateString("en-GB")}. Reason: ${penaltyLabel}.`,
          403,
          "REVIEW_BANNED"
        );
        banError.extra = { bannedUntil: bannedUntil.toISOString() };
        throw banError;
      }
    }

    const numericRating = Number(rating);
    if (!body || !body.trim()) {
      return res.status(400).send({ message: "Review body is required" });
    }
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5 || !Number.isInteger(numericRating)) {
      return res.status(400).send({ message: "Rating must be an integer between 1 and 5" });
    }

    const isVerifiedPurchase = await resolveVerifiedPurchaseStatus(connection, userId, bookId);

    await connection.beginTransaction();
    transactionOpen = true;

    await connection.query("DELETE FROM review_votes WHERE review_id = ?", [reviewId]);

    await connection.query(
      `UPDATE reviews
       SET user_name = ?,
           user_email = ?,
           rating = ?,
           title = ?,
           body = ?,
           status = 'pending',
           moderation_note = NULL,
           admin_reply = NULL,
           replied_at = NULL,
           helpful_count = 0,
           is_verified_purchase = ?,
           created_at = NOW()
       WHERE id = ?`,
      [
        normalizeValue(userName) || authenticatedEmail.split("@")[0],
        authenticatedEmail,
        numericRating,
        title || null,
        body.trim(),
        isVerifiedPurchase,
        reviewId,
      ]
    );

    await connection.commit();
    transactionOpen = false;

    const [rows] = await connection.query(
      `SELECT id, book_id, user_id, user_name, user_email, rating, title, body,
              status, admin_reply, moderation_note, created_at, replied_at
       FROM reviews
       WHERE id = ?`,
      [reviewId]
    );

    invalidateRatings();
    invalidatePopularity();

    res.status(200).send({
      message: "Review updated and sent back to admin moderation.",
      review: rows[0] ? mapReviewRow(rows[0]) : null,
      status: "pending",
    });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error editing published review", error);
    if (error?.extra?.bannedUntil) {
      error.bannedUntil = error.extra.bannedUntil;
    }
    throw error;
  } finally {
    connection.release();
  }
};

const deleteOwnReview = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const bookId = Number(req.params.id);
    const reviewId = Number(req.params.reviewId);
    const userId = Number(req.authUser?.uid);

    if (!userId) {
      return res.status(401).send({ message: "Login required" });
    }

    const [[existingReview]] = await connection.query(
      `SELECT id, book_id, user_id, status, approval_reward_granted, is_verified_purchase
       FROM reviews
       WHERE id = ? AND user_id = ?`,
      [reviewId, userId]
    );

    if (!existingReview || Number(existingReview.book_id) !== bookId) {
      return res.status(404).send({ message: "Review not found" });
    }

    await connection.beginTransaction();
    transactionOpen = true;

    if (existingReview.approval_reward_granted && existingReview.user_id) {
      const pointsToRevoke = getApprovalRewardPoints(!!existingReview.is_verified_purchase);
      await addReputationPoints(existingReview.user_id, -pointsToRevoke, connection);
    }

    await connection.query("DELETE FROM review_votes WHERE review_id = ?", [reviewId]);
    await connection.query("DELETE FROM review_reports WHERE review_id = ?", [reviewId]);
    await connection.query("DELETE FROM reviews WHERE id = ?", [reviewId]);

    await connection.commit();
    transactionOpen = false;

    invalidateRatings();
    invalidatePopularity();

    res.status(200).send({ message: "Review deleted successfully" });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error deleting review", error);
    res.status(500).send({ message: "Failed to delete review" });
  } finally {
    connection.release();
  }
};

const reportReview = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    const reviewId = Number(req.params.reviewId);
    const userId = Number(req.authUser?.uid);
    const { reason, detail } = req.body;

    if (!userId) {
      return res.status(401).send({ message: "Login required" });
    }

    const validReasons = ["spam", "offensive", "irrelevant", "fake", "other"];
    if (!reason || !validReasons.includes(reason)) {
      return res.status(400).send({ message: "Invalid report reason" });
    }

    const [[review]] = await connection.query(
      "SELECT id, user_id FROM reviews WHERE id = ? AND status = 'published'",
      [reviewId]
    );
    if (!review) {
      return res.status(404).send({ message: "Review not found" });
    }

    if (review.user_id === userId) {
      return res.status(403).send({ message: "You cannot report your own review" });
    }

    await connection.beginTransaction();
    transactionOpen = true;

    await connection.query(
      `INSERT INTO review_reports (review_id, user_id, reason, detail)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE reason = VALUES(reason), detail = VALUES(detail), status = 'pending'`,
      [reviewId, userId, reason, (detail || "").trim().substring(0, 500) || null]
    );

    const [[{ reportCount }]] = await connection.query(
      "SELECT COUNT(DISTINCT user_id) AS reportCount FROM review_reports WHERE review_id = ? AND status = 'pending'",
      [reviewId]
    );

    let autoHidden = false;
    if (Number(reportCount) >= 2) {
      await connection.query("UPDATE reviews SET status = 'pending' WHERE id = ? AND status = 'published'", [reviewId]);
      autoHidden = true;
    }

    await connection.commit();
    transactionOpen = false;

    try { getIo().to("admin-room").emit("new-report", { reviewId, autoHidden }); } catch {}

    if (autoHidden) {
      invalidateRatings();
      invalidatePopularity();
      return res.status(200).send({
        message: "Report submitted. This review has been hidden pending admin review because multiple users reported it.",
        autoHidden: true,
      });
    }

    res.status(200).send({
      message: "Report submitted. Admin will review this content shortly.",
      autoHidden: false,
    });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error reporting review", error);
    res.status(500).send({ message: "Failed to report review" });
  } finally {
    connection.release();
  }
};

module.exports = {
  getBookReviews,
  addBookReview,
  voteReview,
  getMyReviews,
  reportReview,
  resubmitRejectedReview,
  editPublishedReview,
  deleteOwnReview,
  mapReviewRow,
  addReputationPoints,
  getApprovalRewardPoints,
  resolveVerifiedPurchaseStatus,
  APPROVED_REVIEW_POINTS,
  VERIFIED_APPROVED_REVIEW_POINTS,
  HELPFUL_VOTE_GAIN,
  HELPFUL_VOTE_LOSS,
  PENALTY_LABELS,
};
