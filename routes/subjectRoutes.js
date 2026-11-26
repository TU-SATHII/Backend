const express = require("express");
const mongoose = require("mongoose");

const Subject = require("../models/Subject");
const Course = require("../models/Course");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const router = express.Router();


// ==========================================================
// ESCAPE REGEX
// ==========================================================

function escapeRegex(value) {
    return String(value).replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );
}


const fs = require("fs");
const path = require("path");

function getFallbackSubjects() {
    try {
        const seedPath = path.join(__dirname, "../seeds/subjects.json");
        if (fs.existsSync(seedPath)) {
            return JSON.parse(fs.readFileSync(seedPath, "utf8"));
        }
    } catch (_) {}
    return [];
}

// ==========================================================
// GET ALL SUBJECTS
// GET /api/subjects
// ==========================================================

router.get("/", async (req, res) => {

    try {

        let subjects = await Subject.find({
            status: "active"
        })
            .populate(
                "courseId",
                "name structureType"
            )
            .sort({
                level: 1,
                name: 1
            });

        if (!subjects || subjects.length === 0) {
            subjects = getFallbackSubjects();
        }

        return res.json({
            success: true,
            count: subjects.length,
            subjects
        });

    } catch (error) {

        console.warn(
            "GET ALL SUBJECTS FALLBACK:",
            error.message
        );

        const fallback = getFallbackSubjects();

        return res.json({
            success: true,
            count: fallback.length,
            subjects: fallback,
            fallback: true
        });
    }
});


// ==========================================================
// GET SUBJECTS BY COURSE + SEMESTER/YEAR
//
// FRONTEND:
// /api/subjects/course/:courseId/semester/:semester
//
// DATABASE:
// level
//
// Example:
// /api/subjects/course/6a8446622d58437e786896fb/semester/1
//
// This will search:
// level: 1
// ==========================================================

// ==========================================================
// GET SUBJECTS BY COURSE + SEMESTER/YEAR
//
// Supports:
// - /api/subjects/course/:courseId/semester/:semester
// - /api/subjects/course/:courseId/level/:level
// Supports both ObjectId and course name/slug for :courseId
// ==========================================================

const getSubjectsByCourseAndPeriod = async (req, res) => {
    try {
        const {
            courseId,
            semester,
            level
        } = req.params;

        const periodParam = semester || level;

        console.log("SUBJECT REQUEST for course:", courseId, "period:", periodParam);

        let course = null;

        // Try find by ObjectId if valid
        if (mongoose.Types.ObjectId.isValid(courseId)) {
            course = await Course.findById(courseId);
        }

        // Also search by name or slug if not found by ID
        if (!course) {
            course = await Course.findOne({
                $or: [
                    { name: new RegExp("^" + escapeRegex(courseId) + "$", "i") },
                    { slug: new RegExp("^" + escapeRegex(courseId) + "$", "i") }
                ]
            });
        }

        if (!course) {
            console.error("COURSE NOT FOUND:", courseId);
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }

        const selectedLevel = Number(periodParam);

        if (!Number.isInteger(selectedLevel) || selectedLevel < 1) {
            return res.status(400).json({
                success: false,
                message: "Invalid semester/year"
            });
        }

        // Find subjects in database
        const subjects = await Subject.find({
            courseId: course._id,
            level: selectedLevel,
            status: "active"
        }).sort({
            name: 1
        });

        console.log("SUBJECTS FOUND for", course.name, "level", selectedLevel, ":", subjects.length);

        return res.json({
            success: true,
            course: {
                _id: course._id,
                name: course.name,
                structureType: course.structureType
            },
            semester: selectedLevel,
            level: selectedLevel,
            count: subjects.length,
            subjects
        });

    } catch (error) {
        console.error("GET SUBJECTS BY COURSE/LEVEL ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch subjects",
            error: error.message
        });
    }
};

router.get("/course/:courseId/semester/:semester", getSubjectsByCourseAndPeriod);
router.get("/course/:courseId/level/:level", getSubjectsByCourseAndPeriod);
router.get("/course/:courseId/level/:semester", getSubjectsByCourseAndPeriod);


// ==========================================================
// ADD SUBJECT (ADMIN ONLY)
// POST /api/subjects
// ==========================================================

router.post("/", requireAdmin, async (req, res) => {

    try {

        const {
            courseId,
            name,
            code,
            description,
            semester,
            level
        } = req.body;


        // ==================================================
        // VALIDATION
        // ==================================================

        if (
            !courseId ||
            !name
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "Course and subject name are required"
            });
        }


        // ==================================================
        // VALIDATE COURSE ID
        // ==================================================

        if (
            !mongoose.Types.ObjectId.isValid(
                courseId
            )
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "Invalid course ID"
            });
        }


        // ==================================================
        // USE LEVEL
        //
        // If frontend sends level -> use level
        // If frontend sends semester -> use semester
        // ==================================================

        const selectedLevel =
            Number(
                level ||
                semester
            );


        if (
            !Number.isInteger(
                selectedLevel
            ) ||
            selectedLevel < 1
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "Valid year/semester is required"
            });
        }


        // ==================================================
        // FIND COURSE
        // ==================================================

        const course =
            await Course.findById(
                courseId
            );


        if (!course) {

            return res.status(404).json({
                success: false,
                message:
                    "Course not found"
            });
        }


        // ==================================================
        // STRUCTURE TYPE
        // ==================================================

        const structureType =
            String(
                course.structureType || ""
            )
                .trim()
                .toLowerCase();


        // ==================================================
        // MAX LEVEL
        // ==================================================

        const maxLevel =
            (
                structureType === "yearly" ||
                structureType === "year"
            )
                ? 4
                : 8;


        if (
            selectedLevel >
            maxLevel
        ) {

            return res.status(400).json({

                success: false,

                message:
                    (
                        structureType === "yearly" ||
                        structureType === "year"
                    )
                        ? "Year must be between 1 and 4"
                        : "Semester must be between 1 and 8"

            });
        }


        // ==================================================
        // CLEAN NAME
        // ==================================================

        const cleanName =
            String(name).trim();


        if (!cleanName) {

            return res.status(400).json({
                success: false,
                message:
                    "Subject name is required"
            });
        }


        // ==================================================
        // DUPLICATE CHECK
        // ==================================================

        const existingSubject =
            await Subject.findOne({

                courseId:
                    course._id,

                level:
                    selectedLevel,

                status:
                    "active",

                name: {
                    $regex:
                        `^${escapeRegex(
                            cleanName
                        )}$`,
                    $options: "i"
                }

            });


        if (existingSubject) {

            return res.status(400).json({
                success: false,
                message:
                    "This subject already exists in this year/semester"
            });
        }


        // ==================================================
        // CREATE SUBJECT
        // ==================================================

        const subject =
            new Subject({

                courseId:
                    course._id,

                name:
                    cleanName,

                code:
                    code
                        ? String(code).trim()
                        : "",

                description:
                    description
                        ? String(description).trim()
                        : "",

                level:
                    selectedLevel,

                status:
                    "active"

            });


        // ==================================================
        // SAVE
        // ==================================================

        const savedSubject =
            await subject.save();


        // ==================================================
        // RESPONSE
        // ==================================================

        return res.status(201).json({

            success: true,

            message:
                "Subject added successfully",

            subject:
                savedSubject

        });


    } catch (error) {

        console.error(
            "ADD SUBJECT ERROR:",
            error
        );

        return res.status(500).json({

            success: false,

            message:
                "Failed to add subject",

            error:
                error.message

        });
    }
});


// ==========================================================
// UPDATE SUBJECT (ADMIN ONLY)
// PUT /api/subjects/:id
// ==========================================================

router.put(
    "/:id",
    requireAdmin,
    async (req, res) => {

        try {

            const {
                courseId,
                semester,
                level,
                name,
                code,
                description
            } = req.body;


            // ==================================================
            // VALIDATE SUBJECT ID
            // ==================================================

            if (
                !mongoose.Types.ObjectId.isValid(
                    req.params.id
                )
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid subject ID"
                });
            }


            // ==================================================
            // FIND SUBJECT
            // ==================================================

            const subject =
                await Subject.findById(
                    req.params.id
                );


            if (!subject) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Subject not found"
                });
            }


            // ==================================================
            // COURSE ID
            // ==================================================

            const finalCourseId =
                courseId ||
                subject.courseId;


            if (
                !mongoose.Types.ObjectId.isValid(
                    finalCourseId
                )
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid course ID"
                });
            }


            // ==================================================
            // FIND COURSE
            // ==================================================

            const course =
                await Course.findById(
                    finalCourseId
                );


            if (!course) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Course not found"
                });
            }


            // ==================================================
            // NAME
            // ==================================================

            if (
                !name ||
                !String(name).trim()
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Subject name is required"
                });
            }


            const cleanName =
                String(name).trim();


            // ==================================================
            // LEVEL
            // ==================================================

            const selectedLevel =
                Number(
                    level ||
                    semester
                );


            if (
                !Number.isInteger(
                    selectedLevel
                ) ||
                selectedLevel < 1
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Valid year/semester is required"
                });
            }


            // ==================================================
            // STRUCTURE TYPE
            // ==================================================

            const structureType =
                String(
                    course.structureType || ""
                )
                    .trim()
                    .toLowerCase();


            const maxLevel =
                (
                    structureType === "yearly" ||
                    structureType === "year"
                )
                    ? 4
                    : 8;


            if (
                selectedLevel >
                maxLevel
            ) {

                return res.status(400).json({

                    success: false,

                    message:
                        (
                            structureType === "yearly" ||
                            structureType === "year"
                        )
                            ? "Year must be between 1 and 4"
                            : "Semester must be between 1 and 8"

                });
            }


            // ==================================================
            // DUPLICATE CHECK
            // ==================================================

            const duplicate =
                await Subject.findOne({

                    _id: {
                        $ne:
                            subject._id
                    },

                    courseId:
                        finalCourseId,

                    level:
                        selectedLevel,

                    status:
                        "active",

                    name: {
                        $regex:
                            `^${escapeRegex(
                                cleanName
                            )}$`,
                        $options: "i"
                    }

                });


            if (duplicate) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Another subject with this name already exists in this year/semester"
                });
            }


            // ==================================================
            // UPDATE
            // ==================================================

            subject.courseId =
                finalCourseId;

            subject.name =
                cleanName;

            subject.code =
                code
                    ? String(code).trim()
                    : "";

            subject.description =
                description
                    ? String(description).trim()
                    : "";

            subject.level =
                selectedLevel;


            // ==================================================
            // SAVE
            // ==================================================

            const updatedSubject =
                await subject.save();


            // ==================================================
            // RESPONSE
            // ==================================================

            return res.json({

                success: true,

                message:
                    "Subject updated successfully",

                subject:
                    updatedSubject

            });


        } catch (error) {

            console.error(
                "UPDATE SUBJECT ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to update subject",

                error:
                    error.message

            });
        }
    }
);


// ==========================================================
// DELETE SUBJECT (ADMIN ONLY)
// DELETE /api/subjects/:id
// ==========================================================

router.delete(
    "/:id",
    requireAdmin,
    async (req, res) => {

        try {

            if (
                !mongoose.Types.ObjectId.isValid(
                    req.params.id
                )
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid subject ID"
                });
            }


            const subject =
                await Subject.findById(
                    req.params.id
                );


            if (!subject) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Subject not found"
                });
            }


            await Subject.findByIdAndDelete(
                req.params.id
            );


            return res.json({
                success: true,
                message:
                    "Subject deleted successfully"
            });


        } catch (error) {

            console.error(
                "DELETE SUBJECT ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to delete subject",

                error:
                    error.message

            });
        }
    }
);


// ==========================================================
// EXPORT
// ==========================================================

module.exports = router;