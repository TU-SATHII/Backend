const express = require("express");
const Course = require("../models/Course");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const router = express.Router();


const fs = require("fs");
const path = require("path");

function getFallbackCourses() {
    try {
        const seedPath = path.join(__dirname, "../seeds/courses.json");
        if (fs.existsSync(seedPath)) {
            return JSON.parse(fs.readFileSync(seedPath, "utf8"));
        }
    } catch (_) {}
    return [];
}

// ==================================================
// GET ALL COURSES
// GET /api/courses
// ==================================================

router.get("/", async (req, res) => {
    try {

        let courses = await Course.find({
            status: "active"
        }).sort({
            createdAt: -1
        });

        if (!courses || courses.length === 0) {
            courses = getFallbackCourses();
        }

        res.json({
            success: true,
            courses: courses || []
        });

    } catch (error) {

        console.warn("Get courses fallback:", error.message);
        const fallback = getFallbackCourses();

        res.json({
            success: true,
            courses: fallback,
            fallback: true
        });
    }
});


// ==================================================
// GET COURSE BY ID
// GET /api/courses/:id
// ==================================================

router.get("/:id", async (req, res) => {
    try {

        const course = await Course.findById(req.params.id);

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }

        res.json({
            success: true,
            course
        });

    } catch (error) {

        console.error("Get course error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch course",
            error: error.message
        });
    }
});


// ==================================================
// ADD COURSE (ADMIN ONLY)
// POST /api/courses
// ==================================================

router.post("/", requireAdmin, async (req, res) => {

    try {

        const {
            name,
            subtitle,
            description,
            structureType,
            icon
        } = req.body;


        // -----------------------------
        // VALIDATION
        // -----------------------------

        if (
            !name ||
            !subtitle ||
            !description ||
            !structureType
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "Name, subtitle, description and structure type are required"
            });
        }


        // -----------------------------
        // STRUCTURE TYPE
        // -----------------------------

        if (
            structureType !== "yearly" &&
            structureType !== "semester"
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "Structure type must be yearly or semester"
            });
        }


        // -----------------------------
        // CHECK DUPLICATE
        // -----------------------------

        const existingCourse = await Course.findOne({
            name: name.trim()
        });

        if (existingCourse) {

            return res.status(400).json({
                success: false,
                message: "Course already exists"
            });
        }


        // -----------------------------
        // CREATE COURSE
        // -----------------------------

        const course = new Course({

            name: name.trim(),

            subtitle: subtitle.trim(),

            description: description.trim(),

            structureType: structureType,

            icon: icon
                ? icon.trim()
                : "🎓"
        });


        // -----------------------------
        // SAVE
        // -----------------------------

        const savedCourse = await course.save();

        await logSecurityEvent({
            action: "CREATE_COURSE",
            actor: "admin",
            ip: req.ip,
            details: { courseId: savedCourse._id, name: savedCourse.name }
        });


        // -----------------------------
        // RESPONSE
        // -----------------------------

        res.status(201).json({

            success: true,

            message: "Course added successfully",

            course: savedCourse
        });


    } catch (error) {

        console.error("Add course error:", error);

        res.status(500).json({

            success: false,

            message: "Failed to add course",

            error: error.message
        });
    }
});


module.exports = router;