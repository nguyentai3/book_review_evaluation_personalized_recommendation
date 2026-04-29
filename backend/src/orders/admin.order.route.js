const express = require("express");
const asyncHandler = require("../middleware/asyncHandler");
const {
  listAdminOrders,
  getAdminOrderById,
  updateAdminOrder,
} = require("./admin.order.controller");
const {
  validateNumericIdParam,
  validateAdminOrderUpdate,
} = require("../middleware/requestValidators");

const router = express.Router();

router.get("/", asyncHandler(listAdminOrders));
router.get(
  "/:id",
  validateNumericIdParam("id"),
  asyncHandler(getAdminOrderById)
);
router.patch(
  "/:id",
  validateNumericIdParam("id"),
  validateAdminOrderUpdate,
  asyncHandler(updateAdminOrder)
);

module.exports = router;
