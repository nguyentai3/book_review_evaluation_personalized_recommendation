const express = require("express");
const {
  syncUser,
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
  getProfile,
  updateProfile,
} = require("./user.controller");
const { getUserRecommendations } = require("../recommender/recommender.controller");
const { getMyReviews } = require("../reviews/review.controller");
const verifyUserToken = require("../middleware/verifyUserToken");
const { validateUserSync } = require("../middleware/requestValidators");
const asyncHandler = require("../middleware/asyncHandler");
const pool = require("../db");

const router = express.Router();

const resolveUserId = async (req, res, next) => {
  const email = (req.authUser?.email || "").trim().toLowerCase();
  if (!email) {
    return res.status(401).json({ message: "Missing user email" });
  }
  const [rows] = await pool.query(
    "SELECT id FROM users WHERE email = ? LIMIT 1",
    [email]
  );
  if (!rows.length) {
    return res.status(404).json({ message: "User not found. Please sync your account first." });
  }
  req.userId = rows[0].id;
  next();
};

router.post(
  "/sync",
  verifyUserToken,
  validateUserSync,
  asyncHandler(syncUser)
);
router.get("/wishlist", verifyUserToken, asyncHandler(getMyWishlist));
router.post("/wishlist/:bookId", verifyUserToken, asyncHandler(addToWishlist));
router.delete(
  "/wishlist/:bookId",
  verifyUserToken,
  asyncHandler(removeFromWishlist)
);

router.get("/profile", verifyUserToken, asyncHandler(getProfile));
router.put("/profile", verifyUserToken, asyncHandler(updateProfile));

router.get("/my-reviews", verifyUserToken, asyncHandler(getMyReviews));

router.get(
  "/recommendations",
  verifyUserToken,
  asyncHandler(resolveUserId),
  asyncHandler(getUserRecommendations)
);

module.exports = router;
