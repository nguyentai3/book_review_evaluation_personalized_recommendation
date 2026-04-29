const jwt = require("jsonwebtoken");
const pool = require("../db");
const JWT_SECRET = process.env.JWT_SECRET_KEY;

const verifyUserToken = (req, res, next) => {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ message: "Missing token" });
  }

  if (!JWT_SECRET) {
    return res.status(500).json({ message: "JWT secret is not configured." });
  }

  jwt.verify(match[1], JWT_SECRET, async (err, decoded) => {
    if (err) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }

    if (String(decoded.role || "").toLowerCase() === "admin") {
      return res.status(403).json({ message: "Admin token cannot access user routes" });
    }

    let email = decoded.email || "";
    let name = decoded.name || "";

    if (!email && decoded.id) {
      try {
        const [rows] = await pool.query(
          "SELECT email, name FROM users WHERE id = ? LIMIT 1",
          [decoded.id]
        );
        if (rows.length) {
          email = rows[0].email || "";
          name = name || rows[0].name || "";
        }
      } catch (dbErr) {
        console.error("verifyUserToken DB fallback error:", dbErr.message);
      }
    }

    req.authUser = {
      uid: String(decoded.id),
      email,
      name,
      picture: "",
      phone: "",
    };
    next();
  });
};

module.exports = verifyUserToken;
