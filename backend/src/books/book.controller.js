const pool = require("../db");
const { invalidateTfidf, invalidateBookCatalog } = require("../recommender/itemRecommender");
const { deleteCloudinaryAssetByUrl } = require("../uploads/upload.service");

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

const ensureCategory = async (categoryName, connection = pool) => {
  const normalizedName = String(categoryName || "").trim();
  if (!normalizedName) {
    return null;
  }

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

const mapBookRow = (row) => ({
  _id: row.id,
  title: row.title,
  description: row.description,
  previewContent: row.preview_content || null,
  googleBooksId: row.google_books_id || null,
  author: row.author || "",
  category: row.category,
  categoryId: row.category_id ?? null,
  trending: Boolean(row.trending),
  coverImage: row.cover_image,
  newPrice: row.new_price,
  stock: row.stock ?? 100,
  createdAt: row.created_at,
});

const deleteCoverImageIfManaged = async (imageUrl) => {
  try {
    const result = await deleteCloudinaryAssetByUrl(imageUrl);
    if (result?.deleted) {
      console.log("Deleted Cloudinary cover image", result.publicId);
    }
  } catch (error) {
    console.error("Failed to delete Cloudinary cover image", error.message);
  }
};

const clampInt = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
};

const normalizeSearchTerm = (value) => String(value || "").trim().toLowerCase();

const buildSortClause = (sort) => {
  switch (String(sort || "").trim().toLowerCase()) {
    case "price_asc":
      return "new_price ASC, created_at DESC";
    case "price_desc":
      return "new_price DESC, created_at DESC";
    case "title_asc":
      return "title ASC";
    case "title_desc":
      return "title DESC";
    case "oldest":
      return "created_at ASC";
    case "trending":
      return "trending DESC, created_at DESC";
    case "newest":
    default:
      return "created_at DESC";
  }
};

const postABook = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      trending,
      coverImage,
      newPrice,
      stock,
    } = req.body;

    const categoryId = await ensureCategory(category);

    const author = req.body.author || "";

    const previewContent = req.body.previewContent || null;
    const googleBooksId = req.body.googleBooksId || null;

    const [result] = await pool.query(
      `INSERT INTO books
        (title, description, preview_content, google_books_id, author, category, category_id, trending, cover_image, new_price, stock)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        description,
        previewContent,
        googleBooksId,
        author,
        category,
        categoryId,
        Boolean(trending),
        coverImage,
        newPrice,
        Number(stock) >= 0 ? Number(stock) : 100,
      ]
    );

    invalidateTfidf();
    invalidateBookCatalog();

    const [rows] = await pool.query("SELECT * FROM books WHERE id = ?", [
      result.insertId,
    ]);
    const savedBook = rows[0] ? mapBookRow(rows[0]) : null;

    res.status(200).send({ message: "Book posted successfully", book: savedBook });
  } catch (error) {
    console.error("Error creating book", error);
    res.status(500).send({ message: "Failed to create book" });
  }
}

const getAllBooks =  async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT * FROM books ORDER BY created_at DESC");
    const books = rows.map(mapBookRow);
    res.status(200).send(books);
  } catch (error) {
    console.error("Error fetching books", error);
    res.status(500).send({ message: "Failed to fetch books" });
  }
}

const searchBooks = async (req, res) => {
  try {
    const query = normalizeSearchTerm(req.query.query || req.query.search);
    const category = String(req.query.category || "").trim().toLowerCase();
    const author = String(req.query.author || "").trim().toLowerCase();
    const trendingParam = String(req.query.trending || "").trim().toLowerCase();
    const minPrice = Number.parseFloat(req.query.minPrice);
    const maxPrice = Number.parseFloat(req.query.maxPrice);
    const page = clampInt(req.query.page, 1, 1, 1000);
    const limit = clampInt(req.query.limit, 12, 1, 50);
    const offset = (page - 1) * limit;

    const whereClauses = [];
    const values = [];

    const baseClauses = [];
    const baseValues = [];

    if (query) {
      const likeQuery = `%${query}%`;
      const queryClause =
        "(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ? OR LOWER(author) LIKE ?)";
      whereClauses.push(queryClause);
      values.push(likeQuery, likeQuery, likeQuery, likeQuery);
      baseClauses.push(queryClause);
      baseValues.push(likeQuery, likeQuery, likeQuery, likeQuery);
    }

    if (category) {
      whereClauses.push("LOWER(category) = ?");
      values.push(category);
    }

    if (author) {
      whereClauses.push("LOWER(author) = ?");
      values.push(author);
    }

    if (Number.isFinite(minPrice) && minPrice >= 0) {
      const priceMinClause = "new_price >= ?";
      whereClauses.push(priceMinClause);
      values.push(minPrice);
      baseClauses.push(priceMinClause);
      baseValues.push(minPrice);
    }

    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      const priceMaxClause = "new_price <= ?";
      whereClauses.push(priceMaxClause);
      values.push(maxPrice);
      baseClauses.push(priceMaxClause);
      baseValues.push(maxPrice);
    }

    if (trendingParam === "true" || trendingParam === "1") {
      whereClauses.push("trending = 1");
      baseClauses.push("trending = 1");
    } else if (trendingParam === "false" || trendingParam === "0") {
      whereClauses.push("trending = 0");
      baseClauses.push("trending = 0");
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";
    const baseSql = baseClauses.length ? `WHERE ${baseClauses.join(" AND ")}` : "";
    const sortSql = buildSortClause(req.query.sort);

    const [
      [[countRow]],
      [rows],
      [categoryFacets],
      [authorFacets],
      [[priceRange]],
    ] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS totalItems FROM books ${whereSql}`, values),
      pool.query(
        `SELECT * FROM books ${whereSql} ORDER BY ${sortSql} LIMIT ? OFFSET ?`,
        [...values, limit, offset]
      ),
      pool.query(
        `SELECT LOWER(category) AS value, COUNT(*) AS count FROM books ${baseSql} GROUP BY LOWER(category) ORDER BY count DESC`,
        baseValues
      ),
      pool.query(
        baseSql
          ? `SELECT LOWER(author) AS value, COUNT(*) AS count FROM books ${baseSql} AND author != '' GROUP BY LOWER(author) ORDER BY count DESC LIMIT 20`
          : `SELECT LOWER(author) AS value, COUNT(*) AS count FROM books WHERE author != '' GROUP BY LOWER(author) ORDER BY count DESC LIMIT 20`,
        baseValues
      ),
      pool.query(
        `SELECT MIN(new_price) AS min, MAX(new_price) AS max FROM books ${baseSql}`,
        baseValues
      ),
    ]);

    const totalItems = Number(countRow?.totalItems || 0);
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / limit) : 1;

    return res.status(200).json({
      items: rows.map(mapBookRow),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
      facets: {
        categories: categoryFacets.map((f) => ({ value: f.value, count: Number(f.count) })),
        authors: authorFacets.map((f) => ({ value: f.value, count: Number(f.count) })),
        priceRange: {
          min: Number(priceRange?.min || 0),
          max: Number(priceRange?.max || 0),
        },
      },
      filters: {
        query,
        category: category || null,
        author: author || null,
        minPrice: Number.isFinite(minPrice) ? minPrice : null,
        maxPrice: Number.isFinite(maxPrice) ? maxPrice : null,
        trending:
          trendingParam === "true" || trendingParam === "1"
            ? true
            : trendingParam === "false" || trendingParam === "0"
              ? false
              : null,
        sort: String(req.query.sort || "newest").trim().toLowerCase() || "newest",
      },
    });
  } catch (error) {
    console.error("Error searching books", error);
    return res.status(500).json({ message: "Failed to search books" });
  }
};

const getSingleBook = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query("SELECT * FROM books WHERE id = ?", [id]);
    if (!rows.length) {
      return res.status(404).send({ message: "Book not Found!" });
    }
    res.status(200).send(mapBookRow(rows[0]));
  } catch (error) {
    console.error("Error fetching book", error);
    res.status(500).send({ message: "Failed to fetch book" });
  }
}

const UpdateBook = async (req, res) => {
  try {
    const { id } = req.params;
    const [existingRows] = await pool.query("SELECT * FROM books WHERE id = ?", [id]);
    if (!existingRows.length) {
      return res.status(404).send({ message: "Book is not Found!" });
    }

    const existingBook = existingRows[0];
    const allowedFields = {
      title: "title",
      description: "description",
      previewContent: "preview_content",
      googleBooksId: "google_books_id",
      author: "author",
      trending: "trending",
      coverImage: "cover_image",
      newPrice: "new_price",
      stock: "stock",
    };

    const updates = [];
    const values = [];

    Object.keys(allowedFields).forEach((key) => {
      if (req.body[key] !== undefined) {
        updates.push(`${allowedFields[key]} = ?`);
        values.push(key === "trending" ? Boolean(req.body[key]) : req.body[key]);
      }
    });

    if (req.body.category !== undefined) {
      const categoryId = await ensureCategory(req.body.category);
      updates.push("category = ?");
      values.push(req.body.category);
      updates.push("category_id = ?");
      values.push(categoryId);
    }

    if (!updates.length) {
      return res.status(400).send({ message: "No valid fields to update" });
    }

    values.push(id);
    const [result] = await pool.query(
      `UPDATE books SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    invalidateTfidf();
    invalidateBookCatalog();

    const [rows] = await pool.query("SELECT * FROM books WHERE id = ?", [id]);
    const nextCoverImage =
      req.body.coverImage !== undefined
        ? String(req.body.coverImage || "").trim()
        : String(existingBook.cover_image || "").trim();

    if (
      req.body.coverImage !== undefined &&
      nextCoverImage &&
      nextCoverImage !== String(existingBook.cover_image || "").trim()
    ) {
      await deleteCoverImageIfManaged(existingBook.cover_image);
    }

    res.status(200).send({
      message: "Book updated successfully",
      book: rows[0] ? mapBookRow(rows[0]) : null,
    });
  } catch (error) {
    console.error("Error updating a book", error);
    res.status(500).send({ message: "Failed to update a book" });
  }
}

const deleteABook = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query("SELECT * FROM books WHERE id = ?", [id]);
    if (!rows.length) {
      return res.status(404).send({ message: "Book is not Found!" });
    }

    await pool.query("DELETE FROM books WHERE id = ?", [id]);
    invalidateTfidf();
    invalidateBookCatalog();
    await deleteCoverImageIfManaged(rows[0].cover_image);
    res.status(200).send({
      message: "Book deleted successfully",
      book: mapBookRow(rows[0]),
    });
  } catch (error) {
    console.error("Error deleting a book", error);
    res.status(500).send({ message: "Failed to delete a book" });
  }
};

module.exports = {
    postABook,
    getAllBooks,
    searchBooks,
    getSingleBook,
    UpdateBook,
    deleteABook
}
