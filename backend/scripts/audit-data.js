const mysql = require("mysql2/promise");

(async () => {
  const pool = await mysql.createPool({
    host: "127.0.0.1",
    port: 8889,
    user: "root",
    password: "root",
    database: "BookReview",
  });

  const [[{ userCount }]] = await pool.query("SELECT COUNT(*) as userCount FROM users");
  const [[{ reviewCount }]] = await pool.query("SELECT COUNT(*) as reviewCount FROM reviews");
  const [[{ orderCount }]] = await pool.query("SELECT COUNT(*) as orderCount FROM orders");
  const [[{ bookCount }]] = await pool.query("SELECT COUNT(*) as bookCount FROM books");
  const [[{ voteCount }]] = await pool.query("SELECT COUNT(*) as voteCount FROM review_votes");
  const [[{ reportCount }]] = await pool.query("SELECT COUNT(*) as reportCount FROM review_reports");

  console.log("=== COUNTS ===");
  console.log(`Users: ${userCount} | Reviews: ${reviewCount} | Orders: ${orderCount} | Books: ${bookCount} | Votes: ${voteCount} | Reports: ${reportCount}`);

  console.log("\n=== USERS ===");
  const [users] = await pool.query("SELECT id, name, email, status FROM users ORDER BY id");
  users.forEach((u) => console.log(`  #${u.id} ${u.name} <${u.email}> [${u.status}]`));

  console.log("\n=== REVIEWS PER USER ===");
  const [rpu] = await pool.query(
    "SELECT r.user_id, u.name, COUNT(*) as cnt FROM reviews r LEFT JOIN users u ON u.id = r.user_id WHERE r.status='published' GROUP BY r.user_id ORDER BY cnt DESC"
  );
  rpu.forEach((r) => console.log(`  User #${r.user_id} (${r.name}) -> ${r.cnt} reviews`));

  console.log("\n=== BOOKS ===");
  const [books] = await pool.query("SELECT id, title FROM books ORDER BY id");
  books.forEach((b) => console.log(`  #${b.id} ${b.title.substring(0, 50)}`));

  console.log("\n=== ORDERS PER USER ===");
  const [opu] = await pool.query(
    "SELECT o.user_id, u.name, COUNT(*) as cnt, GROUP_CONCAT(DISTINCT o.status) as statuses FROM orders o LEFT JOIN users u ON u.id = o.user_id GROUP BY o.user_id ORDER BY cnt DESC"
  );
  opu.forEach((o) => console.log(`  User #${o.user_id} (${o.name}) -> ${o.cnt} orders [${o.statuses}]`));

  console.log("\n=== ORDER_ITEMS BOOKS ===");
  const [oiBooks] = await pool.query(
    "SELECT DISTINCT oi.book_id, b.title FROM order_items oi JOIN books b ON b.id = oi.book_id ORDER BY oi.book_id"
  );
  oiBooks.forEach((b) => console.log(`  Book #${b.book_id} ${b.title.substring(0, 40)}`));

  await pool.end();
})();
