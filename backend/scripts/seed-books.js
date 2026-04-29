const fs = require("fs");
const path = require("path");
require("dotenv").config();
const pool = require("../src/db");

const seedPath = path.join(__dirname, "../../frontend/public/books.json");

const slugify = (value) => {
  const normalized = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "uncategorized";
};

const ensureCategory = async (connection, categoryName) => {
  const normalizedName = String(categoryName || "").trim();
  if (!normalizedName) return null;

  const slug = slugify(normalizedName);
  const [existingRows] = await connection.query(
    "SELECT id FROM categories WHERE slug = ? LIMIT 1",
    [slug]
  );

  if (existingRows.length) {
    return existingRows[0].id;
  }

  const [insertResult] = await connection.query(
    "INSERT INTO categories (name, slug) VALUES (?, ?)",
    [normalizedName, slug]
  );

  return insertResult.insertId;
};

async function seedBooks() {
  const raw = fs.readFileSync(seedPath, "utf-8");
  const books = JSON.parse(raw);

  const connection = await pool.getConnection();
  try {
    if (process.env.SEED_CLEAR === "1") {
      await connection.query("TRUNCATE TABLE books");
    }

    await connection.beginTransaction();
    for (const book of books) {
      const categoryId = await ensureCategory(connection, book.category);
      const author = String(book.author || "").trim();
      const stock = Number(book.stock);
      const normalizedStock = Number.isFinite(stock) && stock >= 0 ? stock : 100;

      const [existingRows] = await connection.query(
        "SELECT id FROM books WHERE cover_image = ? LIMIT 1",
        [book.coverImage]
      );

      if (existingRows.length) {
        await connection.query(
          `UPDATE books
           SET title = ?, description = ?, author = ?, category = ?, category_id = ?,
               trending = ?, new_price = ?, stock = ?
           WHERE id = ?`,
          [
            book.title,
            book.description,
            author,
            book.category,
            categoryId,
            Boolean(book.trending),
            book.newPrice,
            normalizedStock,
            existingRows[0].id,
          ]
        );
      } else {
        await connection.query(
          `INSERT INTO books
            (title, description, author, category, category_id, trending, cover_image, new_price, stock)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            book.title,
            book.description,
            author,
            book.category,
            categoryId,
            Boolean(book.trending),
            book.coverImage,
            book.newPrice,
            normalizedStock,
          ]
        );
      }
    }
    await connection.commit();
    console.log(`Seeded ${books.length} books.`);
  } catch (error) {
    await connection.rollback();
    console.error("Failed to seed books:", error.message);
  } finally {
    connection.release();
    await pool.end();
  }
}

seedBooks();
