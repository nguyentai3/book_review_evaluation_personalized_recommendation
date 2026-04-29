const pool = require("../db");
const AppError = require("../utils/AppError");
const { getIo } = require("../socket");
const { invalidateCollab, invalidatePopularity } = require("../recommender/itemRecommender");
const { invalidateUserProfile } = require("../recommender/cache");
const {
  normalizeNumber,
  mapOrderRow,
  fetchOrderItemsByOrderIds,
  fetchDeliveriesByOrderIds,
  fetchShippingAddressesByOrderIds,
  hydrateOrdersWithItems,
  fetchBookPrices,
  upsertUserFromOrder,
  createShippingAddressFromOrder,
} = require("./order.service");

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const createAOrder = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const { name, email, address, phone, items, paymentMethod } = req.body;
    const authenticatedEmail = normalizeEmail(req.authUser?.email);
    const orderEmail = normalizeEmail(email);

    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    if (orderEmail !== authenticatedEmail) {
      throw new AppError("You can only create orders for your own account", 403, "ORDER_ACCESS_DENIED");
    }

    const [existingUsers] = await connection.query(
      "SELECT status FROM users WHERE email = ? LIMIT 1",
      [authenticatedEmail]
    );
    if (existingUsers.length && existingUsers[0].status === "blocked") {
      return res.status(403).json({ message: "Your account has been restricted and you cannot place orders. Please contact support for more information.", code: "USER_BLOCKED" });
    }

    const normalizedItems = (Array.isArray(items) ? items : [])
      .map((item) => ({
        bookId: Number(item.bookId ?? item.book_id ?? item.id),
        quantity: Math.max(1, Number(item.quantity || 1)),
        price: normalizeNumber(item.price),
      }))
      .filter((item) => Number.isFinite(item.bookId));

    if (!normalizedItems.length) {
      return res.status(400).json({ message: "Order items are required" });
    }

    const uniqueBookIds = Array.from(new Set(normalizedItems.map((item) => item.bookId)));
    const priceMap = await fetchBookPrices(uniqueBookIds, connection);

    const missingBookIds = uniqueBookIds.filter((bookId) => priceMap[bookId] === undefined);
    if (missingBookIds.length) {
      return res.status(400).json({
        message: `Invalid book ids: ${missingBookIds.join(", ")}`,
      });
    }

    const finalItems = normalizedItems.map((item) => ({
      ...item,
      price: priceMap[item.bookId],
    }));

    const orderTotal = finalItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    if (!orderTotal || orderTotal <= 0) {
      return res.status(400).json({ message: "Invalid order total" });
    }

    const method = paymentMethod === "vnpay" ? "vnpay" : "cod";

    await connection.beginTransaction();
    transactionOpen = true;

    const [stockRows] = await connection.query(
      "SELECT id, title, stock FROM books WHERE id IN (?) FOR UPDATE",
      [uniqueBookIds]
    );
    const stockMap = new Map();
    stockRows.forEach(row => stockMap.set(row.id, { title: row.title, stock: row.stock }));

    for (const item of finalItems) {
      const bookData = stockMap.get(item.bookId);
      if (!bookData || bookData.stock < item.quantity) {
        throw new AppError(
          `Insufficient stock for book: ${bookData?.title || item.bookId}. Available: ${bookData?.stock || 0}, Requested: ${item.quantity}`,
          400,
          "INSUFFICIENT_STOCK"
        );
      }
    }

    const stockUpdateValues = finalItems.map(item => [item.quantity, item.bookId]);
    for (const [qty, bId] of stockUpdateValues) {
      await connection.query("UPDATE books SET stock = stock - ? WHERE id = ?", [qty, bId]);
    }

    const userId =
      (await upsertUserFromOrder({ name, email: authenticatedEmail, phone }, connection)) ||
      null;
    const shippingAddressId = await createShippingAddressFromOrder(
      { userId, name, email: authenticatedEmail, phone, address },
      connection
    );

    const [result] = await connection.query(
      `INSERT INTO orders
        (user_id, shipping_address_id, name, email, address, phone, total_price, status, payment_status, payment_method)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?)`,
      [
        userId,
        shippingAddressId,
        name,
        authenticatedEmail,
        JSON.stringify(address || {}),
        phone,
        orderTotal,
        method,
      ]
    );

    const orderId = result.insertId;
    const values = finalItems.map((item) => [
      orderId,
      item.bookId,
      item.quantity,
      item.price,
    ]);

    await connection.query(
      "INSERT INTO order_items (order_id, book_id, quantity, price) VALUES ?",
      [values]
    );
    await connection.query(
      `INSERT INTO deliveries (order_id, status)
       VALUES (?, 'pending')`,
      [orderId]
    );

    if (userId) {
      await connection.query(
        `DELETE ci
         FROM cart_items ci
         INNER JOIN carts c ON c.id = ci.cart_id
         WHERE c.user_id = ?`,
        [userId]
      );
    }

    await connection.commit();
    transactionOpen = false;

    invalidateCollab();
    invalidatePopularity();
    invalidateUserProfile();

    const [rows] = await connection.query("SELECT * FROM orders WHERE id = ?", [
      orderId,
    ]);
    const savedOrder = rows[0] ? mapOrderRow(rows[0]) : null;
    const itemsByOrder = await fetchOrderItemsByOrderIds([orderId], connection);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds([orderId], connection);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds(
      [orderId],
      connection
    );
    const response = hydrateOrdersWithItems(
      [savedOrder],
      itemsByOrder,
      deliveriesByOrder,
      shippingAddressesByOrder
    );

    if (!response.length) {
      return res.status(500).json({ message: "Failed to load created order" });
    }

    try {
      getIo().to("admin-room").emit("new-order", response[0]);
    } catch (e) {
      console.error("Failed to emit socket notification:", e.message);
    }

    return res.status(200).json(response[0]);
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    console.error("Error creating order", error);
    throw error;
  } finally {
    connection.release();
  }
};

const getOrderByEmail = async (req, res) => {
  try {
    const { email } = req.params;
    const authenticatedEmail = normalizeEmail(req.authUser?.email);

    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    if (normalizeEmail(email) !== authenticatedEmail) {
      throw new AppError("You can only view your own orders", 403, "ORDER_ACCESS_DENIED");
    }

    const [rows] = await pool.query(
      "SELECT * FROM orders WHERE email = ? ORDER BY created_at DESC",
      [authenticatedEmail]
    );
    const orders = rows.map(mapOrderRow);
    const orderIds = orders.map((order) => order._id);
    const itemsByOrder = await fetchOrderItemsByOrderIds(orderIds);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds(orderIds);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds(orderIds);
    const withItems = hydrateOrdersWithItems(
      orders,
      itemsByOrder,
      deliveriesByOrder,
      shippingAddressesByOrder
    );

    return res.status(200).json(withItems);
  } catch (error) {
    console.error("Error fetching orders", error);
    throw error;
  }
};

const getMyOrders = async (req, res) => {
  try {
    const authenticatedEmail = normalizeEmail(req.authUser?.email);

    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    const [rows] = await pool.query(
      "SELECT * FROM orders WHERE email = ? ORDER BY created_at DESC",
      [authenticatedEmail]
    );
    const orders = rows.map(mapOrderRow);
    const orderIds = orders.map((order) => order._id);
    const itemsByOrder = await fetchOrderItemsByOrderIds(orderIds);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds(orderIds);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds(orderIds);
    const withItems = hydrateOrdersWithItems(
      orders,
      itemsByOrder,
      deliveriesByOrder,
      shippingAddressesByOrder
    );

    return res.status(200).json(withItems);
  } catch (error) {
    console.error("Error fetching orders", error);
    throw error;
  }
};

const cancelMyOrder = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    const authenticatedEmail = normalizeEmail(req.authUser?.email);
    if (!authenticatedEmail) {
      throw new AppError("Missing user email", 401, "AUTH_EMAIL_REQUIRED");
    }

    const orderId = Number(req.params.id);
    if (!Number.isFinite(orderId)) {
      throw new AppError("Invalid order ID", 400, "INVALID_ORDER_ID");
    }

    const cancelReason = (req.body.cancelReason || "").trim();
    if (!cancelReason) {
      throw new AppError("Cancellation reason is required", 400, "CANCEL_REASON_REQUIRED");
    }

    const [rows] = await connection.query(
      "SELECT id, email, status, payment_status FROM orders WHERE id = ? LIMIT 1",
      [orderId]
    );
    if (!rows.length) {
      throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    }

    const order = rows[0];
    if (normalizeEmail(order.email) !== authenticatedEmail) {
      throw new AppError("You can only cancel your own orders", 403, "ORDER_ACCESS_DENIED");
    }

    if (order.status !== "pending") {
      throw new AppError(
        "Only pending orders can be cancelled. Please contact support for other statuses.",
        400,
        "CANCEL_NOT_ALLOWED"
      );
    }

    await connection.beginTransaction();
    transactionOpen = true;

    const [items] = await connection.query(
      "SELECT book_id, quantity FROM order_items WHERE order_id = ?",
      [orderId]
    );
    for (const item of items) {
      await connection.query("UPDATE books SET stock = stock + ? WHERE id = ?", [item.quantity, item.book_id]);
    }

    const newPaymentStatus = order.payment_status === "paid" ? "refunded" : order.payment_status;

    await connection.query(
      `UPDATE orders SET status = 'cancelled', payment_status = ?, cancel_reason = ?, updated_at = NOW() WHERE id = ?`,
      [newPaymentStatus, cancelReason, orderId]
    );
    await connection.query(
      `UPDATE deliveries SET status = 'cancelled', shipped_at = NULL, delivered_at = NULL WHERE order_id = ?`,
      [orderId]
    );

    await connection.commit();
    transactionOpen = false;

    invalidateCollab();
    invalidatePopularity();
    invalidateUserProfile();

    const [updatedRows] = await connection.query("SELECT * FROM orders WHERE id = ?", [orderId]);
    const updatedOrder = updatedRows[0] ? mapOrderRow(updatedRows[0]) : null;
    const itemsByOrder = await fetchOrderItemsByOrderIds([orderId], connection);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds([orderId], connection);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds([orderId], connection);
    const response = hydrateOrdersWithItems([updatedOrder], itemsByOrder, deliveriesByOrder, shippingAddressesByOrder);

    try {
      getIo().to("admin-room").emit("order-cancelled", response[0]);
    } catch (_) {}

    return res.status(200).json({ message: "Order cancelled successfully", order: response[0] });
  } catch (error) {
    if (transactionOpen) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

module.exports = {
  createAOrder,
  getOrderByEmail,
  getMyOrders,
  cancelMyOrder,
};
