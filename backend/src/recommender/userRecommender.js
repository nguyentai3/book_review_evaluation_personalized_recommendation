

const pool = require("../db");
const { normalizeText } = require("./textUtils");
const { cosineSimilarity } = require("./similarity");
const { getCollabScore, recencyWeight } = require("./collaborative");
const {
  getUserProfileCache,
  setUserProfileCache,
} = require("./cache");
const {
  loadAllBooks,
  loadTfidfData,
  loadCollabData,
  loadRatingData,
  computeRatingBoost,
} = require("./dataLoaders");

const buildUserProfile = async (userId) => {
  const [orderRows] = await pool.query(
    `SELECT oi.book_id, oi.quantity, o.created_at
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = ? AND o.status NOT IN ('cancelled')`,
    [userId]
  );

  const [wishlistRows] = await pool.query(
    `SELECT book_id, created_at FROM wishlist_items WHERE user_id = ?`,
    [userId]
  );

  const [reviewRows] = await pool.query(
    `SELECT book_id, rating FROM reviews
     WHERE user_id = ? AND status = 'published'`,
    [userId]
  );

  const interactedBookIds = new Set();
  const bookWeights = new Map(); 

  const addWeight = (bookId, weight) => {
    const key = String(bookId);
    interactedBookIds.add(key);
    bookWeights.set(key, (bookWeights.get(key) || 0) + weight);
  };

  for (const row of orderRows) {
    const qty = Math.min(row.quantity || 1, 5);
    addWeight(row.book_id, 1.0 * qty * recencyWeight(row.created_at));
  }

  for (const row of wishlistRows) {
    addWeight(row.book_id, 0.5 * recencyWeight(row.created_at));
  }

  for (const row of reviewRows) {
    const ratingBonus = ((row.rating || 3) - 3) / 4; 
    addWeight(row.book_id, 0.3 + ratingBonus);
  }

  return { interactedBookIds, bookWeights };
};

const buildUserTasteVector = (userBookIds, bookWeights, vectorMap) => {
  const tasteVector = new Map();
  let totalWeight = 0;

  for (const bookId of userBookIds) {
    const vector = vectorMap.get(bookId);
    if (!vector) continue;
    const weight = bookWeights.get(bookId) || 1;
    totalWeight += weight;

    for (const [term, tfidfScore] of vector) {
      tasteVector.set(term, (tasteVector.get(term) || 0) + tfidfScore * weight);
    }
  }

  if (totalWeight > 0) {
    for (const [term, score] of tasteVector) {
      tasteVector.set(term, score / totalWeight);
    }
  }

  return tasteVector;
};

const buildAffinityMaps = (userBooks, bookWeights) => {
  const categoryAffinity = new Map();
  const authorAffinity = new Map();
  let totalWeight = 0;

  for (const book of userBooks) {
    const bookId = String(book._id);
    const weight = bookWeights.get(bookId) || 1;
    totalWeight += weight;

    if (book.category) {
      const cat = book.category.toString().trim().toLowerCase();
      categoryAffinity.set(cat, (categoryAffinity.get(cat) || 0) + weight);
    }

    if (book.author) {
      const author = normalizeText(book.author);
      if (author) {
        authorAffinity.set(author, (authorAffinity.get(author) || 0) + weight);
      }
    }
  }

  if (totalWeight > 0) {
    for (const [k, v] of categoryAffinity) categoryAffinity.set(k, v / totalWeight);
    for (const [k, v] of authorAffinity) authorAffinity.set(k, v / totalWeight);
  }

  return { categoryAffinity, authorAffinity };
};

const W_CONTENT = 0.35;   
const W_CATEGORY = 0.20;  
const W_AUTHOR = 0.15;    
const W_COLLAB = 0.15;    
const W_QUALITY = 0.15;   

const getRecommendationsForUser = async (userId, limit = 10, options = {}) => {
  const { explain: withExplain = false } = options;

  const allBooks = await loadAllBooks();
  if (!allBooks.length) return [];

  let profileData = getUserProfileCache(userId);
  if (!profileData) {
    profileData = await buildUserProfile(userId);
    setUserProfileCache(userId, profileData);
  }
  const { interactedBookIds, bookWeights } = profileData;

  if (interactedBookIds.size === 0) {
    return allBooks
      .filter((b) => b.stock > 0 && b.trending)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit)
      .map((b) => ({ ...b, similarityScore: 0, reason: "popular" }));
  }

  const [tfidfData, collabData, ratingData] = await Promise.all([
    loadTfidfData(allBooks),
    loadCollabData(),
    loadRatingData(),
  ]);

  const { vectorMap } = tfidfData;
  const { coScores, bookCounts, hasData: hasCollab } = collabData;
  const { ratingMap } = ratingData;

  const userTasteVector = buildUserTasteVector(
    interactedBookIds,
    bookWeights,
    vectorMap
  );

  const userBooks = allBooks.filter((b) => interactedBookIds.has(String(b._id)));
  const { categoryAffinity, authorAffinity } = buildAffinityMaps(userBooks, bookWeights);

  const getAggCollabScore = (candidateId) => {
    if (!hasCollab || interactedBookIds.size === 0) return 0;
    let total = 0;
    let count = 0;
    for (const userBookId of interactedBookIds) {
      const s = getCollabScore(userBookId, candidateId, coScores, bookCounts);
      if (s > 0) {
        const w = bookWeights.get(userBookId) || 1;
        total += s * w;
        count += w;
      }
    }
    return count > 0 ? total / count : 0;
  };

  const normalizeTitle = (t) => normalizeText(t || "");
  const seenTitles = new Set();

  const scored = allBooks
    .filter((book) => {
      if (interactedBookIds.has(String(book._id))) return false;
      if (book.stock <= 0) return false;
      const title = normalizeTitle(book.title);
      if (title && seenTitles.has(title)) return false;
      if (title) seenTitles.add(title);
      return true;
    })
    .map((book) => {
      const bookVector = vectorMap.get(String(book._id));
      const contentScore = bookVector
        ? cosineSimilarity(userTasteVector, bookVector)
        : 0;

      const bookCat = (book.category || "").toString().trim().toLowerCase();
      const categoryScore = categoryAffinity.get(bookCat) || 0;

      const bookAuthor = normalizeText(book.author || "");
      const authorScore = bookAuthor ? (authorAffinity.get(bookAuthor) || 0) : 0;

      const collabScore = getAggCollabScore(book._id);

      const qualityScore = computeRatingBoost(book._id, ratingMap);

      const finalScore =
        W_CONTENT * contentScore +
        W_CATEGORY * categoryScore +
        W_AUTHOR * authorScore +
        W_COLLAB * collabScore +
        W_QUALITY * qualityScore;

      const entry = { book, score: finalScore };

      if (withExplain) {
        entry.explain = {
          contentScore: Number(contentScore.toFixed(6)),
          categoryScore: Number(categoryScore.toFixed(6)),
          authorScore: Number(authorScore.toFixed(6)),
          collabScore: Number(collabScore.toFixed(6)),
          qualityScore: Number(qualityScore.toFixed(6)),
          finalScore: Number(finalScore.toFixed(6)),
          weights: { W_CONTENT, W_CATEGORY, W_AUTHOR, W_COLLAB, W_QUALITY },
        };
      }

      return entry;
    })
    .sort((a, b) => b.score - a.score);

  const results = scored.slice(0, limit).map((item) => {
    const rec = {
      ...item.book,
      similarityScore: Number(item.score.toFixed(6)),
      reason: "personalized",
    };
    if (withExplain && item.explain) rec.scoreBreakdown = item.explain;
    return rec;
  });

  if (results.length < limit) {
    const existingIds = new Set(results.map((r) => String(r._id)));
    const trending = allBooks
      .filter(
        (b) =>
          b.stock > 0 &&
          b.trending &&
          !existingIds.has(String(b._id)) &&
          !interactedBookIds.has(String(b._id))
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit - results.length)
      .map((b) => ({ ...b, similarityScore: 0, reason: "trending" }));
    results.push(...trending);
  }

  return results;
};

module.exports = {
  getRecommendationsForUser,
  buildUserProfile,
};
