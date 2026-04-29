require("dotenv").config();
const pool = require("../src/db");

const tableExists = async (connection, tableName) => {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = ?
     LIMIT 1`,
    [tableName]
  );
  return rows.length > 0;
};

const columnExists = async (connection, tableName, columnName) => {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?
     LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
};

const indexExists = async (connection, tableName, indexName) => {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?
     LIMIT 1`,
    [tableName, indexName]
  );
  return rows.length > 0;
};

const foreignKeyExists = async (connection, tableName, constraintName) => {
  const [rows] = await connection.query(
    `SELECT 1
     FROM information_schema.table_constraints
     WHERE table_schema = DATABASE()
       AND table_name = ?
       AND constraint_name = ?
       AND constraint_type = 'FOREIGN KEY'
     LIMIT 1`,
    [tableName, constraintName]
  );
  return rows.length > 0;
};

const ensureMigrationsTable = async (connection) => {
  await connection.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      id VARCHAR(120) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  );
};

const isApplied = async (connection, id) => {
  const [rows] = await connection.query(
    "SELECT 1 FROM schema_migrations WHERE id = ? LIMIT 1",
    [id]
  );
  return rows.length > 0;
};

const markApplied = async (connection, id) => {
  await connection.query("INSERT INTO schema_migrations (id) VALUES (?)", [id]);
};

const addColumnIfMissing = async (connection, tableName, columnName, definition) => {
  if (!(await columnExists(connection, tableName, columnName))) {
    await connection.query(
      `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`
    );
    console.log(`  + Added column ${tableName}.${columnName}`);
  }
};

const dropColumnIfExists = async (connection, tableName, columnName) => {
  if (await columnExists(connection, tableName, columnName)) {
    await connection.query(`ALTER TABLE ${tableName} DROP COLUMN ${columnName}`);
    console.log(`  - Dropped column ${tableName}.${columnName}`);
  }
};

const addIndexIfMissing = async (connection, tableName, indexName, indexSql) => {
  if (!(await indexExists(connection, tableName, indexName))) {
    await connection.query(`ALTER TABLE ${tableName} ADD INDEX ${indexName} ${indexSql}`);
    console.log(`  + Added index ${indexName} on ${tableName}`);
  }
};

const addUniqueIndexIfMissing = async (
  connection,
  tableName,
  indexName,
  indexSql
) => {
  if (!(await indexExists(connection, tableName, indexName))) {
    await connection.query(
      `ALTER TABLE ${tableName} ADD UNIQUE INDEX ${indexName} ${indexSql}`
    );
    console.log(`  + Added unique index ${indexName} on ${tableName}`);
  }
};

const addForeignKeyIfMissing = async (
  connection,
  tableName,
  constraintName,
  fkSql
) => {
  if (!(await foreignKeyExists(connection, tableName, constraintName))) {
    await connection.query(
      `ALTER TABLE ${tableName} ADD CONSTRAINT ${constraintName} ${fkSql}`
    );
    console.log(`  + Added foreign key ${constraintName} on ${tableName}`);
  }
};

const parseJsonValue = (value) => {
  if (!value) return {};
  if (typeof value === "object") return value;

  try {
    return JSON.parse(value);
  } catch (error) {
    return {};
  }
};

const slugify = (value) => {
  const normalized = String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "uncategorized";
};

const runMigrationOrderCustomerHardening = async (connection) => {
  const requiredTables = ["users", "orders", "order_items", "reviews"];
  for (const tableName of requiredTables) {
    if (!(await tableExists(connection, tableName))) {
      throw new Error(
        `Missing required table: ${tableName}. Run schema.sql first before migrate.`
      );
    }
  }

  await addColumnIfMissing(connection, "users", "avatar_url", "VARCHAR(500)");

  await addColumnIfMissing(connection, "orders", "user_id", "INT NULL");
  await addColumnIfMissing(
    connection,
    "orders",
    "status",
    "ENUM('pending','confirmed','shipped','completed','cancelled') NOT NULL DEFAULT 'pending'"
  );
  await addColumnIfMissing(
    connection,
    "orders",
    "payment_status",
    "ENUM('pending','paid','failed','cancelled') NOT NULL DEFAULT 'pending'"
  );
  await addColumnIfMissing(
    connection,
    "orders",
    "payment_method",
    "ENUM('cod','vnpay') NOT NULL DEFAULT 'cod'"
  );
  await addColumnIfMissing(connection, "orders", "txn_ref", "VARCHAR(100)");
  await addColumnIfMissing(connection, "orders", "paid_at", "TIMESTAMP NULL");

  // Source-of-truth is order_items.
  await dropColumnIfExists(connection, "orders", "product_ids");

  await addIndexIfMissing(connection, "orders", "idx_orders_user_id", "(user_id)");
  await addIndexIfMissing(
    connection,
    "orders",
    "idx_orders_user_created",
    "(user_id, created_at)"
  );
  await addIndexIfMissing(
    connection,
    "orders",
    "idx_orders_status_payment",
    "(status, payment_status)"
  );

  await addForeignKeyIfMissing(
    connection,
    "orders",
    "fk_orders_user_id",
    "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL"
  );

  await addIndexIfMissing(connection, "order_items", "idx_order_items_order_id", "(order_id)");

  await addColumnIfMissing(connection, "reviews", "user_id", "INT NULL");
  await addIndexIfMissing(connection, "reviews", "idx_reviews_user_id", "(user_id)");
  await addIndexIfMissing(
    connection,
    "reviews",
    "idx_reviews_book_user",
    "(book_id, user_id)"
  );
  await addForeignKeyIfMissing(
    connection,
    "reviews",
    "fk_reviews_user_id",
    "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL"
  );
};

const runMigrationDeliveryWorkflow = async (connection) => {
  if (!(await tableExists(connection, "orders"))) {
    throw new Error("Missing required table: orders. Run schema.sql first before migrate.");
  }

  await connection.query(
    `CREATE TABLE IF NOT EXISTS deliveries (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id INT NOT NULL,
      status ENUM('pending', 'processing', 'packed', 'out_for_delivery', 'delivered', 'cancelled') NOT NULL DEFAULT 'pending',
      carrier VARCHAR(120),
      tracking_code VARCHAR(120),
      note TEXT,
      estimated_delivery_at TIMESTAMP NULL,
      shipped_at TIMESTAMP NULL,
      delivered_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_deliveries_order_id (order_id),
      INDEX idx_deliveries_status (status),
      INDEX idx_deliveries_tracking_code (tracking_code),
      CONSTRAINT fk_deliveries_order_id FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    )`
  );

  await addColumnIfMissing(
    connection,
    "deliveries",
    "status",
    "ENUM('pending','processing','packed','out_for_delivery','delivered','cancelled') NOT NULL DEFAULT 'pending'"
  );
  await addColumnIfMissing(connection, "deliveries", "carrier", "VARCHAR(120)");
  await addColumnIfMissing(connection, "deliveries", "tracking_code", "VARCHAR(120)");
  await addColumnIfMissing(connection, "deliveries", "note", "TEXT");
  await addColumnIfMissing(connection, "deliveries", "estimated_delivery_at", "TIMESTAMP NULL");
  await addColumnIfMissing(connection, "deliveries", "shipped_at", "TIMESTAMP NULL");
  await addColumnIfMissing(connection, "deliveries", "delivered_at", "TIMESTAMP NULL");

  await addUniqueIndexIfMissing(
    connection,
    "deliveries",
    "uniq_deliveries_order_id",
    "(order_id)"
  );
  await addIndexIfMissing(
    connection,
    "deliveries",
    "idx_deliveries_status",
    "(status)"
  );
  await addIndexIfMissing(
    connection,
    "deliveries",
    "idx_deliveries_tracking_code",
    "(tracking_code)"
  );

  await addForeignKeyIfMissing(
    connection,
    "deliveries",
    "fk_deliveries_order_id",
    "FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE"
  );

  await connection.query(
    `INSERT INTO deliveries (order_id, status, shipped_at, delivered_at, created_at, updated_at)
     SELECT
       o.id,
       CASE
         WHEN o.status = 'cancelled' THEN 'cancelled'
         WHEN o.status = 'completed' THEN 'delivered'
         WHEN o.status = 'shipped' THEN 'out_for_delivery'
         WHEN o.status = 'confirmed' THEN 'processing'
         ELSE 'pending'
       END,
       CASE WHEN o.status IN ('shipped', 'completed') THEN o.updated_at ELSE NULL END,
       CASE WHEN o.status = 'completed' THEN o.updated_at ELSE NULL END,
       o.created_at,
       o.updated_at
     FROM orders o
     LEFT JOIN deliveries d ON d.order_id = o.id
     WHERE d.order_id IS NULL`
  );
};

const runMigrationCatalogAndShippingNormalization = async (connection) => {
  const requiredTables = ["books", "users", "orders"];
  for (const tableName of requiredTables) {
    if (!(await tableExists(connection, tableName))) {
      throw new Error(
        `Missing required table: ${tableName}. Run schema.sql first before migrate.`
      );
    }
  }

  await connection.query(
    `CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      slug VARCHAR(150) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_categories_slug (slug),
      INDEX idx_categories_name (name)
    )`
  );

  await addColumnIfMissing(connection, "books", "category_id", "INT NULL");
  await addIndexIfMissing(connection, "books", "idx_books_category_id", "(category_id)");
  await addForeignKeyIfMissing(
    connection,
    "books",
    "fk_books_category_id",
    "FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL"
  );

  const [bookRows] = await connection.query(
    "SELECT id, category, category_id FROM books ORDER BY id ASC"
  );

  const categoryIdBySlug = new Map();
  for (const row of bookRows) {
    const categoryName = String(row.category || "").trim();
    if (!categoryName) continue;

    const slug = slugify(categoryName);
    let categoryId = categoryIdBySlug.get(slug);

    if (!categoryId) {
      const [existingRows] = await connection.query(
        "SELECT id FROM categories WHERE slug = ? LIMIT 1",
        [slug]
      );

      if (existingRows.length) {
        categoryId = existingRows[0].id;
      } else {
        const [insertResult] = await connection.query(
          "INSERT INTO categories (name, slug) VALUES (?, ?)",
          [categoryName, slug]
        );
        categoryId = insertResult.insertId;
      }

      categoryIdBySlug.set(slug, categoryId);
    }

    if (!row.category_id) {
      await connection.query("UPDATE books SET category_id = ? WHERE id = ?", [
        categoryId,
        row.id,
      ]);
    }
  }

  await connection.query(
    `CREATE TABLE IF NOT EXISTS shipping_addresses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      recipient_name VARCHAR(255) NOT NULL,
      recipient_email VARCHAR(255),
      phone VARCHAR(50) NOT NULL,
      line1 VARCHAR(255),
      city VARCHAR(120),
      region VARCHAR(120),
      postal_code VARCHAR(40),
      country VARCHAR(120),
      raw_address JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_shipping_addresses_user_id (user_id),
      CONSTRAINT fk_shipping_addresses_user_id
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )`
  );

  await addColumnIfMissing(connection, "orders", "shipping_address_id", "INT NULL");
  await addIndexIfMissing(
    connection,
    "orders",
    "idx_orders_shipping_address_id",
    "(shipping_address_id)"
  );
  await addForeignKeyIfMissing(
    connection,
    "orders",
    "fk_orders_shipping_address_id",
    "FOREIGN KEY (shipping_address_id) REFERENCES shipping_addresses(id) ON DELETE SET NULL"
  );

  const [orderRows] = await connection.query(
    `SELECT id, user_id, name, email, phone, address, shipping_address_id
     FROM orders
     ORDER BY id ASC`
  );

  for (const row of orderRows) {
    if (row.shipping_address_id) continue;

    const address = parseJsonValue(row.address);
    const line1 =
      String(
        address.line1 ||
          address.address ||
          address.street ||
          address.line ||
          ""
      ).trim() || null;

    const city = String(address.city || "").trim() || null;
    const region =
      String(
        address.region || address.state || address.province || ""
      ).trim() || null;
    const postalCode =
      String(address.postal_code || address.postalCode || address.zipcode || address.zip || "").trim() ||
      null;
    const country =
      String(address.country || address.countryRegion || "").trim() || null;

    const [insertResult] = await connection.query(
      `INSERT INTO shipping_addresses
        (user_id, recipient_name, recipient_email, phone, line1, city, region, postal_code, country, raw_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.user_id || null,
        String(row.name || "").trim() || "User",
        String(row.email || "").trim() || null,
        String(row.phone || "").trim() || "N/A",
        line1,
        city,
        region,
        postalCode,
        country,
        JSON.stringify(address),
      ]
    );

    await connection.query(
      "UPDATE orders SET shipping_address_id = ? WHERE id = ?",
      [insertResult.insertId, row.id]
    );
  }
};

const runMigrationWishlistItems = async (connection) => {
  const requiredTables = ["users", "books"];
  for (const tableName of requiredTables) {
    if (!(await tableExists(connection, tableName))) {
      throw new Error(
        `Missing required table: ${tableName}. Run schema.sql first before migrate.`
      );
    }
  }

  await connection.query(
    `CREATE TABLE IF NOT EXISTS wishlist_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      book_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`
  );

  await addIndexIfMissing(
    connection,
    "wishlist_items",
    "idx_wishlist_user_id",
    "(user_id)"
  );
  await addIndexIfMissing(
    connection,
    "wishlist_items",
    "idx_wishlist_book_id",
    "(book_id)"
  );
  await addUniqueIndexIfMissing(
    connection,
    "wishlist_items",
    "uniq_wishlist_user_book",
    "(user_id, book_id)"
  );
  await addForeignKeyIfMissing(
    connection,
    "wishlist_items",
    "fk_wishlist_user_id",
    "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE"
  );
  await addForeignKeyIfMissing(
    connection,
    "wishlist_items",
    "fk_wishlist_book_id",
    "FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE"
  );
};

const runMigrationBooksAuthor = async (connection) => {
  if (!(await tableExists(connection, "books"))) {
    throw new Error("Missing required table: books. Run schema.sql first before migrate.");
  }

  await addColumnIfMissing(
    connection,
    "books",
    "author",
    "VARCHAR(255) DEFAULT '' AFTER description"
  );
};

const runMigrationInventoryAndCart = async (connection) => {
  const requiredTables = ["books", "users"];
  for (const tableName of requiredTables) {
    if (!(await tableExists(connection, tableName))) {
      throw new Error(
        `Missing required table: ${tableName}. Run schema.sql first before migrate.`
      );
    }
  }

  // Feature 1: Stock Management
  await addColumnIfMissing(
    connection,
    "books",
    "stock",
    "INT NOT NULL DEFAULT 100 AFTER new_price"
  );
  await addIndexIfMissing(connection, "books", "idx_books_stock", "(stock)");

  // Feature 3: Persisted Shopping Cart
  await connection.query(
    `CREATE TABLE IF NOT EXISTS carts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_carts_user_id (user_id),
      CONSTRAINT fk_carts_user_id FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );

  await connection.query(
    `CREATE TABLE IF NOT EXISTS cart_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      cart_id INT NOT NULL,
      book_id INT NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_cart_items_cart_book (cart_id, book_id),
      CONSTRAINT fk_cart_items_cart_id FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
      CONSTRAINT fk_cart_items_book_id FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    )`
  );
};

const runMigrationRemoveBookOldPrice = async (connection) => {
  if (!(await tableExists(connection, "books"))) {
    throw new Error("Missing required table: books. Run schema.sql first before migrate.");
  }

  if (!(await columnExists(connection, "books", "old_price"))) {
    console.log("  = books.old_price already removed");
    return;
  }

  await connection.query(
    `CREATE TABLE IF NOT EXISTS books_old_price_backup (
      book_id INT PRIMARY KEY,
      old_price DECIMAL(10, 2) NOT NULL,
      backed_up_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`
  );

  await connection.query(
    `INSERT INTO books_old_price_backup (book_id, old_price)
     SELECT id, old_price FROM books
     ON DUPLICATE KEY UPDATE
       old_price = VALUES(old_price),
       backed_up_at = CURRENT_TIMESTAMP`
  );
  console.log("  + Backed up books.old_price to books_old_price_backup");

  await dropColumnIfExists(connection, "books", "old_price");
};

const migrations = [
  {
    id: "20260225_001_order_customer_hardening",
    run: runMigrationOrderCustomerHardening,
  },
  {
    id: "20260225_002_delivery_workflow",
    run: runMigrationDeliveryWorkflow,
  },
  {
    id: "20260303_001_catalog_shipping_normalization",
    run: runMigrationCatalogAndShippingNormalization,
  },
  {
    id: "20260303_002_wishlist_items",
    run: runMigrationWishlistItems,
  },
  {
    id: "20260317_001_books_author",
    run: runMigrationBooksAuthor,
  },
  {
    id: "20260317_002_inventory_and_cart",
    run: runMigrationInventoryAndCart,
  },
  {
    id: "20260320_001_jwt_auth",
    run: async (connection) => {
      if (!(await tableExists(connection, "users"))) {
        throw new Error("Missing required table: users.");
      }
      await addColumnIfMissing(
        connection,
        "users",
        "password",
        "VARCHAR(255) NULL AFTER email"
      );
    },
  },
  {
    id: "20260320_002_rename_customer_constraints",
    run: async (connection) => {
      // Rename FK and index names from *customer* to *user*
      const renames = [
        { table: "orders", oldFk: "fk_orders_customer_id", newFk: "fk_orders_user_id", col: "user_id", ref: "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL" },
        { table: "carts", oldFk: "fk_carts_customer_id", newFk: "fk_carts_user_id", col: "user_id", ref: "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" },
        { table: "reviews", oldFk: "fk_reviews_customer_id", newFk: "fk_reviews_user_id", col: "user_id", ref: "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL" },
        { table: "shipping_addresses", oldFk: "fk_shipping_addresses_customer_id", newFk: "fk_shipping_addresses_user_id", col: "user_id", ref: "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL" },
        { table: "wishlist_items", oldFk: "fk_wishlist_customer_id", newFk: "fk_wishlist_user_id", col: "user_id", ref: "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE" },
      ];

      for (const r of renames) {
        if (await foreignKeyExists(connection, r.table, r.oldFk)) {
          await connection.query(`ALTER TABLE ${r.table} DROP FOREIGN KEY ${r.oldFk}`);
          await connection.query(`ALTER TABLE ${r.table} ADD CONSTRAINT ${r.newFk} ${r.ref}`);
          console.log(`  ~ Renamed FK ${r.oldFk} -> ${r.newFk} on ${r.table}`);
        }
      }

      // Rename unique constraints with "customer" in name
      const uniqRenames = [
        { table: "carts", oldIdx: "uniq_carts_customer_id", newIdx: "uniq_carts_user_id", cols: "(user_id)" },
        { table: "wishlist_items", oldIdx: "uniq_wishlist_customer_book", newIdx: "uniq_wishlist_user_book", cols: "(user_id, book_id)" },
      ];

      for (const u of uniqRenames) {
        if (await indexExists(connection, u.table, u.oldIdx)) {
          await connection.query(`ALTER TABLE ${u.table} DROP INDEX ${u.oldIdx}, ADD UNIQUE INDEX ${u.newIdx} ${u.cols}`);
          console.log(`  ~ Renamed index ${u.oldIdx} -> ${u.newIdx} on ${u.table}`);
        }
      }

      // Rename regular indexes with "customer" in name
      const idxRenames = [
        { table: "orders", oldIdx: "idx_orders_customer_id", newIdx: "idx_orders_user_id", cols: "(user_id)" },
        { table: "orders", oldIdx: "idx_orders_customer_created", newIdx: "idx_orders_user_created", cols: "(user_id, created_at)" },
        { table: "reviews", oldIdx: "idx_reviews_customer_id", newIdx: "idx_reviews_user_id", cols: "(user_id)" },
        { table: "reviews", oldIdx: "idx_reviews_book_customer", newIdx: "idx_reviews_book_user", cols: "(book_id, user_id)" },
        { table: "shipping_addresses", oldIdx: "idx_shipping_addresses_customer_id", newIdx: "idx_shipping_addresses_user_id", cols: "(user_id)" },
        { table: "wishlist_items", oldIdx: "idx_wishlist_customer_id", newIdx: "idx_wishlist_user_id", cols: "(user_id)" },
      ];

      for (const i of idxRenames) {
        if (await indexExists(connection, i.table, i.oldIdx)) {
          await connection.query(`ALTER TABLE ${i.table} DROP INDEX ${i.oldIdx}, ADD INDEX ${i.newIdx} ${i.cols}`);
          console.log(`  ~ Renamed index ${i.oldIdx} -> ${i.newIdx} on ${i.table}`);
        }
      }
    },
  },
  {
    id: "20260324_001_review_helpfulness_voting",
    run: async (connection) => {
      // review_votes table
      if (!(await tableExists(connection, "review_votes"))) {
        await connection.query(`
          CREATE TABLE review_votes (
            review_id INT NOT NULL,
            user_id INT NOT NULL,
            vote TINYINT NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (review_id, user_id),
            INDEX idx_review_votes_user (user_id),
            CONSTRAINT fk_review_votes_review_id
              FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE,
            CONSTRAINT fk_review_votes_user_id
              FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )
        `);
        console.log("  + Created table review_votes");
      }

      // helpful_count column on reviews
      await addColumnIfMissing(
        connection,
        "reviews",
        "helpful_count",
        "INT NOT NULL DEFAULT 0 AFTER replied_at"
      );
    },
  },
  {
    id: "20260401_001_review_reputation_penalty",
    run: async (connection) => {
      if (!(await tableExists(connection, "users"))) {
        throw new Error("Missing required table: users.");
      }

      // Reputation points earned from quality reviews & helpful votes
      await addColumnIfMissing(
        connection,
        "users",
        "reputation_points",
        "INT NOT NULL DEFAULT 0"
      );

      // Progressive penalty: 0=none, 1=warning, 2=ban-30d, 3=ban-365d
      await addColumnIfMissing(
        connection,
        "users",
        "penalty_level",
        "TINYINT NOT NULL DEFAULT 0"
      );

      // Timestamp until which the user cannot post reviews
      await addColumnIfMissing(
        connection,
        "users",
        "review_banned_until",
        "DATETIME NULL DEFAULT NULL"
      );
    },
  },
  {
    id: "20260401_002_review_rejection_reason",
    run: async (connection) => {
      if (!(await tableExists(connection, "reviews"))) {
        throw new Error("Missing required table: reviews.");
      }

      await connection.query(
        "ALTER TABLE reviews MODIFY COLUMN status ENUM('pending','published','rejected') NOT NULL DEFAULT 'pending'"
      );
      console.log("  ~ Updated reviews.status enum to include rejected");

      await addColumnIfMissing(
        connection,
        "reviews",
        "moderation_note",
        "VARCHAR(255) NULL AFTER admin_reply"
      );
    },
  },
  {
    id: "20260401_003_review_approval_reward_guard",
    run: async (connection) => {
      if (!(await tableExists(connection, "reviews"))) {
        throw new Error("Missing required table: reviews.");
      }

      await addColumnIfMissing(
        connection,
        "reviews",
        "approval_reward_granted",
        "TINYINT(1) NOT NULL DEFAULT 0 AFTER is_verified_purchase"
      );
    },
  },
  {
    id: "20260401_004_order_pending_refund_status",
    run: async (connection) => {
      if (!(await tableExists(connection, "orders"))) {
        throw new Error("Missing required table: orders.");
      }

      // Extend payment_status ENUM to include pending_refund
      await connection.query(
        "ALTER TABLE orders MODIFY COLUMN payment_status ENUM('pending','paid','failed','cancelled','pending_refund') NOT NULL DEFAULT 'pending'"
      );
      console.log("  ~ Updated orders.payment_status enum to include pending_refund");
    },
  },
  {
    id: "20260421_001_remove_book_old_price",
    run: runMigrationRemoveBookOldPrice,
  },
  {
    id: "20260421_002_simplify_delivery_status",
    run: async (connection) => {
      if (!(await tableExists(connection, "deliveries"))) {
        // Nothing to migrate yet — schema.sql will use the new ENUM.
        return;
      }

      // Collapse removed states into the remaining ones before altering the ENUM.
      // packed → processing  (still being prepared)
      // out_for_delivery → processing  (no real shipper integration; admin marks delivered manually)
      await connection.query(
        "UPDATE deliveries SET status = 'processing' WHERE status IN ('packed', 'out_for_delivery')"
      );

      await connection.query(
        "ALTER TABLE deliveries MODIFY COLUMN status ENUM('pending','processing','delivered','cancelled') NOT NULL DEFAULT 'pending'"
      );
      console.log("  ~ Simplified deliveries.status enum to 4 values");
    },
  },
];

async function main() {
  const connection = await pool.getConnection();
  try {
    await ensureMigrationsTable(connection);

    for (const migration of migrations) {
      if (await isApplied(connection, migration.id)) {
        console.log(`Migration ${migration.id} already applied.`);
        continue;
      }

      console.log(`Applying migration ${migration.id}...`);
      await migration.run(connection);
      await markApplied(connection, migration.id);
      console.log(`Migration ${migration.id} applied successfully.`);
    }
  } catch (error) {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    connection.release();
    await pool.end();
  }
}

main();
