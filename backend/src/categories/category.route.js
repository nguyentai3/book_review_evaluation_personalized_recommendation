const express = require("express");
const {
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require("./category.controller");
const verifyAdminToken = require("../middleware/verifyAdminToken");
const { validateNumericIdParam } = require("../middleware/requestValidators");
const asyncHandler = require("../middleware/asyncHandler");

const router = express.Router();

router.get("/", asyncHandler(getAllCategories));

router.post("/", verifyAdminToken, asyncHandler(createCategory));
router.put("/:id", verifyAdminToken, validateNumericIdParam("id"), asyncHandler(updateCategory));
router.delete("/:id", verifyAdminToken, validateNumericIdParam("id"), asyncHandler(deleteCategory));

module.exports = router;
