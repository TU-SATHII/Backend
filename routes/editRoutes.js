const express = require("express");
const mongoose = require("mongoose");

const Course = require("../models/Course");
const Subject = require("../models/Subject");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const router = express.Router();


// ======================================================
// GET COURSES
// GET /api/edit/courses
// ======================================================

router.get("/courses", async (req, res) => {
    try {

        const courses = await Course.find({
            status: "active"
        }).sort({
            createdAt: -1
        });

        res.json({
            success: true,
            courses
        });

    } catch (error) {

        console.error("EDIT GET COURSES ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch courses",
            error: error.message
        });
    }
});


// ======================================================
// UPDATE COURSE (ADMIN ONLY)
// PUT /api/edit/courses/:id
// ======================================================

router.put("/courses/:id", requireAdmin, async (req, res) => {
    try {

        const { id } = req.params;

        const {
            name,
            subtitle,
            description,
            icon
        } = req.body;


        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID"
            });
        }


        if (!name || !subtitle || !description) {
            return res.status(400).json({
                success: false,
                message:
                    "Name, subtitle and description are required"
            });
        }


        const course = await Course.findById(id);

        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }


        const duplicate = await Course.findOne({
            _id: { $ne: id },
            name: name.trim(),
            status: "active"
        });

        if (duplicate) {
            return res.status(400).json({
                success: false,
                message: "Another course with this name already exists"
            });
        }


        course.name = name.trim();
        course.subtitle = subtitle.trim();
        course.description = description.trim();
        course.icon = icon
            ? icon.trim()
            : "🎓";


        const updatedCourse = await course.save();


        res.json({
            success: true,
            message: "Course updated successfully",
            course: updatedCourse
        });

    } catch (error) {

        console.error("EDIT UPDATE COURSE ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update course",
            error: error.message
        });
    }
});


// ======================================================
// DELETE COURSE (ADMIN ONLY)
// DELETE /api/edit/courses/:id
//
// Course can be deleted ONLY if it has zero subjects.
// ======================================================

router.delete("/courses/:id", requireAdmin, async (req, res) => {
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


        const subjectCount = await Subject.countDocuments({
            courseId: course._id,
            status: "active"
        });


        if (subjectCount > 0) {
            return res.status(400).json({
                success: false,
                message:
                    "Course cannot be deleted because it contains subjects. Delete all subjects first."
            });
        }


        course.status = "inactive";

        await course.save();


        res.json({
            success: true,
            message: "Course deleted successfully"
        });

    } catch (error) {

        console.error("EDIT DELETE COURSE ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Failed to delete course",
            error: error.message
        });
    }
});


// ======================================================
// GET SUBJECTS BY COURSE + LEVEL
// GET /api/edit/subjects/:courseId/:level
// ======================================================

router.get(
    "/subjects/:courseId/:level",
    async (req, res) => {

        try {

            const {
                courseId,
                level
            } = req.params;


            if (!mongoose.Types.ObjectId.isValid(courseId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid course ID"
                });
            }


            const selectedLevel = Number(level);


            if (
                !Number.isInteger(selectedLevel) ||
                selectedLevel < 1
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid year/semester"
                });
            }


            const course = await Course.findById(courseId);

            if (!course) {
                return res.status(404).json({
                    success: false,
                    message: "Course not found"
                });
            }


            const subjects = await Subject.find({
                courseId: course._id,
                level: selectedLevel,
                status: "active"
            }).sort({
                name: 1
            });


            res.json({
                success: true,
                course: {
                    _id: course._id,
                    name: course.name,
                    structureType: course.structureType
                },
                level: selectedLevel,
                subjects
            });

        } catch (error) {

            console.error("EDIT GET SUBJECTS ERROR:", error);

            res.status(500).json({
                success: false,
                message: "Failed to fetch subjects",
                error: error.message
            });
        }
    }
);


// ======================================================
// UPDATE SUBJECT (ADMIN ONLY)
// PUT /api/edit/subjects/:id
// ======================================================

router.put("/subjects/:id", requireAdmin, async (req, res) => {
    try {

        const { id } = req.params;

        const {
            name,
            code,
            description
        } = req.body;


        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid subject ID"
            });
        }


        if (!name || !description) {
            return res.status(400).json({
                success: false,
                message:
                    "Subject name and description are required"
            });
        }


        const subject = await Subject.findById(id);

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: "Subject not found"
            });
        }


        const duplicate = await Subject.findOne({
            _id: { $ne: id },
            courseId: subject.courseId,
            level: subject.level,
            name: {
                $regex: `^${name.trim()}$`,
                $options: "i"
            },
            status: "active"
        });


        if (duplicate) {
            return res.status(400).json({
                success: false,
                message:
                    "This subject already exists in this year/semester"
            });
        }


        subject.name = name.trim();

        subject.code = code
            ? code.trim()
            : "";

        subject.description = description.trim();


        const updatedSubject = await subject.save();


        res.json({
            success: true,
            message: "Subject updated successfully",
            subject: updatedSubject
        });

    } catch (error) {

        console.error("EDIT UPDATE SUBJECT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update subject",
            error: error.message
        });
    }
});


// ======================================================
// DELETE SUBJECT (ADMIN ONLY)
// DELETE /api/edit/subjects/:id
//
// Subject can be deleted ONLY when it has zero resources.
// ======================================================

router.delete("/subjects/:id", requireAdmin, async (req, res) => {
    try {

        const { id } = req.params;


        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid subject ID"
            });
        }


        const subject = await Subject.findById(id);

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: "Subject not found"
            });
        }


        /*
         * Resource check will be added here
         * after seeing your Resource model.
         */


        subject.status = "inactive";

        await subject.save();


        res.json({
            success: true,
            message: "Subject deleted successfully"
        });

    } catch (error) {

        console.error("EDIT DELETE SUBJECT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Failed to delete subject",
            error: error.message
        });
    }
});


module.exports = router;