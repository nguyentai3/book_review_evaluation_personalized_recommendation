require("dotenv").config();
const db = require("../src/db");
const {
  DEFAULT_TARGET_CHARS,
  searchGutendex,
  fetchPreviewFromMatch,
  sleep,
} = require("./gutenbergPreviewUtils");

const UNDO = process.argv.includes("--undo");
const TARGET_IDS = [468, 470, 471, 472, 473, 474, 475, 476, 478, 479];

async function main() {
  if (UNDO) {
    const [result] = await db.query(
      `UPDATE books
       SET preview_content = NULL
       WHERE id IN (${TARGET_IDS.join(",")})
         AND preview_content LIKE '[Gutenberg]%'`
    );
    console.log(`Cleared ${result.affectedRows} books.`);
    process.exit(0);
  }

  const [rows] = await db.query(
    `SELECT id, title, author
     FROM books
     WHERE id IN (${TARGET_IDS.join(",")})
     ORDER BY id`
  );

  console.log("\nRefreshing preview_content for the target Gutenberg books...\n");

  for (const book of rows) {
    process.stdout.write(`[${book.id}] "${book.title}"... `);

    try {
      const match = await searchGutendex(book.title, book.author);
      if (!match) {
        console.log("not found");
        continue;
      }

      const { preview, source } = await fetchPreviewFromMatch(match, DEFAULT_TARGET_CHARS);
      if (!preview) {
        console.log("extract failed");
        continue;
      }

      await db.query("UPDATE books SET preview_content = ? WHERE id = ?", [preview, book.id]);
      console.log(`✓ ${source} ${preview.length} chars (~${(preview.length / 2000).toFixed(1)} pages)`);
    } catch (error) {
      console.log(`✗ ${error.message}`);
    }

    await sleep(500);
  }

  console.log("\nDone!");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
