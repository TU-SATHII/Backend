const express = require("express");
const router = express.Router();

const Subscriber = require("../models/Subscriber");

/*
=========================================================
POST /api/subscribers
Frontend बाट email subscribe गर्ने
=========================================================
*/

router.post("/", async (req, res) => {
    try {

        const { email } = req.body;

        // =================================================
        // CHECK EMAIL
        // =================================================

        if (!email || typeof email !== "string") {
            return res.status(400).json({
                success: false,
                message: "Email is required"
            });
        }

        // =================================================
        // CLEAN EMAIL
        // =================================================

        const cleanEmail = email
            .trim()
            .toLowerCase();

        // =================================================
        // VALIDATE EMAIL
        // =================================================

        const emailRegex =
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address"
            });
        }

        // =================================================
        // CHECK DUPLICATE EMAIL
        // =================================================

        const existing = await Subscriber.findOne({
            email: cleanEmail
        });

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "This email is already subscribed"
            });
        }

        // =================================================
        // SAVE TO MONGODB
        // =================================================

        const subscriber = await Subscriber.create({
            email: cleanEmail
        });

        console.log(
            "✅ New subscriber:",
            cleanEmail
        );

        // =================================================
        // SUCCESS RESPONSE
        // =================================================

        return res.status(201).json({
            success: true,
            message: "Successfully subscribed!",
            subscriber
        });

    } catch (error) {

        console.error(
            "❌ Subscriber POST Error:",
            error
        );

        // =================================================
        // DUPLICATE MONGODB INDEX
        // =================================================

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This email is already subscribed"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to subscribe"
        });
    }
});


/*
=========================================================
GET /api/subscribers
GET ALL SUBSCRIBERS
=========================================================
*/

router.get("/", async (req, res) => {
    try {

        const subscribers = await Subscriber
            .find()
            .sort({
                createdAt: -1
            });

        return res.json({
            success: true,
            count: subscribers.length,
            subscribers
        });

    } catch (error) {

        console.error(
            "❌ Subscriber GET Error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to load subscribers"
        });
    }
});


/*
=========================================================
GET /api/subscribers/count
GET SUBSCRIBER COUNT
=========================================================
*/

router.get("/count", async (req, res) => {
    try {

        const count =
            await Subscriber.countDocuments();

        return res.json({
            success: true,
            count
        });

    } catch (error) {

        console.error(
            "❌ Subscriber Count Error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to get subscriber count"
        });
    }
});


/*
=========================================================
DELETE /api/subscribers/:id
DELETE SINGLE SUBSCRIBER
=========================================================
*/

router.delete("/:id", async (req, res) => {
    try {

        const deleted =
            await Subscriber.findByIdAndDelete(
                req.params.id
            );

        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: "Subscriber not found"
            });
        }

        console.log(
            "🗑️ Subscriber deleted:",
            deleted.email
        );

        return res.json({
            success: true,
            message: "Subscriber deleted successfully"
        });

    } catch (error) {

        console.error(
            "❌ Subscriber Delete Error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to delete subscriber"
        });
    }
});


/*
=========================================================
DELETE /api/subscribers
DELETE MULTIPLE SUBSCRIBERS
=========================================================

Request body:

{
    "ids": [
        "subscriber_id_1",
        "subscriber_id_2"
    ]
}

=========================================================
*/

router.delete("/", async (req, res) => {
    try {

        const { ids } = req.body;

        // =================================================
        // CHECK IDS
        // =================================================

        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please select at least one subscriber"
            });
        }

        // =================================================
        // DELETE MULTIPLE
        // =================================================

        const result =
            await Subscriber.deleteMany({
                _id: {
                    $in: ids
                }
            });

        console.log(
            `🗑️ ${result.deletedCount} subscribers deleted`
        );

        return res.json({
            success: true,
            message:
                `${result.deletedCount} subscriber(s) deleted successfully`,
            deletedCount: result.deletedCount
        });

    } catch (error) {

        console.error(
            "❌ Multiple Subscriber Delete Error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to delete selected subscribers"
        });
    }
});


module.exports = router;