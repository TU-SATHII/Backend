const express = require("express");
const router = express.Router();
const fs = require("fs");
const path = require("path");

const {
    scrapeDownloads,
    scrapeNotices,
    scrapeCustomUrl,
    syncAllWithDatabase,
    getCachedNotices,
    getCachedDownloads
} = require("../services/scraperService");

const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const SCRAPER_LOG_FILE = path.join(__dirname, "../data-cache/scraper-log.json");

// ======================================================
// 1. GET REAL-TIME NOTICES (PUBLIC with Fallback)
// GET /api/scraper/notices
// ======================================================
router.get("/notices", async (req, res) => {
    try {
        const notices = await scrapeNotices(15);
        res.json({
            success: true,
            source: "TU IOST Official (Live)",
            total: notices.length,
            notices
        });
    } catch (error) {
        console.warn("[SCRAPER ROUTE] Live notices fetch failed, using fallback cache:", error.message);
        const cached = getCachedNotices();
        res.json({
            success: true,
            source: "TU IOST Official (Cached Fallback)",
            total: cached.length,
            notices: cached,
            warning: "Displaying cached notices due to temporary upstream delay."
        });
    }
});

// ======================================================
// 2. GET DOWNLOADS (PUBLIC with Fallback)
// GET /api/scraper/downloads?category=8
// ======================================================
router.get("/downloads", async (req, res) => {
    const category = req.query.category || 8;
    try {
        const downloads = await scrapeDownloads(category);
        res.json({
            success: true,
            source: "TU IOST Downloads (Live)",
            categoryId: Number(category),
            total: downloads.length,
            downloads
        });
    } catch (error) {
        console.warn("[SCRAPER ROUTE] Live downloads fetch failed, using fallback cache:", error.message);
        const cached = getCachedDownloads().filter(d => !category || d.categoryId === Number(category));
        res.json({
            success: true,
            source: "TU IOST Downloads (Cached Fallback)",
            categoryId: Number(category),
            total: cached.length,
            downloads: cached,
            warning: "Displaying cached downloads due to temporary upstream delay."
        });
    }
});

// ======================================================
// 3. SCRAPE ANY CUSTOM TU URL (User / Admin)
// POST /api/scraper/scrape-url
// ======================================================
router.post("/scrape-url", async (req, res) => {
    try {
        const { url } = req.body;
        if (!url || typeof url !== "string") {
            return res.status(400).json({
                success: false,
                message: "A valid target URL is required."
            });
        }

        const trimmedUrl = url.trim();

        // Security check: Must be http/https
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return res.status(400).json({
                success: false,
                message: "Only HTTP and HTTPS URLs are allowed."
            });
        }

        const result = await scrapeCustomUrl(trimmedUrl);
        res.json({
            success: true,
            message: `Successfully scraped ${result.url}`,
            data: result
        });
    } catch (error) {
        console.error("[SCRAPER ROUTE] Custom scrape error:", error);
        res.status(500).json({
            success: false,
            message: `Scraping failed: ${error.message}`
        });
    }
});

// ======================================================
// 4. TRIGGER FULL SYNC WITH DATABASE (Admin Protected)
// POST /api/scraper/sync
// ======================================================
router.post("/sync", requireAdmin, async (req, res) => {
    try {
        const syncResult = await syncAllWithDatabase();

        await logSecurityEvent({
            action: "SCRAPER_FULL_SYNC",
            actor: "admin",
            ip: req.ip,
            details: syncResult
        });

        res.json({
            success: true,
            message: "TU Official data synchronized successfully.",
            details: syncResult
        });
    } catch (error) {
        console.error("[SCRAPER ROUTE] Sync error:", error);
        res.status(500).json({
            success: false,
            message: "Synchronization failed: " + error.message
        });
    }
});

// ======================================================
// 5. GET SCRAPER STATUS & LOGS
// GET /api/scraper/status
// ======================================================
router.get("/status", (req, res) => {
    let lastLog = null;
    try {
        if (fs.existsSync(SCRAPER_LOG_FILE)) {
            lastLog = JSON.parse(fs.readFileSync(SCRAPER_LOG_FILE, "utf8"));
        }
    } catch (_) {}

    res.json({
        success: true,
        status: "operational",
        officialSources: [
            "https://iost.tu.edu.np/downloads?category=8 (Curriculum of bachelors)",
            "https://iost.tu.edu.np/downloads?category=6 (Model Questions)",
            "https://iost.tu.edu.np/notices (Real-time TU IOST Announcements)"
        ],
        lastSync: lastLog
    });
});

module.exports = router;
