require("dotenv").config();
const pool = require("../src/db");

// Google Books IDs confirmed embeddable (public domain scans)
const patches = [
  { title: "The Iron Heel",        googleBooksId: "q79EAAAAYAAJ" },
  { title: "The Canterville Ghost", googleBooksId: "j7Jtqasq2JIC" },
  { title: "Martin Eden",          googleBooksId: "UbYxAQAAMAAJ" },
  { title: "Anne of the Island",   googleBooksId: "NXnhAAAAMAAJ" },
  { title: "Pollyanna",            googleBooksId: "kWTZCQAAQBAJ" },
];

async function run() {
  const conn = await pool.getConnection();
  let updated = 0;
  try {
    for (const { title, googleBooksId } of patches) {
      const [result] = await conn.query(
        "UPDATE books SET google_books_id = ? WHERE title = ? LIMIT 1",
        [googleBooksId, title]
      );
      if (result.affectedRows > 0) {
        console.log(`✓ ${title} → ${googleBooksId}`);
        updated++;
      } else {
        console.log(`  (not found): ${title}`);
      }
    }
    console.log(`\nDone. Updated ${updated} books.`);
  } finally {
    conn.release();
    await pool.end();
  }
}

run().catch((e) => { console.error(e.message); process.exit(1); });
