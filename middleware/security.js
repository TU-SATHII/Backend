/**
 * Security Middleware for Express
 * - HTTP Security Headers (HSTS, nosniff, frameguard, CSP, Referrer-Policy)
 * - NoSQL Injection Sanitization (strips keys starting with $ or containing .)
 * - In-Memory Sliding-Window Rate Limiting
 */

// 1. HTTP Security Headers
function securityHeaders(req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains; preload"
    );
    res.setHeader(
        "Content-Security-Policy",
        "default-src 'self' https://frontend-zeta-gilt-86.vercel.app https://backend-8imn.onrender.com http://localhost:* http://127.0.0.1:*; " +
        "img-src 'self' data: blob: https://frontend-zeta-gilt-86.vercel.app https://backend-8imn.onrender.com http://localhost:* http://127.0.0.1:*; " +
        "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net; " +
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; " +
        "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; " +
        "frame-src 'self' blob: https://backend-8imn.onrender.com https://portal.tu.edu.np https://iost.tu.edu.np http://localhost:* http://127.0.0.1:*; " +
        "connect-src 'self' https://backend-8imn.onrender.com https://portal.tu.edu.np https://iost.tu.edu.np http://localhost:* http://127.0.0.1:*; " +
        "object-src 'self' blob:;"
    );
    next();
}

// 2. NoSQL Injection Sanitizer
function sanitizeValue(val) {
    if (!val || typeof val !== "object") {
        return val;
    }

    if (Array.isArray(val)) {
        return val.map(sanitizeValue);
    }

    const clean = {};
    for (const [key, value] of Object.entries(val)) {
        // Strip MongoDB query operators ($gt, $ne, $regex, etc.) or dot notation
        if (key.startsWith("$") || key.includes(".")) {
            console.warn(`[SECURITY ALERT] NoSQL injection attempt blocked. Prohibited key: "${key}"`);
            continue;
        }
        clean[key] = sanitizeValue(value);
    }
    return clean;
}

function mongoSanitize(req, res, next) {
    if (req.body && typeof req.body === "object") {
        req.body = sanitizeValue(req.body);
    }
    if (req.query && typeof req.query === "object") {
        req.query = sanitizeValue(req.query);
    }
    if (req.params && typeof req.params === "object") {
        req.params = sanitizeValue(req.params);
    }
    next();
}

// 3. In-Memory Sliding-Window Rate Limiter
function createRateLimiter({ windowMs, max, message }) {
    const hits = new Map();

    // Periodic cleanup of expired records every 5 minutes
    setInterval(() => {
        const now = Date.now();
        for (const [ip, record] of hits.entries()) {
            if (now - record.startTime > windowMs) {
                hits.delete(ip);
            }
        }
    }, 5 * 60 * 1000).unref();

    return function rateLimiter(req, res, next) {
        const ip = req.ip || req.connection.remoteAddress || "127.0.0.1";
        const now = Date.now();

        let record = hits.get(ip);
        if (!record || now - record.startTime > windowMs) {
            record = { count: 1, startTime: now };
            hits.set(ip, record);
            return next();
        }

        record.count++;
        if (record.count > max) {
            const retryAfterSec = Math.ceil((record.startTime + windowMs - now) / 1000);
            res.setHeader("Retry-After", retryAfterSec);
            return res.status(429).json({
                success: false,
                message: message || "Too many requests. Please try again later.",
                retryAfter: retryAfterSec
            });
        }

        next();
    };
}

// Pre-configured rate limiters
const globalLimiter = createRateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 150,
    message: "Request limit exceeded. Please slow down."
});

const messageLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000, // 10 minutes
    max: 6,
    message: "Too many messages sent from this IP. Please wait 10 minutes."
});

const contributionLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 6,
    message: "Too many upload attempts. Please wait 15 minutes."
});

module.exports = {
    securityHeaders,
    mongoSanitize,
    createRateLimiter,
    globalLimiter,
    messageLimiter,
    contributionLimiter
};
