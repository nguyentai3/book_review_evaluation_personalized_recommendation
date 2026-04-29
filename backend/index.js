const express = require("express");
const http = require("http");
const path = require("path");
const cors = require("cors");
const { initSocket } = require("./src/socket");
require("dotenv").config();

const pool = require("./src/db");
const AppError = require("./src/utils/AppError");
const verifyAdminToken = require("./src/middleware/verifyAdminToken");
const errorHandler = require("./src/middleware/errorHandler");
const sanitizeInput = require("./src/middleware/sanitizeInput");

const app = express();
const server = http.createServer(app);

initSocket(server);

const port = process.env.PORT || 5001;

const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(sanitizeInput);

const bookRoutes = require("./src/books/book.route");
const orderRoutes = require("./src/orders/order.route");
const adminOrderRoutes = require("./src/orders/admin.order.route");
const adminEvaluationRoutes = require("./src/orders/admin.evaluation.route");
const userRoutes = require("./src/users/user.route");
const adminAuthRoutes = require("./src/admin/admin.auth.route");
const adminRoutes = require("./src/stats/admin.stats");
const adminReviewRoutes = require("./src/reviews/admin.review.route");
const adminUserRoutes = require("./src/users/admin.user.route");
const paymentRoutes = require("./src/payments/payments.routes");
const userApiRoutes = require("./src/users/user.api.route");
const categoryRoutes = require("./src/categories/category.route");
const cartRoutes = require("./src/cart/cart.route");
const uploadRoutes = require("./src/uploads/upload.route");

app.use("/api/books", bookRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/auth", userRoutes);
app.use("/api/auth/admin", adminAuthRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/admin", verifyAdminToken);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/reviews", adminReviewRoutes);
app.use("/api/admin/orders", adminOrderRoutes);
app.use("/api/admin/evaluations", adminEvaluationRoutes);
app.use("/api/admin/users", adminUserRoutes);

app.use("/api/payments", paymentRoutes);
app.use("/api/users", userApiRoutes);

app.get("/", (req, res) => {
  res.send("Book Store Server is running!");
});

app.use((req, res, next) => {
  next(new AppError(`Route not found: ${req.originalUrl}`, 404, "ROUTE_NOT_FOUND"));
});

app.use(errorHandler);

async function startServer() {
  try {
    const connection = await pool.getConnection();
    connection.release();
    console.log("MySQL connect successfully!");
  } catch (err) {
    console.error("MySQL connect failed:", err.message);
  }

  server
    .listen(port, () => {
      console.log(`Example app listening on port ${port}`);
    })
    .on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.error(`Port ${port} is already in use. Run: lsof -ti:${port} | xargs kill -9`);
      } else {
        console.error("Server error:", err.message);
      }
      process.exit(1);
    });
}

startServer();

module.exports = app;
