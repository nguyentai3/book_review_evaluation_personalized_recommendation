require("dotenv").config();
const bcrypt = require("bcrypt");
const pool = require("../src/db");
const { getRecommendationsForUser } = require("../src/recommender/userRecommender");
const { getRecommendationsForBook } = require("../src/recommender/itemRecommender");

const DEMO_PASSWORD = "123456";

const DEMO_USERS = [
  {
    name: "Nguyen Minh Anh",
    email: "test3@gmail.com",
    phone: "0900000303",
    categories: ["mystery", "thriller"],
    authors: ["Agatha Christie", "Dan Brown", "John Buchan"],
    preferredBookIds: [535, 569, 576, 572, 580],
    reviewRatings: [5, 4],
  },
  {
    name: "Tran Bao Ngoc",
    email: "test4@gmail.com",
    phone: "0900000404",
    categories: ["fantasy", "science fiction"],
    authors: ["C. S. Lewis", "L. Frank Baum", "H. G. Wells", "Arthur C. Clarke"],
    preferredBookIds: [518, 488, 499, 512, 506],
    reviewRatings: [5, 4],
  },
];

const normalize = (value) => String(value || "").trim().toLowerCase();

const uniqueById = (books) => {
  const seen = new Set();
  return books.filter((book) => {
    if (!book || seen.has(book.id)) return false;
    seen.add(book.id);
    return true;
  });
};

const selectBooks = (books, profile, limit, excludedIds = new Set()) => {
  const preferredIdSet = new Set(profile.preferredBookIds || []);

  const priority = books.filter(
    (book) =>
      preferredIdSet.has(book.id) &&
      Number(book.stock || 0) > 0 &&
      !excludedIds.has(book.id)
  );

  const byAuthorOrCategory = books.filter((book) => {
    if (excludedIds.has(book.id)) return false;
    if (Number(book.stock || 0) <= 0) return false;
    const matchesCategory = profile.categories.some(
      (category) => normalize(book.category) === normalize(category)
    );
    const matchesAuthor = profile.authors.some(
      (author) => normalize(book.author) === normalize(author)
    );
    return matchesCategory || matchesAuthor;
  });

  const fallback = books.filter(
    (book) => !excludedIds.has(book.id) && Number(book.stock || 0) > 0
  );

  return uniqueById([...priority, ...byAuthorOrCategory, ...fallback]).slice(0, limit);
};

const getUserByEmail = async (connection, email) => {
  const [rows] = await connection.query(
    "SELECT id, email, name FROM users WHERE email = ? LIMIT 1",
    [email]
  );
  return rows[0] || null;
};

const deleteExistingUserData = async (connection, userId) => {
  const [oldOrders] = await connection.query(
    "SELECT id FROM orders WHERE user_id = ?",
    [userId]
  );
  const oldOrderIds = oldOrders.map((row) => row.id);

  if (oldOrderIds.length) {
    await connection.query("DELETE FROM payments WHERE order_id IN (?)", [oldOrderIds]);
    await connection.query("DELETE FROM deliveries WHERE order_id IN (?)", [oldOrderIds]);
    await connection.query("DELETE FROM order_items WHERE order_id IN (?)", [oldOrderIds]);
    await connection.query("DELETE FROM orders WHERE id IN (?)", [oldOrderIds]);
  }

  await connection.query("DELETE FROM wishlist_items WHERE user_id = ?", [userId]);
  await connection.query("DELETE FROM reviews WHERE user_id = ?", [userId]);
  await connection.query("DELETE FROM shipping_addresses WHERE user_id = ?", [userId]);
};

const createAddress = async (connection, profile, userId) => {
  const [result] = await connection.query(
    `INSERT INTO shipping_addresses
      (user_id, recipient_name, recipient_email, phone, line1, city, region, postal_code, country, raw_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Vietnam', JSON_OBJECT('seed', true))`,
    [
      userId,
      profile.name,
      profile.email,
      profile.phone,
      "123 Nguyen Hue Street",
      "Ho Chi Minh City",
      "HCM",
      "700000",
    ]
  );

  return result.insertId;
};

const createCompletedOrder = async (connection, profile, userId, shippingAddressId, orderedBooks) => {
  const totalPrice = orderedBooks.reduce(
    (sum, book) => sum + Number(book.new_price || 0),
    0
  );

  const [orderResult] = await connection.query(
    `INSERT INTO orders
      (user_id, shipping_address_id, name, email, address, phone, total_price, status, payment_status, payment_method, paid_at)
     VALUES (?, ?, ?, ?, JSON_OBJECT('seed', true, 'city', 'Ho Chi Minh City'), ?, ?, 'completed', 'paid', 'cod', NOW())`,
    [userId, shippingAddressId, profile.name, profile.email, profile.phone, totalPrice]
  );

  for (const book of orderedBooks) {
    await connection.query(
      `INSERT INTO order_items (order_id, book_id, quantity, price)
       VALUES (?, ?, 1, ?)`,
      [orderResult.insertId, book.id, book.new_price]
    );
  }

  await connection.query(
    `INSERT INTO deliveries (order_id, status, note)
     VALUES (?, 'delivered', 'Order delivered successfully')`,
    [orderResult.insertId]
  );

  return orderResult.insertId;
};

const createWishlist = async (connection, userId, books) => {
  for (const book of books) {
    await connection.query(
      `INSERT INTO wishlist_items (user_id, book_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE created_at = CURRENT_TIMESTAMP`,
      [userId, book.id]
    );
  }
};

const createReviews = async (connection, profile, userId, books) => {
  const reviewBooks = books.slice(0, 2);
  for (const [index, book] of reviewBooks.entries()) {
    const rating = profile.reviewRatings[index] || 5;
    await connection.query(
      `INSERT INTO reviews
        (book_id, user_id, user_name, user_email, rating, title, body, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'published')`,
      [
        book.id,
        userId,
        profile.name,
        profile.email,
        rating,
        `${book.title} review`,
        `I really enjoyed reading ${book.title}. A great addition to my collection.`,
      ]
    );
  }
};

const seedDemoUsers = async () => {
  const connection = await pool.getConnection();
  try {
    const [bookRows] = await connection.query(
      `SELECT id, title, author, category, new_price, stock, trending, created_at
       FROM books
       ORDER BY trending DESC, created_at DESC, id ASC`
    );

    if (!bookRows.length) {
      throw new Error("No books found. Seed books first.");
    }

    const hashedPassword = await bcrypt.hash(DEMO_PASSWORD, 10);
    const seededUsers = [];

    await connection.beginTransaction();

    for (const profile of DEMO_USERS) {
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

      const user = await getUserByEmail(connection, profile.email);
      if (!user) {
        throw new Error(`Failed to load seeded user ${profile.email}`);
      }

      await deleteExistingUserData(connection, user.id);

      const orderedBooks = selectBooks(bookRows, profile, 3);
      if (orderedBooks.length < 3) {
        throw new Error(`Not enough books to seed orders for ${profile.email}`);
      }

      const orderedIds = new Set(orderedBooks.map((book) => book.id));
      const wishlistBooks = selectBooks(bookRows, profile, 2, orderedIds);
      const shippingAddressId = await createAddress(connection, profile, user.id);
      await createCompletedOrder(connection, profile, user.id, shippingAddressId, orderedBooks);
      await createWishlist(connection, user.id, wishlistBooks);
      await createReviews(connection, profile, user.id, orderedBooks);

      seededUsers.push({
        ...user,
        orderedBooks,
        wishlistBooks,
      });
    }

    await connection.commit();
    return seededUsers;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

const findDemoSourceBook = async () => {
  const [rows] = await pool.query(
    `SELECT id, title, author, category
     FROM books
     WHERE stock > 0 AND category = 'fiction'
     ORDER BY trending DESC, created_at DESC, id ASC
     LIMIT 1`
  );
  return rows[0] || null;
};

const findBookById = async (bookId) => {
  const [rows] = await pool.query(
    `SELECT id, title, author, category
     FROM books
     WHERE id = ?
     LIMIT 1`,
    [bookId]
  );
  return rows[0] || null;
};

const formatRecLine = (item, index) => {
  const score = Number(item.similarityScore || 0).toFixed(4);
  return `#${index + 1} ${item.title} | ${item.category} | ${item.author || "Unknown"} | score=${score}`;
};

const formatHybridBookLine = (item, index) => {
  const breakdown = item.scoreBreakdown || {};
  const hybrid = breakdown.hybrid ? "hybrid" : "guest";
  const userAffinityScore = breakdown.userAffinity?.userAffinityScore;
  const itemScore = breakdown.itemScore;
  const extra = breakdown.hybrid
    ? ` | item=${Number(itemScore || 0).toFixed(4)} user=${Number(userAffinityScore || 0).toFixed(4)}`
    : "";
  return `#${index + 1} ${item.title} | ${item.category} | ${item.author || "Unknown"} | final=${Number(
    breakdown.finalScore ?? item.similarityScore ?? 0
  ).toFixed(4)} | ${hybrid}${extra}`;
};

const printReport = async (seededUsers) => {
  console.log("\n=== Hybrid Demo Accounts ===");
  console.log(`Shared password: ${DEMO_PASSWORD}`);
  for (const user of seededUsers) {
    console.log(`- ${user.email} (${user.name})`);
    console.log(`  orders: ${user.orderedBooks.map((book) => book.title).join(" | ")}`);
    console.log(`  wishlist: ${user.wishlistBooks.map((book) => book.title).join(" | ")}`);
  }

  console.log("\n=== Personalized Home Recommendations ===");
  for (const user of seededUsers) {
    const recommendations = await getRecommendationsForUser(user.id, 5, { explain: true });
    console.log(`\n${user.email}`);
    recommendations.forEach((item, index) => {
      console.log(formatRecLine(item, index));
    });
  }

  const sourceBook = await findDemoSourceBook();
  if (!sourceBook) {
    console.log("\nNo neutral source book found for book-detail comparison.");
    return;
  }

  console.log("\n=== Same Book, Different Hybrid Results ===");
  console.log(`Source book: ${sourceBook.title} | ${sourceBook.category} | ${sourceBook.author || "Unknown"}`);

  const guestRecommendations = await getRecommendationsForBook(sourceBook.id, 5, {
    explain: true,
    userId: null,
  });
  console.log("\nGuest");
  guestRecommendations.forEach((item, index) => {
    console.log(formatHybridBookLine(item, index));
  });

  for (const user of seededUsers) {
    const recommendations = await getRecommendationsForBook(sourceBook.id, 5, {
      explain: true,
      userId: user.id,
    });
    console.log(`\n${user.email}`);
    recommendations.forEach((item, index) => {
      console.log(formatHybridBookLine(item, index));
    });
  }

  const focusedSources = [
    { label: "Mystery-leaning source", bookId: 576 },
    { label: "Fantasy-leaning source", bookId: 518 },
  ];

  console.log("\n=== Focused Hybrid Cases ===");
  for (const focusedSource of focusedSources) {
    const book = await findBookById(focusedSource.bookId);
    if (!book) continue;

    console.log(`\n${focusedSource.label}: ${book.title} | ${book.category} | ${book.author || "Unknown"}`);

    const guest = await getRecommendationsForBook(book.id, 3, {
      explain: true,
      userId: null,
    });
    console.log("guest");
    guest.forEach((item, index) => {
      console.log(formatHybridBookLine(item, index));
    });

    for (const user of seededUsers) {
      const recommendations = await getRecommendationsForBook(book.id, 3, {
        explain: true,
        userId: user.id,
      });
      console.log(user.email);
      recommendations.forEach((item, index) => {
        console.log(formatHybridBookLine(item, index));
      });
    }
  }
};

async function run() {
  try {
    const seededUsers = await seedDemoUsers();
    await printReport(seededUsers);
    console.log(
      "\nDone. If your backend dev server is already running, restart it once so the in-memory recommender cache picks up the new demo data immediately."
    );
  } catch (error) {
    console.error("Failed to seed hybrid demo users:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
