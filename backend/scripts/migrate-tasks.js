const mysql = require('mysql2/promise');

async function main() {
  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    port: 8889,
    user: 'root',
    password: 'root',
    database: 'BookReview',
    multipleStatements: true,
  });

  const migrations = [
    // Task 1: Verified purchase flag on reviews
    `ALTER TABLE reviews ADD COLUMN is_verified_purchase TINYINT(1) NOT NULL DEFAULT 0`,

    // Task 4: Review reports table
    `CREATE TABLE IF NOT EXISTS review_reports (
      id INT AUTO_INCREMENT PRIMARY KEY,
      review_id INT NOT NULL,
      user_id INT NOT NULL,
      reason ENUM('spam','offensive','irrelevant','fake','other') NOT NULL DEFAULT 'other',
      detail VARCHAR(500),
      status ENUM('pending','reviewed','dismissed') NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_review_reports_review (review_id),
      INDEX idx_review_reports_status (status),
      CONSTRAINT fk_review_reports_review FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE,
      CONSTRAINT fk_review_reports_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE KEY uniq_report_user_review (review_id, user_id)
    )`,

    // Task 8: Cancel reason on orders
    `ALTER TABLE orders ADD COLUMN cancel_reason VARCHAR(255) DEFAULT NULL`,
  ];

  for (const sql of migrations) {
    try {
      await conn.query(sql);
      console.log('OK:', sql.substring(0, 70));
    } catch (e) {
      if (e.message.includes('Duplicate column')) {
        console.log('SKIP (exists):', sql.substring(0, 70));
      } else {
        console.error('ERR:', e.message.substring(0, 120));
      }
    }
  }

  const [cols] = await conn.query('SHOW COLUMNS FROM reviews');
  console.log('\nReview columns:', cols.map((c) => c.Field));

  const [oCols] = await conn.query('SHOW COLUMNS FROM orders');
  console.log('Order columns:', oCols.map((c) => c.Field));

  const [tables] = await conn.query('SHOW TABLES');
  console.log('Tables:', tables.map((t) => Object.values(t)[0]));

  await conn.end();
}
main().catch((e) => console.error(e));
