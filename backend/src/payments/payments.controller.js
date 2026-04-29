const { ProductCode, VnpLocale, dateFormat, generateRandomString } = require("vnpay");
const vnpay = require("./vnpay.config");
const pool = require("../db");
const AppError = require("../utils/AppError");
const { getIo } = require("../socket");

const TERMINAL_PAYMENT_STATUSES = new Set(["paid", "failed"]);
const BLOCKED_ORDER_STATUSES_FOR_NEW_PAYMENT = new Set(["completed", "cancelled"]);

const getClientIp = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || "127.0.0.1";
};

const getVnpayReturnUrl = () =>
  process.env.VNPAY_RETURN_URL ||
  `${process.env.BACKEND_URL}/api/payments/vnpay/return`;

const getClientUrl = () => process.env.CLIENT_URL || "";

const getOrderCurrency = () => (process.env.ORDER_CURRENCY || "USD").toUpperCase();
const getExchangeRate = () => Number(process.env.VNPAY_EXCHANGE_RATE || 24000);
const getMinVnpayAmount = () => Number(process.env.VNPAY_MIN_AMOUNT || 10000);
const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const toVndAmount = (amount) => {
  const currency = getOrderCurrency();
  if (currency === "VND") {
    return Math.round(amount);
  }
  const rate = getExchangeRate();
  return Math.round(amount * rate);
};

const normalizePaidAmount = (rawAmount, expectedAmount) => {
  const parsed = Number(rawAmount);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  if (!Number.isFinite(Number(expectedAmount)) || Number(expectedAmount) <= 0) {
    return parsed;
  }

  const expected = Number(expectedAmount);
  const candidates = [parsed, parsed / 100];
  let best = candidates[0];
  let bestDiff = Math.abs(candidates[0] - expected);

  for (let i = 1; i < candidates.length; i += 1) {
    const candidateDiff = Math.abs(candidates[i] - expected);
    if (candidateDiff < bestDiff) {
      best = candidates[i];
      bestDiff = candidateDiff;
    }
  }

  const tolerance = Math.max(5, expected * 0.05);
  if (bestDiff > tolerance) return null;

  return Math.round(best * 100) / 100;
};

const validateConfig = () => {
  const missing = [];
  if (!process.env.VNPAY_TMN_CODE) missing.push("VNPAY_TMN_CODE");
  if (!process.env.VNPAY_SECURE_SECRET) missing.push("VNPAY_SECURE_SECRET");
  if (!process.env.VNPAY_RETURN_URL && !process.env.BACKEND_URL) {
    missing.push("VNPAY_RETURN_URL");
  }
  return missing;
};

const mapPaymentStatusFromVnpayResult = (result) => {
  const responseCode = result.vnp_ResponseCode || "";
  if (result.isSuccess) return "paid";
  if (responseCode === "24") return "failed"; 
  return "failed";
};

const resolveOrderStatus = (currentStatus, paymentStatus) => {
  if (paymentStatus === "paid") {
    if (currentStatus === "pending") return "confirmed";
    return currentStatus;
  }

  if (paymentStatus === "failed") {
    return currentStatus;
  }

  return currentStatus;
};

const applyPaymentResult = async ({ txnRef, paymentStatus, responseCode, paidAmount }) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    await connection.beginTransaction();
    transactionOpen = true;

    const [paymentRows] = await connection.query(
      `SELECT id, order_id, status, response_code, amount
       FROM payments
       WHERE txn_ref = ?
       FOR UPDATE`,
      [txnRef]
    );

    if (!paymentRows.length) {
      await connection.rollback();
      transactionOpen = false;
      return { found: false };
    }

    const payment = paymentRows[0];
    if (TERMINAL_PAYMENT_STATUSES.has(payment.status)) {
      await connection.commit();
      transactionOpen = false;
      return {
        found: true,
        alreadyFinal: true,
        orderId: payment.order_id,
        status: payment.status,
        responseCode: payment.response_code || responseCode || "",
      };
    }

    const [orderRows] = await connection.query(
      "SELECT id, status FROM orders WHERE id = ? FOR UPDATE",
      [payment.order_id]
    );

    if (!orderRows.length) {
      await connection.rollback();
      transactionOpen = false;
      return { found: false };
    }

    const normalizedAmount = normalizePaidAmount(paidAmount, payment.amount);
    if (paymentStatus === "paid" && normalizedAmount === null) {
      await connection.rollback();
      transactionOpen = false;
      return { found: true, amountMismatch: true, orderId: payment.order_id };
    }

    const previousOrderStatus = orderRows[0].status;
    const nextOrderStatus = resolveOrderStatus(previousOrderStatus, paymentStatus);
    const paidAt = paymentStatus === "paid" ? new Date() : null;

    // edge case: order da bi cancel ma VNPay van bao paid -> can refund tay
    if (paymentStatus === "paid" && previousOrderStatus === "cancelled") {
      console.warn(
        `[PAYMENT WARNING] Payment ${txnRef} succeeded but order ${payment.order_id} is already cancelled. Manual refund may be required.`
      );
    }

    if (nextOrderStatus === "cancelled" && previousOrderStatus !== "cancelled") {
      const [orderItems] = await connection.query(
        "SELECT book_id, quantity FROM order_items WHERE order_id = ?",
        [payment.order_id]
      );
      for (const item of orderItems) {
        await connection.query(
          "UPDATE books SET stock = stock + ? WHERE id = ?",
          [item.quantity, item.book_id]
        );
      }
    }

    await connection.query(
      `UPDATE payments
       SET status = ?,
           response_code = ?,
           amount = COALESCE(?, amount),
           updated_at = NOW()
       WHERE id = ?`,
      [paymentStatus, responseCode, normalizedAmount, payment.id]
    );

    await connection.query(
      `UPDATE orders
       SET payment_status = ?,
           status = ?,
           txn_ref = ?,
           paid_at = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [paymentStatus, nextOrderStatus, txnRef, paidAt, payment.order_id]
    );

    await connection.commit();
    transactionOpen = false;

    if (paymentStatus === "paid" && nextOrderStatus === "confirmed") {
        try {
            getIo().to("admin-room").emit("new-order", { id: payment.order_id, status: "confirmed", isPaymentUpdate: true });
        } catch (e) {
            console.error("Failed to emit socket notification:", e.message);
        }
    }

    if (paymentStatus === "paid" && previousOrderStatus === "cancelled") {
        try {
            getIo().to("admin-room").emit("payment-alert", {
              id: payment.order_id,
              message: `Payment ${txnRef} succeeded but order #${payment.order_id} is cancelled. Manual refund may be needed.`,
            });
        } catch (e) {
            console.error("Failed to emit payment alert:", e.message);
        }
    }

    return {
      found: true,
      alreadyFinal: false,
      orderId: payment.order_id,
      status: paymentStatus,
      responseCode,
    };
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
};

const getValidVnpayResult = (query) => {
  const result = vnpay.verifyReturnUrl(query);
  if (!result.isVerified) return null;
  return result;
};

const createVnpayPayment = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const missing = validateConfig();
    if (missing.length) {
      throw new AppError(
        `Missing VNPay config: ${missing.join(", ")}`,
        500,
        "VNPAY_CONFIG_MISSING"
      );
    }

    const orderId = Number(req.body.orderId);
    const authenticatedEmail = normalizeEmail(req.authUser?.email);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError("Valid orderId is required", 400, "INVALID_ORDER_ID");
    }
    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    await connection.beginTransaction();
    transactionOpen = true;

    const [orderRows] = await connection.query(
      `SELECT id, email, total_price, status, payment_status, payment_method, txn_ref
       FROM orders
       WHERE id = ?
       FOR UPDATE`,
      [orderId]
    );

    if (!orderRows.length) {
      throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    }

    const order = orderRows[0];

    if (normalizeEmail(order.email) !== authenticatedEmail) {
      throw new AppError(
        "You can only create VNPay payments for your own orders",
        403,
        "ORDER_ACCESS_DENIED"
      );
    }

    if (order.payment_status === "paid") {
      throw new AppError(
        "Order has already been paid",
        409,
        "ORDER_ALREADY_PAID"
      );
    }

    if (
      BLOCKED_ORDER_STATUSES_FOR_NEW_PAYMENT.has(order.status) &&
      order.payment_status !== "pending"
    ) {
      throw new AppError(
        `Cannot create payment for order status: ${order.status}`,
        409,
        "ORDER_STATUS_BLOCKS_PAYMENT"
      );
    }

    const amount = Number(order.total_price);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError("Invalid order total", 400, "INVALID_ORDER_TOTAL");
    }

    const amountVnd = toVndAmount(amount);
    const minAmount = getMinVnpayAmount();
    if (!Number.isFinite(amountVnd) || amountVnd < minAmount) {
      throw new AppError(
        `VNPay amount must be at least ${minAmount} VND`,
        400,
        "VNPAY_AMOUNT_TOO_LOW"
      );
    }

    let txnRef = null;
    let reused = false;

    if (order.payment_status === "pending" && order.txn_ref) {
      const [pendingRows] = await connection.query(
        `SELECT id, status
         FROM payments
         WHERE order_id = ? AND txn_ref = ?
         ORDER BY id DESC
         LIMIT 1
         FOR UPDATE`,
        [order.id, order.txn_ref]
      );

      if (pendingRows.length && pendingRows[0].status === "pending") {
        txnRef = order.txn_ref;
        reused = true;
      }
    }

    if (!txnRef) {
      txnRef = `${order.id}-${generateRandomString(6)}`;
      await connection.query(
        `INSERT INTO payments (order_id, txn_ref, amount, status)
         VALUES (?, ?, ?, 'pending')`,
        [order.id, txnRef, amountVnd]
      );
    }

    await connection.query(
      `UPDATE orders
       SET payment_method = 'vnpay',
           payment_status = 'pending',
           txn_ref = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [txnRef, order.id]
    );

    await connection.commit();
    transactionOpen = false;

    const now = new Date();
    const expireDate = new Date(now.getTime() + 15 * 60 * 1000);
    const returnUrl = getVnpayReturnUrl();
    const paymentUrl = vnpay.buildPaymentUrl({
      vnp_Amount: amountVnd,
      vnp_TxnRef: txnRef,
      vnp_OrderInfo: `Payment for order #${order.id}`,
      vnp_IpAddr: getClientIp(req),
      vnp_OrderType: ProductCode.Other,
      vnp_ReturnUrl: returnUrl,
      vnp_Locale: VnpLocale.VN,
      vnp_CreateDate: dateFormat(now),
      vnp_ExpireDate: dateFormat(expireDate),
    });

    return res.status(200).json({
      orderId: order.id,
      txnRef,
      reused,
      paymentUrl,
    });
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
};

const handleVnpayReturn = async (req, res) => {
  try {
    const result = getValidVnpayResult(req.query);
    if (!result) {
      const clientUrl = getClientUrl();
      if (clientUrl) {
        return res.redirect(`${clientUrl}/payment-result?status=invalid`);
      }
      return res.status(400).json({ message: "Invalid checksum" });
    }

    const txnRef = result.vnp_TxnRef;
    if (!txnRef) {
      const clientUrl = getClientUrl();
      if (clientUrl) {
        return res.redirect(`${clientUrl}/payment-result?status=invalid`);
      }
      return res.status(400).json({ message: "Missing transaction reference" });
    }

    const responseCode = result.vnp_ResponseCode || "";
    const paymentStatus = mapPaymentStatusFromVnpayResult(result);
    const processed = await applyPaymentResult({
      txnRef,
      paymentStatus,
      responseCode,
      paidAmount: result.vnp_Amount,
    });

    if (!processed.found) {
      const clientUrl = getClientUrl();
      if (clientUrl) {
        return res.redirect(`${clientUrl}/payment-result?status=not_found`);
      }
      return res.status(404).json({ message: "Payment not found" });
    }

    if (processed.amountMismatch) {
      const clientUrl = getClientUrl();
      if (clientUrl) {
        return res.redirect(`${clientUrl}/payment-result?status=amount_mismatch`);
      }
      return res.status(400).json({ message: "Amount mismatch" });
    }

    const status = processed.status;
    const finalResponseCode = processed.responseCode || responseCode;

    const clientUrl = getClientUrl();
    if (clientUrl) {
      const url = new URL(`${clientUrl}/payment-result`);
      url.searchParams.set("status", status);
      url.searchParams.set("orderId", processed.orderId);
      url.searchParams.set("txnRef", txnRef);
      url.searchParams.set("code", finalResponseCode);
      if (processed.alreadyFinal) {
        url.searchParams.set("replayed", "1");
      }
      return res.redirect(url.toString());
    }

    return res.status(200).json({
      orderId: processed.orderId,
      status,
      responseCode: finalResponseCode,
      txnRef,
      replayed: Boolean(processed.alreadyFinal),
    });
  } catch (error) {
    console.error("VNPay return failed:", error);
    const clientUrl = getClientUrl();
    if (clientUrl) {
      return res.redirect(`${clientUrl}/payment-result?status=error`);
    }
    return res.status(500).json({ message: "Failed to handle VNPay return" });
  }
};

const handleVnpayIpn = async (req, res) => {
  try {
    const result = getValidVnpayResult(req.query);
    if (!result) {
      return res.status(200).json({ RspCode: "97", Message: "Invalid checksum" });
    }

    const txnRef = result.vnp_TxnRef;
    if (!txnRef) {
      return res.status(200).json({ RspCode: "01", Message: "Order not found" });
    }

    const processed = await applyPaymentResult({
      txnRef,
      paymentStatus: mapPaymentStatusFromVnpayResult(result),
      responseCode: result.vnp_ResponseCode || "",
      paidAmount: result.vnp_Amount,
    });

    if (!processed.found) {
      return res.status(200).json({ RspCode: "01", Message: "Order not found" });
    }

    if (processed.amountMismatch) {
      return res.status(200).json({ RspCode: "04", Message: "Invalid amount" });
    }

    return res.status(200).json({ RspCode: "00", Message: "Confirm Success" });
  } catch (error) {
    console.error("VNPay IPN failed:", error);
    return res.status(200).json({ RspCode: "99", Message: "Unknown error" });
  }
};

module.exports = {
  createVnpayPayment,
  handleVnpayReturn,
  handleVnpayIpn,
};
