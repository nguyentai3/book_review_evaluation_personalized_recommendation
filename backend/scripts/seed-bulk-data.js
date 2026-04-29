/**
 * seed-bulk-data.js
 * Seeds realistic test data for all review-evaluation features:
 * - 40 new users (various reviewer levels)
 * - 120+ orders (completed/shipped/confirmed) for verified purchases
 * - 250+ reviews across many books (varying quality, length, titles)
 * - 200+ helpful votes
 * - 15 review reports
 *
 * Target reviewer levels after seeding:
 *   Top Reviewer     (≥20 reviews): 2 users
 *   Trusted Reviewer (≥5 reviews):  8 users
 *   New Reviewer     (<5 reviews):  ~30 users
 */

const mysql = require("mysql2/promise");

const POOL_OPTS = {
  host: "127.0.0.1",
  port: 8889,
  user: "root",
  password: "root",
  database: "BookReview",
  waitForConnections: true,
  connectionLimit: 5,
};

// ---------- helpers ----------

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pickN = (arr, n) => {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(n, arr.length));
};
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

// ---------- data pools ----------

const FIRST_NAMES = [
  "Alice", "Bob", "Charlie", "Diana", "Edward", "Fiona", "George", "Hannah",
  "Ivan", "Julia", "Kevin", "Laura", "Michael", "Nina", "Oscar", "Patricia",
  "Quinn", "Rachel", "Samuel", "Tina", "Ursula", "Victor", "Wendy", "Xavier",
  "Ying", "Zoe", "Aiden", "Bella", "Caleb", "Daisy", "Ethan", "Freya",
  "Gavin", "Holly", "Isaac", "Jade", "Kyle", "Lily", "Mason", "Nora",
];

const REVIEW_TITLES = [
  "Absolutely loved it", "A masterpiece", "Disappointing read", "Decent book",
  "Couldn't put it down", "Not what I expected", "Thought-provoking",
  "A classic for a reason", "Overrated in my opinion", "Perfect weekend read",
  "Life changing book", "Solid writing", "Engaging from start to finish",
  "Beautifully written", "A bit slow", "Highly recommend", "Mixed feelings",
  "Great characters", "Fascinating subject", "Well researched",
  "Page turner", "Worth every penny", "Excellent storytelling",
  "Surprising depth", "Good but not great", "Must read for fans",
];

const SHORT_BODIES = [
  "Good read, enjoyed it.",
  "Not bad. Quick read.",
  "Interesting premise but fell flat.",
  "I liked parts of it.",
  "Fun and light reading.",
  "Basic but okay.",
  "Short and sweet.",
  "Pretty good overall.",
];

const MEDIUM_BODIES = [
  "This book kept me engaged throughout. The author has a wonderful way with words and the pacing was spot on. I would recommend it to anyone looking for a good read.",
  "I found myself really enjoying this one. The characters were well developed and the plot had enough twists to keep things interesting. A solid read overall.",
  "The writing style is accessible and the subject matter is fascinating. I learned a lot from reading this and it changed how I think about the topic. Worth picking up.",
  "Started slow but really picked up around chapter three. By the end I was completely hooked. The ending was satisfying and the themes will stay with me for a while.",
  "An enjoyable read that exceeded my expectations. The author clearly knows the subject well and presents it in an engaging way that makes complex ideas accessible.",
  "I appreciated the depth of research that went into this book. The narrative flows well and the examples used are relevant and thought-provoking. Recommended for curious readers.",
  "Well-crafted prose and an interesting premise make this a worthwhile read. Some sections drag a bit but overall the quality is high and the payoff is satisfying.",
  "This was recommended by a friend and I'm glad I picked it up. The story is compelling and the writing is clean. Not groundbreaking but definitely enjoyable.",
];

const LONG_BODIES = [
  "This is one of the best books I have read this year. The author has an incredible ability to weave complex narratives with relatable characters that feel real and three-dimensional. Every chapter builds upon the last, creating a rich tapestry of ideas and emotions. The prose is beautiful without being overwrought, and the pacing keeps you turning pages well past bedtime. I particularly appreciated how the themes of identity and belonging were handled with nuance rather than heavy-handedness. The supporting cast of characters each bring something unique to the story. Highly recommended for anyone who appreciates thoughtful, well-crafted literature.",
  "I came into this book with high expectations and they were exceeded at every turn. The research is meticulous, the writing is engaging, and the arguments are presented in a way that is both accessible and intellectually rigorous. Each chapter builds on the previous one in a logical progression that makes the overall thesis compelling. The examples drawn from real life help ground the more abstract concepts. I found myself highlighting passages on nearly every page. Whether you are new to this subject or have been studying it for years, there is something here for you. This is the kind of book that changes how you see the world.",
  "What a remarkable achievement in storytelling. The author has created a world that feels fully realized, with attention to every detail from the political systems to the daily lives of ordinary people. The protagonist's journey is both epic and deeply personal, and I found myself emotionally invested from the very first chapter. The dialogue is sharp and realistic, the descriptions are vivid without being excessive, and the plot is full of genuine surprises. Perhaps most impressively, the book manages to be both entertaining and thought-provoking, raising questions about power, responsibility, and what it means to be human.",
  "An absolutely essential read for anyone interested in this genre. The book combines excellent storytelling with deep thematic resonance, creating something that works on multiple levels simultaneously. On the surface, it is an gripping tale with plenty of action and suspense. Underneath, it explores profound questions about morality, free will, and the nature of reality. The writing is crisp and confident, showing an author at the peak of their abilities. I was particularly struck by the way minor characters were given depth and agency. Every scene serves a purpose, and the ending brings everything together in a deeply satisfying way. This will be on my favorites list for a long time.",
];

const REPORT_REASONS = ["spam", "offensive", "irrelevant", "fake", "other"];

// ---------- main ----------

async function main() {
  const pool = await mysql.createPool(POOL_OPTS);
  console.log("Connected to BookReview database");

  // Get existing books
  const [allBooks] = await pool.query("SELECT id FROM books ORDER BY id");
  const bookIds = allBooks.map((b) => b.id);
  console.log(`Found ${bookIds.length} books`);

  // Get existing user id max
  const [[{ maxId }]] = await pool.query("SELECT COALESCE(MAX(id), 0) as maxId FROM users");

  // ========== 1. CREATE USERS ==========
  console.log("\n--- Creating 40 users ---");
  const newUsers = [];
  for (let i = 0; i < 40; i++) {
    const name = FIRST_NAMES[i] || `Reader${i}`;
    const email = `seed.${name.toLowerCase()}${i}@bookreview.test`;
    const [result] = await pool.query(
      "INSERT INTO users (name, email, status, last_login_at) VALUES (?, ?, 'active', NOW() - INTERVAL ? DAY)",
      [name, email, rand(1, 90)]
    );
    newUsers.push({ id: result.insertId, name, email });
  }
  console.log(`Created ${newUsers.length} users (IDs ${newUsers[0].id}–${newUsers[newUsers.length - 1].id})`);

  // Plan review counts for different levels
  // Expert (≥20): users 0,1
  // Top (≥10):    users 2,3,4
  // Trusted (≥5): users 5,6,7,8,9
  // Active (≥2):  users 10–19
  // New (1):      users 20–39
  const reviewPlan = {};
  reviewPlan[0] = 22; reviewPlan[1] = 20;
  reviewPlan[2] = 14; reviewPlan[3] = 12; reviewPlan[4] = 10;
  reviewPlan[5] = 8; reviewPlan[6] = 7; reviewPlan[7] = 6; reviewPlan[8] = 5; reviewPlan[9] = 5;
  for (let i = 10; i < 20; i++) reviewPlan[i] = rand(2, 4);
  for (let i = 20; i < 40; i++) reviewPlan[i] = 1;

  const totalPlannedReviews = Object.values(reviewPlan).reduce((a, b) => a + b, 0);
  console.log(`Planned ${totalPlannedReviews} reviews total`);

  // ========== 2. CREATE ORDERS (for verified purchases) ==========
  console.log("\n--- Creating orders ---");
  let orderCount = 0;
  const completedStatuses = ["completed", "shipped", "confirmed"];
  // Create orders for users who will have many reviews (so some are verified)
  const orderUserBooks = {}; // track which user bought which book

  for (let userIdx = 0; userIdx < 25; userIdx++) {
    const user = newUsers[userIdx];
    const numOrders = userIdx < 5 ? rand(4, 6) : userIdx < 10 ? rand(2, 4) : rand(1, 2);

    orderUserBooks[user.id] = new Set();

    for (let o = 0; o < numOrders; o++) {
      const status = pick(completedStatuses);
      const numItems = rand(1, 4);
      const orderBooks = pickN(bookIds, numItems);

      // Create shipping address
      const [addrResult] = await pool.query(
        `INSERT INTO shipping_addresses (user_id, recipient_name, recipient_email, phone, line1, city)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [user.id, user.name, user.email, `09${rand(10000000, 99999999)}`, `${rand(1, 200)} Test Street`, "Ho Chi Minh City"]
      );

      const totalPrice = orderBooks.length * rand(5, 25);
      const [orderResult] = await pool.query(
        `INSERT INTO orders (user_id, shipping_address_id, name, email, phone, total_price, status, payment_status, payment_method, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', 'cod', NOW() - INTERVAL ? DAY)`,
        [user.id, addrResult.insertId, user.name, user.email, `09${rand(10000000, 99999999)}`, totalPrice, status, rand(5, 120)]
      );

      for (const bId of orderBooks) {
        await pool.query(
          "INSERT INTO order_items (order_id, book_id, quantity, price) VALUES (?, ?, 1, ?)",
          [orderResult.insertId, bId, rand(5, 25)]
        );
        orderUserBooks[user.id].add(bId);
      }
      orderCount++;
    }
  }
  console.log(`Created ${orderCount} orders`);

  // ========== 3. CREATE REVIEWS ==========
  console.log("\n--- Creating reviews ---");
  let reviewCount = 0;
  const allReviewIds = [];
  const usedBooksByUser = {}; // prevent duplicate book reviews per user

  for (let userIdx = 0; userIdx < 40; userIdx++) {
    const user = newUsers[userIdx];
    const numReviews = reviewPlan[userIdx];
    usedBooksByUser[user.id] = new Set();
    const purchasedBooks = orderUserBooks[user.id] ? [...orderUserBooks[user.id]] : [];

    for (let r = 0; r < numReviews; r++) {
      // Prefer purchased books first for verified status
      let bookId;
      if (r < purchasedBooks.length && !usedBooksByUser[user.id].has(purchasedBooks[r])) {
        bookId = purchasedBooks[r];
      } else {
        // Pick a random book not yet reviewed by this user
        let attempts = 0;
        do {
          bookId = pick(bookIds);
          attempts++;
        } while (usedBooksByUser[user.id].has(bookId) && attempts < 50);
      }
      usedBooksByUser[user.id].add(bookId);

      // Determine if verified purchase
      const isVerified = orderUserBooks[user.id]?.has(bookId) ? 1 : 0;

      // Generate review content with varying quality
      const rating = rand(1, 5);
      const hasTitle = Math.random() > 0.15;
      const title = hasTitle ? pick(REVIEW_TITLES) : null;

      // Vary body length: short/medium/long
      let body;
      const bodyType = Math.random();
      if (bodyType < 0.2) body = pick(SHORT_BODIES);
      else if (bodyType < 0.65) body = pick(MEDIUM_BODIES);
      else body = pick(LONG_BODIES);

      const daysAgo = rand(1, 180);
      const [result] = await pool.query(
        `INSERT INTO reviews (book_id, user_id, user_name, user_email, rating, title, body, status, is_verified_purchase, helpful_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?, 0, NOW() - INTERVAL ? DAY)`,
        [bookId, user.id, user.name, user.email, rating, title, body, isVerified, daysAgo]
      );
      allReviewIds.push({ id: result.insertId, userId: user.id, bookId });
      reviewCount++;
    }
  }
  console.log(`Created ${reviewCount} reviews`);

  // ========== 4. CREATE HELPFUL VOTES ==========
  console.log("\n--- Creating helpful votes ---");
  let voteCount = 0;
  const votePairs = new Set();

  // Generate ~250 votes spread across reviews
  for (let v = 0; v < 300; v++) {
    const review = pick(allReviewIds);
    const voter = pick(newUsers);

    // Can't vote own review
    if (voter.id === review.userId) continue;

    const pairKey = `${review.id}-${voter.id}`;
    if (votePairs.has(pairKey)) continue;
    votePairs.add(pairKey);

    const vote = Math.random() > 0.2 ? 1 : -1; // 80% helpful
    await pool.query(
      "INSERT INTO review_votes (review_id, user_id, vote, created_at) VALUES (?, ?, ?, NOW() - INTERVAL ? DAY)",
      [review.id, voter.id, vote, rand(1, 60)]
    );
    voteCount++;
  }
  console.log(`Created ${voteCount} votes`);

  // Update helpful_count on reviews based on actual votes
  console.log("Updating helpful_count on reviews...");
  await pool.query(`
    UPDATE reviews r SET helpful_count = (
      SELECT COUNT(*) FROM review_votes rv WHERE rv.review_id = r.id AND rv.vote = 1
    ) WHERE r.id IN (${allReviewIds.map((r) => r.id).join(",")})
  `);

  // ========== 5. CREATE REPORTS ==========
  console.log("\n--- Creating review reports ---");
  let reportCount = 0;
  const reportedReviews = pickN(allReviewIds, 15);
  for (const review of reportedReviews) {
    const reporter = newUsers.find((u) => u.id !== review.userId) || newUsers[0];
    const reason = pick(REPORT_REASONS);
    try {
      await pool.query(
        "INSERT INTO review_reports (review_id, user_id, reason, detail, status, created_at) VALUES (?, ?, ?, ?, 'pending', NOW() - INTERVAL ? DAY)",
        [review.id, reporter.id, reason, `Test report: ${reason}`, rand(1, 30)]
      );
      reportCount++;
    } catch {
      // duplicate key, skip
    }
  }
  console.log(`Created ${reportCount} reports`);

  // ========== SUMMARY ==========
  console.log("\n========== SEEDING COMPLETE ==========");
  const [[totals]] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM users) as users,
      (SELECT COUNT(*) FROM reviews) as reviews,
      (SELECT COUNT(*) FROM orders) as orders,
      (SELECT COUNT(*) FROM review_votes) as votes,
      (SELECT COUNT(*) FROM review_reports WHERE status='pending') as pendingReports
  `);
  console.log(`Total Users: ${totals.users}`);
  console.log(`Total Reviews: ${totals.reviews}`);
  console.log(`Total Orders: ${totals.orders}`);
  console.log(`Total Votes: ${totals.votes}`);
  console.log(`Pending Reports: ${totals.pendingReports}`);

  // Show reviewer level distribution
  console.log("\n--- Reviewer Level Distribution ---");
  const [levelDist] = await pool.query(`
    SELECT
      CASE
        WHEN cnt >= 20 THEN 'Expert'
        WHEN cnt >= 10 THEN 'Top'
        WHEN cnt >= 5  THEN 'Trusted'
        WHEN cnt >= 2  THEN 'Active'
        ELSE 'New'
      END as level,
      COUNT(*) as userCount,
      GROUP_CONCAT(cnt ORDER BY cnt DESC) as reviewCounts
    FROM (
      SELECT user_id, COUNT(*) as cnt FROM reviews WHERE status='published' GROUP BY user_id
    ) sub
    GROUP BY level
    ORDER BY FIELD(level, 'Expert', 'Top', 'Trusted', 'Active', 'New')
  `);
  levelDist.forEach((l) => console.log(`  ${l.level}: ${l.userCount} users (reviews: ${l.reviewCounts})`));

  // Verified purchase stats
  const [[vpStats]] = await pool.query(`
    SELECT
      SUM(is_verified_purchase) as verified,
      COUNT(*) - SUM(is_verified_purchase) as unverified
    FROM reviews WHERE status='published'
  `);
  console.log(`\nVerified purchases: ${vpStats.verified} | Unverified: ${vpStats.unverified}`);

  await pool.end();
  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
