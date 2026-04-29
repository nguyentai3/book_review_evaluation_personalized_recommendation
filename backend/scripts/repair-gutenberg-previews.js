require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const pool = require("../src/db");
const {
  DEFAULT_TARGET_CHARS,
  searchGutendex,
  fetchPreviewFromMatch,
  cleanPreviewContent,
  sleep,
} = require("./gutenbergPreviewUtils");

const DELAY_MS = 900;
const DRY_RUN = process.argv.includes("--dry-run");
const LIMIT_ARG = process.argv.find((arg) => arg.startsWith("--limit="));
const LIMIT = LIMIT_ARG ? Number(LIMIT_ARG.split("=")[1]) : Infinity;

function needsRefresh(preview) {
  const value = String(preview || "");
  return (
    value.includes("The Project Gutenberg eBook of") ||
    value.includes("Note: Project Gutenberg") ||
    value.includes("Distributed Proofreading Team") ||
    value.includes("Books by ") ||
    value.includes("This audio reading") ||
    value.includes("LIST OF ILLUSTRATIONS") ||
    value.includes("Produced by") ||
    value.includes("[Illustration]")
  );
}

async function run() {
  const [rows] = await pool.query(
    `SELECT id, title, author, preview_content
     FROM books
     WHERE preview_content LIKE '[Gutenberg]%'
     ORDER BY id`
  );

  const books = rows
    .filter((row) => row.preview_content && needsRefresh(row.preview_content))
    .slice(0, Number.isFinite(LIMIT) ? LIMIT : rows.length);

  console.log(`\n🧹 Repair Gutenberg previews`);
  console.log(`   Total Gutenberg previews: ${rows.length}`);
  console.log(`   Suspicious previews: ${books.length}`);
  if (DRY_RUN) console.log("   [DRY RUN — no DB writes]\n");

  let repaired = 0;
  let cleanedOnly = 0;
  let skipped = 0;
  let errors = 0;

  for (let index = 0; index < books.length; index += 1) {
    const book = books[index];
    const progress = `[${String(index + 1).padStart(3, "0")}/${books.length}]`;
    process.stdout.write(`${progress} ${book.title} ... `);

    try {
      const match = await searchGutendex(book.title, book.author);
      let preview = null;
      let source = null;

      if (match) {
        const fetched = await fetchPreviewFromMatch(match, DEFAULT_TARGET_CHARS);
        preview = fetched.preview;
        source = fetched.source;
      }

      if (!preview) {
        preview = cleanPreviewContent(book.preview_content, DEFAULT_TARGET_CHARS);
        source = "clean";
      }

      if (!preview) {
        console.log("⏭ unable to repair");
        skipped += 1;
      } else if (preview === book.preview_content) {
        console.log("⏭ already acceptable");
        skipped += 1;
      } else {
        if (!DRY_RUN) {
          await pool.query("UPDATE books SET preview_content = ? WHERE id = ?", [preview, book.id]);
        }
        if (source === "clean") cleanedOnly += 1;
        else repaired += 1;
        console.log(`✓ ${source} ${preview.length} chars`);
      }
    } catch (error) {
      console.log(`✗ ${error.message}`);
      errors += 1;
    }

    if (index < books.length - 1) await sleep(DELAY_MS);
  }

  console.log("\n─────────────────────────────────────────");
  console.log(`✅ Re-fetched: ${repaired}`);
  console.log(`🧽 Cleaned:    ${cleanedOnly}`);
  console.log(`⏭  Skipped:    ${skipped}`);
  if (errors > 0) console.log(`✗ Errors:     ${errors}`);
  console.log("─────────────────────────────────────────\n");

  await pool.end();
}

run().catch((error) => {
  console.error("Fatal:", error);
  process.exit(1);
});
