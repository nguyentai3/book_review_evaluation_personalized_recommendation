require("dotenv").config();
const pool = require("../src/db");

const sampleOrders = [
  {
    name: "Nguyen Van A",
    email: "user1@example.com",
    address: { city: "HCM", country: "VN", state: "HCM", zipcode: "700000" },
    phone: "0900000001",
    paymentMethod: "cod",
  },
  {
    name: "Tran Thi B",
    email: "user2@example.com",
    address: { city: "Ha Noi", country: "VN", state: "HN", zipcode: "100000" },
    phone: "0900000002",
    paymentMethod: "vnpay",
  },
  {
    name: "Le Van C",
    email: "user3@example.com",
    address: { city: "Da Nang", country: "VN", state: "DN", zipcode: "550000" },
    phone: "0900000003",
    paymentMethod: "cod",
  },
];

function pickRandomIds(ids, count) {
  const shuffled = [...ids].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, Math.max(1, Math.min(count, ids.length)));
}

async function seedOrders() {
  const connection = await pool.getConnection();
  try {
    const [bookRows] = await connection.query("SELECT id, new_price FROM books");
    const books = bookRows.map((row) => ({
      id: row.id,
      price: Number(row.new_price) || 0,
    }));

    if (!books.length) {
      console.error("No books found. Seed books first.");
      return;
    }

    if (process.env.SEED_CLEAR === "1") {
      await connection.query("SET FOREIGN_KEY_CHECKS = 0");
      await connection.query("TRUNCATE TABLE payments");
      await connection.query("TRUNCATE TABLE deliveries");
      await connection.query("TRUNCATE TABLE order_items");
      await connection.query("TRUNCATE TABLE orders");
      await connection.query("SET FOREIGN_KEY_CHECKS = 1");
    }

    const bookMap = new Map(books.map((book) => [book.id, book.price]));

    await connection.beginTransaction();
    for (const order of sampleOrders) {
      const selectedIds = pickRandomIds(
        books.map((book) => book.id),
        3
      );

      await connection.query(
        `INSERT INTO users (name, email, phone, status, last_login_at)
         VALUES (?, ?, ?, 'active', NOW())
         ON DUPLICATE KEY UPDATE
           name = COALESCE(NULLIF(VALUES(name), ''), name),
           phone = COALESCE(NULLIF(VALUES(phone), ''), phone),
           status = 'active',
           last_login_at = NOW()`,
        [order.name, order.email, order.phone]
      );

      const [userRows] = await connection.query(
        "SELECT id FROM users WHERE email = ? LIMIT 1",
        [order.email]
      );
      const userId = userRows[0]?.id ?? null;

      const items = selectedIds.map((id) => ({
        bookId: id,
        quantity: 1,
        price: Number(bookMap.get(id)) || 0,
      }));

      const totalPrice = items.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );

      const [orderResult] = await connection.query(
        `INSERT INTO orders
          (user_id, name, email, address, phone, total_price, status, payment_status, payment_method)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', 'pending', ?)`,
        [
          userId,
          order.name,
          order.email,
          JSON.stringify(order.address),
          order.phone,
          totalPrice,
          order.paymentMethod,
        ]
      );

      const values = items.map((item) => [
        orderResult.insertId,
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
         VALUES (?, 'pending')
         ON DUPLICATE KEY UPDATE order_id = VALUES(order_id)`,
        [orderResult.insertId]
      );
    }

    await connection.commit();
    console.log(`Seeded ${sampleOrders.length} orders.`);
  } catch (error) {
    await connection.rollback();
    console.error("Failed to seed orders:", error.message);
  } finally {
    connection.release();
    await pool.end();
  }
}

seedOrders();
