/**
 * backfill-missing-previews.js
 *
 * Backfill preview_content cho 108 sách CHỈ có google_books_id mà KHÔNG có
 * preview_content. 2 nguồn:
 *   1) Project Gutenberg (sách public domain)
 *   2) Google Books API – volumes endpoint trả về description, textSnippet, v.v.
 *      Dùng để tạo preview đủ dài nếu Gutenberg không có.
 *
 * Usage:
 *   node scripts/backfill-missing-previews.js              # cập nhật DB
 *   node scripts/backfill-missing-previews.js --dry-run    # chỉ xem, không ghi DB
 *   node scripts/backfill-missing-previews.js --gutenberg-only  # chỉ tìm Gutenberg
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const pool = require("../src/db");
const {
  DEFAULT_TARGET_CHARS,
  searchGutendex,
  fetchPreviewFromMatch,
  httpGet,
  sleep,
} = require("./gutenbergPreviewUtils");

const DRY_RUN = process.argv.includes("--dry-run");
const GUTENBERG_ONLY = process.argv.includes("--gutenberg-only");
const DELAY_MS = 1200;

/* ─────────────────── Google Books Fallback ─────────────────── */

/**
 * Lấy thông tin mở rộng từ Google Books API (không cần API key cho volume lookup)
 * và tạo preview từ description + categories + maturityRating + pageCount
 */
async function fetchGoogleBooksPreview(googleBooksId, bookTitle, bookDescription) {
  try {
    const url = `https://www.googleapis.com/books/v1/volumes/${googleBooksId}`;
    const raw = await httpGet(url, 200000);
    const data = JSON.parse(raw);

    const vol = data.volumeInfo || {};

    // Tổng hợp info
    const parts = [];

    // 1. Tiêu đề và tác giả
    parts.push(`📖 ${vol.title || bookTitle}`);
    if (vol.subtitle) parts.push(`${vol.subtitle}`);
    if (vol.authors?.length) parts.push(`\nBy ${vol.authors.join(", ")}`);
    if (vol.publisher) parts.push(`Published by ${vol.publisher}${vol.publishedDate ? ` (${vol.publishedDate})` : ""}`);
    if (vol.pageCount) parts.push(`${vol.pageCount} pages`);

    parts.push(""); // empty line

    // 2. Description từ Google Books (thường dài hơn description trong DB)
    const googleDesc = vol.description || "";
    if (googleDesc && googleDesc.length > 100) {
      // Xóa HTML tags nếu có
      const cleanDesc = googleDesc
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
      parts.push("── About This Book ──\n");
      parts.push(cleanDesc);
      parts.push("");
    }

    // 3. Categories
    if (vol.categories?.length) {
      parts.push(`Genre: ${vol.categories.join(", ")}`);
    }

    // 4. Ratings info
    if (vol.averageRating) {
      parts.push(`Average Rating: ${vol.averageRating}/5 (${vol.ratingsCount || 0} ratings)`);
    }

    // 5. Fallback: dùng description từ DB nếu Google Books description quá ngắn
    if ((!googleDesc || googleDesc.length < 100) && bookDescription && bookDescription.length > 50) {
      parts.push("── Synopsis ──\n");
      parts.push(bookDescription);
      parts.push("");
    }

    // 6. Thêm textSnippet nếu có (searchInfo)
    const snippet = data.searchInfo?.textSnippet;
    if (snippet && snippet.length > 50) {
      const cleanSnippet = snippet
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
      parts.push("── Excerpt ──\n");
      parts.push(cleanSnippet);
    }

    // 7. Thêm phần table of contents nếu có
    const toc = data.volumeInfo?.tableOfContents;
    if (Array.isArray(toc) && toc.length > 0) {
      parts.push("\n── Table of Contents ──\n");
      toc.forEach((item) => {
        parts.push(`• ${item.title}`);
      });
    }

    const preview = `[GoogleBooks]\n${parts.join("\n").trim()}`;

    return preview.length > 200 ? preview : null;
  } catch (err) {
    return null;
  }
}

/* ─────────── Generate Descriptive Preview as Fallback ─────────── */

function generateDescriptivePreview(book) {
  const parts = [];

  parts.push(`📖 ${book.title}`);
  if (book.author) parts.push(`By ${book.author}`);
  parts.push(`Category: ${book.category}`);
  parts.push("");

  if (book.description && book.description.length > 50) {
    parts.push("── About This Book ──\n");
    parts.push(book.description);
    parts.push("");
  }

  if (book.google_books_id) {
    parts.push(`\nRead more on Google Books: https://books.google.com/books?id=${book.google_books_id}`);
  }

  const preview = `[Description]\n${parts.join("\n").trim()}`;
  return preview.length > 200 ? preview : null;
}

/* ─────────────────── Main ─────────────────── */

async function run() {
  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("  🔧 BACKFILL PREVIEW CONTENT cho sách chỉ có Google Books ID");
  console.log("═══════════════════════════════════════════════════════════════");
  if (DRY_RUN) console.log("  [DRY RUN — không ghi DB]");
  if (GUTENBERG_ONLY) console.log("  [GUTENBERG ONLY — bỏ qua Google Books API fallback]");
  console.log("");

  // Lấy tất cả sách có google_books_id nhưng KHÔNG có preview_content
  const [rows] = await pool.query(`
    SELECT id, title, author, category, description, google_books_id
    FROM books
    WHERE (google_books_id IS NOT NULL AND google_books_id != '')
      AND (preview_content IS NULL OR preview_content = '')
    ORDER BY title
  `);

  console.log(`📚 Tìm thấy ${rows.length} sách cần xử lý\n`);

  const stats = {
    gutenberg: 0,
    googleBooks: 0,
    description: 0,
    skipped: 0,
    errors: 0,
  };
  const log = [];

  for (let i = 0; i < rows.length; i++) {
    const book = rows[i];
    const progress = `[${String(i + 1).padStart(3, "0")}/${rows.length}]`;
    process.stdout.write(`${progress} ${book.title} ... `);

    try {
      // ── Bước 1: Thử Gutenberg ──
      let preview = null;
      let source = null;

      const match = await searchGutendex(book.title, book.author);
      if (match) {
        process.stdout.write(`Gutenberg #${match.gutenbergId} (score ${match.score}) ... `);
        const result = await fetchPreviewFromMatch(match, DEFAULT_TARGET_CHARS);
        if (result.preview) {
          preview = result.preview;
          source = `gutenberg-${result.source}`;
        }
      }

      // ── Bước 2: Thử Google Books API ──
      if (!preview && !GUTENBERG_ONLY && book.google_books_id) {
        process.stdout.write("Google Books API ... ");
        preview = await fetchGoogleBooksPreview(book.google_books_id, book.title, book.description);
        if (preview) source = "google-api";
      }

      // ── Bước 3: Fallback — tạo từ description ──
      if (!preview && !GUTENBERG_ONLY) {
        preview = generateDescriptivePreview(book);
        if (preview) source = "description";
      }

      // ── Ghi kết quả ──
      if (preview) {
        if (!DRY_RUN) {
          await pool.query("UPDATE books SET preview_content = ? WHERE id = ?", [preview, book.id]);
        }
        const chars = preview.length;
        const pages = (chars / 2000).toFixed(1);
        console.log(`✅ ${source} | ${chars} chars (~${pages} pages)`);

        if (source.startsWith("gutenberg")) stats.gutenberg++;
        else if (source === "google-api") stats.googleBooks++;
        else stats.description++;

        log.push({ id: book.id, title: book.title, status: "ok", source, chars });
      } else {
        console.log("⏭ không tìm được preview nào");
        stats.skipped++;
        log.push({ id: book.id, title: book.title, status: "skipped" });
      }
    } catch (err) {
      console.log(`❌ ${err.message}`);
      stats.errors++;
      log.push({ id: book.id, title: book.title, status: "error", error: err.message });
    }

    if (i < rows.length - 1) await sleep(DELAY_MS);
  }

  // ── Tổng kết ──
  console.log("\n═══════════════════════════════════════════════════════");
  console.log("  📊 TỔNG KẾT");
  console.log("═══════════════════════════════════════════════════════");
  console.log(`  ✅ Gutenberg  : ${stats.gutenberg}`);
  console.log(`  ✅ Google API : ${stats.googleBooks}`);
  console.log(`  ✅ Description: ${stats.description}`);
  console.log(`  ⏭  Skipped    : ${stats.skipped}`);
  console.log(`  ❌ Errors     : ${stats.errors}`);
  console.log(`  ─────────────────`);
  console.log(`  Total updated : ${stats.gutenberg + stats.googleBooks + stats.description}/${rows.length}`);
  console.log("═══════════════════════════════════════════════════════\n");

  // ── Ghi log file ──
  const logPath = path.join(__dirname, "backfill-missing-log.json");
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
  console.log(`📁 Log file: ${logPath}\n`);

  await pool.end();
  process.exit(0);
}

run().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
