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

async function main() {
  const connection = await pool.getConnection();
  try {
    if (!(await tableExists(connection, "books"))) {
      throw new Error("Missing books table.");
    }

    if (await columnExists(connection, "books", "old_price")) {
      console.log("books.old_price already exists. No rollback needed.");
      return;
    }

    await connection.query(
      "ALTER TABLE books ADD COLUMN old_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER cover_image"
    );

    if (await tableExists(connection, "books_old_price_backup")) {
      await connection.query(
        `UPDATE books b
         LEFT JOIN books_old_price_backup backup ON backup.book_id = b.id
         SET b.old_price = COALESCE(backup.old_price, b.new_price)`
      );
      console.log("Restored books.old_price from books_old_price_backup.");
    } else {
      await connection.query("UPDATE books SET old_price = new_price");
      console.log("Restored books.old_price from books.new_price because no backup table exists.");
    }

    if (await tableExists(connection, "schema_migrations")) {
      await connection.query(
        "DELETE FROM schema_migrations WHERE id = ?",
        ["20260421_001_remove_book_old_price"]
      );
    }
  } catch (error) {
    console.error("Rollback failed:", error.message);
    process.exitCode = 1;
  } finally {
    connection.release();
    await pool.end();
  }
}

main();
