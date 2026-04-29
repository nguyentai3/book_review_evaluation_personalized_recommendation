/**
 * Recommender System Evaluation Script
 *
 * Computes standard IR/RecSys metrics:
 *   - Precision@K, Recall@K, NDCG@K
 *   - Catalog Coverage
 *   - Intra-list Diversity
 *
 * Usage:
 *   node scripts/evaluateRecommender.js [--k=5] [--limit-users=50]
 */

require("dotenv").config();
const pool = require("../src/db");
const { getRecommendationsForBook } = require("../src/recommender/itemRecommender");
const { getRecommendationsForUser } = require("../src/recommender/userRecommender");

// --------------- Config ---------------

const parseArgs = () => {
  const args = { k: 5, limitUsers: 50 };
  for (const arg of process.argv.slice(2)) {
    const [key, val] = arg.replace(/^--/, "").split("=");
    if (key === "k") args.k = Number(val) || 5;
    if (key === "limit-users") args.limitUsers = Number(val) || 50;
  }
  return args;
};

// --------------- Helpers ---------------

const dcg = (relevances) =>
  relevances.reduce(
    (sum, rel, i) => sum + (Math.pow(2, rel) - 1) / Math.log2(i + 2),
    0
  );

const ndcg = (relevances, k) => {
  const topK = relevances.slice(0, k);
  const ideal = [...topK].sort((a, b) => b - a);
  const idealDcg = dcg(ideal);
  return idealDcg === 0 ? 0 : dcg(topK) / idealDcg;
};

// --------------- Data Loading ---------------

const loadUserInteractions = async () => {
  // Ground truth: books that users actually ordered (completed/shipped)
  const [rows] = await pool.query(
    `SELECT DISTINCT o.user_id, oi.book_id
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id IS NOT NULL AND o.status IN ('completed', 'shipped', 'confirmed')
     ORDER BY o.user_id`
  );

  const map = new Map();
  for (const { user_id, book_id } of rows) {
    if (!map.has(user_id)) map.set(user_id, new Set());
    map.get(user_id).add(book_id);
  }
  return map;
};

const loadBookCatalog = async () => {
  const [rows] = await pool.query("SELECT id, category FROM books");
  return rows;
};

const loadActiveUsers = async (limit) => {
  // Users who have ordered at least 2 distinct books (enough to split train/test)
  const [rows] = await pool.query(
    `SELECT o.user_id, COUNT(DISTINCT oi.book_id) AS book_count
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id IS NOT NULL AND o.status IN ('completed', 'shipped', 'confirmed')
     GROUP BY o.user_id
     HAVING book_count >= 2
     ORDER BY book_count DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map((r) => r.user_id);
};

// --------------- Item-to-Item Evaluation ---------------

const evaluateItemToItem = async (books, interactions, K) => {
  console.log("\n========== Item-to-Item Recommendation Evaluation ==========");

  const allRecommendedIds = new Set();
  let totalPrecision = 0;
  let totalRecall = 0;
  let totalNdcg = 0;
  let evaluatedCount = 0;

  // For each book that has been ordered, get recommendations and check overlap
  const booksWithOrders = books.filter((b) => {
    for (const [, bookSet] of interactions) {
      if (bookSet.has(b.id)) return true;
    }
    return false;
  });

  const sampleBooks = booksWithOrders.slice(0, 100);
  console.log(`Evaluating ${sampleBooks.length} source books (max 100) with K=${K}\n`);

  for (const book of sampleBooks) {
    try {
      const recs = await getRecommendationsForBook(book.id, K, { explain: false });
      if (!recs || !recs.length) continue;

      const recIds = recs.map((r) => r._id || r.id);
      recIds.forEach((id) => allRecommendedIds.add(id));

      // Relevance: a recommended book is relevant if ANY user who bought
      // the source book also bought the recommended book (co-purchase)
      const sourceUsers = [];
      for (const [userId, bookSet] of interactions) {
        if (bookSet.has(book.id)) sourceUsers.push(userId);
      }

      const relevantBookIds = new Set();
      for (const userId of sourceUsers) {
        const userBooks = interactions.get(userId);
        for (const bId of userBooks) {
          if (bId !== book.id) relevantBookIds.add(bId);
        }
      }

      if (relevantBookIds.size === 0) continue;

      const relevances = recIds.map((id) => (relevantBookIds.has(id) ? 1 : 0));
      const hits = relevances.filter((r) => r === 1).length;

      totalPrecision += hits / K;
      totalRecall += hits / Math.min(relevantBookIds.size, K);
      totalNdcg += ndcg(relevances, K);
      evaluatedCount++;
    } catch {
      // skip books that cause errors
    }
  }

  if (evaluatedCount === 0) {
    console.log("No evaluable item-to-item recommendations found.");
    return { coverage: 0 };
  }

  const avgPrecision = totalPrecision / evaluatedCount;
  const avgRecall = totalRecall / evaluatedCount;
  const avgNdcg = totalNdcg / evaluatedCount;
  const coverage = allRecommendedIds.size / books.length;

  console.log(`Evaluated: ${evaluatedCount} books`);
  console.log(`Precision@${K}: ${(avgPrecision * 100).toFixed(2)}%`);
  console.log(`Recall@${K}:    ${(avgRecall * 100).toFixed(2)}%`);
  console.log(`NDCG@${K}:      ${(avgNdcg * 100).toFixed(2)}%`);
  console.log(`Coverage:       ${(coverage * 100).toFixed(2)}% (${allRecommendedIds.size}/${books.length} books recommended)`);

  return { avgPrecision, avgRecall, avgNdcg, coverage };
};

// --------------- User-based Evaluation ---------------

const evaluateUserBased = async (userIds, interactions, books, K) => {
  console.log("\n========== User-based Recommendation Evaluation ==========");
  console.log(`Evaluating ${userIds.length} users with K=${K}\n`);

  const allRecommendedIds = new Set();
  let totalPrecision = 0;
  let totalRecall = 0;
  let totalNdcg = 0;
  let evaluatedCount = 0;
  const diversityScores = [];

  const categoryMap = new Map();
  books.forEach((b) => categoryMap.set(b.id, b.category));

  for (const userId of userIds) {
    try {
      const userBooks = interactions.get(userId);
      if (!userBooks || userBooks.size < 2) continue;

      // Hold-out: last purchased book is "test", rest is implicit training
      const bookArray = Array.from(userBooks);
      const testSet = new Set(bookArray.slice(Math.floor(bookArray.length / 2)));

      const recs = await getRecommendationsForUser(userId, K, { explain: false });
      if (!recs || !recs.length) continue;

      const recIds = recs.map((r) => r._id || r.id);
      recIds.forEach((id) => allRecommendedIds.add(id));

      const relevances = recIds.map((id) => (testSet.has(id) ? 1 : 0));
      const hits = relevances.filter((r) => r === 1).length;

      totalPrecision += hits / K;
      totalRecall += hits / Math.min(testSet.size, K);
      totalNdcg += ndcg(relevances, K);
      evaluatedCount++;

      // Intra-list diversity: fraction of unique categories in recommendations
      const recCategories = new Set(recIds.map((id) => categoryMap.get(id)).filter(Boolean));
      if (recIds.length > 0) {
        diversityScores.push(recCategories.size / recIds.length);
      }
    } catch {
      // skip users that cause errors
    }
  }

  if (evaluatedCount === 0) {
    console.log("No evaluable user-based recommendations found.");
    return { coverage: 0, diversity: 0 };
  }

  const avgPrecision = totalPrecision / evaluatedCount;
  const avgRecall = totalRecall / evaluatedCount;
  const avgNdcg = totalNdcg / evaluatedCount;
  const coverage = allRecommendedIds.size / books.length;
  const avgDiversity =
    diversityScores.length > 0
      ? diversityScores.reduce((a, b) => a + b, 0) / diversityScores.length
      : 0;

  console.log(`Evaluated: ${evaluatedCount} users`);
  console.log(`Precision@${K}: ${(avgPrecision * 100).toFixed(2)}%`);
  console.log(`Recall@${K}:    ${(avgRecall * 100).toFixed(2)}%`);
  console.log(`NDCG@${K}:      ${(avgNdcg * 100).toFixed(2)}%`);
  console.log(`Coverage:       ${(coverage * 100).toFixed(2)}% (${allRecommendedIds.size}/${books.length} books recommended)`);
  console.log(`Diversity:      ${(avgDiversity * 100).toFixed(2)}% (avg unique categories / K)`);

  return { avgPrecision, avgRecall, avgNdcg, coverage, avgDiversity };
};

// --------------- Main ---------------

const main = async () => {
  const { k: K, limitUsers } = parseArgs();

  console.log("Loading data...");
  const [interactions, books, userIds] = await Promise.all([
    loadUserInteractions(),
    loadBookCatalog(),
    loadActiveUsers(limitUsers),
  ]);

  console.log(`  ${interactions.size} users with orders`);
  console.log(`  ${books.length} books in catalog`);
  console.log(`  ${userIds.length} active users for evaluation`);

  const itemResults = await evaluateItemToItem(books, interactions, K);
  const userResults = await evaluateUserBased(userIds, interactions, books, K);

  console.log("\n========== Summary ==========");
  console.log(JSON.stringify({ K, itemToItem: itemResults, userBased: userResults }, null, 2));

  await pool.end();
};

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
