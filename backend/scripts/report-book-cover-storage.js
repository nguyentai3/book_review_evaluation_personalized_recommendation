require("dotenv").config();

const pool = require("../src/db");

const COVER_REPORT_QUERY = `
  SELECT
    COUNT(*) AS total,
    SUM(CASE WHEN cover_image LIKE 'https://res.cloudinary.com/%' THEN 1 ELSE 0 END) AS cloudinary_count,
    SUM(CASE WHEN cover_image LIKE 'https://covers.openlibrary.org/%' THEN 1 ELSE 0 END) AS openlibrary_count,
    SUM(CASE WHEN cover_image LIKE '/uploads/%' OR cover_image LIKE 'uploads/%' THEN 1 ELSE 0 END) AS local_upload_count,
    SUM(
      CASE
        WHEN cover_image IS NOT NULL
          AND cover_image <> ''
          AND cover_image NOT LIKE 'https://res.cloudinary.com/%'
          AND cover_image NOT LIKE 'https://covers.openlibrary.org/%'
          AND cover_image NOT LIKE '/uploads/%'
          AND cover_image NOT LIKE 'uploads/%'
        THEN 1 ELSE 0
      END
    ) AS other_count
  FROM books
`;

async function main() {
  const [rows] = await pool.query(COVER_REPORT_QUERY);
  const [sampleRows] = await pool.query(`
    SELECT id, LEFT(cover_image, 140) AS cover_image
    FROM books
    ORDER BY id DESC
    LIMIT 5
  `);

  console.log("Book cover storage summary");
  console.log(JSON.stringify(rows[0], null, 2));
  console.log("");
  console.log("Latest 5 sample rows");
  console.log(JSON.stringify(sampleRows, null, 2));

  await pool.end();
}

main().catch(async (error) => {
  console.error(`Report failed: ${error.message}`);
  try {
    await pool.end();
  } catch {
    // ignore shutdown error
  }
  process.exit(1);
});
