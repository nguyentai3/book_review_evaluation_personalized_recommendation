require("dotenv").config();

const pool = require("../src/db");
const { isCloudinaryConfigured } = require("../src/config/cloudinary");
const {
  isManagedCloudinaryUrl,
  uploadRemoteBookCoverToCloudinary,
} = require("../src/uploads/upload.service");

const OPEN_LIBRARY_PREFIX = "https://covers.openlibrary.org/";
const DEFAULT_DELAY_MS = 150;

const parsePositiveInt = (value, fallback = null) => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
};

const parseBookIds = (value) =>
  String(value || "")
    .split(",")
    .map((item) => Number.parseInt(item.trim(), 10))
    .filter((item) => Number.isFinite(item) && item > 0);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const buildMigrationQuery = ({ bookIds, limit }) => {
  const clauses = ["cover_image LIKE ?"];
  const values = [`${OPEN_LIBRARY_PREFIX}%`];

  if (bookIds.length) {
    clauses.push(`id IN (${bookIds.map(() => "?").join(", ")})`);
    values.push(...bookIds);
  }

  let sql = `
    SELECT id, title, cover_image
    FROM books
    WHERE ${clauses.join(" AND ")}
    ORDER BY id ASC
  `;

  if (limit) {
    sql += " LIMIT ?";
    values.push(limit);
  }

  return { sql, values };
};

async function main() {
  const dryRun = process.env.DRY_RUN === "1";
  const overwrite = process.env.FORCE === "1";
  const limit = parsePositiveInt(process.env.LIMIT);
  const delayMs = parsePositiveInt(process.env.DELAY_MS, DEFAULT_DELAY_MS);
  const bookIds = parseBookIds(process.env.BOOK_IDS);

  if (!isCloudinaryConfigured()) {
    throw new Error("Cloudinary is not configured. Check backend/.env first.");
  }

  const { sql, values } = buildMigrationQuery({ bookIds, limit });
  const [rows] = await pool.query(sql, values);

  console.log(`Found ${rows.length} Open Library cover(s) to process.`);

  if (!rows.length) {
    await pool.end();
    return;
  }

  if (dryRun) {
    rows.forEach((row) => {
      console.log(`[DRY RUN] Book #${row.id}: ${row.title}`);
    });
    await pool.end();
    return;
  }

  let migratedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  const failedBookIds = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const legacyUrl = String(row.cover_image || "").trim();

    if (!legacyUrl.startsWith(OPEN_LIBRARY_PREFIX)) {
      skippedCount += 1;
      console.log(`[${index + 1}/${rows.length}] Skip #${row.id}: not an Open Library URL.`);
      continue;
    }

    if (isManagedCloudinaryUrl(legacyUrl)) {
      skippedCount += 1;
      console.log(`[${index + 1}/${rows.length}] Skip #${row.id}: already managed on Cloudinary.`);
      continue;
    }

    try {
      const uploadResult = await uploadRemoteBookCoverToCloudinary(legacyUrl, {
        publicId: `legacy/book-${row.id}`,
        overwrite,
        tags: ["bookstore", "book-cover-migration"],
      });

      const secureUrl = String(uploadResult?.secure_url || "").trim();
      if (!secureUrl) {
        throw new Error("Cloudinary did not return secure_url.");
      }

      await pool.query("UPDATE books SET cover_image = ? WHERE id = ?", [
        secureUrl,
        row.id,
      ]);

      migratedCount += 1;
      console.log(
        `[${index + 1}/${rows.length}] Migrated #${row.id}: ${row.title}`
      );
    } catch (error) {
      failedCount += 1;
      failedBookIds.push(row.id);
      console.error(
        `[${index + 1}/${rows.length}] Failed #${row.id}: ${row.title} -> ${error.message}`
      );
    }

    if (delayMs > 0 && index < rows.length - 1) {
      await sleep(delayMs);
    }
  }

  console.log("");
  console.log("Migration summary");
  console.log(`- Migrated: ${migratedCount}`);
  console.log(`- Skipped: ${skippedCount}`);
  console.log(`- Failed: ${failedCount}`);
  if (failedBookIds.length) {
    console.log(`- Failed IDs: ${failedBookIds.join(", ")}`);
  }

  await pool.end();
}

main().catch(async (error) => {
  console.error(`Migration failed: ${error.message}`);
  try {
    await pool.end();
  } catch {
    // Ignore pool shutdown errors on exit.
  }
  process.exit(1);
});
