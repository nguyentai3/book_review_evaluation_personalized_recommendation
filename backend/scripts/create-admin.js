require("dotenv").config();
const bcrypt = require("bcrypt");
const pool = require("../src/db");

const username = process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_PASSWORD;

if (!username || !password) {
  console.error("Missing ADMIN_USERNAME or ADMIN_PASSWORD in environment.");
  process.exit(1);
}

async function createAdmin() {
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query(
      "INSERT INTO admins (username, password, role) VALUES (?, ?, 'admin')",
      [username, hashedPassword]
    );
    console.log("Admin user created successfully.");
  } catch (error) {
    if (error && error.code === "ER_DUP_ENTRY") {
      console.error("Admin user already exists.");
    } else {
      console.error("Failed to create admin user:", error.message);
    }
  } finally {
    await pool.end();
  }
}

createAdmin();
