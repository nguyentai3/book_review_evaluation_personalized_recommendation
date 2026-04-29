const express = require("express");
const asyncHandler = require("../middleware/asyncHandler");
const {
  createVnpayPayment,
  handleVnpayReturn,
  handleVnpayIpn,
} = require("./payments.controller");
const verifyUserToken = require("../middleware/verifyUserToken");
const { validateCreateVnpayPayment } = require("../middleware/requestValidators");

const router = express.Router();

router.post(
  "/vnpay/create",
  verifyUserToken,
  validateCreateVnpayPayment,
  asyncHandler(createVnpayPayment)
);
router.get("/vnpay/return", asyncHandler(handleVnpayReturn));
router.get("/vnpay/ipn", asyncHandler(handleVnpayIpn));

module.exports = router;
