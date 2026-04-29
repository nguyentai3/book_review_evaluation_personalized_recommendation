require("dotenv").config();
const pool = require("../src/db");
const {
  getRecommendationsForBook,
} = require("../src/recommender/itemRecommender");
const {
  getRecommendationsForUser,
} = require("../src/recommender/userRecommender");

const TEST_EMAILS = [
  "test.mystery@findreads.local",
  "test.fantasy@findreads.local",
  "test.scifi@findreads.local",
  "test.philosophy@findreads.local",
  "test.practical@findreads.local",
];

async function run() {
  try {
    const [[counts]] = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM books) AS booksCount,
         (SELECT COUNT(*) FROM users) AS usersCount,
         (SELECT COUNT(*) FROM orders) AS ordersCount,
         (SELECT COUNT(*) FROM wishlist_items) AS wishlistCount,
         (SELECT COUNT(*) FROM reviews WHERE status = 'published') AS publishedReviews`
    );

    console.log("=== Dataset Summary ===");
    console.table([counts]);

    const [sampleBooks] = await pool.query(
      `SELECT id, title, category, author
       FROM books
       WHERE stock > 0
       ORDER BY trending DESC, created_at DESC, id ASC
       LIMIT 3`
    );

    console.log("\n=== Item-to-item recommendation checks ===");
    for (const book of sampleBooks) {
      const recommendations = await getRecommendationsForBook(book.id, 5, { explain: true });
      console.log(`\nSource: [${book.id}] ${book.title}`);
      recommendations.forEach((item, index) => {
        const score = item.similarityScore ?? 0;
        const breakdown = item.scoreBreakdown || {};
        console.log(
          `${index + 1}. [${item._id}] ${item.title} | score=${score} | content=${breakdown.contentScore ?? "-"} | rating=${breakdown.ratingBoost ?? "-"} | reviews=${breakdown.reviewPopularity ?? "-"} | orders=${breakdown.orderPopularity ?? "-"}`
        );
      });
    }

    const [users] = await pool.query(
      `SELECT id, email, name
       FROM users
       WHERE email IN (?)
       ORDER BY email`,
      [TEST_EMAILS]
    );

    console.log("\n=== User-personalized recommendation checks ===");
    for (const user of users) {
      const recommendations = await getRecommendationsForUser(user.id, 5, { explain: true });
      console.log(`\nUser: ${user.email}`);
      recommendations.forEach((item, index) => {
        const breakdown = item.scoreBreakdown || {};
        console.log(
          `${index + 1}. [${item._id}] ${item.title} | score=${item.similarityScore} | reason=${item.reason || "personalized"} | category=${breakdown.categoryScore ?? "-"} | author=${breakdown.authorScore ?? "-"} | collab=${breakdown.collabScore ?? "-"}`
        );
      });
    }
  } catch (error) {
    console.error("Recommender check failed:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
