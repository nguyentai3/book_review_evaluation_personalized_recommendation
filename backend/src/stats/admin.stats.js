const express = require('express');
const pool = require('../db');
const router = express.Router();
router.get("/", async (req, res) => {
    try {
        const [[{ totalOrders }]] = await pool.query(
            "SELECT COUNT(*) AS totalOrders FROM orders"
        );

        const [[{ totalSales }]] = await pool.query(
            "SELECT COALESCE(SUM(total_price), 0) AS totalSales FROM orders WHERE payment_status = 'paid'"
        );

        const [[{ trendingBooks }]] = await pool.query(
            "SELECT COUNT(*) AS trendingBooks FROM books WHERE trending = 1"
        );

        const [[{ totalBooks }]] = await pool.query(
            "SELECT COUNT(*) AS totalBooks FROM books"
        );

        const [[{ totalUsers }]] = await pool.query(
            "SELECT COUNT(*) AS totalUsers FROM users WHERE status = 'active'"
        );

        const [[{ totalReviews }]] = await pool.query(
            "SELECT COUNT(*) AS totalReviews FROM reviews"
        );

        const [[{ avgRating }]] = await pool.query(
            "SELECT COALESCE(ROUND(AVG(rating), 2), 0) AS avgRating FROM reviews"
        );

        const [statusBreakdownRows] = await pool.query(
            `SELECT status, COUNT(*) AS count FROM orders GROUP BY status`
        );
        const ordersByStatus = {};
        statusBreakdownRows.forEach(r => { ordersByStatus[r.status] = Number(r.count); });

        const [paymentMethodRows] = await pool.query(
            `SELECT payment_method, COUNT(*) AS count,
                    COALESCE(SUM(total_price), 0) AS total
             FROM orders WHERE status != 'cancelled'
             GROUP BY payment_method`
        );
        const paymentMethods = paymentMethodRows.map(r => ({
            method: r.payment_method,
            count: Number(r.count),
            total: Number(r.total),
        }));

        const [lowStockRows] = await pool.query(
            `SELECT id, title, stock FROM books WHERE stock <= 5 ORDER BY stock ASC LIMIT 10`
        );
        const lowStockBooks = lowStockRows.map(r => ({
            id: r.id,
            title: r.title,
            stock: r.stock,
        }));

        const [bestSellerRows] = await pool.query(
            `SELECT b.id, b.title, b.cover_image, SUM(oi.quantity) AS totalSold,
                    COALESCE(SUM(oi.quantity * oi.price), 0) AS revenue
             FROM order_items oi
             JOIN books b ON b.id = oi.book_id
             JOIN orders o ON o.id = oi.order_id AND o.status != 'cancelled'
             GROUP BY b.id, b.title, b.cover_image
             ORDER BY totalSold DESC
             LIMIT 10`
        );
        const bestSellers = bestSellerRows.map(r => ({
            id: r.id,
            title: r.title,
            coverImage: r.cover_image,
            totalSold: Number(r.totalSold),
            revenue: Number(r.revenue),
        }));

        const [categoryRows] = await pool.query(
            `SELECT b.category, COUNT(DISTINCT b.id) AS bookCount,
                    COALESCE(SUM(oi.quantity), 0) AS totalSold
             FROM books b
             LEFT JOIN order_items oi ON oi.book_id = b.id
             LEFT JOIN orders o ON o.id = oi.order_id AND o.status != 'cancelled'
             GROUP BY b.category
             ORDER BY totalSold DESC`
        );
        const categoryPerformance = categoryRows.map(r => ({
            category: r.category,
            bookCount: Number(r.bookCount),
            totalSold: Number(r.totalSold),
        }));

        const [monthlyRows] = await pool.query(
            `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month,
                    COALESCE(SUM(total_price), 0) AS totalSales,
                    COUNT(*) AS totalOrders
             FROM orders
             WHERE status != 'cancelled'
             GROUP BY month
             ORDER BY month`
        );

        const monthlySales = monthlyRows.map((row) => ({
            _id: row.month,
            totalSales: row.totalSales,
            totalOrders: row.totalOrders,
        }));

        const [topUserRows] = await pool.query(
            `SELECT email,
                    MAX(name) AS name,
                    COUNT(*) AS ordersCount,
                    COALESCE(SUM(total_price), 0) AS totalSpent
             FROM orders
             WHERE status != 'cancelled'
             GROUP BY email
             ORDER BY totalSpent DESC
             LIMIT 6`
        );

        const topUsers = topUserRows.map((row) => ({
            name: row.name,
            email: row.email,
            ordersCount: Number(row.ordersCount),
            totalSpent: Number(row.totalSpent),
        }));

        const [recentOrderRows] = await pool.query(
            `SELECT id,
                    name,
                    email,
                    total_price,
                    status,
                    payment_status,
                    created_at
             FROM orders
             ORDER BY created_at DESC
             LIMIT 8`
        );

        const recentOrders = recentOrderRows.map((row) => ({
            id: row.id,
            name: row.name,
            email: row.email,
            totalPrice: Number(row.total_price),
            status: row.status,
            paymentStatus: row.payment_status,
            createdAt: row.created_at,
        }));

        const [reviewsPerDayRows] = await pool.query(
            `SELECT DATE(created_at) AS day, COUNT(*) AS count
             FROM reviews
             WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
             GROUP BY day
             ORDER BY day`
        );
        const reviewsPerDay = reviewsPerDayRows.map(r => ({
            day: r.day,
            count: Number(r.count),
        }));

        const [ratingTrendRows] = await pool.query(
            `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month,
                    ROUND(AVG(rating), 2) AS avgRating,
                    COUNT(*) AS count
             FROM reviews
             GROUP BY month
             ORDER BY month`
        );
        const ratingTrend = ratingTrendRows.map(r => ({
            month: r.month,
            avgRating: Number(r.avgRating),
            count: Number(r.count),
        }));

        const [ratingDistRows] = await pool.query(
            `SELECT rating, COUNT(*) AS count
             FROM reviews
             GROUP BY rating
             ORDER BY rating`
        );
        const ratingDistribution = {};
        for (let i = 1; i <= 5; i++) ratingDistribution[i] = 0;
        ratingDistRows.forEach(r => { ratingDistribution[r.rating] = Number(r.count); });

        const [reviewStatusRows] = await pool.query(
            `SELECT status, COUNT(*) AS count FROM reviews GROUP BY status`
        );
        const reviewsByStatus = {};
        reviewStatusRows.forEach(r => { reviewsByStatus[r.status] = Number(r.count); });

        const [[evalStats]] = await pool.query(
            `SELECT
               ROUND(AVG(delivery_rating), 2) AS avgDelivery,
               ROUND(AVG(packaging_rating), 2) AS avgPackaging,
               ROUND(AVG(service_rating), 2) AS avgService,
               ROUND(AVG((delivery_rating + packaging_rating + service_rating) / 3), 2) AS avgOverall,
               SUM(would_recommend) AS recommendCount,
               COUNT(*) AS totalEvaluations
             FROM order_evaluations`
        );

        res.status(200).json({
            totalOrders,
            totalSales,
            trendingBooks,
            totalBooks,
            totalUsers,
            totalReviews,
            avgRating,
            ordersByStatus,
            paymentMethods,
            lowStockBooks,
            bestSellers,
            categoryPerformance,
            monthlySales,
            topUsers,
            recentOrders,
            reviewsPerDay,
            ratingTrend,
            ratingDistribution,
            reviewsByStatus,
            evaluationStats: {
                avgDelivery: Number(evalStats?.avgDelivery) || 0,
                avgPackaging: Number(evalStats?.avgPackaging) || 0,
                avgService: Number(evalStats?.avgService) || 0,
                avgOverall: Number(evalStats?.avgOverall) || 0,
                recommendRate: evalStats?.totalEvaluations > 0
                    ? Math.round((Number(evalStats.recommendCount) / Number(evalStats.totalEvaluations)) * 100)
                    : 0,
                totalEvaluations: Number(evalStats?.totalEvaluations) || 0,
            },
        });
      
    } catch (error) {
        console.error("Error fetching admin stats:", error);
        res.status(500).json({ message: "Failed to fetch admin stats" });
    }
})

module.exports = router;
