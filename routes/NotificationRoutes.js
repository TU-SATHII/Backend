const express = require("express");
const router = express.Router();

const Notification = require("../models/notification");
const { requireAdmin } = require("../middleware/auth");

// All notification routes are administrative
router.use(requireAdmin);


// ======================================================
// GET ALL NOTIFICATIONS
// GET /api/notifications
// ======================================================

router.get("/", async (req, res) => {

    try {

        const notifications =
            await Notification
                .find()
                .sort({
                    createdAt: -1
                });

        return res.status(200).json({

            success: true,

            count:
                notifications.length,

            notifications

        });

    } catch (error) {

        console.error(
            "GET NOTIFICATIONS ERROR:",
            error
        );

        return res.status(500).json({

            success: false,

            message:
                "Failed to fetch notifications.",

            error:
                error.message

        });

    }

});


// ======================================================
// GET UNREAD COUNT
// GET /api/notifications/unread-count
// ======================================================

router.get(
    "/unread-count",
    async (req, res) => {

        try {

            const count =
                await Notification.countDocuments({
                    isRead: false
                });

            return res.status(200).json({

                success: true,

                count

            });

        } catch (error) {

            console.error(
                "UNREAD COUNT ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to get unread notification count.",

                error:
                    error.message

            });

        }

    }
);


// ======================================================
// MARK ONE NOTIFICATION AS READ
// PATCH /api/notifications/:id/read
// ======================================================

router.patch(
    "/:id/read",
    async (req, res) => {

        try {

            const notification =
                await Notification.findByIdAndUpdate(

                    req.params.id,

                    {
                        isRead: true
                    },

                    {
                        new: true
                    }

                );


            if (!notification) {

                return res.status(404).json({

                    success: false,

                    message:
                        "Notification not found."

                });

            }


            return res.status(200).json({

                success: true,

                message:
                    "Notification marked as read.",

                notification

            });

        } catch (error) {

            console.error(
                "MARK NOTIFICATION READ ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to mark notification as read.",

                error:
                    error.message

            });

        }

    }
);


// ======================================================
// MARK ALL NOTIFICATIONS AS READ
// PATCH /api/notifications/read-all
// ======================================================

router.patch(
    "/read-all",
    async (req, res) => {

        try {

            await Notification.updateMany(

                {
                    isRead: false
                },

                {
                    $set: {
                        isRead: true
                    }
                }

            );


            return res.status(200).json({

                success: true,

                message:
                    "All notifications marked as read."

            });

        } catch (error) {

            console.error(
                "MARK ALL READ ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to mark all notifications as read.",

                error:
                    error.message

            });

        }

    }
);


// ======================================================
// CREATE NOTIFICATION
// POST /api/notifications
// ======================================================

router.post(
    "/",
    async (req, res) => {

        try {

            const {
                title,
                message,
                type,
                link
            } = req.body;


            if (
                !title ||
                !message
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Title and message are required."

                });

            }


            const notification =
                new Notification({

                    title:
                        String(title).trim(),

                    message:
                        String(message).trim(),

                    type:
                        type || "system",

                    link:
                        link || "",

                    isRead:
                        false

                });


            const savedNotification =
                await notification.save();


            return res.status(201).json({

                success: true,

                message:
                    "Notification created successfully.",

                notification:
                    savedNotification

            });

        } catch (error) {

            console.error(
                "CREATE NOTIFICATION ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to create notification.",

                error:
                    error.message

            });

        }

    }
);


// ======================================================
// DELETE NOTIFICATION
// DELETE /api/notifications/:id
// ======================================================

router.delete(
    "/:id",
    async (req, res) => {

        try {

            const notification =
                await Notification.findByIdAndDelete(
                    req.params.id
                );


            if (!notification) {

                return res.status(404).json({

                    success: false,

                    message:
                        "Notification not found."

                });

            }


            return res.status(200).json({

                success: true,

                message:
                    "Notification deleted successfully."

            });

        } catch (error) {

            console.error(
                "DELETE NOTIFICATION ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to delete notification.",

                error:
                    error.message

            });

        }

    }
);


module.exports =
    router;