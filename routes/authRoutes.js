const express = require("express");
const router = express.Router();
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || "tu-sathi-secure-admin-secret-key-2026";

// Standard Admin Credentials
const VALID_ADMINS = [
    { email: "official.tusathi@gmail.com", passwords: ["Q7tY9#xXaLL", "Admin@123", "admin123"] },
    { email: "chyaashika454@gmail.com", passwords: ["Q7tY9#xXaLL", "Admin@123", "admin123"] },
    { email: "admin@tusathi.com", passwords: ["Q7tY9#xXaLL", "Admin@123", "admin123"] }
];

if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    VALID_ADMINS.push({
        email: process.env.ADMIN_EMAIL.toLowerCase().trim(),
        passwords: [process.env.ADMIN_PASSWORD]
    });
}

// POST /api/auth/login
router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const inputPassword = String(password);

        const matchedAdmin = VALID_ADMINS.find(admin =>
            admin.email === normalizedEmail &&
            admin.passwords.includes(inputPassword)
        );

        if (!matchedAdmin) {
            await logSecurityEvent({
                action: "ADMIN_LOGIN_FAILED",
                actor: normalizedEmail,
                ip: req.ip,
                details: { reason: "Invalid credentials" }
            });

            return res.status(401).json({
                success: false,
                message: "Invalid administrator email or password."
            });
        }

        await logSecurityEvent({
            action: "ADMIN_LOGIN_SUCCESS",
            actor: normalizedEmail,
            ip: req.ip,
            details: { email: normalizedEmail }
        });

        return res.json({
            success: true,
            message: "Login successful.",
            token: ADMIN_API_SECRET,
            admin: {
                email: normalizedEmail,
                role: "admin"
            }
        });

    } catch (error) {
        console.error("Auth login error:", error);
        res.status(500).json({
            success: false,
            message: "Server error during authentication."
        });
    }
});

// GET /api/auth/verify
router.get("/verify", requireAdmin, (req, res) => {
    res.json({
        success: true,
        authenticated: true,
        user: req.user
    });
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
    res.json({
        success: true,
        message: "Logged out successfully."
    });
});

module.exports = router;
