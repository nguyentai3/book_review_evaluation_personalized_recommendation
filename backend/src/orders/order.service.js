const pool = require("../db");

const parseJson = (value) => {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch (error) {
      return null;
    }
  }
  return value;
};

const normalizeNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const normalizeText = (value, fallback = null) => {
  const normalized = String(value || "").trim();
  return normalized || fallback;
};

const mapShippingAddress = (row) => ({
  id: row.shipping_address_id,
  userId: row.shipping_user_id ?? null,
  recipientName: row.recipient_name,
  recipientEmail: row.recipient_email,
  phone: row.shipping_phone,
  line1: row.line1,
  city: row.city,
  region: row.region,
  postalCode: row.postal_code,
  country: row.country,
  rawAddress: parseJson(row.raw_address),
  createdAt: row.shipping_created_at,
  updatedAt: row.shipping_updated_at,
});

const mapOrderRow = (row) => ({
  _id: row.id,
  userId: row.user_id ?? null,
  shippingAddressId: row.shipping_address_id ?? null,
  name: row.name,
  email: row.email,
  address: parseJson(row.address),
  phone: row.phone,
  totalPrice: row.total_price,
  status: row.status,
  paymentStatus: row.payment_status,
  paymentMethod: row.payment_method,
  txnRef: row.txn_ref,
  cancelReason: row.cancel_reason || null,
  paidAt: row.paid_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapOrderItemRow = (row) => ({
  bookId: row.book_id,
  quantity: row.quantity,
  price: row.price,
  title: row.title,
  coverImage: row.cover_image,
});

const mapDeliveryRow = (row) => ({
  orderId: row.order_id,
  status: row.status || "pending",
  carrier: row.carrier || null,
  trackingCode: row.tracking_code || null,
  note: row.note || null,
  estimatedDeliveryAt: row.estimated_delivery_at,
  shippedAt: row.shipped_at,
  deliveredAt: row.delivered_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const fetchOrderItemsByOrderIds = async (orderIds, connection = pool) => {
  if (!orderIds.length) return {};
  const [rows] = await connection.query(
    `SELECT oi.order_id, oi.book_id, oi.quantity, oi.price,
            b.title, b.cover_image
     FROM order_items oi
     LEFT JOIN books b ON b.id = oi.book_id
     WHERE oi.order_id IN (?)`,
    [orderIds]
  );

  return rows.reduce((acc, row) => {
    if (!acc[row.order_id]) acc[row.order_id] = [];
    acc[row.order_id].push(mapOrderItemRow(row));
    return acc;
  }, {});
};

const fetchDeliveriesByOrderIds = async (orderIds, connection = pool) => {
  if (!orderIds.length) return {};
  const [rows] = await connection.query(
    `SELECT order_id, status, carrier, tracking_code, note,
            estimated_delivery_at, shipped_at, delivered_at,
            created_at, updated_at
     FROM deliveries
     WHERE order_id IN (?)`,
    [orderIds]
  );

  return rows.reduce((acc, row) => {
    acc[row.order_id] = mapDeliveryRow(row);
    return acc;
  }, {});
};

const fetchShippingAddressesByOrderIds = async (orderIds, connection = pool) => {
  if (!orderIds.length) return {};
  const [rows] = await connection.query(
    `SELECT
        o.id AS order_id,
        sa.id AS shipping_address_id,
        sa.user_id AS shipping_user_id,
        sa.recipient_name,
        sa.recipient_email,
        sa.phone AS shipping_phone,
        sa.line1,
        sa.city,
        sa.region,
        sa.postal_code,
        sa.country,
        sa.raw_address,
        sa.created_at AS shipping_created_at,
        sa.updated_at AS shipping_updated_at
     FROM orders o
     LEFT JOIN shipping_addresses sa ON sa.id = o.shipping_address_id
     WHERE o.id IN (?)`,
    [orderIds]
  );

  return rows.reduce((acc, row) => {
    acc[row.order_id] = row.shipping_address_id ? mapShippingAddress(row) : null;
    return acc;
  }, {});
};

const hydrateOrdersWithItems = (
  orders,
  itemsByOrder,
  deliveriesByOrder = {},
  shippingAddressesByOrder = {}
) =>
  orders.filter(Boolean).map((order) => {
    const items = itemsByOrder[order._id] || [];
    const itemsCount = items.reduce((sum, item) => sum + item.quantity, 0);
    return {
      ...order,
      items,
      itemsCount,
      delivery: deliveriesByOrder[order._id] || null,
      shippingAddress: shippingAddressesByOrder[order._id] || null,
      productIds: items.map((item) => item.bookId),
    };
  });

const fetchBookPrices = async (bookIds, connection) => {
  if (!bookIds.length) return {};
  const [rows] = await connection.query(
    "SELECT id, new_price FROM books WHERE id IN (?)",
    [bookIds]
  );
  return rows.reduce((acc, row) => {
    acc[row.id] = normalizeNumber(row.new_price);
    return acc;
  }, {});
};

const upsertUserFromOrder = async (user, connection) => {
  const email = user.email ? String(user.email).trim() : "";
  if (!email) return null;

  const name = user.name ? String(user.name).trim() : null;
  const phone = user.phone ? String(user.phone).trim() : null;

  await connection.query(
    `INSERT INTO users (name, email, phone, status, last_login_at)
     VALUES (?, ?, ?, 'active', NOW())
     ON DUPLICATE KEY UPDATE
       name = COALESCE(NULLIF(VALUES(name), ''), name),
       phone = COALESCE(NULLIF(VALUES(phone), ''), phone),
       status = CASE WHEN status = 'blocked' THEN status ELSE 'active' END,
       last_login_at = NOW()`,
    [name, email, phone]
  );

  const [[row]] = await connection.query(
    "SELECT id FROM users WHERE email = ? LIMIT 1",
    [email]
  );
  return row?.id ?? null;
};

const createShippingAddressFromOrder = async (
  { userId, name, email, phone, address },
  connection
) => {
  const payload = parseJson(address) || {};

  const line1 =
    normalizeText(payload.line1) ||
    normalizeText(payload.address) ||
    normalizeText(payload.street);
  const city = normalizeText(payload.city);
  const region =
    normalizeText(payload.region) ||
    normalizeText(payload.state) ||
    normalizeText(payload.province);
  const postalCode =
    normalizeText(payload.postal_code) ||
    normalizeText(payload.postalCode) ||
    normalizeText(payload.zipcode) ||
    normalizeText(payload.zip);
  const country =
    normalizeText(payload.country) ||
    normalizeText(payload.countryRegion);

  const [result] = await connection.query(
    `INSERT INTO shipping_addresses
      (user_id, recipient_name, recipient_email, phone, line1, city, region, postal_code, country, raw_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      normalizeText(name, "User"),
      normalizeText(email),
      normalizeText(phone, "N/A"),
      line1,
      city,
      region,
      postalCode,
      country,
      JSON.stringify(payload),
    ]
  );

  return result.insertId;
};

module.exports = {
  normalizeNumber,
  mapOrderRow,
  fetchOrderItemsByOrderIds,
  fetchDeliveriesByOrderIds,
  fetchShippingAddressesByOrderIds,
  hydrateOrdersWithItems,
  fetchBookPrices,
  upsertUserFromOrder,
  createShippingAddressFromOrder,
};
