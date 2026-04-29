const allowedOrderStatuses = new Set([
  "pending",
  "confirmed",
  "shipped",
  "completed",
  "cancelled",
]);

const allowedPaymentStatuses = new Set(["pending", "paid", "failed", "refunded"]);
const allowedDeliveryStatuses = new Set([
  "pending",
  "processing",
  "delivered",
  "cancelled",
]);
const allowedUserStatuses = new Set(["active", "blocked"]);
const allowedPaymentMethods = new Set(["cod", "vnpay"]);

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : "";

const normalizeInt = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.trunc(num);
};

const normalizeNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const validateNumericIdParam = (key = "id") => (req, res, next) => {
  const parsed = normalizeInt(req.params[key]);
  if (!parsed || parsed <= 0) {
    return res.status(400).json({ message: `Invalid ${key}` });
  }
  req.params[key] = String(parsed);
  return next();
};

const validateEmailParam = (key = "email") => (req, res, next) => {
  const email = normalizeString(req.params[key]);
  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({ message: `Invalid ${key}` });
  }
  req.params[key] = email;
  return next();
};

const validateAdminLogin = (req, res, next) => {
  const username = normalizeString(req.body.username);
  const password = normalizeString(req.body.password);

  if (!username || !password) {
    return res.status(400).json({ message: "Username and password are required" });
  }

  req.body.username = username;
  req.body.password = password;
  return next();
};

const validateCreateBook = (req, res, next) => {
  const {
    title,
    description,
    category,
    coverImage,
    newPrice,
    trending,
  } = req.body;

  if (
    !isNonEmptyString(title) ||
    !isNonEmptyString(description) ||
    !isNonEmptyString(category) ||
    !isNonEmptyString(coverImage)
  ) {
    return res.status(400).json({ message: "Missing required book fields" });
  }

  const newPriceValue = normalizeNumber(newPrice);
  const stockValue =
    req.body.stock === undefined ? 100 : normalizeInt(req.body.stock);

  if (newPriceValue === null || newPriceValue < 0) {
    return res.status(400).json({ message: "Invalid book price" });
  }
  if (stockValue === null || stockValue < 0) {
    return res.status(400).json({ message: "Invalid book stock" });
  }

  req.body = {
    ...req.body,
    title: normalizeString(title),
    description: normalizeString(description),
    author: normalizeString(req.body.author || ""),
    category: normalizeString(category),
    coverImage: normalizeString(coverImage),
    newPrice: newPriceValue,
    stock: stockValue,
    trending: Boolean(trending),
  };

  return next();
};

const validateUpdateBook = (req, res, next) => {
  const allowed = [
    "title",
    "description",
    "author",
    "category",
    "coverImage",
    "newPrice",
    "stock",
    "trending",
  ];

  const keys = Object.keys(req.body || {}).filter((key) => allowed.includes(key));
  if (!keys.length) {
    return res.status(400).json({ message: "No valid fields to update" });
  }

  const nextBody = { ...req.body };

  if (nextBody.title !== undefined && !isNonEmptyString(nextBody.title)) {
    return res.status(400).json({ message: "Invalid title" });
  }
  if (nextBody.description !== undefined && !isNonEmptyString(nextBody.description)) {
    return res.status(400).json({ message: "Invalid description" });
  }
  if (nextBody.category !== undefined && !isNonEmptyString(nextBody.category)) {
    return res.status(400).json({ message: "Invalid category" });
  }
  if (nextBody.coverImage !== undefined && !isNonEmptyString(nextBody.coverImage)) {
    return res.status(400).json({ message: "Invalid cover image" });
  }
  if (nextBody.newPrice !== undefined) {
    const value = normalizeNumber(nextBody.newPrice);
    if (value === null || value < 0) {
      return res.status(400).json({ message: "Invalid new price" });
    }
    nextBody.newPrice = value;
  }
  if (nextBody.stock !== undefined) {
    const value = normalizeInt(nextBody.stock);
    if (value === null || value < 0) {
      return res.status(400).json({ message: "Invalid stock" });
    }
    nextBody.stock = value;
  }
  if (nextBody.trending !== undefined) {
    nextBody.trending = Boolean(nextBody.trending);
  }

  if (nextBody.title !== undefined) nextBody.title = normalizeString(nextBody.title);
  if (nextBody.description !== undefined) nextBody.description = normalizeString(nextBody.description);
  if (nextBody.author !== undefined) nextBody.author = normalizeString(nextBody.author);
  if (nextBody.category !== undefined) nextBody.category = normalizeString(nextBody.category);
  if (nextBody.coverImage !== undefined) nextBody.coverImage = normalizeString(nextBody.coverImage);

  req.body = nextBody;
  return next();
};

const validateCreateOrder = (req, res, next) => {
  const name = normalizeString(req.body.name);
  const email = normalizeString(req.authUser?.email || req.body.email);
  const phone = normalizeString(req.body.phone);
  const paymentMethod = normalizeString(req.body.paymentMethod || "cod").toLowerCase();

  if (!name || !email || !phone) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (!emailRegex.test(email)) {
    return res.status(400).json({ message: "Invalid email" });
  }

  if (!allowedPaymentMethods.has(paymentMethod)) {
    return res.status(400).json({ message: "Invalid payment method" });
  }

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  if (!rawItems.length) {
    return res.status(400).json({ message: "Order items are required" });
  }

  const items = [];
  for (const rawItem of rawItems) {
    const bookId = normalizeInt(rawItem?.bookId ?? rawItem?.book_id ?? rawItem?.id);
    const quantity = normalizeInt(rawItem?.quantity ?? 1);
    const price = normalizeNumber(rawItem?.price ?? 0);

    if (!bookId || bookId <= 0) {
      return res.status(400).json({ message: "Invalid order item bookId" });
    }

    if (!quantity || quantity <= 0) {
      return res.status(400).json({ message: "Invalid order item quantity" });
    }

    items.push({
      bookId,
      quantity,
      price: price && price > 0 ? price : 0,
    });
  }

  req.body = {
    ...req.body,
    name,
    email,
    phone,
    paymentMethod,
    address: typeof req.body.address === "object" && req.body.address !== null ? req.body.address : {},
    items,
  };

  return next();
};

const validateAdminOrderUpdate = (req, res, next) => {
  const {
    status,
    paymentStatus,
    deliveryStatus,
    trackingCode,
    carrier,
    note,
    estimatedDeliveryAt,
  } = req.body || {};

  const hasAnyField =
    status !== undefined ||
    paymentStatus !== undefined ||
    deliveryStatus !== undefined ||
    trackingCode !== undefined ||
    carrier !== undefined ||
    note !== undefined ||
    estimatedDeliveryAt !== undefined;

  if (!hasAnyField) {
    return res.status(400).json({ message: "No fields to update" });
  }

  if (status !== undefined && !allowedOrderStatuses.has(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  if (paymentStatus !== undefined && !allowedPaymentStatuses.has(paymentStatus)) {
    return res.status(400).json({ message: "Invalid payment status" });
  }

  if (deliveryStatus !== undefined && !allowedDeliveryStatuses.has(deliveryStatus)) {
    return res.status(400).json({ message: "Invalid delivery status" });
  }

  const nextBody = {};

  if (status !== undefined) nextBody.status = status;
  if (paymentStatus !== undefined) nextBody.paymentStatus = paymentStatus;
  if (deliveryStatus !== undefined) nextBody.deliveryStatus = deliveryStatus;

  if (trackingCode !== undefined) {
    const value = String(trackingCode || "").trim();
    if (value.length > 120) {
      return res.status(400).json({ message: "Tracking code is too long" });
    }
    nextBody.trackingCode = value || null;
  }

  if (carrier !== undefined) {
    const value = String(carrier || "").trim();
    if (value.length > 120) {
      return res.status(400).json({ message: "Carrier is too long" });
    }
    nextBody.carrier = value || null;
  }

  if (note !== undefined) {
    const value = String(note || "").trim();
    if (value.length > 1000) {
      return res.status(400).json({ message: "Note is too long" });
    }
    nextBody.note = value || null;
  }

  if (estimatedDeliveryAt !== undefined) {
    if (estimatedDeliveryAt === null || String(estimatedDeliveryAt).trim() === "") {
      nextBody.estimatedDeliveryAt = null;
    } else {
      const date = new Date(estimatedDeliveryAt);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ message: "Invalid estimated delivery date" });
      }
      nextBody.estimatedDeliveryAt = date;
    }
  }

  req.body = nextBody;
  return next();
};

const validateCreateReview = (req, res, next) => {
  const authEmail = normalizeString(req.authUser?.email || "");
  const authName = normalizeString(req.authUser?.name || "");
  const userEmail = authEmail || normalizeString(req.body.userEmail);
  const fallbackName = userEmail ? userEmail.split("@")[0] : "";
  const userName =
    normalizeString(req.body.userName) || authName || fallbackName;
  const title = normalizeString(req.body.title || "");
  const body = normalizeString(req.body.body);
  const rating = normalizeInt(req.body.rating);

  if (!userName || !userEmail || !body) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (!emailRegex.test(userEmail)) {
    return res.status(400).json({ message: "Invalid email" });
  }

  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ message: "Invalid rating value" });
  }

  req.body = {
    ...req.body,
    userName,
    userEmail,
    title,
    body,
    rating,
  };

  return next();
};

const validateUserSync = (req, res, next) => {
  const authEmail = normalizeString(req.authUser?.email || "");
  const bodyEmail = normalizeString(req.body?.email || "");
  const email = authEmail || bodyEmail;

  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({ message: "Email is required" });
  }

  if (!req.body || typeof req.body !== "object") {
    req.body = {};
  }

  req.body.email = email;
  return next();
};

const validateCreateUser = (req, res, next) => {
  const email = normalizeString(req.body.email);
  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({ message: "Valid email is required" });
  }

  const status = normalizeString(req.body.status || "active").toLowerCase();
  if (!allowedUserStatuses.has(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  req.body = {
    ...req.body,
    email,
    name: normalizeString(req.body.name || "") || null,
    phone: normalizeString(req.body.phone || "") || null,
    status,
  };

  return next();
};

const validateUpdateUser = (req, res, next) => {
  const hasName = req.body.name !== undefined;
  const hasPhone = req.body.phone !== undefined;
  const hasStatus = req.body.status !== undefined;
  const hasPassword = req.body.password !== undefined;
  const hasLiftReviewBan = req.body.liftReviewBan !== undefined;

  if (!hasName && !hasPhone && !hasStatus && !hasPassword && !hasLiftReviewBan) {
    return res.status(400).json({ message: "No fields to update" });
  }

  const nextBody = { ...req.body };

  if (hasStatus) {
    const status = normalizeString(req.body.status).toLowerCase();
    if (!allowedUserStatuses.has(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }
    nextBody.status = status;
  }

  if (hasName) nextBody.name = normalizeString(req.body.name) || null;
  if (hasPhone) nextBody.phone = normalizeString(req.body.phone) || null;

  req.body = nextBody;
  return next();
};

const validateCreateVnpayPayment = (req, res, next) => {
  const orderId = normalizeInt(req.body?.orderId);
  if (!orderId || orderId <= 0) {
    return res.status(400).json({ message: "Valid orderId is required" });
  }

  req.body.orderId = orderId;
  return next();
};

module.exports = {
  validateNumericIdParam,
  validateEmailParam,
  validateAdminLogin,
  validateCreateBook,
  validateUpdateBook,
  validateCreateOrder,
  validateAdminOrderUpdate,
  validateCreateReview,
  validateUserSync,
  validateCreateUser,
  validateUpdateUser,
  validateCreateVnpayPayment,
};
