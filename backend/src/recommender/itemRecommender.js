
const { normalizeText } = require("./textUtils");
const { cosineSimilarity } = require("./similarity");
const { getCollabScore } = require("./collaborative");
const {
  invalidateTfidf,
  invalidateCollab,
  invalidateRatings,
  invalidateBookCatalog,
  invalidatePopularity,
  getUserProfileCache,
  setUserProfileCache,
} = require("./cache");
const {
  toNumber,
  loadAllBooks,
  loadTfidfData,
  loadCollabData,
  loadRatingData,
  loadPopularityData,
  computeRatingBoost,
  computeReviewPopularity,
  computeOrderPopularity,
  SCORE_THRESHOLD,
} = require("./dataLoaders");
const { buildUserProfile } = require("./userRecommender");

// trong so cua tung tin hieu khi tinh diem goi y (tong = 1.0)
// content cao nhat vi day la item-to-item, da tested
const WEIGHT_CONTENT = toNumber(process.env.RECOMMENDER_WEIGHT_CONTENT, 0.55);
const WEIGHT_RATING = toNumber(process.env.RECOMMENDER_WEIGHT_RATING, 0.20);
const WEIGHT_REVIEWS = toNumber(process.env.RECOMMENDER_WEIGHT_REVIEWS, 0.10);
const WEIGHT_ORDERS = toNumber(process.env.RECOMMENDER_WEIGHT_ORDERS, 0.15);

const normalizeCategory = (value) => {
  if (!value) return "";
  return value.toString().trim().toLowerCase();
};

const normalizeTitle = (value) => normalizeText(value || "");

const toRecommendation = (book, score = 0, explain = null) => {
  const rec = {
    ...book,
    similarityScore: Number((Number(score) || 0).toFixed(6)),
  };
  if (explain) rec.scoreBreakdown = explain;
  return rec;
};

const pushUniqueRecommendations = (results, candidates, limit, withExplain = false) => {
  const seenIds = new Set(results.map((item) => String(item._id)));
  const seenTitles = new Set(
    results.map((item) => normalizeTitle(item.title)).filter(Boolean)
  );

  for (const candidate of candidates) {
    if (results.length >= limit) break;
    const explain = withExplain && candidate.explain ? candidate.explain : null;
    const item = candidate.book ? toRecommendation(candidate.book, candidate.score, explain) : candidate;

    const idKey = String(item._id);
    if (seenIds.has(idKey)) continue;

    const titleKey = normalizeTitle(item.title);
    if (titleKey && seenTitles.has(titleKey)) continue;

    results.push(item);
    seenIds.add(idKey);
    if (titleKey) seenTitles.add(titleKey);
  }
};

const pickFallbackRecommendations = (books, target, limit) => {
  const targetTitle = normalizeTitle(target.title);
  const exclude = (book) =>
    String(book._id) !== String(target._id) &&
    normalizeTitle(book.title) !== targetTitle;
  const byRecency = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

  const candidates = [
    ...books.filter((book) => book.trending && exclude(book)).sort(byRecency),
    ...books.filter(exclude).sort(byRecency),
  ];

  const results = [];
  pushUniqueRecommendations(results, candidates.map((book) => ({ book, score: 0 })), limit);
  return results;
};

const computeContentBasedScore = (
  contentScore,
  ratingBoost,
  reviewPopularity,
  orderPopularity,
  hasRating,
  hasPopularity
) => {
  let wContent = WEIGHT_CONTENT;
  let wRating = hasRating ? WEIGHT_RATING : 0;
  let wReviews = hasPopularity ? WEIGHT_REVIEWS : 0;
  let wOrders = hasPopularity ? WEIGHT_ORDERS : 0;

  const total = wContent + wRating + wReviews + wOrders;
  if (total > 0) {
    wContent /= total;
    wRating /= total;
    wReviews /= total;
    wOrders /= total;
  } else {
    return contentScore;
  }

  return wContent * contentScore +
    wRating * ratingBoost +
    wReviews * reviewPopularity +
    wOrders * orderPopularity;
};

const W_ITEM = toNumber(process.env.RECOMMENDER_HYBRID_W_ITEM, 0.70);
const W_USER = toNumber(process.env.RECOMMENDER_HYBRID_W_USER, 0.30);

const W_USER_CATEGORY = 0.40;
const W_USER_AUTHOR = 0.30;
const W_USER_COLLAB = 0.30;

const getRecommendationsForBook = async (bookId, limit, options = {}) => {
  const { explain: withExplain = false, userId = null } = options;

  const allBooks = await loadAllBooks();
  if (!allBooks.length) return [];

  const target = allBooks.find((book) => String(book._id) === String(bookId));
  if (!target) return null;

  let userProfile = null;
  let userAffinityData = null;
  let collabData = null;

  if (userId) {
    let profileData = getUserProfileCache(userId);
    if (!profileData) {
      profileData = await buildUserProfile(userId);
      setUserProfileCache(userId, profileData);
    }
    if (profileData.interactedBookIds.size > 0) {
      userProfile = profileData;
      const userBooks = allBooks.filter((b) => profileData.interactedBookIds.has(String(b._id)));
      const categoryAffinity = new Map();
      const authorAffinity = new Map();
      let totalWeight = 0;
      for (const book of userBooks) {
        const w = profileData.bookWeights.get(String(book._id)) || 1;
        totalWeight += w;
        if (book.category) {
          const cat = normalizeCategory(book.category);
          categoryAffinity.set(cat, (categoryAffinity.get(cat) || 0) + w);
        }
        if (book.author) {
          const author = normalizeText(book.author);
          if (author) authorAffinity.set(author, (authorAffinity.get(author) || 0) + w);
        }
      }
      if (totalWeight > 0) {
        for (const [k, v] of categoryAffinity) categoryAffinity.set(k, v / totalWeight);
        for (const [k, v] of authorAffinity) authorAffinity.set(k, v / totalWeight);
      }
      userAffinityData = { categoryAffinity, authorAffinity, interactedBookIds: profileData.interactedBookIds, bookWeights: profileData.bookWeights };
      collabData = await loadCollabData();
    }
  }

  const useHybrid = !!userProfile;

  const [tfidfData, ratingData, popularityData] = await Promise.all([
    loadTfidfData(allBooks),
    loadRatingData(),
    loadPopularityData(),
  ]);

  const { vectorMap } = tfidfData;
  const { ratingMap, hasData: hasRating } = ratingData;
  const { hasData: hasPopularity } = popularityData;

  const books = allBooks.filter((b) => b.stock > 0 || String(b._id) === String(target._id));

  const targetVector = vectorMap.get(String(target._id));
  if (!targetVector || targetVector.size === 0) {
    return pickFallbackRecommendations(books, target, limit);
  }

  const targetCategory = normalizeCategory(target.category);
  const targetTitle = normalizeTitle(target.title);
  const targetAuthor = normalizeText(target.author || "");

  const activeWeights = {
    content: WEIGHT_CONTENT,
    rating: hasRating ? WEIGHT_RATING : 0,
    reviews: hasPopularity ? WEIGHT_REVIEWS : 0,
    orders: hasPopularity ? WEIGHT_ORDERS : 0,
  };
  const wTotal = activeWeights.content + activeWeights.rating + activeWeights.reviews + activeWeights.orders;
  if (wTotal > 0) {
    activeWeights.content /= wTotal;
    activeWeights.rating /= wTotal;
    activeWeights.reviews /= wTotal;
    activeWeights.orders /= wTotal;
  }

  const scored = books
    .filter(
      (book) =>
        String(book._id) !== String(target._id) &&
        normalizeTitle(book.title) !== targetTitle
    )
    .map((book) => {
      const contentScore = cosineSimilarity(
        targetVector,
        vectorMap.get(String(book._id))
      );
      const ratingBoost = hasRating
        ? computeRatingBoost(book._id, ratingMap)
        : 0;
      const reviewPopularity = hasPopularity
        ? computeReviewPopularity(book._id, popularityData)
        : 0;
      const orderPopularity = hasPopularity
        ? computeOrderPopularity(book._id, popularityData)
        : 0;

      const combinedScore = computeContentBasedScore(
        contentScore,
        ratingBoost,
        reviewPopularity,
        orderPopularity,
        hasRating,
        hasPopularity
      );

      const bookAuthor = normalizeText(book.author || "");
      const sameAuthor = !!(targetAuthor && bookAuthor && targetAuthor === bookAuthor);
      const authorBonus = sameAuthor ? 0.15 : 0;

      const sameCategory = !!(targetCategory && normalizeCategory(book.category) === targetCategory);

      let userAffinityScore = 0;
      let userExplain = null;
      if (useHybrid && userAffinityData) {
        const bookCat = normalizeCategory(book.category);
        const catScore = userAffinityData.categoryAffinity.get(bookCat) || 0;

        const bAuthor = normalizeText(book.author || "");
        const authScore = bAuthor ? (userAffinityData.authorAffinity.get(bAuthor) || 0) : 0;

        let collabScore = 0;
        if (collabData && collabData.hasData) {
          let total = 0;
          let count = 0;
          for (const userBookId of userAffinityData.interactedBookIds) {
            const s = getCollabScore(userBookId, book._id, collabData.coScores, collabData.bookCounts);
            if (s > 0) {
              const w = userAffinityData.bookWeights.get(userBookId) || 1;
              total += s * w;
              count += w;
            }
          }
          collabScore = count > 0 ? total / count : 0;
        }

        userAffinityScore = W_USER_CATEGORY * catScore + W_USER_AUTHOR * authScore + W_USER_COLLAB * collabScore;

        if (withExplain) {
          userExplain = {
            categoryAffinityScore: Number(catScore.toFixed(6)),
            authorAffinityScore: Number(authScore.toFixed(6)),
            collabScore: Number(collabScore.toFixed(6)),
            userAffinityScore: Number(userAffinityScore.toFixed(6)),
          };
        }
      }

      const itemScore = combinedScore + authorBonus;
      const finalScore = useHybrid
        ? W_ITEM * itemScore + W_USER * userAffinityScore
        : itemScore;

      const entry = {
        book,
        score: finalScore,
        sameCategory,
        sameAuthor,
      };

      if (withExplain) {
        entry.explain = {
          contentScore: Number(contentScore.toFixed(6)),
          ratingBoost: Number(ratingBoost.toFixed(6)),
          reviewPopularity: Number(reviewPopularity.toFixed(6)),
          orderPopularity: Number(orderPopularity.toFixed(6)),
          authorBonus,
          combinedScore: Number(combinedScore.toFixed(6)),
          itemScore: Number(itemScore.toFixed(6)),
          ...(useHybrid ? {
            hybrid: true,
            hybridWeights: { item: W_ITEM, user: W_USER },
            userAffinity: userExplain,
          } : { hybrid: false }),
          finalScore: Number(finalScore.toFixed(6)),
          sameCategory,
          sameAuthor,
          weights: activeWeights,
        };
      }

      return entry;
    })
    .sort((a, b) => b.score - a.score);

  if (!scored.length) return pickFallbackRecommendations(books, target, limit);

  const goodScores = scored.filter((item) => item.score >= SCORE_THRESHOLD);
  const results = [];
  const pushBooks = (items) => pushUniqueRecommendations(results, items, limit, withExplain);

  pushBooks(goodScores.filter((item) => item.sameAuthor));
  pushBooks(goodScores.filter((item) => item.sameCategory));
  pushBooks(goodScores);
  if (results.length < limit) {
    pushBooks(scored);
  }

  if (!results.length) {
    return pickFallbackRecommendations(books, target, limit);
  }

  if (results.length < limit) {
    const fallback = pickFallbackRecommendations(books, target, limit);
    pushUniqueRecommendations(results, fallback, limit, withExplain);
  }

  return results.slice(0, limit);
};

module.exports = {
  getRecommendationsForBook,
  invalidateTfidf,
  invalidateCollab,
  invalidateRatings,
  invalidateBookCatalog,
  invalidatePopularity,
  __testables: {
    pickFallbackRecommendations,
    computeContentBasedScore,
    computeRatingBoost,
  },
};
