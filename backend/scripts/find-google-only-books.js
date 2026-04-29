/**
 * find-google-only-books.js
 * Tìm các sách CHỈ có Google Books ID, KHÔNG có preview_content (sample book)
 * Mục đích: tránh lỗi khi demo vì Google Books ID đôi khi không load được
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mysql = require('mysql2/promise');

async function main() {
  const pool = await mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'BookReview',
  });

  // ── TỔNG QUAN ──────────────────────────────────────────────────────────
  const [[stats]] = await pool.query(`
    SELECT 
      COUNT(*) AS total_books,
      SUM(google_books_id IS NOT NULL AND google_books_id != '') AS has_google_books_id,
      SUM(preview_content IS NOT NULL AND preview_content != '') AS has_preview_content,
      SUM(
        (google_books_id IS NOT NULL AND google_books_id != '')
        AND (preview_content IS NULL OR preview_content = '')
      ) AS google_only_no_preview,
      SUM(
        (google_books_id IS NOT NULL AND google_books_id != '')
        AND (preview_content IS NOT NULL AND preview_content != '')
      ) AS both_google_and_preview,
      SUM(
        (google_books_id IS NULL OR google_books_id = '')
        AND (preview_content IS NULL OR preview_content = '')
      ) AS neither,
      SUM(
        (google_books_id IS NULL OR google_books_id = '')
        AND (preview_content IS NOT NULL AND preview_content != '')
      ) AS preview_only_no_google
    FROM books
  `);

  console.log('\n========================================');
  console.log('  📊 THỐNG KÊ TỔNG QUAN (227 sách)');
  console.log('========================================');
  console.log(`  Tổng số sách             : ${stats.total_books}`);
  console.log(`  ✅ Có Google Books ID     : ${stats.has_google_books_id}`);
  console.log(`  ✅ Có Preview/Sample      : ${stats.has_preview_content}`);
  console.log(`  ⚠️  CHỈ Google (KHÔNG sample): ${stats.google_only_no_preview}  ← CẦN CHÚ Ý KHI DEMO`);
  console.log(`  🟢 Có cả hai (Google + Sample): ${stats.both_google_and_preview}`);
  console.log(`  📄 Chỉ Sample (không Google): ${stats.preview_only_no_google}`);
  console.log(`  ❌ Không có gì cả        : ${stats.neither}`);
  console.log('========================================\n');

  // ── DANH SÁCH: CHỈ CÓ GOOGLE BOOKS ID, KHÔNG CÓ SAMPLE ────────────────
  const [googleOnlyBooks] = await pool.query(`
    SELECT 
      id,
      title,
      author,
      category,
      google_books_id,
      CHAR_LENGTH(preview_content) AS preview_len
    FROM books
    WHERE 
      (google_books_id IS NOT NULL AND google_books_id != '')
      AND (preview_content IS NULL OR preview_content = '')
    ORDER BY title
  `);

  console.log(`⚠️  SÁCH CHỈ CÓ GOOGLE BOOKS ID (không có sample/preview):`);
  console.log(`   → Đây là ${googleOnlyBooks.length} sách dễ bị lỗi khi demo!\n`);
  
  if (googleOnlyBooks.length === 0) {
    console.log('   (Không có sách nào thuộc trường hợp này)');
  } else {
    googleOnlyBooks.forEach((b, i) => {
      console.log(`  [${String(i+1).padStart(3,'0')}] ID:${b.id} | ${b.title}`);
      console.log(`       Author: ${b.author || '(unknown)'} | Category: ${b.category}`);
      console.log(`       Google ID: ${b.google_books_id}`);
      console.log(`       Link preview: https://books.google.com/books?id=${b.google_books_id}&printsec=frontcover`);
      console.log('');
    });
  }

  // ── DANH SÁCH: CÓ CẢ HAI (AN TOÀN KHI DEMO) ──────────────────────────
  const [safeBooks] = await pool.query(`
    SELECT id, title, author, category, google_books_id,
           CHAR_LENGTH(preview_content) AS preview_len
    FROM books
    WHERE 
      (google_books_id IS NOT NULL AND google_books_id != '')
      AND (preview_content IS NOT NULL AND preview_content != '')
    ORDER BY title
    LIMIT 10
  `);

  console.log(`\n🟢 VÍ DỤ SÁCH AN TOÀN (có cả Google + Sample) - hiển thị 10 đầu:`);
  safeBooks.forEach((b, i) => {
    console.log(`  [${i+1}] ID:${b.id} | ${b.title} (preview: ${b.preview_len} chars)`);
  });

  // ── XUẤT FILE CSV ĐỂ DỄ XEM ───────────────────────────────────────────
  const fs = require('fs');
  const csvLines = [
    'id,title,author,category,google_books_id,google_preview_url,risk_level'
  ];

  const [allBooks] = await pool.query(`
    SELECT 
      id, title, author, category, google_books_id,
      (preview_content IS NOT NULL AND preview_content != '') AS has_preview
    FROM books
    ORDER BY 
      CASE 
        WHEN (google_books_id IS NOT NULL AND google_books_id != '') 
             AND (preview_content IS NULL OR preview_content = '') THEN 1
        WHEN (google_books_id IS NULL OR google_books_id = '') 
             AND (preview_content IS NULL OR preview_content = '') THEN 2
        WHEN (google_books_id IS NOT NULL AND google_books_id != '') 
             AND (preview_content IS NOT NULL AND preview_content != '') THEN 3
        ELSE 4
      END,
      title
  `);

  allBooks.forEach(b => {
    const hasGoogle = b.google_books_id && b.google_books_id !== '';
    const hasSample = b.has_preview == 1;
    let risk = '';
    if (hasGoogle && !hasSample) risk = '⚠️ Chỉ Google - DỄ LỖI';
    else if (!hasGoogle && !hasSample) risk = '❌ Không có gì';
    else if (hasGoogle && hasSample) risk = '✅ An toàn';
    else if (!hasGoogle && hasSample) risk = '📄 Chỉ Sample';
    
    const googleUrl = hasGoogle 
      ? `https://books.google.com/books?id=${b.google_books_id}&printsec=frontcover`
      : '';
    const title = `"${(b.title||'').replace(/"/g,'""')}"`;
    const author = `"${(b.author||'').replace(/"/g,'""')}"`;
    csvLines.push(`${b.id},${title},${author},${b.category},${b.google_books_id||''},${googleUrl},"${risk}"`);
  });

  const csvPath = require('path').join(__dirname, 'books-preview-status.csv');
  fs.writeFileSync(csvPath, '\uFEFF' + csvLines.join('\n'), 'utf8'); // BOM for Excel
  console.log(`\n📁 File CSV đã xuất: ${csvPath}`);
  console.log('   (Mở bằng Excel hoặc Google Sheets để xem toàn bộ danh sách)\n');

  await pool.end();
}

main().catch(err => {
  console.error('Lỗi:', err.message);
  process.exit(1);
});
