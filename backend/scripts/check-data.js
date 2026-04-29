require("dotenv").config();
const m = require("mysql2/promise");
(async () => {
  const c = await m.createConnection({ host: "127.0.0.1", port: 8889, user: "root", password: "root", database: "BookReview" });
  const [vp] = await c.query("SELECT is_verified_purchase, COUNT(*) as cnt FROM reviews GROUP BY is_verified_purchase");
  console.log("Verified purchase distribution:");
  vp.forEach(r => console.log("  verified=" + r.is_verified_purchase + " count=" + r.cnt));
  const [rl] = await c.query("SELECT r.user_id, COUNT(*) as cnt FROM reviews r WHERE r.user_id IS NOT NULL GROUP BY r.user_id ORDER BY cnt DESC");
  console.log("\nReviewer activity:");
  rl.forEach(r => console.log("  user_id=" + r.user_id + " reviews=" + r.cnt));
  const [os] = await c.query("SELECT status, COUNT(*) as cnt FROM orders GROUP BY status");
  console.log("\nOrder statuses:");
  os.forEach(r => console.log("  " + r.status + ": " + r.cnt));
  await c.end();
})();
