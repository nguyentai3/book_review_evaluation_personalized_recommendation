const mysql = require("mysql2/promise");

(async () => {
  const pool = await mysql.createPool({
    host: "127.0.0.1", port: 8889, user: "root", password: "root", database: "BookReview",
  });

  console.log("════════════════════════════════════════════════");
  console.log("       REVIEW & EVALUATION SYSTEM AUDIT");
  console.log("════════════════════════════════════════════════\n");

  // 1. Overall review stats
  const [[rs]] = await pool.query(`
    SELECT COUNT(*) as total,
      SUM(CASE WHEN is_verified_purchase=1 THEN 1 ELSE 0 END) as verified,
      SUM(CASE WHEN helpful_count > 0 THEN 1 ELSE 0 END) as has_votes,
      SUM(CASE WHEN title IS NOT NULL AND title != '' THEN 1 ELSE 0 END) as has_title
    FROM reviews WHERE status='published'
  `);
  console.log("1. REVIEW STATS (published only)");
  console.log(`   Total: ${rs.total} | Verified purchase: ${rs.verified} | Has votes: ${rs.has_votes} | Has title: ${rs.has_title}`);

  // 2. Reviewer level distribution
  const [levels] = await pool.query(`
    SELECT 
      CASE 
        WHEN cnt >= 20 THEN 'Expert (≥20)'
        WHEN cnt >= 10 THEN 'Top (≥10)'
        WHEN cnt >= 5  THEN 'Trusted (≥5)'
        WHEN cnt >= 2  THEN 'Active (≥2)'
        ELSE 'New (0-1)'
      END as level,
      COUNT(*) as users
    FROM (
      SELECT user_id, COUNT(*) as cnt 
      FROM reviews WHERE status='published' AND user_id IS NOT NULL 
      GROUP BY user_id
    ) t
    GROUP BY level ORDER BY MIN(cnt) DESC
  `);
  console.log("\n2. REVIEWER LEVELS");
  levels.forEach(l => console.log(`   ${l.level}: ${l.users} users`));

  // 3. Report stats
  const [reps] = await pool.query(`SELECT status, reason, COUNT(*) as cnt FROM review_reports GROUP BY status, reason ORDER BY status, cnt DESC`);
  console.log("\n3. REVIEW REPORTS");
  const byStatus = {};
  reps.forEach(r => {
    if (!byStatus[r.status]) byStatus[r.status] = [];
    byStatus[r.status].push(`${r.reason}(${r.cnt})`);
  });
  Object.entries(byStatus).forEach(([status, items]) => {
    const icon = status === 'pending' ? '🟡' : status === 'reviewed' ? '🔴' : '✅';
    console.log(`   ${icon} ${status}: ${items.join(', ')}`);
  });

  // 4. Blocked users
  const [[bu]] = await pool.query(`SELECT COUNT(*) as cnt FROM users WHERE status='blocked'`);
  const [[hu]] = await pool.query(`SELECT COUNT(*) as cnt FROM reviews WHERE status='pending' AND user_id IN (SELECT id FROM users WHERE status='blocked')`);
  console.log("\n4. BLOCKED USERS & HIDDEN REVIEWS");
  console.log(`   Blocked users: ${bu.cnt} | Hidden reviews (from blocked): ${hu.cnt}`);

  // 6. Recommender data feed check
  const [[recStats]] = await pool.query(`
    SELECT 
      (SELECT COUNT(DISTINCT book_id) FROM reviews WHERE status='published') as books_with_reviews,
      (SELECT COUNT(DISTINCT book_id) FROM order_items JOIN orders ON orders.id=order_items.order_id WHERE orders.status NOT IN ('cancelled')) as books_with_orders,
      (SELECT COUNT(DISTINCT user_id) FROM order_items JOIN orders ON orders.id=order_items.order_id WHERE orders.user_id IS NOT NULL AND orders.status NOT IN ('cancelled')) as users_with_orders
  `);
  console.log("\n6. RECOMMENDER INPUT DATA");
  console.log(`   Books with reviews (→ rating signal 20%): ${recStats.books_with_reviews}`);
  console.log(`   Books with orders (→ popularity signal 15%): ${recStats.books_with_orders}`);
  console.log(`   Users with orders (→ collab filtering): ${recStats.users_with_orders}`);

  // 7. Schema consistency
  const [cols] = await pool.query(`SHOW COLUMNS FROM reviews`);
  const colNames = cols.map(c => c.Field);
  const required = ['id','book_id','user_id','user_name','rating','title','body','status','admin_reply','helpful_count','is_verified_purchase'];
  const missing = required.filter(c => !colNames.includes(c));
  console.log("\n7. SCHEMA CONSISTENCY");
  if (missing.length === 0) {
    console.log(`   ✅ All required columns present: ${required.join(', ')}`);
  } else {
    console.log(`   ❌ Missing columns: ${missing.join(', ')}`);
  }

  // 8. Vote/helpful sync check
  const [[voteSync]] = await pool.query(`
    SELECT COUNT(*) as mismatched FROM reviews r
    WHERE helpful_count != (SELECT COUNT(*) FROM review_votes WHERE review_id = r.id AND vote = 1)
    AND status = 'published'
  `);
  console.log("\n8. VOTE/HELPFUL_COUNT SYNC");
  console.log(`   Mismatched helpful_count vs actual votes: ${voteSync.mismatched} ${voteSync.mismatched > 0 ? "⚠️  NEEDS FIX" : "✅"}`);

  console.log("\n════════════════════════════════════════════════");
  await pool.end();
})();
