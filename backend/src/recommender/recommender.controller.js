
const pool = require("../db");
const { getRecommendationsForBook } = require("./itemRecommender");
const { getRecommendationsForUser } = require("./userRecommender");

const parseLimit = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 4;
  return Math.min(parsed, 20);
};

const stripExplainFromRecommendations = (items) =>
  items.map(({ scoreBreakdown, ...rest }) => rest);

const formatRecommendationLogLine = (item, index) => {
  return `#${index + 1} | ${item.title || "Untitled"} | id=${item._id}`;
};

const getSourceBookTitle = async (bookId) => {
  const [[row]] = await pool.query("SELECT title FROM books WHERE id = ? LIMIT 1", [bookId]);
  return row?.title || "Unknown";
};

const logBookRecommendations = ({ bookId, sourceTitle, userId, recommendations }) => {
  console.log(`\n[RECOMMENDER] src=${bookId} | ${sourceTitle} | user=${userId || "guest"}`);

  if (!recommendations.length) {
    console.log("[RECOMMENDER] no recommendations");
    return;
  }

  recommendations.forEach((item, index) => {
    console.log(`[RECOMMENDER] ${formatRecommendationLogLine(item, index)}`);
  });
};

const getBookRecommendations = async (req, res) => {
  try {
    const { id } = req.params;
    const limit = parseLimit(req.query.limit);
    const explain = req.query.explain === "true";
    const userId = req.userId || null;
    const sourceTitle = await getSourceBookTitle(id);
    const recommendationsWithExplain = await getRecommendationsForBook(id, limit, {
      explain: true,
      userId,
    });

    if (recommendationsWithExplain === null) {
      return res.status(404).send({ message: "Book not Found!" });
    }

    logBookRecommendations({
      bookId: id,
      sourceTitle,
      userId,
      recommendations: recommendationsWithExplain,
    });

    const responsePayload = explain
      ? recommendationsWithExplain
      : stripExplainFromRecommendations(recommendationsWithExplain);

    return res.status(200).send(responsePayload);
  } catch (error) {
    console.error("Error building recommendations", error);
    return res.status(500).send({ message: "Failed to fetch recommendations" });
  }
};

const getUserRecommendations = async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).send({ message: "Authentication required" });
    }

    const limit = parseLimit(req.query.limit);
    const explain = req.query.explain === "true";
    const recommendations = await getRecommendationsForUser(userId, limit, { explain });

    return res.status(200).send(recommendations);
  } catch (error) {
    console.error("Error building user recommendations", error);
    return res.status(500).send({ message: "Failed to fetch recommendations" });
  }
};

module.exports = {
  getBookRecommendations,
  getUserRecommendations,
};
