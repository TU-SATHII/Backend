const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const Notice = require("../models/Notice");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

function isValidHttpUrl(urlStr) {
    try {
        const parsed = new URL(String(urlStr).trim());
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

// ======================================================
// GET ALL NOTICES (PUBLIC, supports ?faculty=&category=)
// GET /api/notices
// ======================================================
router.get("/", async (req, res) => {
    try {
        const filter = {};
        if (req.query.faculty && req.query.faculty.toLowerCase() !== "all") {
            filter.faculty = new RegExp(req.query.faculty.trim(), "i");
        }
        if (req.query.category && req.query.category.toLowerCase() !== "all") {
            filter.category = new RegExp(req.query.category.trim(), "i");
        }

        let notices = await Notice.find(filter).sort({ createdAt: -1 });

        if ((!notices || notices.length === 0) && !req.query.faculty && !req.query.category) {
            const { getCachedNotices, scrapeNotices } = require("../services/scraperService");
            const cached = getCachedNotices();
            if (cached && cached.length > 0) {
                return res.status(200).json({
                    success: true,
                    notices: cached
                });
            }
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
            count: notices.length,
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
        const { title, description, link, faculty, category, source, date } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).json({ success: false, message: "Notice title is required." });
        }
        if (!description || !description.trim()) {
            return res.status(400).json({ success: false, message: "Short description is required." });
        }
        if (!link || !link.trim() || !isValidHttpUrl(link)) {
            return res.status(400).json({ success: false, message: "Please enter a valid http/https URL." });
        }

        const notice = new Notice({
            title: title.trim(),
            description: description.trim(),
            link: link.trim(),
            faculty: faculty ? String(faculty).trim() : "All",
            category: category ? String(category).trim() : "Notice",
            source: source ? String(source).trim() : "Tribhuvan University",
            date: date && String(date).trim() ? String(date).trim() : new Date().toISOString().split("T")[0]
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
        res.status(500).json({ success: false, message: "Failed to add notice." });
    }
});

// ======================================================
// UPDATE NOTICE (ADMIN ONLY)
// PUT /api/notices/:id
// ======================================================
router.put("/:id", requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid notice ID." });
        }

        const notice = await Notice.findById(id);
        if (!notice) {
            return res.status(404).json({ success: false, message: "Notice not found." });
        }

        const { title, description, link, faculty, category, source, date } = req.body;
        if (title !== undefined && String(title).trim()) notice.title = String(title).trim();
        if (description !== undefined && String(description).trim()) notice.description = String(description).trim();
        if (link !== undefined) {
            if (!isValidHttpUrl(link)) {
                return res.status(400).json({ success: false, message: "Notice link must be a valid http/https URL." });
            }
            notice.link = String(link).trim();
        }
        if (faculty !== undefined) notice.faculty = String(faculty).trim() || "All";
        if (category !== undefined) notice.category = String(category).trim() || "Notice";
        if (source !== undefined) notice.source = String(source).trim() || "Tribhuvan University";
        if (date !== undefined && String(date).trim()) notice.date = String(date).trim();

        await notice.save();

        res.status(200).json({
            success: true,
            message: "Notice updated successfully.",
            notice
        });
    } catch (error) {
        console.error("UPDATE NOTICE ERROR:", error);
        res.status(500).json({ success: false, message: "Failed to update notice." });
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
        res.status(500).json({ success: false, message: "Failed to delete all notices." });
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
            return res.status(404).json({ success: false, message: "Notice not found." });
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
        res.status(500).json({ success: false, message: "Failed to delete notice." });
    }
});

module.exports = router;
