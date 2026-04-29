const express = require("express");
const pool = require("../db");
const asyncHandler = require("../middleware/asyncHandler");

const router = express.Router();

router.get("/stats", asyncHandler(async (_req, res) => {
  const [[stats]] = await pool.query(
    `SELECT
       COUNT(*) AS totalEvaluations,
       ROUND(AVG(delivery_rating), 2) AS avgDelivery,
       ROUND(AVG(packaging_rating), 2) AS avgPackaging,
       ROUND(AVG(service_rating), 2) AS avgService,
       ROUND(AVG((delivery_rating + packaging_rating + service_rating) / 3), 2) AS avgOverall,
       SUM(would_recommend) AS recommendCount
     FROM order_evaluations`
  );

  const totalEvaluations = stats.totalEvaluations || 0;
  const recommendRate = totalEvaluations > 0
    ? Math.round((stats.recommendCount / totalEvaluations) * 100)
    : 0;

  const [monthlyRows] = await pool.query(
    `SELECT
       DATE_FORMAT(created_at, '%Y-%m') AS month,
       COUNT(*) AS count,
       ROUND(AVG((delivery_rating + packaging_rating + service_rating) / 3), 2) AS avgRating,
       ROUND(SUM(would_recommend) / COUNT(*) * 100) AS recommendRate
     FROM order_evaluations
     WHERE created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
     GROUP BY month
     ORDER BY month ASC`
  );

  const alerts = [];

  const [recentDelivery] = await pool.query(
    `SELECT ROUND(AVG(delivery_rating), 2) AS avg
     FROM (SELECT delivery_rating FROM order_evaluations ORDER BY created_at DESC LIMIT 5) recent`
  );
  if (recentDelivery[0]?.avg && recentDelivery[0].avg < 3) {
    alerts.push({
      type: "warning",
      category: "delivery",
      message: `Delivery rating is low — last 5 evaluations average ${recentDelivery[0].avg}/5`,
    });
  }

  const [recentPackaging] = await pool.query(
    `SELECT ROUND(AVG(packaging_rating), 2) AS avg
     FROM (SELECT packaging_rating FROM order_evaluations ORDER BY created_at DESC LIMIT 5) recent`
  );
  if (recentPackaging[0]?.avg && recentPackaging[0].avg < 3) {
    alerts.push({
      type: "warning",
      category: "packaging",
      message: `Packaging rating is low — last 5 evaluations average ${recentPackaging[0].avg}/5`,
    });
  }

  const [[recent30]] = await pool.query(
    `SELECT COUNT(*) AS total, SUM(would_recommend) AS recCount
     FROM order_evaluations
     WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`
  );
  if (recent30.total >= 3) {
    const rate30 = Math.round((recent30.recCount / recent30.total) * 100);
    if (rate30 < 50) {
      alerts.push({
        type: "critical",
        category: "recommendation",
        message: `Only ${rate30}% of customers would recommend us in the last 30 days`,
      });
    }
  }

  if (stats.avgOverall && stats.avgOverall < 3) {
    alerts.push({
      type: "critical",
      category: "overall",
      message: `Overall service rating is ${stats.avgOverall}/5 — needs immediate improvement`,
    });
  }

  res.status(200).json({
    avgDelivery: stats.avgDelivery || 0,
    avgPackaging: stats.avgPackaging || 0,
    avgService: stats.avgService || 0,
    avgOverall: stats.avgOverall || 0,
    totalEvaluations,
    recommendRate,
    monthlyTrend: monthlyRows,
    alerts,
  });
}));

router.put("/:id/reply", asyncHandler(async (req, res) => {
  const evalId = Number(req.params.id);
  const { reply } = req.body;

  if (!reply || !reply.trim()) {
    return res.status(400).json({ message: "Reply text is required" });
  }

  const [result] = await pool.query(
    `UPDATE order_evaluations SET admin_reply = ?, admin_reply_at = NOW() WHERE id = ?`,
    [reply.trim(), evalId]
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ message: "Evaluation not found" });
  }

  res.status(200).json({ message: "Reply saved" });
}));

router.get("/", asyncHandler(async (req, res) => {
  const limit = Math.min(Number.parseInt(req.query.limit, 10) || 50, 200);
  const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);

  const filters = [];
  const values = [];

  if (req.query.minRating) {
    filters.push("(e.delivery_rating + e.packaging_rating + e.service_rating) / 3 >= ?");
    values.push(Number(req.query.minRating));
  }

  if (req.query.recommend === "1") {
    filters.push("e.would_recommend = 1");
  } else if (req.query.recommend === "0") {
    filters.push("e.would_recommend = 0");
  }

  if (req.query.search) {
    const term = `%${req.query.search}%`;
    filters.push("(u.name LIKE ? OR u.email LIKE ? OR e.comment LIKE ?)");
    values.push(term, term, term);
  }

  const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

  const [rows] = await pool.query(
    `SELECT e.id, e.order_id, e.user_id, e.delivery_rating, e.packaging_rating,
            e.service_rating, e.would_recommend, e.comment, e.admin_reply, e.admin_reply_at, e.created_at,
            u.name AS user_name, u.email AS user_email
     FROM order_evaluations e
     LEFT JOIN users u ON u.id = e.user_id
     ${whereClause}
     ORDER BY e.created_at DESC
     LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM order_evaluations e LEFT JOIN users u ON u.id = e.user_id ${whereClause}`,
    values
  );

  const evaluations = rows.map((r) => ({
    id: r.id,
    orderId: r.order_id,
    userId: r.user_id,
    userName: r.user_name,
    userEmail: r.user_email,
    deliveryRating: r.delivery_rating,
    packagingRating: r.packaging_rating,
    serviceRating: r.service_rating,
    avgRating: Math.round(((r.delivery_rating + r.packaging_rating + r.service_rating) / 3) * 10) / 10,
    wouldRecommend: !!r.would_recommend,
    comment: r.comment,
    adminReply: r.admin_reply,
    adminReplyAt: r.admin_reply_at,
    createdAt: r.created_at,
  }));

  res.status(200).json({ evaluations, total, limit, offset });
}));

module.exports = router;
