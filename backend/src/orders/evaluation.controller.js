const pool = require("../db");
const AppError = require("../utils/AppError");

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const submitEvaluation = async (req, res) => {
  const authenticatedEmail = normalizeEmail(req.authUser?.email);
  if (!authenticatedEmail) {
    throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
  }

  const orderId = Number(req.params.id);
  if (!Number.isFinite(orderId)) {
    throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
  }

  const { deliveryRating, packagingRating, serviceRating, wouldRecommend, comment } = req.body;

  for (const [name, value] of [["deliveryRating", deliveryRating], ["packagingRating", packagingRating], ["serviceRating", serviceRating]]) {
    const num = Number(value);
    if (!Number.isInteger(num) || num < 1 || num > 5) {
      throw new AppError(`${name} must be between 1 and 5`, 400, "INVALID_RATING");
    }
  }

  const [orders] = await pool.query(
    "SELECT o.id, o.user_id, o.email, o.status, d.status AS delivery_status FROM orders o LEFT JOIN deliveries d ON d.order_id = o.id WHERE o.id = ? LIMIT 1",
    [orderId]
  );
  if (!orders.length) {
    throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  }

  const order = orders[0];
  if (normalizeEmail(order.email) !== authenticatedEmail) {
    throw new AppError("You can only evaluate your own orders", 403, "ORDER_ACCESS_DENIED");
  }

  if (order.delivery_status !== "delivered" && order.status !== "completed") {
    throw new AppError("You can only evaluate orders that have been delivered", 400, "NOT_DELIVERED");
  }

  const [existing] = await pool.query(
    "SELECT id FROM order_evaluations WHERE order_id = ? LIMIT 1",
    [orderId]
  );
  if (existing.length) {
    throw new AppError("You have already evaluated this order", 400, "ALREADY_EVALUATED");
  }

  const [users] = await pool.query("SELECT id, status FROM users WHERE email = ? LIMIT 1", [authenticatedEmail]);
  const userId = users.length ? users[0].id : null;
  if (!userId) {
    throw new AppError("User not found", 404, "USER_NOT_FOUND");
  }
  if (users[0].status === "blocked") {
    throw new AppError("Your account has been restricted. You cannot submit evaluations.", 403, "USER_BLOCKED");
  }

  await pool.query(
    `INSERT INTO order_evaluations (order_id, user_id, delivery_rating, packaging_rating, service_rating, would_recommend, comment)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [orderId, userId, deliveryRating, packagingRating, serviceRating, wouldRecommend ? 1 : 0, (comment || "").trim() || null]
  );

  return res.status(201).json({ message: "Thank you for your evaluation!" });
};

const getMyEvaluations = async (req, res) => {
  const authenticatedEmail = normalizeEmail(req.authUser?.email);
  if (!authenticatedEmail) {
    throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
  }

  const [users] = await pool.query("SELECT id FROM users WHERE email = ? LIMIT 1", [authenticatedEmail]);
  if (!users.length) return res.status(200).json([]);

  const [rows] = await pool.query(
    `SELECT e.*, o.name AS order_name
     FROM order_evaluations e
     JOIN orders o ON o.id = e.order_id
     WHERE e.user_id = ?
     ORDER BY e.created_at DESC`,
    [users[0].id]
  );

  const evaluations = rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    deliveryRating: r.delivery_rating,
    packagingRating: r.packaging_rating,
    serviceRating: r.service_rating,
    wouldRecommend: !!r.would_recommend,
    comment: r.comment,
    adminReply: r.admin_reply,
    adminReplyAt: r.admin_reply_at,
    createdAt: r.created_at,
  }));

  return res.status(200).json(evaluations);
};

const getOrderEvaluation = async (req, res) => {
  const authenticatedEmail = normalizeEmail(req.authUser?.email);
  if (!authenticatedEmail) {
    throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
  }

  const orderId = Number(req.params.id);
  if (!Number.isFinite(orderId)) {
    throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
  }

  const [orders] = await pool.query("SELECT email FROM orders WHERE id = ? LIMIT 1", [orderId]);
  if (!orders.length) return res.status(200).json(null);
  if (normalizeEmail(orders[0].email) !== authenticatedEmail) {
    throw new AppError("You can only view your own order evaluations", 403, "ORDER_ACCESS_DENIED");
  }

  const [rows] = await pool.query(
    "SELECT * FROM order_evaluations WHERE order_id = ? LIMIT 1",
    [orderId]
  );
  if (!rows.length) return res.status(200).json(null);

  const r = rows[0];
  return res.status(200).json({
    id: r.id,
    orderId: r.order_id,
    deliveryRating: r.delivery_rating,
    packagingRating: r.packaging_rating,
    serviceRating: r.service_rating,
    wouldRecommend: !!r.would_recommend,
    comment: r.comment,
    adminReply: r.admin_reply,
    adminReplyAt: r.admin_reply_at,
    createdAt: r.created_at,
  });
};

const getEvaluationSummary = async (_req, res) => {
  const [[stats]] = await pool.query(
    `SELECT
       COUNT(*) AS total,
       ROUND(AVG((delivery_rating + packaging_rating + service_rating) / 3), 1) AS avgRating,
       ROUND(SUM(would_recommend) / COUNT(*) * 100) AS recommendRate
     FROM order_evaluations`
  );

  return res.status(200).json({
    totalEvaluations: stats.total || 0,
    avgRating: stats.avgRating || 0,
    recommendRate: stats.recommendRate || 0,
  });
};

module.exports = {
  submitEvaluation,
  getMyEvaluations,
  getOrderEvaluation,
  getEvaluationSummary,
};
