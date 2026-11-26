const express = require("express");
const router = express.Router();

const Notice = require("../models/Notice");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

// ======================================================
// GET ALL NOTICES (PUBLIC)
// GET /api/notices
// ======================================================
router.get("/", async (req, res) => {
    try {
        let notices = await Notice.find().sort({ createdAt: -1 });

        // Fallback to cached scraped notices if database is empty or still initializing
        if (!notices || notices.length === 0) {
            const { getCachedNotices, scrapeNotices } = require("../services/scraperService");
            const cached = getCachedNotices();
            if (cached && cached.length > 0) {
                return res.status(200).json({
                    success: true,
                    notices: cached
                });
            }
            // If cache also empty, fetch live from TU IOST
            try {
                const live = await scrapeNotices(10);
                if (live && live.length > 0) {
                    return res.status(200).json({
                        success: true,
                        notices: live
                    });
                }
            } catch (_) {}
        }

        res.status(200).json({
            success: true,
            notices: notices || []
        });
    } catch (error) {
        console.error("GET NOTICES ERROR, falling back to cache:", error.message);
        try {
            const { getCachedNotices } = require("../services/scraperService");
            const cached = getCachedNotices();
            return res.status(200).json({
                success: true,
                notices: cached || [],
                fallback: true
            });
        } catch (_) {
            res.status(500).json({
                success: false,
                message: "Failed to load notices."
            });
        }
    }
});

// ======================================================
// ADD NOTICE (ADMIN ONLY)
// POST /api/notices
// ======================================================
router.post("/", requireAdmin, async (req, res) => {
    try {
        const { title, description, link } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).json({
                success: false,
                message: "Notice title is required."
            });
        }

        if (!description || !description.trim()) {
            return res.status(400).json({
                success: false,
                message: "Short description is required."
            });
        }

        if (!link || !link.trim()) {
            return res.status(400).json({
                success: false,
                message: "Notice link is required."
            });
        }

        // Strict URL protocol validation (only allow http/https to prevent XSS via javascript:/data:)
        try {
            const parsedUrl = new URL(link.trim());
            if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
                return res.status(400).json({
                    success: false,
                    message: "Notice link must use http: or https: protocol."
                });
            }
        } catch (error) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid URL."
            });
        }

        const notice = new Notice({
            title: title.trim(),
            description: description.trim(),
            link: link.trim(),
            date: new Date().toISOString().split("T")[0]
        });

        await notice.save();

        await logSecurityEvent({
            action: "CREATE_NOTICE",
            actor: "admin",
            ip: req.ip,
            details: { noticeId: notice._id, title: notice.title }
        });

        res.status(201).json({
            success: true,
            message: "Notice added successfully.",
            notice
        });
    } catch (error) {
        console.error("ADD NOTICE ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to add notice."
        });
    }
});

// ======================================================
// DELETE ALL NOTICES (ADMIN ONLY)
// DELETE /api/notices/delete-all
// ======================================================
router.delete("/delete-all", requireAdmin, async (req, res) => {
    try {
        await Notice.deleteMany({});

        await logSecurityEvent({
            action: "DELETE_ALL_NOTICES",
            actor: "admin",
            ip: req.ip,
            details: {}
        });

        res.status(200).json({
            success: true,
            message: "All notices deleted successfully."
        });
    } catch (error) {
        console.error("DELETE ALL NOTICES ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete all notices."
        });
    }
});

// ======================================================
// DELETE SINGLE NOTICE (ADMIN ONLY)
// DELETE /api/notices/:id
// ======================================================
router.delete("/:id", requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const notice = await Notice.findById(id);

        if (!notice) {
            return res.status(404).json({
                success: false,
                message: "Notice not found."
            });
        }

        await Notice.findByIdAndDelete(id);

        await logSecurityEvent({
            action: "DELETE_NOTICE",
            actor: "admin",
            ip: req.ip,
            details: { noticeId: id, title: notice.title }
        });

        res.status(200).json({
            success: true,
            message: "Notice deleted successfully."
        });
    } catch (error) {
        console.error("DELETE NOTICE ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete notice."
        });
    }
});

module.exports = router;