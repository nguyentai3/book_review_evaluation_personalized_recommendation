/**
 * Auto-fetches Google Books IDs for all books that don't have one.
 * Prefers embeddable editions (public-domain scans).
 * Run: node scripts/auto-google-books-ids.js
 */
require("dotenv").config();
const https = require("https");
const pool = require("../src/db");

const DELAY_MS = 300; // polite delay between API calls

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve(null);
          }
        });
      })
      .on("error", reject);
  });
}

async function findGoogleBooksId(title, author) {
  // Build query — prefer author+title match, then title-only
  const queries = [
    author
      ? `intitle:${encodeURIComponent(title)}+inauthor:${encodeURIComponent(author)}`
      : null,
    `intitle:${encodeURIComponent(title)}`,
  ].filter(Boolean);

  for (const q of queries) {
    const url = `https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=5&langRestrict=`;
    const data = await fetchJson(url);
    if (!data || !data.items || data.items.length === 0) continue;

    // Prefer embeddable item
    const embeddable = data.items.find(
      (v) => v.accessInfo && v.accessInfo.embeddable === true
    );
    if (embeddable) return { id: embeddable.id, embeddable: true };

    // Fallback: any item (will show "No preview" but at least the button can show)
    return { id: data.items[0].id, embeddable: false };
  }
  return null;
}

async function run() {
  const conn = await pool.getConnection();
  const [books] = await conn.query(
    "SELECT id, title, author FROM books WHERE google_books_id IS NULL ORDER BY id"
  );
  console.log(`Found ${books.length} books to process...\n`);

  let updated = 0;
  let skipped = 0;
  let notFound = 0;

  for (const book of books) {
    await sleep(DELAY_MS);

    try {
      const result = await findGoogleBooksId(book.title, book.author);

      if (!result) {
        console.log(`  ✗ NOT FOUND: ${book.title}`);
        notFound++;
        continue;
      }

      await conn.query(
        "UPDATE books SET google_books_id = ? WHERE id = ?",
        [result.id, book.id]
      );

      const badge = result.embeddable ? "✓ embed" : "○ basic";
      console.log(`  ${badge}  [${book.id}] ${book.title} → ${result.id}`);
      updated++;
    } catch (err) {
      console.log(`  ! ERROR: ${book.title} — ${err.message}`);
      skipped++;
    }
  }

  conn.release();
  await pool.end();

  console.log(`\n═══════════════════════════════`);
  console.log(`Updated:   ${updated}`);
  console.log(`Not found: ${notFound}`);
  console.log(`Errors:    ${skipped}`);
  console.log(`═══════════════════════════════`);
}

run().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
