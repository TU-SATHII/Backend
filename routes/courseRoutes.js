const express = require("express");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

const Course = require("../models/Course");
const Subject = require("../models/Subject");
const slugify = require("../utils/slugify");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const router = express.Router();

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getFallbackCourses() {
    try {
        const seedPath = path.join(__dirname, "../seeds/courses.json");
        if (fs.existsSync(seedPath)) {
            return JSON.parse(fs.readFileSync(seedPath, "utf8")).map(c => ({
                ...c,
                slug: c.slug || slugify(c.name)
            }));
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
        } else {
            courses = courses.map(c => {
                const obj = c.toObject ? c.toObject() : c;
                obj.slug = obj.slug || slugify(obj.name);
                return obj;
            });
        }

        res.json({
            success: true,
            count: courses.length,
            courses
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
// GET COURSE BY ID OR SLUG
// GET /api/courses/:idOrSlug
// ==================================================
router.get("/:idOrSlug", async (req, res) => {
    try {
        const param = String(req.params.idOrSlug || "").trim();
        let course = null;

        if (mongoose.Types.ObjectId.isValid(param)) {
            course = await Course.findById(param);
        }

        if (!course) {
            course = await Course.findOne({
                status: "active",
                $or: [
                    { slug: param.toLowerCase() },
                    { slug: slugify(param) },
                    { name: new RegExp("^" + escapeRegex(param) + "$", "i") }
                ]
            });
        }

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }

        const obj = course.toObject();
        obj.slug = obj.slug || slugify(obj.name);

        res.json({
            success: true,
            course: obj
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
            slug,
            subtitle,
            description,
            structureType,
            icon
        } = req.body;

        if (!name || !subtitle || !description || !structureType) {
            return res.status(400).json({
                success: false,
                message: "Name, subtitle, description and structure type are required"
            });
        }

        if (structureType !== "yearly" && structureType !== "semester") {
            return res.status(400).json({
                success: false,
                message: "Structure type must be yearly or semester"
            });
        }

        const cleanName = String(name).trim();
        const existingCourse = await Course.findOne({
            name: new RegExp("^" + escapeRegex(cleanName) + "$", "i")
        });

        if (existingCourse) {
            if (existingCourse.status !== "active") {
                existingCourse.status = "active";
                existingCourse.subtitle = String(subtitle).trim();
                existingCourse.description = String(description).trim();
                existingCourse.structureType = structureType;
                existingCourse.icon = icon ? String(icon).trim() : "🎓";
                existingCourse.slug = slug ? slugify(slug) : slugify(cleanName);
                await existingCourse.save();
                return res.status(201).json({
                    success: true,
                    message: "Course restored and updated successfully",
                    course: existingCourse
                });
            }
            return res.status(400).json({
                success: false,
                message: "Course already exists"
            });
        }

        const course = new Course({
            name: cleanName,
            slug: slug ? slugify(slug) : slugify(cleanName),
            subtitle: String(subtitle).trim(),
            description: String(description).trim(),
            structureType,
            icon: icon ? String(icon).trim() : "🎓",
            status: "active"
        });

        const savedCourse = await course.save();

        await logSecurityEvent({
            action: "CREATE_COURSE",
            actor: "admin",
            ip: req.ip,
            details: { courseId: savedCourse._id, name: savedCourse.name }
        });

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

// ==================================================
// UPDATE COURSE (ADMIN ONLY)
// PUT /api/courses/:id
// ==================================================
router.put("/:id", requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID"
            });
        }

        const course = await Course.findById(id);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }

        const {
            name,
            slug,
            subtitle,
            description,
            structureType,
            icon
        } = req.body;

        if (!name || !subtitle || !description) {
            return res.status(400).json({
                success: false,
                message: "Name, subtitle and description are required"
            });
        }

        const cleanName = String(name).trim();
        const duplicate = await Course.findOne({
            _id: { $ne: id },
            name: new RegExp("^" + escapeRegex(cleanName) + "$", "i"),
            status: "active"
        });

        if (duplicate) {
            return res.status(400).json({
                success: false,
                message: "Another course with this name already exists"
            });
        }

        course.name = cleanName;
        course.slug = slug ? slugify(slug) : slugify(cleanName);
        course.subtitle = String(subtitle).trim();
        course.description = String(description).trim();
        if (structureType && ["yearly", "semester"].includes(structureType)) {
            course.structureType = structureType;
        }
        if (icon !== undefined) {
            course.icon = String(icon).trim() || "🎓";
        }

        const updatedCourse = await course.save();

        await logSecurityEvent({
            action: "UPDATE_COURSE",
            actor: "admin",
            ip: req.ip,
            details: { courseId: updatedCourse._id, name: updatedCourse.name }
        });

        res.json({
            success: true,
            message: "Course updated successfully",
            course: updatedCourse
        });
    } catch (error) {
        console.error("Update course error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update course",
            error: error.message
        });
    }
});

// ==================================================
// DELETE COURSE (ADMIN ONLY)
// DELETE /api/courses/:id
// ==================================================
router.delete("/:id", requireAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID"
            });
        }

        const course = await Course.findById(id);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }

        const forceDelete = req.query.force === "true";
        const subjectCount = await Subject.countDocuments({
            courseId: course._id,
            status: "active"
        });

        if (subjectCount > 0 && !forceDelete) {
            return res.status(400).json({
                success: false,
                message: `Course has ${subjectCount} active subject(s). Delete its subjects first.`
            });
        }

        await Course.findByIdAndDelete(id);

        await logSecurityEvent({
            action: "DELETE_COURSE",
            actor: "admin",
            ip: req.ip,
            details: { courseId: id, name: course.name }
        });

        res.json({
            success: true,
            message: "Course deleted successfully"
        });
    } catch (error) {
        console.error("Delete course error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete course",
            error: error.message
        });
    }
});

module.exports = router;
