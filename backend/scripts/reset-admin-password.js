require("dotenv").config();
const bcrypt = require("bcrypt");
const pool = require("../src/db");

const username = process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_PASSWORD;

if (!username || !password) {
  console.error("Missing ADMIN_USERNAME or ADMIN_PASSWORD in environment.");
  process.exit(1);
}

async function resetAdminPassword() {
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      "UPDATE admins SET password = ? WHERE username = ?",
      [hashedPassword, username]
    );

    if (!result.affectedRows) {
      await pool.query(
        "INSERT INTO admins (username, password, role) VALUES (?, ?, 'admin')",
        [username, hashedPassword]
      );
    }

    console.log("Admin password updated successfully.");
  } catch (error) {
    console.error("Failed to update admin password:", error.message);
  } finally {
    await pool.end();
  }
}

resetAdminPassword();
