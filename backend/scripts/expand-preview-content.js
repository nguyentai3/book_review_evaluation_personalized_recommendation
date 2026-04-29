/**
 * Backfill / refresh preview_content for books using Project Gutenberg.
 *
 * Usage:
 *   node expand-preview-content.js              # update DB
 *   node expand-preview-content.js --dry-run    # preview without writing
 *
 * Target: 19,000–20,000 words per book.
 * Writes a backfill-log.json after each run.
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const pool = require("../src/db");
const {
  BACKFILL_TARGET_CHARS,
  BACKFILL_WORDS_MIN,
  BACKFILL_WORDS_MAX,
  searchGutendex,
  fetchPreviewFromMatch,
  validateMatch,
  countWords,
  trimToWordLimit,
  sleep,
} = require("./gutenbergPreviewUtils");

const isDryRun = process.argv.includes("--dry-run");

const books = [
  { id: 468, title: "Lilith", author: "George MacDonald" },
  { id: 470, title: "Anthem", author: "Ayn Rand" },
  { id: 471, title: "Tarzan of the Apes", author: "Edgar Rice Burroughs" },
  { id: 472, title: "The Canterville Ghost", author: "Oscar Wilde" },
  { id: 473, title: "The Road to Oz", author: "L. Frank Baum" },
  { id: 474, title: "The food of the gods and how it came to earth", author: "H. G. Wells" },
  { id: 475, title: "Martin Eden", author: "Jack London" },
  { id: 478, title: "The blue castle", author: "L. M. Montgomery" },
  { id: 479, title: "Phantastes", author: "George MacDonald" },
];

async function run() {
  const log = [];

  /* ── Ensure column can hold 19–20k words (~120–140 KB) ── */
  if (!isDryRun) {
    await pool.query("ALTER TABLE books MODIFY COLUMN preview_content MEDIUMTEXT NULL");
    console.log("✓ preview_content column verified as MEDIUMTEXT");
  }

  console.log(isDryRun ? "\n=== DRY RUN (no DB writes) ===" : "\n=== Backfill preview content ===");
  console.log(`Target: ${BACKFILL_WORDS_MIN}–${BACKFILL_WORDS_MAX} words per book\n`);

  for (const book of books) {
    const label = `[${book.id}] ${book.title}`;
    process.stdout.write(`${label}  `);

    try {
      /* ── 1. Search Gutendex ── */
      const match = await searchGutendex(book.title, book.author);
      if (!match) {
        console.log("✗ not found on Gutendex");
        log.push({ id: book.id, title: book.title, status: "not_found" });
        continue;
      }

      /* ── 2. Validate mapping ── */
      const validation = validateMatch(match, book.title, book.author);
      if (!validation.valid) {
        console.log(`⚠ SKIPPED — ${validation.reason}`);
        log.push({
          id: book.id,
          title: book.title,
          status: "skipped",
          reason: validation.reason,
          gbTitle: match.gbTitle,
          gbAuthors: match.gbAuthors,
          score: match.score,
        });
        continue;
      }

      /* ── 3. Fetch content (large limits for 19–20k words) ── */
      const { preview, source } = await fetchPreviewFromMatch(
        match,
        BACKFILL_TARGET_CHARS,
        { htmlMaxBytes: 2_000_000, textMaxBytes: 1_500_000 }
      );

      if (!preview) {
        console.log("✗ extract failed");
        log.push({ id: book.id, title: book.title, status: "extract_failed", gbTitle: match.gbTitle });
        continue;
      }

      /* ── 4. Trim to word limit ── */
      const trimmed = trimToWordLimit(preview, BACKFILL_WORDS_MAX);
      const wordCount = countWords(trimmed);

      const wordStatus =
        wordCount < BACKFILL_WORDS_MIN
          ? `⚠ only ${wordCount} words (min ${BACKFILL_WORDS_MIN})`
          : `${wordCount} words`;

      /* ── 5. Write or dry-run ── */
      if (isDryRun) {
        console.log(`[DRY RUN] ${wordStatus} | source=${source} | gb="${match.gbTitle}" (score ${match.score})`);
        log.push({
          id: book.id,
          title: book.title,
          status: "dry_run",
          wordCount,
          source,
          gbTitle: match.gbTitle,
          score: match.score,
        });
      } else {
        await pool.query("UPDATE books SET preview_content = ? WHERE id = ?", [trimmed, book.id]);
        console.log(`✓ ${wordStatus} | source=${source} | gb="${match.gbTitle}"`);
        log.push({
          id: book.id,
          title: book.title,
          status: "updated",
          wordCount,
          source,
          gbTitle: match.gbTitle,
          score: match.score,
        });
      }
    } catch (error) {
      console.log(`✗ ${error.message}`);
      log.push({ id: book.id, title: book.title, status: "error", error: error.message });
    }

    await sleep(600);
  }

  /* ── Write log ── */
  const logPath = path.join(__dirname, "backfill-log.json");
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
  console.log(`\nLog → ${logPath}`);

  /* ── Summary ── */
  const updated = log.filter((e) => e.status === "updated").length;
  const skipped = log.filter((e) => e.status === "skipped").length;
  const failed = log.filter((e) => ["not_found", "extract_failed", "error"].includes(e.status)).length;
  const dryRun = log.filter((e) => e.status === "dry_run").length;
  console.log(`\nDone: ${updated} updated, ${dryRun} dry-run, ${skipped} skipped, ${failed} failed\n`);

  await pool.end();
  process.exit(0);
}

run();
