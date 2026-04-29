const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET_KEY

const verifyAdminToken =  (req, res, next) => {
    const header = req.headers['authorization'] || "";
    const token = header.startsWith("Bearer ") ? header.split(' ')[1] : null;

    if (!token) {
        return res.status(401).json({ message: 'Access denied. No token provided.' });
    }

    if (!JWT_SECRET) {
        return res.status(500).json({ message: "JWT secret is not configured." });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ message: 'Invalid credentials.' });
        }

        // chuyen role ve lowercase de tranh case-sensitive
        const role = (user?.role || "").toString().toLowerCase();
        if (role !== "admin") {
            return res.status(403).json({ message: "Admin role required." });
        }

        req.admin = user;
        next();
    });

}

module.exports = verifyAdminToken;
