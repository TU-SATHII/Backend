const express = require("express");
const router = express.Router();

const Message = require("../models/Message");
const Notification = require("../models/notification");
const createNotification = require("../utils/createNotification");
const { requireAdmin } = require("../middleware/auth");
const { messageLimiter } = require("../middleware/security");
const { logSecurityEvent } = require("../utils/auditLogger");

// ======================================================
// POST /api/messages
// PUBLIC - SAVE NEW MESSAGE (Rate-limited & input validated)
// ======================================================
router.post("/", messageLimiter, async (req, res) => {
    try {
        const { name, email, subject, message } = req.body;

        if (!name || !email || !subject || !message) {
            return res.status(400).json({
                success: false,
                message: "Name, email, subject and message are required"
            });
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        // Limit maximum string lengths to prevent payload flooding
        if (name.length > 100 || message.length > 5000) {
            return res.status(400).json({
                success: false,
                message: "Input length exceeds allowed limit."
            });
        }

        const newMessage = new Message({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            subject: subject.trim(),
            message: message.trim(),
            read: false
        });

        const savedMessage = await newMessage.save();

        await createNotification({
            title: "New Message",
            message: `${savedMessage.name} sent a new message.`,
            type: "message",
            link: `/messages/${savedMessage._id}`
        });

        res.status(201).json({
            success: true,
            message: "Message sent successfully",
            data: { id: savedMessage._id, name: savedMessage.name }
        });
    } catch (error) {
        console.error("POST MESSAGE ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to save message",
            error: error.message
        });
    }
});

// ======================================================
// GET /api/messages
// ADMIN ONLY - GET ALL MESSAGES
// ======================================================
router.get("/", requireAdmin, async (req, res) => {
    try {
        const messages = await Message.find().sort({ created_at: -1 });

        res.status(200).json({
            success: true,
            count: messages.length,
            messages: messages
        });
    } catch (error) {
        console.error("GET MESSAGES ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch messages",
            error: error.message
        });
    }
});

// ======================================================
// GET /api/messages/unread/count
// ADMIN ONLY - GET UNREAD MESSAGE COUNT
// ======================================================
router.get("/unread/count", requireAdmin, async (req, res) => {
    try {
        const count = await Message.countDocuments({ read: false });

        res.status(200).json({
            success: true,
            unread: count
        });
    } catch (error) {
        console.error("UNREAD COUNT ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to get unread count",
            error: error.message
        });
    }
});

// ======================================================
// GET /api/messages/:id
// ADMIN ONLY - GET SINGLE MESSAGE
// ======================================================
router.get("/:id", requireAdmin, async (req, res) => {
    try {
        const message = await Message.findById(req.params.id);

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found"
            });
        }

        res.status(200).json({
            success: true,
            message: message
        });
    } catch (error) {
        console.error("GET SINGLE MESSAGE ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch message",
            error: error.message
        });
    }
});

// ======================================================
// PATCH /api/messages/:id/read
// ADMIN ONLY - MARK MESSAGE AS READ
// ======================================================
router.patch("/:id/read", requireAdmin, async (req, res) => {
    try {
        const message = await Message.findByIdAndUpdate(
            req.params.id,
            { read: true },
            { new: true, runValidators: true }
        );

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found"
            });
        }

        // Also sync notification state so notification bell and message badges decrease together
        try {
            await Notification.updateMany(
                { type: "message", link: new RegExp(req.params.id, "i") },
                { isRead: true }
            );
        } catch (notifErr) {
            console.error("Failed to mark notification read for message:", notifErr);
        }

        res.status(200).json({
            success: true,
            message: "Message marked as read",
            data: message
        });
    } catch (error) {
        console.error("MARK READ ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to mark message as read",
            error: error.message
        });
    }
});

// ======================================================
// PATCH /api/messages/:id/unread
// ADMIN ONLY - MARK MESSAGE AS UNREAD
// ======================================================
router.patch("/:id/unread", requireAdmin, async (req, res) => {
    try {
        const message = await Message.findByIdAndUpdate(
            req.params.id,
            { read: false },
            { new: true, runValidators: true }
        );

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found"
            });
        }

        try {
            await Notification.updateMany(
                { type: "message", link: new RegExp(req.params.id, "i") },
                { isRead: false }
            );
        } catch (notifErr) {
            console.error("Failed to mark notification unread for message:", notifErr);
        }

        res.status(200).json({
            success: true,
            message: "Message marked as unread",
            data: message
        });
    } catch (error) {
        console.error("MARK UNREAD ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to mark message as unread",
            error: error.message
        });
    }
});

// ======================================================
// DELETE /api/messages/:id
// ADMIN ONLY - DELETE MESSAGE (Audit Logged)
// ======================================================
router.delete("/:id", requireAdmin, async (req, res) => {
    try {
        const message = await Message.findByIdAndDelete(req.params.id);

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found"
            });
        }

        try {
            await Notification.deleteMany({
                type: "message",
                link: new RegExp(req.params.id, "i")
            });
        } catch (notifErr) {}

        await logSecurityEvent({
            action: "DELETE_MESSAGE",
            actor: "admin",
            ip: req.ip,
            details: { messageId: req.params.id, sender: message.email }
        });

        res.status(200).json({
            success: true,
            message: "Message deleted successfully",
            data: message
        });
    } catch (error) {
        console.error("DELETE MESSAGE ERROR:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete message",
            error: error.message
        });
    }
});

module.exports = router;