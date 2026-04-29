

const pool = require("../db");

// half-life 90 ngay: tuong tac cu hon 90 ngay chi con 50% trong so
const DECAY_HALF_LIFE_MS = 90 * 24 * 60 * 60 * 1000;

const recencyWeight = (createdAt) => {
  if (!createdAt) return 1;
  const age = Date.now() - new Date(createdAt).getTime();
  return age <= 0 ? 1 : Math.pow(0.5, age / DECAY_HALF_LIFE_MS);
};

// order = mua that, wishlist = quan tam => order nang hon
const ORDER_BASE_WEIGHT = 1.0;
const WISHLIST_BASE_WEIGHT = 0.5;
// cap so luong de tranh user mua si lam lech ket qua
const MAX_QTY_CAP = 5;

const buildBookUserMatrix = async () => {
  const [orderRows] = await pool.query(
     `SELECT oi.book_id, o.user_id, oi.quantity, o.created_at
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id IS NOT NULL
       AND o.status NOT IN ('cancelled')`
  );

  const [wishlistRows] = await pool.query(
    `SELECT book_id, user_id, created_at FROM wishlist_items`
  );

  const bookUsers = new Map();

  const addInteraction = (bookId, userId, weight) => {
    const bk = String(bookId);
    if (!bookUsers.has(bk)) bookUsers.set(bk, new Map());
    const userWeights = bookUsers.get(bk);
    const uk = String(userId);
    userWeights.set(uk, (userWeights.get(uk) || 0) + weight);
  };

  for (const row of orderRows) {
    const qty = Math.min(row.quantity || 1, MAX_QTY_CAP);
    const w = ORDER_BASE_WEIGHT * qty * recencyWeight(row.created_at);
    addInteraction(row.book_id, row.user_id, w);
  }

  for (const row of wishlistRows) {
    const w = WISHLIST_BASE_WEIGHT * recencyWeight(row.created_at);
    addInteraction(row.book_id, row.user_id, w);
  }

  return bookUsers;
};

const buildCoInteractionScores = (bookUsers) => {
  const coScores = new Map();
  const bookCounts = new Map();

  for (const [bookId, userWeights] of bookUsers) {
    let total = 0;
    for (const w of userWeights.values()) total += w;
    bookCounts.set(bookId, total);
  }

  const userBooks = new Map();
  for (const [bookId, userWeights] of bookUsers) {
    for (const [userId, weight] of userWeights) {
      if (!userBooks.has(userId)) userBooks.set(userId, new Map());
      userBooks.get(userId).set(bookId, weight);
    }
  }

  for (const [, bookWeights] of userBooks) {
    const entries = [...bookWeights.entries()];
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const [idA, wA] = entries[i];
        const [idB, wB] = entries[j];
        const [a, b] = idA < idB ? [idA, idB] : [idB, idA];
        const key = `${a}:${b}`;
        coScores.set(key, (coScores.get(key) || 0) + Math.min(wA, wB));
      }
    }
  }

  return { coScores, bookCounts };
};

const getCollabScore = (bookIdA, bookIdB, coScores, bookCounts) => {
  const a = String(bookIdA);
  const b = String(bookIdB);
  const [keyA, keyB] = a < b ? [a, b] : [b, a];
  const key = `${keyA}:${keyB}`;

  const coWeight = coScores.get(key) || 0;
  if (coWeight === 0) return 0;

  const countA = bookCounts.get(a) || 0;
  const countB = bookCounts.get(b) || 0;
  const union = countA + countB - coWeight;

  return union > 0 ? coWeight / union : 0;
};

const buildRatingMap = async () => {
  const [rows] = await pool.query(
    `SELECT r.book_id,
            AVG(r.rating) AS avg_rating,
            COUNT(*) AS review_count
     FROM reviews r
     WHERE r.status = 'published'
     GROUP BY r.book_id`
  );

  const ratingMap = new Map();
  for (const row of rows) {
    ratingMap.set(String(row.book_id), {
      avgRating: Number(row.avg_rating) || 0,
      reviewCount: Number(row.review_count) || 0,
    });
  }

  return ratingMap;
};

module.exports = {
  buildBookUserMatrix,
  buildCoInteractionScores,
  getCollabScore,
  buildRatingMap,
  recencyWeight,
};
