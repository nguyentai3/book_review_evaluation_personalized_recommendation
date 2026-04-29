const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const pool = require("../db");

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET_KEY;

router.post("/register", async (req, res) => {
    const name = (req.body.name || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const password = (req.body.password || "").trim();

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }
    if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    try {
        const [existing] = await pool.query(
            "SELECT id, status FROM users WHERE email = ? LIMIT 1",
            [email]
        );

        if (existing.length) {
            return res.status(409).json({ message: "Email already registered" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const [result] = await pool.query(
            `INSERT INTO users (name, email, password, status, last_login_at)
             VALUES (?, ?, ?, 'active', NOW())`,
            [name || null, email, hashedPassword]
        );

        const token = jwt.sign(
            { id: result.insertId, email, name, role: "user" },
            JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(201).json({
            message: "Registration successful",
            token,
            user: { id: result.insertId, email, name, role: "user", status: "active" },
        });
    } catch (error) {
        console.error("User registration failed", error);
        return res.status(500).json({ message: "Registration failed" });
    }
});

router.post("/login", async (req, res) => {
    const email = (req.body.email || "").trim().toLowerCase();
    const password = (req.body.password || "").trim();

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }

    try {
        const [rows] = await pool.query(
            "SELECT id, name, email, password, status FROM users WHERE email = ? LIMIT 1",
            [email]
        );

        const user = rows[0];
        if (!user) {
            return res.status(401).json({ message: "Invalid email or password" });
        }
        if (!user.password) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        if (user.status === "blocked") {
            const [blockInfo] = await pool.query(
                "SELECT block_reason, blocked_at FROM users WHERE id = ? LIMIT 1",
                [user.id]
            );
            await pool.query("UPDATE users SET last_login_at = NOW() WHERE id = ?", [user.id]);
            const token = jwt.sign(
                { id: user.id, email: user.email, name: user.name || "", role: "user" },
                JWT_SECRET,
                { expiresIn: "7d" }
            );
            return res.status(200).json({
                message: "Login successful",
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name || "",
                    role: "user",
                    status: "blocked",
                    blockReason: blockInfo[0]?.block_reason || null,
                    blockedAt: blockInfo[0]?.blocked_at || null,
                },
            });
        }

        await pool.query(
            "UPDATE users SET last_login_at = NOW(), status = 'active' WHERE id = ?",
            [user.id]
        );

        const token = jwt.sign(
            { id: user.id, email: user.email, name: user.name || "", role: "user" },
            JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(200).json({
            message: "Login successful",
            token,
            user: { id: user.id, email: user.email, name: user.name || "", role: "user", status: "active" },
        });
    } catch (error) {
        console.error("User login failed", error);
        return res.status(500).json({ message: "Login failed" });
    }
});

module.exports = router;
