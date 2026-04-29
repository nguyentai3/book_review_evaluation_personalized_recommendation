const fs = require("fs");
const path = require("path");
require("dotenv").config();
const pool = require("../src/db");

const seedPath = path.join(__dirname, "../../frontend/public/books.json");
const SHORT_DESCRIPTION_THRESHOLD = 120;
const MIN_REPLACEMENT_LENGTH = 140;
const REQUEST_DELAY_MS = 120;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const decodeHtmlEntities = (value) =>
  String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");

const sanitizeDescription = (value) => {
  if (!value) return "";

  return decodeHtmlEntities(
    String(value)
      .replace(/<br\s*\/?>/gi, "\n\n")
      .replace(/<\/p>\s*<p>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
};

const normalizeKey = (title, author) =>
  `${String(title || "").trim().toLowerCase()}|${String(author || "")
    .trim()
    .toLowerCase()}`;

const normalizeText = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const fetchGoogleBooksDescription = async (volumeId) => {
  const response = await fetch(
    `https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(volumeId)}`
  );

  if (!response.ok) {
    throw new Error(`Google Books lookup failed (${response.status})`);
  }

  const payload = await response.json();
  return sanitizeDescription(payload?.volumeInfo?.description || "");
};

const scoreOpenLibraryDoc = (doc, title, author) => {
  const targetTitle = normalizeText(title);
  const targetAuthor = normalizeText(author);
  const docTitle = normalizeText(doc?.title);
  const docAuthor = normalizeText((doc?.author_name || [])[0]);

  let score = 0;
  if (docTitle === targetTitle) score += 6;
  else if (docTitle.includes(targetTitle) || targetTitle.includes(docTitle)) score += 3;

  if (docAuthor === targetAuthor) score += 4;
  else if (docAuthor && targetAuthor && (docAuthor.includes(targetAuthor) || targetAuthor.includes(docAuthor))) score += 2;

  if (doc?.first_publish_year) score += 1;
  return score;
};

const fetchOpenLibraryDescription = async (title, author) => {
  const params = new URLSearchParams({
    title: String(title || ""),
    author: String(author || ""),
    limit: "5",
  });

  const response = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`OpenLibrary search failed (${response.status})`);
  }

  const payload = await response.json();
  const docs = Array.isArray(payload?.docs) ? payload.docs : [];
  const rankedDocs = docs
    .filter((doc) => doc?.key)
    .map((doc) => ({ doc, score: scoreOpenLibraryDoc(doc, title, author) }))
    .sort((left, right) => right.score - left.score)
    .map((entry) => entry.doc);

  for (const doc of rankedDocs) {
    const workResponse = await fetch(`https://openlibrary.org${doc.key}.json`);
    if (!workResponse.ok) continue;

    const workPayload = await workResponse.json();
    const rawDescription =
      typeof workPayload?.description === "string"
        ? workPayload.description
        : workPayload?.description?.value || "";

    const description = sanitizeDescription(rawDescription);
    if (description) {
      return description;
    }
  }

  return "";
};

async function main() {
  const titleFilter = String(process.env.TITLE || "").trim().toLowerCase();
  const limit = Number.parseInt(process.env.LIMIT || "", 10);
  const raw = fs.readFileSync(seedPath, "utf8");
  const seedBooks = JSON.parse(raw);
  const seedMap = new Map(
    seedBooks.map((book, index) => [normalizeKey(book.title, book.author), index])
  );

  let [books] = await pool.query(
    `SELECT id, title, author, description, google_books_id
     FROM books
     WHERE google_books_id IS NOT NULL
       AND google_books_id <> ''
       AND CHAR_LENGTH(description) < ?
     ORDER BY id`,
    [SHORT_DESCRIPTION_THRESHOLD]
  );

  if (titleFilter) {
    books = books.filter((book) =>
      String(book.title || "").trim().toLowerCase().includes(titleFilter)
    );
  }

  if (Number.isFinite(limit) && limit > 0) {
    books = books.slice(0, limit);
  }

  console.log(`Found ${books.length} books with short descriptions.`);

  let updatedDb = 0;
  let updatedSeed = 0;
  let skipped = 0;

  for (const book of books) {
    try {
      let restored = "";
      let source = "";

      try {
        restored = await fetchGoogleBooksDescription(book.google_books_id);
        source = "Google Books";
      } catch (error) {
        source = error.message;
      }

      if (!restored || restored.length < MIN_REPLACEMENT_LENGTH) {
        const openLibraryDescription = await fetchOpenLibraryDescription(
          book.title,
          book.author
        );
        if (openLibraryDescription && openLibraryDescription.length > restored.length) {
          restored = openLibraryDescription;
          source = "OpenLibrary";
        }
      }

      await sleep(REQUEST_DELAY_MS);

      if (!restored || restored.length < MIN_REPLACEMENT_LENGTH) {
        skipped += 1;
        console.log(`- Skip #${book.id} ${book.title}: replacement too short (${source || "no source"})`);
        continue;
      }

      if (restored.length <= String(book.description || "").length) {
        skipped += 1;
        console.log(`- Skip #${book.id} ${book.title}: no better description found`);
        continue;
      }

      await pool.query("UPDATE books SET description = ? WHERE id = ?", [
        restored,
        book.id,
      ]);
      updatedDb += 1;

      const seedIndex = seedMap.get(normalizeKey(book.title, book.author));
      if (seedIndex !== undefined) {
        seedBooks[seedIndex].description = restored;
        updatedSeed += 1;
      }

      console.log(`+ Restored #${book.id} ${book.title} from ${source} (${restored.length} chars)`);
    } catch (error) {
      skipped += 1;
      console.log(`- Skip #${book.id} ${book.title}: ${error.message}`);
    }
  }

  fs.writeFileSync(seedPath, `${JSON.stringify(seedBooks, null, 2)}\n`, "utf8");

  console.log("\nRestore summary");
  console.log(JSON.stringify({ updatedDb, updatedSeed, skipped }, null, 2));
}

main()
  .catch((error) => {
    console.error("Failed to restore book descriptions:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await pool.end();
    } catch {}
  });
