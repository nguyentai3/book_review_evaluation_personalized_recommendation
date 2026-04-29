/**
 * Auto-fetch Gutenberg preview content for books without preview_content.
 *
 * Usage:
 *   node scripts/auto-fetch-gutenberg.js
 *   node scripts/auto-fetch-gutenberg.js --dry-run
 *   node scripts/auto-fetch-gutenberg.js --refetch
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const pool = require("../src/db");
const {
  DEFAULT_TARGET_CHARS,
  searchGutendex,
  fetchPreviewFromMatch,
  sleep,
} = require("./gutenbergPreviewUtils");

const DELAY_MS = 1200;
const DRY_RUN = process.argv.includes("--dry-run");
const REFETCH = process.argv.includes("--refetch");
const LIMIT = DRY_RUN ? 5 : Infinity;

async function run() {
  console.log(`\n🔍 Auto-fetch Gutenberg preview content`);
  console.log(`   Target sample size: ${DEFAULT_TARGET_CHARS} chars`);
  if (DRY_RUN) console.log("   [DRY RUN — first 5 books, no DB writes]\n");

  const [rows] = await pool.query(
    REFETCH
      ? `SELECT id, title, author FROM books ORDER BY title`
      : `SELECT id, title, author
         FROM books
         WHERE preview_content IS NULL OR preview_content = ''
         ORDER BY title`
  );

  const books = rows.slice(0, LIMIT === Infinity ? rows.length : LIMIT);
  console.log(`📚 ${rows.length} books to process${DRY_RUN ? ` (trying ${books.length})` : ""}\n`);

  let updated = 0;
  let skipped = 0;
  let errors = 0;

  for (let index = 0; index < books.length; index += 1) {
    const book = books[index];
    const progress = `[${String(index + 1).padStart(3, "0")}/${books.length}]`;
    process.stdout.write(`${progress} ${book.title} ... `);

    try {
      const match = await searchGutendex(book.title, book.author);
      if (!match) {
        console.log("⏭ no confident Gutenberg match");
        skipped += 1;
      } else {
        process.stdout.write(`#${match.gutenbergId} score ${match.score} ... `);
        const { preview, source } = await fetchPreviewFromMatch(match, DEFAULT_TARGET_CHARS);

        if (!preview) {
          console.log("⚠ unable to extract preview");
          skipped += 1;
        } else {
          if (!DRY_RUN) {
            await pool.query("UPDATE books SET preview_content = ? WHERE id = ?", [preview, book.id]);
          }
          const pages = (preview.length / 2000).toFixed(1);
          console.log(`✓ ${source || "preview"} ${preview.length} chars (~${pages} pages)`);
          updated += 1;
        }
      }
    } catch (error) {
      console.log(`✗ ${error.message}`);
      errors += 1;
    }

    if (index < books.length - 1) await sleep(DELAY_MS);
  }

  console.log("\n─────────────────────────────────────────");
  console.log(`✅ Updated: ${updated}`);
  console.log(`⏭  Skipped: ${skipped}`);
  if (errors > 0) console.log(`✗  Errors:  ${errors}`);
  console.log("─────────────────────────────────────────\n");

  await pool.end();
}

run().catch((error) => {
  console.error("Fatal:", error);
  process.exit(1);
});
