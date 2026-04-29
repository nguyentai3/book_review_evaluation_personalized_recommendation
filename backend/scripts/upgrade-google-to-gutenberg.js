/**
 * Upgrade [GoogleBooks] / [Description] preview_content to Gutenberg text where available.
 * Only overwrites if a confident Gutenberg match is found — leaves [GoogleBooks] content intact otherwise.
 *
 * Usage:
 *   node scripts/upgrade-google-to-gutenberg.js
 *   node scripts/upgrade-google-to-gutenberg.js --dry-run
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const pool = require("../src/db");
const {
  DEFAULT_TARGET_CHARS,
  searchGutendex,
  fetchPreviewFromMatch,
  sleep,
} = require("./gutenbergPreviewUtils");

const DELAY_MS = 1500;
const DRY_RUN = process.argv.includes("--dry-run");

async function run() {
  console.log(`\n🔄 Upgrade [GoogleBooks]/[Description] → Gutenberg text`);
  if (DRY_RUN) console.log("   [DRY RUN — no DB writes]\n");

  const [rows] = await pool.query(`
    SELECT id, title, author, LENGTH(preview_content) AS current_len
    FROM books
    WHERE preview_content LIKE '[GoogleBooks]%'
       OR preview_content LIKE '[Description]%'
    ORDER BY title
  `);

  console.log(`📚 ${rows.length} books to attempt upgrade\n`);

  let upgraded = 0;
  let notFound = 0;
  let errors = 0;

  for (let i = 0; i < rows.length; i++) {
    const book = rows[i];
    const progress = `[${String(i + 1).padStart(3, "0")}/${rows.length}]`;
    process.stdout.write(`${progress} ${book.title?.substring(0, 45)} ... `);

    try {
      const match = await searchGutendex(book.title, book.author);
      if (!match) {
        console.log(`⏭  no Gutenberg match (keep ${book.current_len}c Google data)`);
        notFound++;
      } else {
        process.stdout.write(`#${match.gutenbergId} score ${match.score} ... `);
        const { preview, source } = await fetchPreviewFromMatch(match, DEFAULT_TARGET_CHARS);

        if (!preview) {
          console.log(`⚠  fetch failed (keep ${book.current_len}c Google data)`);
          notFound++;
        } else {
          if (!DRY_RUN) {
            await pool.query(
              "UPDATE books SET preview_content = ? WHERE id = ?",
              [preview, book.id]
            );
          }
          const pages = (preview.length / 2000).toFixed(1);
          console.log(`✅ ${preview.length}c (~${pages} pages) [was ${book.current_len}c]`);
          upgraded++;
        }
      }
    } catch (err) {
      console.log(`✗ ${err.message}`);
      errors++;
    }

    if (i < rows.length - 1) await sleep(DELAY_MS);
  }

  console.log("\n─────────────────────────────────────────");
  console.log(`✅ Upgraded to Gutenberg : ${upgraded}`);
  console.log(`⏭  Kept Google Books data: ${notFound}`);
  console.log(`✗  Errors               : ${errors}`);

  // Summary after upgrade
  const [[after]] = await pool.query(`
    SELECT
      SUM(preview_content LIKE '[Gutenberg]%')    AS gutenberg,
      SUM(preview_content LIKE '[GoogleBooks]%')  AS google_books,
      SUM(preview_content LIKE '[Description]%')  AS description_stub,
      AVG(CASE WHEN preview_content LIKE '[GoogleBooks]%' THEN LENGTH(preview_content) END) AS avg_google_len,
      AVG(CASE WHEN preview_content LIKE '[Gutenberg]%'   THEN LENGTH(preview_content) END) AS avg_gutenberg_len,
      COUNT(*) AS total
    FROM books
  `);
  console.log("\n=== Trạng thái sau upgrade ===");
  console.log(`[Gutenberg]   : ${after.gutenberg}  (avg ${Math.round(after.avg_gutenberg_len || 0)} chars)`);
  console.log(`[GoogleBooks] : ${after.google_books}  (avg ${Math.round(after.avg_google_len || 0)} chars)`);
  console.log(`[Description] : ${after.description_stub}`);
  console.log(`Total         : ${after.total}`);

  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
