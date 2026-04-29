require("dotenv").config();
const bcrypt = require("bcrypt");
const pool = require("../src/db");

const TEST_PASSWORD = "Test@123";

const TEST_USERS = [
  {
    name: "Mystery Reader",
    email: "test.mystery@findreads.local",
    phone: "0900000101",
    categories: ["mystery", "thriller"],
    authors: ["Agatha Christie", "Dan Brown"],
    reviewRating: 5,
    paymentMethod: "cod",
  },
  {
    name: "Fantasy Reader",
    email: "test.fantasy@findreads.local",
    phone: "0900000102",
    categories: ["fantasy", "children"],
    authors: ["L. Frank Baum", "C. S. Lewis", "J.R.R. Tolkien"],
    reviewRating: 4,
    paymentMethod: "vnpay",
  },
  {
    name: "Sci-Fi Reader",
    email: "test.scifi@findreads.local",
    phone: "0900000103",
    categories: ["science fiction", "science"],
    authors: ["H. G. Wells", "Jules Verne"],
    reviewRating: 5,
    paymentMethod: "cod",
  },
  {
    name: "Philosophy Reader",
    email: "test.philosophy@findreads.local",
    phone: "0900000104",
    categories: ["philosophy", "history"],
    authors: ["Bertrand Russell", "Friedrich Nietzsche", "Ludwig Wittgenstein"],
    reviewRating: 4,
    paymentMethod: "cod",
  },
  {
    name: "Practical Reader",
    email: "test.practical@findreads.local",
    phone: "0900000105",
    categories: ["cooking", "self-help", "business"],
    authors: ["Sarah R. Labensky"],
    reviewRating: 5,
    paymentMethod: "vnpay",
  },
];

const normalize = (value) => String(value || "").trim().toLowerCase();

const pickPreferredBooks = (books, profile, limit, excludedIds = new Set()) => {
  const preferred = books.filter((book) => {
    if (excludedIds.has(book.id)) return false;
    if (book.stock <= 0) return false;
    const byCategory = profile.categories.some((c) => normalize(book.category) === normalize(c));
    const byAuthor = profile.authors.some((a) => normalize(book.author) === normalize(a));
    return byCategory || byAuthor;
  });

  if (preferred.length >= limit) return preferred.slice(0, limit);

  const fallback = books.filter(
    (book) =>
      !excludedIds.has(book.id) &&
      book.stock > 0 &&
      !preferred.some((item) => item.id === book.id)
  );

  return [...preferred, ...fallback].slice(0, limit);
};

async function run() {
  const connection = await pool.getConnection();
  try {
    const [bookRows] = await connection.query(
      `SELECT id, title, author, category, new_price, stock
       FROM books
       ORDER BY trending DESC, created_at DESC, id ASC`
    );

    if (!bookRows.length) {
      throw new Error("No books found. Seed books first.");
    }

    const sharedBridgeBook =
      bookRows.find((book) => Number(book.stock) > 0 && book.trending) || bookRows[0];

    const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);

    await connection.beginTransaction();

    for (const profile of TEST_USERS) {
      await connection.query(
        `INSERT INTO users (name, email, password, phone, status, last_login_at)
         VALUES (?, ?, ?, ?, 'active', NOW())
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           password = VALUES(password),
           phone = VALUES(phone),
           status = 'active',
           last_login_at = NOW()`,
        [profile.name, profile.email, hashedPassword, profile.phone]
      );

      const [[user]] = await connection.query(
        "SELECT id FROM users WHERE email = ? LIMIT 1",
        [profile.email]
      );

      const userId = user.id;

      const [oldOrders] = await connection.query(
        "SELECT id FROM orders WHERE user_id = ?",
        [userId]
      );
      const oldOrderIds = oldOrders.map((row) => row.id);

      if (oldOrderIds.length) {
        await connection.query(
          "DELETE FROM payments WHERE order_id IN (?)",
          [oldOrderIds]
        );
        await connection.query(
          "DELETE FROM deliveries WHERE order_id IN (?)",
          [oldOrderIds]
        );
        await connection.query(
          "DELETE FROM order_items WHERE order_id IN (?)",
          [oldOrderIds]
        );
        await connection.query(
          "DELETE FROM orders WHERE id IN (?)",
          [oldOrderIds]
        );
      }

      await connection.query("DELETE FROM wishlist_items WHERE user_id = ?", [userId]);
      await connection.query("DELETE FROM reviews WHERE user_id = ?", [userId]);
      await connection.query("DELETE FROM shipping_addresses WHERE user_id = ?", [userId]);

      const orderedBooks = pickPreferredBooks(bookRows, profile, 3);
      const orderedIds = new Set(orderedBooks.map((book) => book.id));
      const profileWishlistBooks = pickPreferredBooks(bookRows, profile, 2, orderedIds);
      const wishlistBooks = [];

      if (sharedBridgeBook && !orderedIds.has(sharedBridgeBook.id)) {
        wishlistBooks.push(sharedBridgeBook);
      }
      for (const book of profileWishlistBooks) {
        if (wishlistBooks.some((item) => item.id === book.id)) continue;
        wishlistBooks.push(book);
        if (wishlistBooks.length >= 2) break;
      }

      const [addressResult] = await connection.query(
        `INSERT INTO shipping_addresses
          (user_id, recipient_name, recipient_email, phone, line1, city, region, postal_code, country, raw_address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Vietnam', JSON_OBJECT('seed', true))`,
        [
          userId,
          profile.name,
          profile.email,
          profile.phone,
          "123 Test Street",
          "Ho Chi Minh City",
          "HCM",
          "700000",
        ]
      );

      const totalPrice = orderedBooks.reduce(
        (sum, book) => sum + Number(book.new_price || 0),
        0
      );

      const paymentStatus = profile.paymentMethod === "vnpay" ? "paid" : "pending";
      const orderStatus = profile.paymentMethod === "vnpay" ? "confirmed" : "pending";
      const txnRef = profile.paymentMethod === "vnpay"
        ? `TEST-${userId}-${Date.now()}`
        : null;

      const [orderResult] = await connection.query(
        `INSERT INTO orders
          (user_id, shipping_address_id, name, email, address, phone, total_price, status, payment_status, payment_method, txn_ref, paid_at)
         VALUES (?, ?, ?, ?, JSON_OBJECT('seed', true, 'city', 'Ho Chi Minh City'), ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          addressResult.insertId,
          profile.name,
          profile.email,
          profile.phone,
          totalPrice,
          orderStatus,
          paymentStatus,
          profile.paymentMethod,
          txnRef,
          paymentStatus === "paid" ? new Date() : null,
        ]
      );

      for (const book of orderedBooks) {
        await connection.query(
          `INSERT INTO order_items (order_id, book_id, quantity, price)
           VALUES (?, ?, 1, ?)`,
          [orderResult.insertId, book.id, book.new_price]
        );

        await connection.query(
          "UPDATE books SET stock = GREATEST(stock - 1, 0) WHERE id = ?",
          [book.id]
        );
      }

      await connection.query(
        `INSERT INTO deliveries (order_id, status, note)
         VALUES (?, 'pending', 'Seeded test order')`,
        [orderResult.insertId]
      );

      if (profile.paymentMethod === "vnpay") {
        await connection.query(
          `INSERT INTO payments (order_id, txn_ref, amount, status, response_code)
           VALUES (?, ?, ?, 'paid', '00')`,
          [orderResult.insertId, txnRef, totalPrice]
        );
      }

      for (const book of wishlistBooks) {
        await connection.query(
          `INSERT INTO wishlist_items (user_id, book_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE created_at = CURRENT_TIMESTAMP`,
          [userId, book.id]
        );
      }

      const reviewBook = orderedBooks[0] || wishlistBooks[0];
      if (reviewBook) {
        await connection.query(
          `INSERT INTO reviews
            (book_id, user_id, user_name, user_email, rating, title, body, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'published')`,
          [
            reviewBook.id,
            userId,
            profile.name,
            profile.email,
            profile.reviewRating,
            `${reviewBook.title} review`,
            `Seed review from ${profile.name} for recommender testing.`,
          ]
        );
      }
    }

    await connection.commit();

    // ── Phase 2: Cross-user overlap seeding ──────────────────
    // Add shared purchases/wishlist/reviews between users with
    // adjacent tastes so collaborative filtering has real signal.
    await connection.beginTransaction();

    const userMap = new Map();
    for (const profile of TEST_USERS) {
      const [[u]] = await connection.query(
        "SELECT id FROM users WHERE email = ? LIMIT 1",
        [profile.email]
      );
      userMap.set(profile.email, u.id);
    }

    // Overlap clusters — pairs of users who would realistically
    // read each other's books.
    const OVERLAP_CLUSTERS = [
      {
        // Fantasy & Sci-Fi readers share imaginative fiction
        users: ["test.fantasy@findreads.local", "test.scifi@findreads.local"],
        sharedCategories: ["science fiction", "fantasy", "children"],
        sharedCount: 2,
      },
      {
        // Mystery & Philosophy readers share analytical books
        users: ["test.mystery@findreads.local", "test.philosophy@findreads.local"],
        sharedCategories: ["mystery", "philosophy", "history"],
        sharedCount: 2,
      },
      {
        // Sci-Fi & Practical readers share non-fiction curiosity
        users: ["test.scifi@findreads.local", "test.practical@findreads.local"],
        sharedCategories: ["science", "science fiction", "self-help"],
        sharedCount: 1,
      },
    ];

    let overlapOrders = 0;
    let overlapWishlist = 0;
    let overlapReviews = 0;

    for (const cluster of OVERLAP_CLUSTERS) {
      const userIds = cluster.users.map((e) => userMap.get(e));

      // Find books that match cluster categories, not already ordered by these users
      const [existingItems] = await connection.query(
        `SELECT DISTINCT oi.book_id FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id IN (?)`,
        [userIds]
      );
      const alreadyOrdered = new Set(existingItems.map((r) => r.book_id));

      const candidates = bookRows.filter(
        (b) =>
          b.stock > 0 &&
          !alreadyOrdered.has(b.id) &&
          cluster.sharedCategories.some(
            (c) => normalize(b.category) === normalize(c)
          )
      );

      const sharedBooks = candidates.slice(0, cluster.sharedCount);
      if (!sharedBooks.length) continue;

      for (const userId of userIds) {
        const profile = TEST_USERS.find(
          (p) => userMap.get(p.email) === userId
        );
        const [[addr]] = await connection.query(
          "SELECT id FROM shipping_addresses WHERE user_id = ? LIMIT 1",
          [userId]
        );

        const total = sharedBooks.reduce(
          (s, b) => s + Number(b.new_price || 0),
          0
        );

        const [orderRes] = await connection.query(
          `INSERT INTO orders
            (user_id, shipping_address_id, name, email, address, phone,
             total_price, status, payment_status, payment_method)
           VALUES (?, ?, ?, ?, JSON_OBJECT('seed', true, 'city', 'Ho Chi Minh City'),
                   ?, ?, 'completed', 'paid', 'cod')`,
          [userId, addr.id, profile.name, profile.email, profile.phone, total]
        );

        for (const book of sharedBooks) {
          await connection.query(
            `INSERT INTO order_items (order_id, book_id, quantity, price)
             VALUES (?, ?, 1, ?)`,
            [orderRes.insertId, book.id, book.new_price]
          );
          overlapOrders++;
        }

        await connection.query(
          `INSERT INTO deliveries (order_id, status, note)
           VALUES (?, 'delivered', 'Shared-taste overlap order')`,
          [orderRes.insertId]
        );

        // Wishlist: each user wishlists the OTHER shared book they didn't review
        const wishBook = sharedBooks[sharedBooks.length > 1 ? 1 : 0];
        await connection.query(
          `INSERT INTO wishlist_items (user_id, book_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE created_at = CURRENT_TIMESTAMP`,
          [userId, wishBook.id]
        );
        overlapWishlist++;

        // Review: first shared book gets a review from each user
        const reviewBook = sharedBooks[0];
        const rating = 3 + Math.floor(Math.random() * 3); // 3-5
        await connection.query(
          `INSERT INTO reviews
            (book_id, user_id, user_name, user_email, rating, title, body, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'published')`,
          [
            reviewBook.id,
            userId,
            profile.name,
            profile.email,
            rating,
            `Thoughts on ${reviewBook.title}`,
            `I found this book through a friend. Great read for ${cluster.sharedCategories[0]} fans.`,
          ]
        );
        overlapReviews++;
      }
    }

    await connection.commit();

    console.log(
      `Overlap seeded: ${overlapOrders} shared order items, ` +
      `${overlapWishlist} shared wishlist, ${overlapReviews} shared reviews.`
    );

    console.log("Created 5 test users with sample interactions.");
    console.log(`Shared password: ${TEST_PASSWORD}`);
    for (const profile of TEST_USERS) {
      console.log(`- ${profile.email}`);
    }
  } catch (error) {
    await connection.rollback();
    console.error("Failed to create test users:", error.message);
    process.exitCode = 1;
  } finally {
    connection.release();
    await pool.end();
  }
}

run();
