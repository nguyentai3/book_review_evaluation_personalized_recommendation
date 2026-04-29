

const pool = require("../db");
const { buildDocumentText } = require("./textUtils");
const { buildTfIdfVectors } = require("./tfidf");
const {
  buildBookUserMatrix,
  buildCoInteractionScores,
  buildRatingMap,
  recencyWeight,
} = require("./collaborative");
const {
  getTfidfCache,
  setTfidfCache,
  getCollabCache,
  setCollabCache,
  getRatingCache,
  setRatingCache,
  getBookCatalogCache,
  setBookCatalogCache,
  getPopularityCache,
  setPopularityCache,
} = require("./cache");

const toNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const mapBookRow = (row) => ({
  _id: row.id,
  title: row.title,
  description: row.description,
  author: row.author || "",
  category: row.category,
  trending: Boolean(row.trending),
  coverImage: row.cover_image,
  newPrice: row.new_price,
  stock: row.stock,
  createdAt: row.created_at,
});

const TFIDF_MIN_DF = toNumber(process.env.RECOMMENDER_MIN_DF, 1);
const TFIDF_MAX_DF = toNumber(process.env.RECOMMENDER_MAX_DF, NaN);
const TFIDF_MAX_DF_RATIO = toNumber(process.env.RECOMMENDER_MAX_DF_RATIO, 0.95);
const MIN_REVIEWS = toNumber(process.env.RECOMMENDER_MIN_REVIEWS, 2);
const SCORE_THRESHOLD = toNumber(process.env.RECOMMENDER_SCORE_THRESHOLD, 0.02);

const loadAllBooks = async () => {
  const cached = getBookCatalogCache();
  if (cached) return cached.books;

  const [rows] = await pool.query("SELECT * FROM books");
  if (!rows.length) return [];

  const books = rows.map(mapBookRow);
  setBookCatalogCache({ books });
  return books;
};

const loadTfidfData = async (books) => {
  const cached = getTfidfCache();
  if (cached) return cached;

  const documents = books.map((book) => ({
    id: book._id,
    text: buildDocumentText(book),
  }));
  const { vectors } = buildTfIdfVectors(documents, {
    minDf: TFIDF_MIN_DF,
    maxDf: Number.isFinite(TFIDF_MAX_DF) ? TFIDF_MAX_DF : undefined,
    maxDfRatio: TFIDF_MAX_DF_RATIO,
  });
  const vectorMap = new Map(
    vectors.map((entry) => [String(entry.id), entry.vector])
  );

  const result = { vectorMap };
  setTfidfCache(result);
  return result;
};

const loadCollabData = async () => {
  const cached = getCollabCache();
  if (cached) return cached;

  try {
    const bookUsers = await buildBookUserMatrix();
    const { coScores, bookCounts } = buildCoInteractionScores(bookUsers);
    const result = { coScores, bookCounts, hasData: coScores.size > 0 };
    setCollabCache(result);
    return result;
  } catch {
    const empty = { coScores: new Map(), bookCounts: new Map(), hasData: false };
    setCollabCache(empty);
    return empty;
  }
};

const loadRatingData = async () => {
  const cached = getRatingCache();
  if (cached) return cached;

  try {
    const ratingMap = await buildRatingMap();
    const result = { ratingMap, hasData: ratingMap.size > 0 };
    setRatingCache(result);
    return result;
  } catch {
    const empty = { ratingMap: new Map(), hasData: false };
    setRatingCache(empty);
    return empty;
  }
};

const computeRatingBoost = (bookId, ratingMap) => {
  const rInfo = ratingMap.get(String(bookId));
  if (!rInfo || rInfo.reviewCount <= 0) return 0;

  const dampedRating =
    (rInfo.avgRating * rInfo.reviewCount + 3 * MIN_REVIEWS) /
    (rInfo.reviewCount + MIN_REVIEWS);
  return (dampedRating - 1) / 4; 
};

const loadPopularityData = async () => {
  const cached = getPopularityCache();
  if (cached) return cached;

  try {
    const [reviewRows] = await pool.query(
      `SELECT book_id, COUNT(*) AS review_count
       FROM reviews WHERE status = 'published'
       GROUP BY book_id`
    );

    const [orderRows] = await pool.query(
      `SELECT oi.book_id, SUM(oi.quantity) AS total_sold
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status NOT IN ('cancelled')
       GROUP BY oi.book_id`
    );

    const reviewCountMap = new Map();
    let maxReviews = 0;
    for (const row of reviewRows) {
      const count = Number(row.review_count) || 0;
      reviewCountMap.set(String(row.book_id), count);
      if (count > maxReviews) maxReviews = count;
    }

    const orderCountMap = new Map();
    let maxOrders = 0;
    for (const row of orderRows) {
      const count = Number(row.total_sold) || 0;
      orderCountMap.set(String(row.book_id), count);
      if (count > maxOrders) maxOrders = count;
    }

    const result = {
      reviewCountMap,
      orderCountMap,
      maxReviews,
      maxOrders,
      hasData: reviewCountMap.size > 0 || orderCountMap.size > 0,
    };
    setPopularityCache(result);
    return result;
  } catch {
    const empty = {
      reviewCountMap: new Map(),
      orderCountMap: new Map(),
      maxReviews: 0,
      maxOrders: 0,
      hasData: false,
    };
    setPopularityCache(empty);
    return empty;
  }
};

const computeReviewPopularity = (bookId, popularityData) => {
  const { reviewCountMap, maxReviews } = popularityData;
  const count = reviewCountMap.get(String(bookId)) || 0;
  if (count <= 0 || maxReviews <= 0) return 0;
  return Math.log(1 + count) / Math.log(1 + maxReviews);
};

const computeOrderPopularity = (bookId, popularityData) => {
  const { orderCountMap, maxOrders } = popularityData;
  const count = orderCountMap.get(String(bookId)) || 0;
  if (count <= 0 || maxOrders <= 0) return 0;
  return Math.log(1 + count) / Math.log(1 + maxOrders);
};
module.exports = {
  toNumber,
  mapBookRow,
  recencyWeight,
  loadAllBooks,
  loadTfidfData,
  loadCollabData,
  loadRatingData,
  loadPopularityData,
  computeRatingBoost,
  computeReviewPopularity,
  computeOrderPopularity,
  TFIDF_MIN_DF,
  TFIDF_MAX_DF,
  TFIDF_MAX_DF_RATIO,
  MIN_REVIEWS,
  SCORE_THRESHOLD,
};
