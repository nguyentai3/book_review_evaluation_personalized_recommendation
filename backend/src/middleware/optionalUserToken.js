const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET_KEY;

const optionalUserToken = (req, _res, next) => {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !JWT_SECRET) return next();

  try {
    const decoded = jwt.verify(match[1], JWT_SECRET);
    if (String(decoded.role || "").toLowerCase() !== "admin" && decoded.id) {
      req.userId = decoded.id;
    }
  } catch {
  }

  next();
};

module.exports = optionalUserToken;
