const express = require("express");
const cors = require("cors");
require("dotenv").config();

const path = require("path");
const connectDB = require("./config/db");

const {
    securityHeaders,
    mongoSanitize,
    globalLimiter
} = require("./middleware/security");

const courseRoutes = require("./routes/courseRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const resourceRoutes = require("./routes/resourceRoutes");
const subscriberRoutes = require("./routes/SubscriberRoutes");
const messageRoutes = require("./routes/messageRoutes");
const contributionRoutes = require("./routes/ContributionRoutes");
const noticeRoutes = require("./routes/noticeRoutes");
const editRoutes = require("./routes/editRoutes");
const contributorsRoutes = require("./routes/ContributorsRoutes");
const notificationRoutes = require("./routes/NotificationRoutes");
const authRoutes = require("./routes/authRoutes");
const scraperRoutes = require("./routes/scraperRoutes");

const app = express();

// Connect to MongoDB
connectDB();

// 1. Security Headers (HSTS, nosniff, CSP, X-Frame-Options)
app.use(securityHeaders);

// 2. CORS configuration (Whitelisted origins + localhost development)
const defaultAllowedOrigins = [
    "https://frontend-zeta-gilt-86.vercel.app",
    "https://tusathi.edu.np",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost",
    "http://127.0.0.1",
    "http://localhost:3000",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "https://admin-tu-sathii.vercel.app",
];

const envAllowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS
        .split(",")
        .map(o => o.trim().replace(/\/+$/, ""))
        .filter(Boolean)
    : [];

const allowedOrigins = Array.from(
    new Set([...defaultAllowedOrigins, ...envAllowedOrigins])
);

app.use(
    cors({
        origin: function (origin, callback) {
            // Allow requests with no origin (e.g., server-to-server curl, mobile apps)
            if (!origin) {
                return callback(null, true);
            }
            const normalizedOrigin = origin.replace(/\/+$/, "");
            if (
                allowedOrigins.includes(normalizedOrigin) ||
                /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalizedOrigin)
            ) {
                return callback(null, true);
            }
            return callback(new Error(`CORS: Origin ${origin} not allowed`));
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization", "X-Admin-Token", "X-CSRF-Token"],
        optionsSuccessStatus: 204
    })
);

// 3. Request Body Parsing with size limits to prevent Denial of Service
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// 4. NoSQL Injection Protection
app.use(mongoSanitize);

// 5. Global Rate Limiter on API routes
app.use("/api", globalLimiter);

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/scraper", scraperRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/resources", resourceRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/subscribers", subscriberRoutes);
app.use("/api/contributions", contributionRoutes);
app.use("/api/notices", noticeRoutes);
app.use("/api/edit", editRoutes);
app.use("/api/contributor", contributorsRoutes);
app.use("/api/notifications", notificationRoutes);

// Serve separated Admin Dashboard folder
app.use("/dashboard", express.static(path.join(__dirname, "../dashboard")));

// Clean slug URL redirect for subjects: /subject/:slug -> /subject.html?slug=:slug
app.get("/subject/:slug", (req, res) => {
    const slug = encodeURIComponent(String(req.params.slug || "").trim());
    const query = new URLSearchParams(req.query);
    if (!query.has("slug")) query.set("slug", req.params.slug);
    return res.redirect(302, `/subject.html?${query.toString()}`);
});

// Serve frontend static assets when hosted together or in unified mode
app.use(express.static(path.join(__dirname, "../frontend")));

// Protected Static PDF Uploads with Security Headers
app.use(
    "/uploads",
    (req, res, next) => {
        res.removeHeader("X-Frame-Options");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader(
            "Content-Security-Policy",
            "default-src 'none'; frame-ancestors 'self' https://frontend-zeta-gilt-86.vercel.app http://localhost:* http://127.0.0.1:*"
        );
        next();
    },
    express.static(path.join(__dirname, "uploads"), {
        dotfiles: "deny",
        setHeaders: (res, filePath) => {
            if (filePath.endsWith(".pdf")) {
                res.setHeader("Content-Type", "application/pdf");
                res.setHeader("Content-Disposition", "inline");
            }
        }
    })
);

// Health Check
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "TU-Sathi Secure Backend is running",
        timestamp: new Date().toISOString()
    });
});

// Centralized Error Handler
app.use((err, req, res, next) => {
    console.error("[ERROR]", err);
    res.status(err.status || 500).json({
        success: false,
        message: process.env.NODE_ENV === "production"
            ? "An unexpected error occurred."
            : err.message
    });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`TU-Sathi Secure Server running on port ${PORT}`);
});