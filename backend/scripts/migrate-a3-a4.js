/**
 * Migration for Section A fixes:
 * - A3: Add cancel_reason to orders, add 'refunded' to payment_status ENUM
 * - A4: Add block_reason + blocked_at to users
 *
 * Usage: node scripts/migrate-a3-a4.js
 */

require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const pool = require("../src/db");

async function run() {
  const connection = await pool.getConnection();
  try {
    console.log("Running A3/A4 migrations...\n");

    // A3: Add cancel_reason column to orders
    try {
      await connection.query("ALTER TABLE orders ADD COLUMN cancel_reason TEXT NULL AFTER txn_ref");
      console.log("  + orders.cancel_reason added");
    } catch (err) {
      if (err.code === "ER_DUP_FIELDNAME") console.log("  = orders.cancel_reason already exists");
      else throw err;
    }

    // A3: Add 'refunded' to payment_status ENUM
    try {
      await connection.query(
        `ALTER TABLE orders MODIFY COLUMN payment_status
         ENUM('pending', 'paid', 'failed', 'cancelled', 'pending_refund', 'refunded')
         NOT NULL DEFAULT 'pending'`
      );
      console.log("  + orders.payment_status ENUM updated (added 'refunded')");
    } catch (err) {
      console.error("  ! Failed to update payment_status ENUM:", err.message);
    }

    // A4: Add block_reason column to users
    try {
      await connection.query("ALTER TABLE users ADD COLUMN block_reason TEXT NULL AFTER review_banned_until");
      console.log("  + users.block_reason added");
    } catch (err) {
      if (err.code === "ER_DUP_FIELDNAME") console.log("  = users.block_reason already exists");
      else throw err;
    }

    // A4: Add blocked_at column to users
    try {
      await connection.query("ALTER TABLE users ADD COLUMN blocked_at DATETIME NULL AFTER block_reason");
      console.log("  + users.blocked_at added");
    } catch (err) {
      if (err.code === "ER_DUP_FIELDNAME") console.log("  = users.blocked_at already exists");
      else throw err;
    }

    console.log("\nDone.");
  } finally {
    connection.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
