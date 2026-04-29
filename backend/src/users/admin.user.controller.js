const pool = require("../db");
const bcrypt = require("bcrypt");

const allowedStatuses = new Set(["active", "blocked"]);

const normalizeValue = (value) => {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
};

const listAdminUsers = async (req, res) => {
  try {
    const search = (req.query.search || "").trim();
    const params = [];
    let whereClause = "";

    if (search) {
      const like = `%${search}%`;
      whereClause = "WHERE c.name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?";
      params.push(like, like, like);
    }

    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const page = Math.max(Number(req.query.page) || 1, 1);
    const offset = (page - 1) * limit;

    params.push(limit, offset);

    const [rows] = await pool.query(
      `SELECT c.id,
              c.name,
              c.email,
              c.phone,
              c.status,
              c.last_login_at,
              c.created_at,
              c.updated_at,
              c.penalty_level,
              c.review_banned_until,
              c.block_reason,
              c.blocked_at,
              COALESCE(c.reputation_points, 0) AS reputation_points,
              COALESCE(COUNT(o.id), 0) AS ordersCount,
              COALESCE(SUM(o.total_price), 0) AS totalSpent,
              MAX(o.created_at) AS lastOrderAt
       FROM users c
       LEFT JOIN orders o
         ON o.user_id = c.id
         OR (o.user_id IS NULL AND o.email = c.email)
       ${whereClause}
       GROUP BY c.id
       ORDER BY lastOrderAt DESC, c.created_at DESC
       LIMIT ? OFFSET ?`,
      params
    );

    const users = rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      lastLoginAt: row.last_login_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      penaltyLevel: row.penalty_level || 0,
      reviewBannedUntil: row.review_banned_until,
      blockReason: row.block_reason || null,
      blockedAt: row.blocked_at || null,
      reputationPoints: Number(row.reputation_points),
      ordersCount: Number(row.ordersCount),
      totalSpent: Number(row.totalSpent),
      lastOrderAt: row.lastOrderAt,
    }));

    res.status(200).json(users);
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({ message: "Failed to fetch users" });
  }
};

const createAdminUser = async (req, res) => {
  try {
    const email = normalizeValue(req.body.email);
    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const password = (req.body.password || "").trim();
    if (!password || password.length < 6) {
      return res.status(400).json({ message: "Password is required (min 6 characters)" });
    }

    const name = normalizeValue(req.body.name);
    const phone = normalizeValue(req.body.phone);
    const status = allowedStatuses.has(req.body.status)
      ? req.body.status
      : "active";

    const hashedPassword = await bcrypt.hash(password, 10);

    await pool.query(
      `INSERT INTO users (name, email, password, phone, status)
       VALUES (?, ?, ?, ?, ?)`,
      [name, email, hashedPassword, phone, status]
    );

    res.status(201).json({ message: "User created" });
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email already exists" });
    }
    console.error("Error creating user:", error);
    res.status(500).json({ message: "Failed to create user" });
  }
};

const updateAdminUser = async (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isFinite(userId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const updates = [];
    const params = [];

    if (req.body.name !== undefined) {
      updates.push("name = ?");
      params.push(normalizeValue(req.body.name));
    }

    if (req.body.phone !== undefined) {
      updates.push("phone = ?");
      params.push(normalizeValue(req.body.phone));
    }

    if (req.body.status !== undefined) {
      const status = allowedStatuses.has(req.body.status)
        ? req.body.status
        : "active";
      updates.push("status = ?");
      params.push(status);

      if (status === "active") {
        updates.push("block_reason = NULL");
        updates.push("blocked_at = NULL");
      }
    }

    if (req.body.password !== undefined) {
      const password = (req.body.password || "").trim();
      if (!password || password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }
      const hashedPassword = await bcrypt.hash(password, 10);
      updates.push("password = ?");
      params.push(hashedPassword);
    }

    if (req.body.liftReviewBan === true) {
      updates.push("review_banned_until = NULL");
      updates.push("penalty_level = 0");
    }

    if (!updates.length) {
      return res.status(400).json({ message: "No fields to update" });
    }

    params.push(userId);
    const [result] = await pool.query(
      `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
      params
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({ message: "User updated" });
  } catch (error) {
    console.error("Error updating user:", error);
    res.status(500).json({ message: "Failed to update user" });
  }
};

const deleteAdminUser = async (req, res) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isFinite(userId)) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const [rows] = await pool.query(
      "SELECT status FROM users WHERE id = ?",
      [userId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "User not found" });
    }

    if (rows[0].status === "blocked") {
      return res.status(200).json({ message: "User already blocked" });
    }

    const reason = (req.body?.reason || "").trim() || null;

    await pool.query(
      "UPDATE users SET status = 'blocked', block_reason = ?, blocked_at = NOW() WHERE id = ?",
      [reason, userId]
    );

    res.status(200).json({ message: "User blocked" });
  } catch (error) {
    console.error("Error deleting user:", error);
    res.status(500).json({ message: "Failed to block user" });
  }
};

module.exports = {
  listAdminUsers,
  createAdminUser,
  updateAdminUser,
  deleteAdminUser,
};
