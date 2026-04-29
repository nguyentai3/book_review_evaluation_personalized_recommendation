const pool = require("../db");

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

const getAllCategories = async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.id, c.name, c.slug, c.created_at,
            COUNT(b.id) AS bookCount
     FROM categories c
     LEFT JOIN books b ON b.category_id = c.id
     GROUP BY c.id
     ORDER BY c.name ASC`
  );
  res.json(rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    bookCount: Number(r.bookCount),
    createdAt: r.created_at,
  })));
};

const createCategory = async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ message: "Name is required" });

  const slug = slugify(name);
  const [existing] = await pool.query(
    "SELECT id FROM categories WHERE slug = ? LIMIT 1",
    [slug]
  );
  if (existing.length) {
    return res.status(409).json({ message: "Category already exists" });
  }

  const [result] = await pool.query(
    "INSERT INTO categories (name, slug) VALUES (?, ?)",
    [name, slug]
  );
  res.status(201).json({ id: result.insertId, name, slug, bookCount: 0 });
};

const updateCategory = async (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ message: "Name is required" });

  const slug = slugify(name);

  const [conflict] = await pool.query(
    "SELECT id FROM categories WHERE slug = ? AND id != ? LIMIT 1",
    [slug, id]
  );
  if (conflict.length) {
    return res.status(409).json({ message: "Another category with this name already exists" });
  }

  const [result] = await pool.query(
    "UPDATE categories SET name = ?, slug = ? WHERE id = ?",
    [name, slug, id]
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ message: "Category not found" });
  }

  await pool.query(
    "UPDATE books SET category = ? WHERE category_id = ?",
    [name, id]
  );

  res.json({ message: "Category updated", id, name, slug });
};

const deleteCategory = async (req, res) => {
  const id = Number(req.params.id);

  const [[row]] = await pool.query(
    "SELECT COUNT(*) AS cnt FROM books WHERE category_id = ?",
    [id]
  );
  if (Number(row.cnt) > 0) {
    return res.status(400).json({
      message: `Cannot delete: ${row.cnt} book(s) still use this category`,
    });
  }

  const [result] = await pool.query("DELETE FROM categories WHERE id = ?", [id]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ message: "Category not found" });
  }
  res.json({ message: "Category deleted" });
};

module.exports = {
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
