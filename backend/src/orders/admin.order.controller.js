const pool = require("../db");
const { invalidateCollab, invalidatePopularity } = require("../recommender/itemRecommender");
const { invalidateUserProfile } = require("../recommender/cache");
const {
  mapOrderRow,
  fetchOrderItemsByOrderIds,
  fetchDeliveriesByOrderIds,
  fetchShippingAddressesByOrderIds,
} = require("./order.service");

const allowedOrderTransitions = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["completed", "cancelled"],
  completed: [],          
  cancelled: [],          
};

const allowedPaymentTransitions = {
  pending: ["paid", "failed"],
  paid: ["refunded"],         
  failed: ["pending"],        
  refunded: [],               
};

const allowedDeliveryTransitions = {
  pending: ["processing", "cancelled"],
  processing: ["delivered", "cancelled"],
  delivered: [],          
  cancelled: [],          
};

const orderStatusToDeliveryStatus = {
  pending: "pending",
  confirmed: "processing",
  shipped: "processing",
  completed: "delivered",
  cancelled: "cancelled",
};

const withOrderItems = (
  order,
  itemsByOrder,
  deliveriesByOrder,
  shippingAddressesByOrder
) => {
  if (!order) return null;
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
};

const buildFilters = (query) => {
  const filters = [];
  const values = [];

  if (query.status) {
    filters.push("orders.status = ?");
    values.push(query.status);
  }

  if (query.paymentStatus) {
    filters.push("orders.payment_status = ?");
    values.push(query.paymentStatus);
  }

  if (query.deliveryStatus) {
    filters.push("COALESCE(d.status, 'pending') = ?");
    values.push(query.deliveryStatus);
  }

  if (query.email) {
    filters.push("orders.email = ?");
    values.push(query.email);
  }

  if (query.search) {
    const term = `%${query.search}%`;
    filters.push("(orders.name LIKE ? OR orders.email LIKE ?)");
    values.push(term, term);
  }

  return { filters, values };
};

const listAdminOrders = async (req, res) => {
  try {
    const { filters, values } = buildFilters(req.query);
    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM orders LEFT JOIN deliveries d ON d.order_id = orders.id ${whereClause}`,
      values
    );

    const [rows] = await pool.query(
      `SELECT orders.*
       FROM orders
       LEFT JOIN deliveries d ON d.order_id = orders.id
       ${whereClause}
       ORDER BY orders.created_at DESC
       LIMIT ? OFFSET ?`,
      [...values, limit, offset]
    );

    const orders = rows.map(mapOrderRow);
    const orderIds = orders.map((order) => order._id);
    const itemsByOrder = await fetchOrderItemsByOrderIds(orderIds);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds(orderIds);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds(orderIds);

    const withItems = orders.map((order) =>
      withOrderItems(order, itemsByOrder, deliveriesByOrder, shippingAddressesByOrder)
    );

    res.status(200).json({ orders: withItems, total, limit, offset });
  } catch (error) {
    console.error("Error fetching admin orders", error);
    res.status(500).json({ message: "Failed to fetch orders" });
  }
};

const getAdminOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query("SELECT * FROM orders WHERE id = ?", [id]);
    if (!rows.length) {
      return res.status(404).json({ message: "Order not found" });
    }
    const order = mapOrderRow(rows[0]);
    const itemsByOrder = await fetchOrderItemsByOrderIds([order._id]);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds([order._id]);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds([order._id]);
    res.status(200).json(
      withOrderItems(order, itemsByOrder, deliveriesByOrder, shippingAddressesByOrder)
    );
  } catch (error) {
    console.error("Error fetching admin order", error);
    res.status(500).json({ message: "Failed to fetch order" });
  }
};

const updateAdminOrder = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  try {
    const { id } = req.params;
    const {
      status: rawStatus,
      paymentStatus: rawPaymentStatus,
      deliveryStatus,
      trackingCode,
      carrier,
      note,
      estimatedDeliveryAt,
      cancelReason,
    } = req.body;

    let status = rawStatus;

    let paymentStatus = rawPaymentStatus;

    const normalizedTrackingCode =
      trackingCode === undefined ? undefined : String(trackingCode || "").trim();
    const normalizedCarrier =
      carrier === undefined ? undefined : String(carrier || "").trim();
    const normalizedNote = note === undefined ? undefined : String(note || "").trim();

    let shouldUpdateDelivery =
      deliveryStatus !== undefined ||
      normalizedTrackingCode !== undefined ||
      normalizedCarrier !== undefined ||
      normalizedNote !== undefined ||
      estimatedDeliveryAt !== undefined ||
      status !== undefined;

    if (!shouldUpdateDelivery && !status && !paymentStatus) {
      return res.status(400).json({ message: "No fields to update" });
    }

    await connection.beginTransaction();
    transactionOpen = true;

    const [existingRows] = await connection.query(
      "SELECT id, status, payment_status FROM orders WHERE id = ? FOR UPDATE",
      [id]
    );

    if (!existingRows.length) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(404).json({ message: "Order not found" });
    }

    const previousStatus = existingRows[0].status;
    const previousPaymentStatus = existingRows[0].payment_status;

    let previousDeliveryStatus = "pending";
    {
      const [delRows] = await connection.query(
        "SELECT status FROM deliveries WHERE order_id = ?",
        [id]
      );
      if (delRows.length) previousDeliveryStatus = delRows[0].status;
    }

    if (deliveryStatus !== undefined && status === undefined) {
      if (deliveryStatus === "delivered") {
        const completable = ["pending", "confirmed", "shipped"].includes(previousStatus);
        if (completable) {
          status = "completed";
          if (paymentStatus === undefined && previousPaymentStatus === "pending") {
            paymentStatus = "paid";
          }
        }
      }
    }

    if (rawPaymentStatus === "paid" && previousStatus === "pending" && status === undefined) {
      status = "confirmed";
      shouldUpdateDelivery = true;
    }

    const finalOrderStatus = status !== undefined ? status : previousStatus;
    const finalPaymentStatus = paymentStatus !== undefined ? paymentStatus : previousPaymentStatus;

    if (
      finalOrderStatus === "completed" &&
      finalPaymentStatus !== "paid" &&
      finalPaymentStatus !== "refunded"
    ) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(400).json({
        message: `Cannot mark order as "completed": payment is "${finalPaymentStatus}". Mark payment as "paid" first.`,
      });
    }

    if (finalPaymentStatus === "paid" && finalOrderStatus === "cancelled") {
      await connection.rollback();
      transactionOpen = false;
      return res.status(400).json({
        message: `Cannot set payment to "paid" on a cancelled order. Use "refunded" instead.`,
      });
    }

    if (status !== undefined) shouldUpdateDelivery = true;

    if (status !== undefined && !status) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(400).json({ message: "Order status cannot be empty" });
    }
    if (paymentStatus !== undefined && !paymentStatus) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(400).json({ message: "Payment status cannot be empty" });
    }
    if (deliveryStatus !== undefined && !deliveryStatus) {
      await connection.rollback();
      transactionOpen = false;
      return res.status(400).json({ message: "Delivery status cannot be empty" });
    }

    if (status !== undefined && status !== previousStatus) {
      const allowed = allowedOrderTransitions[previousStatus] || [];
      if (!allowed.includes(status)) {
        await connection.rollback();
        transactionOpen = false;
        return res.status(400).json({
          message: `Cannot transition order from "${previousStatus}" to "${status}". Allowed: ${allowed.join(", ") || "none (terminal state)"}`,
        });
      }
    }

    if (paymentStatus !== undefined && paymentStatus !== previousPaymentStatus) {
      const allowed = allowedPaymentTransitions[previousPaymentStatus] || [];
      if (!allowed.includes(paymentStatus)) {
        await connection.rollback();
        transactionOpen = false;
        return res.status(400).json({
          message: `Cannot transition payment from "${previousPaymentStatus}" to "${paymentStatus}". Allowed: ${allowed.join(", ") || "none (terminal state)"}`,
        });
      }
    }

    if (deliveryStatus !== undefined && deliveryStatus !== previousDeliveryStatus) {
      const allowed = allowedDeliveryTransitions[previousDeliveryStatus] || [];
      if (!allowed.includes(deliveryStatus)) {
        await connection.rollback();
        transactionOpen = false;
        return res.status(400).json({
          message: `Cannot transition delivery from "${previousDeliveryStatus}" to "${deliveryStatus}". Allowed: ${allowed.join(", ") || "none (terminal state)"}`,
        });
      }
    }

    if (status === "cancelled" && previousStatus !== "cancelled") {
      const [orderItems] = await connection.query(
        "SELECT book_id, quantity FROM order_items WHERE order_id = ?",
        [id]
      );
      for (const item of orderItems) {
        await connection.query(
          "UPDATE books SET stock = stock + ? WHERE id = ?",
          [item.quantity, item.book_id]
        );
      }

      if (paymentStatus === undefined && previousPaymentStatus === "paid") {
        paymentStatus = "refunded";
      }
    }

    const orderUpdates = [];
    const orderValues = [];

    if (status !== undefined) {
      orderUpdates.push("status = ?");
      orderValues.push(status);
    }

    if (cancelReason !== undefined && status === "cancelled") {
      orderUpdates.push("cancel_reason = ?");
      orderValues.push(String(cancelReason || "").trim() || null);
    }

    if (paymentStatus !== undefined) {
      orderUpdates.push("payment_status = ?");
      orderValues.push(paymentStatus);

      if (paymentStatus === "paid") {
        orderUpdates.push("paid_at = COALESCE(paid_at, NOW())");
      } else if (paymentStatus === "pending" || paymentStatus === "failed") {
        orderUpdates.push("paid_at = NULL");
      }
    }

    if (orderUpdates.length) {
      orderValues.push(id);
      await connection.query(
        `UPDATE orders SET ${orderUpdates.join(", ")}, updated_at = NOW() WHERE id = ?`,
        orderValues
      );
    }

    if (shouldUpdateDelivery) {
      await connection.query(
        `INSERT INTO deliveries (order_id, status)
         VALUES (?, 'pending')
         ON DUPLICATE KEY UPDATE order_id = VALUES(order_id)`,
        [id]
      );

      let finalDeliveryStatus =
        deliveryStatus ||
        (status ? orderStatusToDeliveryStatus[status] : undefined);

      if (finalDeliveryStatus && finalDeliveryStatus !== previousDeliveryStatus && !deliveryStatus) {
        const allowed = allowedDeliveryTransitions[previousDeliveryStatus] || [];
        if (!allowed.includes(finalDeliveryStatus)) {
          finalDeliveryStatus = undefined;
        }
      }

      const deliveryUpdates = [];
      const deliveryValues = [];

      if (finalDeliveryStatus !== undefined) {
        deliveryUpdates.push("status = ?");
        deliveryValues.push(finalDeliveryStatus);
      }

      if (normalizedTrackingCode !== undefined) {
        deliveryUpdates.push("tracking_code = ?");
        deliveryValues.push(normalizedTrackingCode || null);
      }

      if (normalizedCarrier !== undefined) {
        deliveryUpdates.push("carrier = ?");
        deliveryValues.push(normalizedCarrier || null);
      }

      if (normalizedNote !== undefined) {
        deliveryUpdates.push("note = ?");
        deliveryValues.push(normalizedNote || null);
      }

      if (estimatedDeliveryAt !== undefined) {
        deliveryUpdates.push("estimated_delivery_at = ?");
        deliveryValues.push(estimatedDeliveryAt || null);
      }

      if (deliveryUpdates.length) {
        deliveryValues.push(id);
        await connection.query(
          `UPDATE deliveries
           SET ${deliveryUpdates.join(", ")}, updated_at = NOW()
           WHERE order_id = ?`,
          deliveryValues
        );
      }

      if (finalDeliveryStatus === "delivered") {
        await connection.query(
          `UPDATE deliveries
           SET shipped_at = COALESCE(shipped_at, NOW()),
               delivered_at = COALESCE(delivered_at, NOW())
           WHERE order_id = ?`,
          [id]
        );
      } else if (
        finalDeliveryStatus === "pending" ||
        finalDeliveryStatus === "processing" ||
        finalDeliveryStatus === "cancelled"
      ) {
        await connection.query(
          `UPDATE deliveries
           SET shipped_at = NULL,
               delivered_at = NULL
           WHERE order_id = ?`,
          [id]
        );
      }
    }

    await connection.commit();
    transactionOpen = false;

    invalidateCollab();
    invalidatePopularity();
    invalidateUserProfile();

    const [rows] = await pool.query("SELECT * FROM orders WHERE id = ?", [id]);
    const order = rows[0] ? mapOrderRow(rows[0]) : null;
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const itemsByOrder = await fetchOrderItemsByOrderIds([order._id]);
    const deliveriesByOrder = await fetchDeliveriesByOrderIds([order._id]);
    const shippingAddressesByOrder = await fetchShippingAddressesByOrderIds([order._id]);
    res.status(200).json(
      withOrderItems(order, itemsByOrder, deliveriesByOrder, shippingAddressesByOrder)
    );
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    console.error("Error updating admin order", error);
    res.status(500).json({ message: "Failed to update order" });
  } finally {
    connection.release();
  }
};

module.exports = {
  listAdminOrders,
  getAdminOrderById,
  updateAdminOrder,
};
