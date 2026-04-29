const express = require("express");
const pool = require("../db");
const { mapReviewRow, addReputationPoints, getApprovalRewardPoints } = require("./review.controller");
const { invalidateRatings, invalidatePopularity } = require("../recommender/itemRecommender");

const router = express.Router();

const buildFilters = (query) => {
  const filters = [];
  const values = [];

  if (query.status) {
    filters.push("reviews.status = ?");
    values.push(query.status);
  }

  if (query.unreplied === "1") {
    filters.push("reviews.status = 'published'");
    filters.push("reviews.admin_reply IS NULL");
  }

  if (query.replied === "1") {
    filters.push("reviews.status = 'published'");
    filters.push("reviews.admin_reply IS NOT NULL");
  }

  if (query.search) {
    const term = `%${query.search}%`;
    filters.push("(reviews.user_name LIKE ? OR reviews.user_email LIKE ? OR reviews.body LIKE ? OR books.title LIKE ?)");
    values.push(term, term, term, term);
  }

  return { filters, values };
};

router.get("/", async (req, res) => {
  try {
    const { filters, values } = buildFilters(req.query);
    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    if (req.query.count === "1") {
      const [[row]] = await pool.query(
        `SELECT COUNT(*) AS count FROM reviews LEFT JOIN books ON books.id = reviews.book_id ${whereClause}`,
        values
      );
      return res.status(200).send({ count: row?.count || 0 });
    }

    const limit = Math.min(Number.parseInt(req.query.limit, 10) || 100, 500);
    const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);

    const [rows] = await pool.query(
      `SELECT reviews.id, reviews.book_id, reviews.user_name, reviews.user_email,
              reviews.rating, reviews.title, reviews.body, reviews.status,
              reviews.admin_reply, reviews.moderation_note, reviews.created_at, reviews.replied_at,
              books.title AS book_title
       FROM reviews
       LEFT JOIN books ON books.id = reviews.book_id
       ${whereClause}
       ORDER BY reviews.created_at DESC
       LIMIT ? OFFSET ?`,
      [...values, limit, offset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM reviews LEFT JOIN books ON books.id = reviews.book_id ${whereClause}`,
      values
    );

    const mapped = rows.map((row) => ({
      ...mapReviewRow(row),
      bookTitle: row.book_title,
    }));

    res.status(200).send({ reviews: mapped, total, limit, offset });
  } catch (error) {
    console.error("Error fetching admin reviews", error);
    res.status(500).send({ message: "Failed to fetch reviews" });
  }
});

router.patch("/:id/reply", async (req, res) => {
  try {
    const { id } = req.params;
    const { reply } = req.body;

    if (!reply || !reply.trim()) {
      return res.status(400).send({ message: "Reply is required" });
    }

    const [[review]] = await pool.query(
      `SELECT id, status
       FROM reviews
       WHERE id = ?`,
      [id]
    );

    if (!review) {
      return res.status(404).send({ message: "Review not found" });
    }

    if (review.status !== "published") {
      return res.status(409).send({
        message: "Only published reviews can receive a public admin reply",
      });
    }

    const [result] = await pool.query(
      `UPDATE reviews
       SET admin_reply = ?, replied_at = NOW()
       WHERE id = ?`,
      [reply.trim(), id]
    );

    if (!result.affectedRows) {
      return res.status(404).send({ message: "Review not found" });
    }

    const [rows] = await pool.query(
      `SELECT id, book_id, user_name, user_email, rating, title, body,
              status, admin_reply, moderation_note, created_at, replied_at
       FROM reviews
       WHERE id = ?`,
      [id]
    );

    res.status(200).send({
      message: "Reply saved",
      review: rows[0] ? mapReviewRow(rows[0]) : null,
    });

    invalidateRatings();
    invalidatePopularity();
  } catch (error) {
    console.error("Error replying to review", error);
    res.status(500).send({ message: "Failed to reply to review" });
  }
});

router.patch("/:id/approve", async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    const { id } = req.params;

    await connection.beginTransaction();
    transactionOpen = true;

    const [[review]] = await connection.query(
      "SELECT id, user_id, is_verified_purchase, approval_reward_granted FROM reviews WHERE id = ? AND status = 'pending' FOR UPDATE",
      [id]
    );
    if (!review) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(404).send({ message: "Review not found or already published" });
    }

    await connection.query(
      `UPDATE reviews
       SET status = 'published',
           moderation_note = NULL,
           admin_reply = NULL,
           replied_at = NULL,
           approval_reward_granted = 1
       WHERE id = ?`,
      [id]
    );

    let rewardMsg = "";
    if (review.user_id && !review.approval_reward_granted) {
      const rewardPoints = getApprovalRewardPoints(!!review.is_verified_purchase);
      await addReputationPoints(review.user_id, rewardPoints, connection);
      rewardMsg = ` (+${rewardPoints} reputation to author)`;
    } else if (review.approval_reward_granted) {
      rewardMsg = " No extra reputation awarded on re-approval.";
    }

    await connection.commit();
    transactionOpen = false;

    invalidateRatings();
    invalidatePopularity();
    res.status(200).send({
      message: `Review approved and published.${rewardMsg}`,
    });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error approving review", error);
    res.status(500).send({ message: "Failed to approve review" });
  } finally {
    connection.release();
  }
});

router.patch("/:id/reject", async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || "").trim().substring(0, 255);

    await connection.beginTransaction();
    transactionOpen = true;

    const [[review]] = await connection.query(
      "SELECT id, user_id FROM reviews WHERE id = ? AND status = 'pending' FOR UPDATE",
      [id]
    );
    if (!review) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(404).send({ message: "Review not found or already published" });
    }

    await connection.query(
      `UPDATE reviews
       SET status = 'rejected',
           moderation_note = ?,
           admin_reply = NULL,
           replied_at = NULL
       WHERE id = ?`,
      [reason || "Rejected by admin moderation", id]
    );
    await connection.query(
      "UPDATE review_reports SET status = 'reviewed' WHERE review_id = ? AND status = 'pending'",
      [id]
    );

    await connection.commit();
    transactionOpen = false;

    invalidateRatings();
    invalidatePopularity();
    res.status(200).send({ message: "Review rejected and saved to the user's history" });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error rejecting review", error);
    res.status(500).send({ message: "Failed to reject review" });
  } finally {
    connection.release();
  }
});

router.patch("/:id/hide", async (req, res) => {
  try {
    const { id } = req.params;
    const [[review]] = await pool.query(
      "SELECT id FROM reviews WHERE id = ? AND status = 'published'",
      [id]
    );
    if (!review) {
      return res.status(404).send({ message: "Review not found or not published" });
    }
    await pool.query(
      `UPDATE reviews
       SET status = 'pending',
           admin_reply = NULL,
           replied_at = NULL
       WHERE id = ?`,
      [id]
    );
    await pool.query(
      "UPDATE review_reports SET status = 'reviewed' WHERE review_id = ? AND status = 'pending'",
      [id]
    );

    invalidateRatings();
    invalidatePopularity();
    res.status(200).send({ message: "Review hidden (moved back to pending)" });
  } catch (error) {
    console.error("Error hiding review", error);
    res.status(500).send({ message: "Failed to hide review" });
  }
});

router.get("/reports", async (req, res) => {
  try {
    const statusFilter = req.query.status || "pending";
    const limit = Math.min(Number.parseInt(req.query.limit, 10) || 100, 500);
    const offset = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);

    const [rows] = await pool.query(
      `SELECT rr.id, rr.review_id, rr.user_id, rr.reason, rr.detail, rr.status, rr.created_at,
              r.book_id, r.user_name AS review_author, r.title AS review_title, r.body AS review_body,
              r.rating AS review_rating, r.status AS review_status,
              u.name AS reporter_name, u.email AS reporter_email,
              (SELECT COUNT(*) FROM review_reports rr2 WHERE rr2.review_id = rr.review_id AND rr2.status = 'pending') AS pending_reports_for_review
       FROM review_reports rr
       JOIN reviews r ON r.id = rr.review_id
       LEFT JOIN users u ON u.id = rr.user_id
       WHERE rr.status = ?
       ORDER BY rr.created_at DESC
       LIMIT ? OFFSET ?`,
      [statusFilter, limit, offset]
    );

    res.status(200).send(rows.map((row) => ({
      id: row.id,
      reviewId: row.review_id,
      reason: row.reason,
      detail: row.detail,
      status: row.status,
      createdAt: row.created_at,
      reviewAuthor: row.review_author,
      reviewTitle: row.review_title,
      reviewBody: row.review_body,
      reviewRating: row.review_rating,
      reviewStatus: row.review_status,
      bookId: row.book_id,
      reporterName: row.reporter_name,
      reporterEmail: row.reporter_email,
      pendingReportsForReview: row.pending_reports_for_review,
    })));
  } catch (error) {
    console.error("Error fetching review reports", error);
    res.status(500).send({ message: "Failed to fetch reports" });
  }
});

router.patch("/reports/dismiss-all/:reviewId", async (req, res) => {
  try {
    const reviewId = Number(req.params.reviewId);
    const [result] = await pool.query(
      "UPDATE review_reports SET status = 'dismissed' WHERE review_id = ? AND status = 'pending'",
      [reviewId]
    );
    res.status(200).send({
      message: `Dismissed ${result.affectedRows} report(s) for this review.`,
      dismissed: result.affectedRows,
    });
  } catch (error) {
    console.error("Error dismissing reports", error);
    res.status(500).send({ message: "Failed to dismiss reports" });
  }
});

router.patch("/reports/:id", async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    const { id } = req.params;
    const { action } = req.body;

    const validActions = ["reviewed", "dismissed", "block_user", "warn", "ban_30d", "ban_365d"];
    if (!validActions.includes(action)) {
      return res.status(400).send({ message: `Action must be one of: ${validActions.join(", ")}` });
    }

    await connection.beginTransaction();
    transactionOpen = true;

    const [[report]] = await connection.query(
      `SELECT rr.id, rr.review_id, r.user_id, r.status AS review_status
       FROM review_reports rr
       JOIN reviews r ON r.id = rr.review_id
       WHERE rr.id = ?`,
      [id]
    );
    if (!report) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(404).send({ message: "Report not found" });
    }

    const resolvedStatus = ["block_user", "warn", "ban_30d", "ban_365d"].includes(action) ? "reviewed" : action;
    await connection.query(
      action === "dismissed"
        ? "UPDATE review_reports SET status = ? WHERE id = ?"
        : "UPDATE review_reports SET status = ? WHERE review_id = ? AND status = 'pending'",
      action === "dismissed" ? [resolvedStatus, id] : [resolvedStatus, report.review_id]
    );

    if (action === "reviewed") {
      if (report.review_status === "published") {
        await connection.query(
          `UPDATE reviews
           SET status = 'pending',
               admin_reply = NULL,
               replied_at = NULL
           WHERE id = ?`,
          [report.review_id]
        );
      }
      await connection.commit();
      transactionOpen = false;
      invalidateRatings();
      invalidatePopularity();
      return res.status(200).send({
        message:
          report.review_status === "published"
            ? "Review hidden and all pending reports for this review marked as reviewed."
            : "All pending reports for this already-hidden review were marked as reviewed.",
      });
    }

    if (action === "warn" && report.user_id) {
      await connection.query(
        "UPDATE users SET penalty_level = GREATEST(penalty_level, 1) WHERE id = ?",
        [report.user_id]
      );
      const warnReason = String(req.body?.reason || "").trim().substring(0, 255)
        || "Content violated community guidelines";
      const warnNote = `[Warning] ${warnReason}`;
      await connection.query(
        `UPDATE reviews
         SET status = 'rejected',
             moderation_note = ?,
             admin_reply = NULL,
             replied_at = NULL
         WHERE id = ?`,
        [warnNote, report.review_id]
      );
      await addReputationPoints(report.user_id, -20, connection);
      await connection.commit();
      transactionOpen = false;
      invalidateRatings();
      invalidatePopularity();
      return res.status(200).send({ message: "Warning issued. Review hidden with reason. -20 reputation points. User can revise and resubmit." });
    }

    if (action === "ban_30d" && report.user_id) {
      const banUntil = new Date();
      banUntil.setDate(banUntil.getDate() + 30);
      await connection.query(
        "UPDATE users SET penalty_level = GREATEST(penalty_level, 2), review_banned_until = ? WHERE id = ?",
        [banUntil, report.user_id]
      );
      if (report.review_status === "published") {
        await connection.query(
          `UPDATE reviews
           SET status = 'pending',
               admin_reply = NULL,
               replied_at = NULL
           WHERE id = ?`,
          [report.review_id]
        );
      }
      await addReputationPoints(report.user_id, -50, connection);
      await connection.commit();
      transactionOpen = false;
      invalidateRatings();
      invalidatePopularity();
      return res.status(200).send({ message: `Review ban 30 days (until ${banUntil.toLocaleDateString("en-GB")}). -50 reputation points.` });
    }

    if (action === "ban_365d" && report.user_id) {
      const banUntil = new Date();
      banUntil.setDate(banUntil.getDate() + 365);
      await connection.query(
        "UPDATE users SET penalty_level = GREATEST(penalty_level, 3), review_banned_until = ? WHERE id = ?",
        [banUntil, report.user_id]
      );
      await connection.query(
        `UPDATE reviews
         SET status = 'pending',
             admin_reply = NULL,
             replied_at = NULL
         WHERE user_id = ? AND status = 'published'`,
        [report.user_id]
      );
      await connection.query("UPDATE review_reports SET status = 'reviewed' WHERE review_id IN (SELECT id FROM reviews WHERE user_id = ?) AND status = 'pending'", [report.user_id]);
      await addReputationPoints(report.user_id, -100, connection);
      await connection.commit();
      transactionOpen = false;
      invalidateRatings();
      invalidatePopularity();
      return res.status(200).send({ message: `Review ban 1 year (until ${banUntil.toLocaleDateString("en-GB")}). All reviews hidden. -100 reputation points.` });
    }

    if (action === "block_user" && report.user_id) {
      const blockReason = (req.body.reason || "Blocked due to review violations").trim();
      await connection.query("UPDATE users SET status = 'blocked', penalty_level = 3, block_reason = ?, blocked_at = NOW() WHERE id = ? AND status != 'blocked'", [blockReason, report.user_id]);
      await connection.query(
        `UPDATE reviews
         SET status = 'pending',
             admin_reply = NULL,
             replied_at = NULL
         WHERE user_id = ? AND status = 'published'`,
        [report.user_id]
      );
      await connection.query("UPDATE review_reports SET status = 'reviewed' WHERE review_id IN (SELECT id FROM reviews WHERE user_id = ?) AND status = 'pending'", [report.user_id]);
    }

    await connection.commit();
    transactionOpen = false;

    invalidateRatings();
    invalidatePopularity();
    res.status(200).send({ message: action === "block_user" ? "User blocked and all reviews hidden" : `Report ${action}` });
  } catch (error) {
    if (transactionOpen) {
      try { await connection.rollback(); } catch {}
    }
    console.error("Error resolving review report", error);
    res.status(500).send({ message: "Failed to resolve report" });
  } finally {
    connection.release();
  }
});

module.exports = router;
