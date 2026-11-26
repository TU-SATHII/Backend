const crypto = require("crypto");

/**
 * Admin Authentication Middleware
 * Validates Bearer token in the Authorization header against ADMIN_API_SECRET.
 * Uses timing-safe string comparison to prevent side-channel timing attacks.
 */
function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization || req.headers["x-admin-token"];

    if (!authHeader) {
        return res.status(401).json({
            success: false,
            message: "Authentication required. Missing Authorization header."
        });
    }

    const secret = process.env.ADMIN_API_SECRET || "tu-sathi-secure-admin-secret-key-2026";
    let token = "";

    if (authHeader.startsWith("Bearer ")) {
        token = authHeader.substring(7).trim();
    } else {
        token = String(authHeader).trim();
    }

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Authentication required. Bearer token is empty."
        });
    }

    try {
        const tokenBuffer = Buffer.from(token);
        const secretBuffer = Buffer.from(secret);

        // Constant-time comparison
        if (
            tokenBuffer.length === secretBuffer.length &&
            crypto.timingSafeEqual(tokenBuffer, secretBuffer)
        ) {
            req.user = {
                role: "admin",
                authenticated: true
            };
            return next();
        }
    } catch (err) {
        console.error("Auth timingSafeEqual error:", err);
    }

    return res.status(403).json({
        success: false,
        message: "Forbidden. Invalid administrator token."
    });
}

module.exports = {
    requireAdmin
};
