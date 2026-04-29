const mysql = require("mysql2/promise");

async function run() {
  const conn = await mysql.createConnection({
    host: "127.0.0.1",
    port: 8889,
    user: "root",
    password: "root",
    database: "BookReview",
  });

  const [cols] = await conn.query(
    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='BookReview' AND TABLE_NAME='books' AND COLUMN_NAME='google_books_id'"
  );

  if (cols.length) {
    console.log("Column already exists, skipping.");
  } else {
    await conn.query("ALTER TABLE books ADD COLUMN google_books_id VARCHAR(100) NULL AFTER preview_content");
    console.log("Added google_books_id column.");
  }

  await conn.end();
}

run().catch((e) => { console.error(e.message); process.exit(1); });
