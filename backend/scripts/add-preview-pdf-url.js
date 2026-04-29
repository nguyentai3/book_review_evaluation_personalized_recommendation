require("dotenv").config();
const pool = require("../src/db");

async function run() {
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA='BookReview' AND TABLE_NAME='books' AND COLUMN_NAME='preview_pdf_url'"
    );
    if (rows.length > 0) {
      console.log("Column preview_pdf_url already exists. Nothing to do.");
    } else {
      await conn.query(
        "ALTER TABLE books ADD COLUMN preview_pdf_url VARCHAR(500) NULL AFTER preview_content"
      );
      console.log("Added preview_pdf_url column.");
    }
  } finally {
    conn.release();
    await pool.end();
  }
}

run().catch((e) => { console.error(e.message); process.exit(1); });
