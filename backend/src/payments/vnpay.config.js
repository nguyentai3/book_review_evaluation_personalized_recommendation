const { VNPay, ignoreLogger } = require("vnpay");

const vnpay = new VNPay({
  tmnCode: process.env.VNPAY_TMN_CODE,
  secureSecret: process.env.VNPAY_SECURE_SECRET,
  vnpayHost: process.env.VNPAY_HOST || "https://sandbox.vnpayment.vn",
  testMode: process.env.VNPAY_TEST_MODE !== "false",
  hashAlgorithm: process.env.VNPAY_HASH_ALGORITHM || "SHA512",
  enableLog: false,
  loggerFn: ignoreLogger,
});

module.exports = vnpay;
