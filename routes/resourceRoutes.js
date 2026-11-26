const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const Resource = require("../models/Resource");
const Course = require("../models/Course");
const Subject = require("../models/Subject");

const createNotification = require("../utils/createNotification");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");
const { getFallbackResources } = require("../services/resourceFallbacks");


const router = express.Router();


// =====================================================
// UPLOAD DIRECTORY
// =====================================================

const uploadDirectory =
    path.join(__dirname, "../uploads");

if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, {
        recursive: true
    });
}


// Helper: Verify PDF Magic Bytes (%PDF-)
function verifyPdfMagicBytes(filePath) {
    try {
        const buffer = Buffer.alloc(5);
        const fd = fs.openSync(filePath, "r");
        fs.readSync(fd, buffer, 0, 5, 0);
        fs.closeSync(fd);
        return buffer.toString("utf8") === "%PDF-";
    } catch (err) {
        return false;
    }
}


// =====================================================
// MULTER - PDF UPLOAD (Hardened)
// =====================================================

const storage = multer.diskStorage({

    destination: (req, file, cb) => {
        cb(null, uploadDirectory);
    },

    filename: (req, file, cb) => {
        // Enforce strong random unique filename to prevent path traversal and collision
        const uniqueName =
            "resource-" +
            Date.now() +
            "-" +
            crypto.randomBytes(8).toString("hex") +
            ".pdf";

        cb(null, uniqueName);
    }

});


const upload = multer({

    storage,

    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (
            file.mimetype === "application/pdf" &&
            ext === ".pdf"
        ) {
            cb(null, true);
        } else {
            cb(new Error("Only PDF files are allowed."));
        }
    },

    limits: {
        fileSize: 15 * 1024 * 1024 // 15MB limit
    }

});


// =====================================================
// GET ALL RESOURCES
// GET /api/resources
// =====================================================

router.get(
    "/",
    async (req, res) => {

        try {

            const resources =
                await Resource
                    .find({
                        status: "active"
                    })
                    .populate(
                        "courseId",
                        "name structureType"
                    )
                    .populate(
                        "subjectId",
                        "name code level"
                    )
                    .sort({
                        createdAt: -1
                    });


            return res.status(200).json({

                success: true,

                count:
                    resources.length,

                resources

            });

        } catch (error) {

            console.error(
                "GET RESOURCES ERROR:",
                error
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to fetch resources",

                error:
                    error.message

            });

        }

    }
);


// =====================================================
// GET FILTERED RESOURCES
//
// GET /api/resources/filter
//
// Query:
// courseId
// level
// subjectId
// type
// =====================================================

router.get(
    "/filter",
    async (req, res) => {

        try {

            const filter = {

                status: "active"

            };


            // =========================================
            // COURSE
            // =========================================

            if (req.query.courseId) {

                filter.courseId =
                    req.query.courseId;

            }


            // =========================================
            // SUBJECT
            // =========================================

            if (req.query.subjectId) {

                filter.subjectId =
                    req.query.subjectId;

            }


            // =========================================
            // LEVEL
            // =========================================

            if (req.query.level) {

                const level =
                    Number(
                        req.query.level
                    );


                if (
                    !Number.isInteger(level) ||
                    level < 1
                ) {

                    return res.status(400).json({

                        success: false,

                        message:
                            "Invalid level"

                    });

                }


                filter.level =
                    level;

            }


            // =========================================
            // TYPE
            // =========================================

            if (req.query.type) {

                const allowedTypes = [

                    "notes",
                    "syllabus",
                    "papers"

                ];


                if (
                    !allowedTypes.includes(
                        req.query.type
                    )
                ) {

                    return res.status(400).json({

                        success: false,

                        message:
                            "Invalid resource type"

                    });

                }


                filter.type =
                    req.query.type;

            }


            // =========================================
            // FIND RESOURCES
            // =========================================

            const resources =
                await Resource
                    .find(filter)
                    .populate(
                        "courseId",
                        "name structureType"
                    )
                    .populate(
                        "subjectId",
                        "name code level"
                    )
                    .sort({
                        createdAt: -1
                    });


            // =========================================
            // FALLBACK: if MongoDB returned empty,
            // serve official TU PDFs from cache/map
            // =========================================

            if (resources.length === 0) {
                const fallbackResources = getFallbackResources(
                    req.query.courseId || "",
                    req.query.subjectId || "",
                    req.query.type || "notes"
                );

                if (fallbackResources.length > 0) {
                    return res.status(200).json({
                        success: true,
                        count: fallbackResources.length,
                        resources: fallbackResources,
                        fallback: true
                    });
                }
            }

            return res.status(200).json({

                success: true,

                count:
                    resources.length,

                resources

            });


        } catch (error) {

            console.error(
                "FILTER RESOURCES ERROR:",
                error
            );

            // =========================================
            // FALLBACK: MongoDB offline
            // =========================================
            try {
                const fallbackResources = getFallbackResources(
                    req.query.courseId || "",
                    req.query.subjectId || "",
                    req.query.type || "notes"
                );

                if (fallbackResources.length > 0) {
                    return res.status(200).json({
                        success: true,
                        count: fallbackResources.length,
                        resources: fallbackResources,
                        fallback: true,
                        offlineMode: true
                    });
                }
            } catch (fbErr) {
                console.error("FALLBACK ERROR:", fbErr.message);
            }

            return res.status(500).json({

                success: false,

                message:
                    "Failed to filter resources",

                error:
                    error.message

            });

        }

    }
);


// =====================================================
// ADD RESOURCE + PDF UPLOAD
//
// POST /api/resources
//
// FormData:
//
// courseId
// subjectId
// level
// type
// title
// file
// =====================================================

router.post(
    "/",
    requireAdmin,
    upload.single("file"),
    async (req, res) => {

        try {

            const {

                courseId,

                subjectId,

                level,

                type,

                title

            } = req.body;


            // =========================================
            // REQUIRED FIELDS
            // =========================================

            if (
                !courseId ||
                !subjectId ||
                !level ||
                !type ||
                !title
            ) {

                if (req.file) {

                    fs.unlink(
                        req.file.path,
                        () => {}
                    );

                }


                return res.status(400).json({

                    success: false,

                    message:
                        "Course, subject, level, type and title are required."

                });

            }


            // =========================================
            // PDF CHECK
            // =========================================

            if (!req.file) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Please choose a PDF file."

                });

            }

            // Verify Magic Bytes (%PDF-)
            if (!verifyPdfMagicBytes(req.file.path)) {
                fs.unlink(req.file.path, () => {});
                return res.status(400).json({
                    success: false,
                    message: "Invalid PDF file. The uploaded document failed magic byte verification."
                });
            }


            // =========================================
            // LEVEL VALIDATION
            // =========================================

            const selectedLevel =
                Number(level);


            if (
                !Number.isInteger(
                    selectedLevel
                ) ||
                selectedLevel < 1 ||
                selectedLevel > 8
            ) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(400).json({

                    success: false,

                    message:
                        "Level must be between 1 and 8."

                });

            }


            // =========================================
            // TYPE VALIDATION
            // =========================================

            const allowedTypes = [

                "notes",
                "syllabus",
                "papers"

            ];


            if (
                !allowedTypes.includes(type)
            ) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(400).json({

                    success: false,

                    message:
                        "Invalid resource type."

                });

            }


            // =========================================
            // CHECK COURSE
            // =========================================

            const course =
                await Course.findById(
                    courseId
                );


            if (!course) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(404).json({

                    success: false,

                    message:
                        "Course not found."

                });

            }


            // =========================================
            // CHECK SUBJECT
            // =========================================

            const subject =
                await Subject.findById(
                    subjectId
                );


            if (!subject) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(404).json({

                    success: false,

                    message:
                        "Subject not found."

                });

            }


            // =========================================
            // COURSE + SUBJECT CHECK
            // =========================================

            if (
                String(
                    subject.courseId
                ) !==
                String(
                    course._id
                )
            ) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(400).json({

                    success: false,

                    message:
                        "Selected subject does not belong to this course."

                });

            }


            // =========================================
            // SUBJECT LEVEL CHECK
            //
            // IMPORTANT:
            //
            // Subject:
            // level = 1
            //
            // Upload:
            // level = 1
            //
            // MATCH = OK
            // =========================================

            const subjectLevel =
                Number(
                    subject.level
                );


            console.log(
                "LEVEL VALIDATION:",
                {
                    subjectName:
                        subject.name,

                    subjectLevel:
                        subjectLevel,

                    selectedLevel:
                        selectedLevel
                }
            );


            if (
                !Number.isInteger(
                    subjectLevel
                )
            ) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(400).json({

                    success: false,

                    message:
                        "Selected subject does not have a valid level."

                });

            }


            if (
                subjectLevel !==
                selectedLevel
            ) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(400).json({

                    success: false,

                    message:
                        "Selected level does not match the subject level."

                });

            }


            // =========================================
            // TITLE
            // =========================================

            const cleanTitle =
                String(
                    title
                ).trim();


            if (!cleanTitle) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );


                return res.status(400).json({

                    success: false,

                    message:
                        "Resource title is required."

                });

            }


            // =========================================
            // CREATE RESOURCE
            // =========================================

            const resource =
                new Resource({

                    courseId:
                        course._id,

                    subjectId:
                        subject._id,

                    level:
                        selectedLevel,

                    type:
                        type,

                    title:
                        cleanTitle,

                    fileName:
                        req.file.originalname,

                    filePath:
                        `/uploads/${req.file.filename}`,

                    status:
                        "active"

                });


            // =========================================
            // SAVE
            // =========================================

            const savedResource =
                await resource.save();


            // =========================================
            // ADMIN NOTIFICATION
            // =========================================

            try {

                await createNotification({

                    title:
                        "New Resource Added",

                    message:
                        `${savedResource.title} has been added to TU Sathi.`,

                    type:
                        "resource",

                    link:
                        `/resources/${savedResource._id}`

                });

            } catch (
                notificationError
            ) {

                console.error(
                    "RESOURCE NOTIFICATION ERROR:",
                    notificationError
                );

            }


            // =========================================
            // SUCCESS
            // =========================================

            return res.status(201).json({

                success: true,

                message:
                    "Resource uploaded successfully.",

                resource:
                    savedResource

            });


        } catch (error) {

            console.error(
                "ADD RESOURCE ERROR:",
                error
            );


            // =========================================
            // DELETE FILE IF ERROR
            // =========================================

            if (
                req.file &&
                req.file.path
            ) {

                fs.unlink(
                    req.file.path,
                    () => {}
                );

            }


            return res.status(500).json({

                success: false,

                message:
                    "Failed to add resource",

                error:
                    error.message

            });

        }

    }
);


// =====================================================
// UPDATE RESOURCE (ADMIN ONLY)
// PUT /api/resources/:id
// =====================================================

router.put(
    "/:id",
    requireAdmin,
    async (req, res) => {
        try {
            const { id } = req.params;
            const { title, status } = req.body;

            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid resource ID"
                });
            }

            const resource = await Resource.findById(id);
            if (!resource) {
                return res.status(404).json({
                    success: false,
                    message: "Resource not found"
                });
            }

            if (title && title.trim()) {
                resource.title = title.trim();
            }
            if (status && ["active", "inactive"].includes(status)) {
                resource.status = status;
            }

            await resource.save();

            res.json({
                success: true,
                message: "Resource updated successfully",
                resource
            });
        } catch (error) {
            console.error("UPDATE RESOURCE ERROR:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update resource",
                error: error.message
            });
        }
    }
);


// =====================================================
// DELETE RESOURCE
//
// DELETE /api/resources/:id
// =====================================================

router.delete(
    "/:id",
    requireAdmin,
    async (req, res) => {

        try {

            const resource =
                await Resource.findById(
                    req.params.id
                );


            if (!resource) {

                return res.status(404).json({

                    success: false,

                    message:
                        "Resource not found."

                });

            }


            // =========================================
            // DELETE DATABASE RECORD
            // =========================================

            await Resource.findByIdAndDelete(
                req.params.id
            );

            await logSecurityEvent({
                action: "DELETE_RESOURCE",
                actor: "admin",
                ip: req.ip,
                details: { resourceId: req.params.id, title: resource.title, file: resource.filePath }
            });


            // =========================================
            // DELETE PDF FILE
            // =========================================

            if (
                resource.filePath
            ) {

                const relativePath =
                    resource.filePath.replace(
                       (/^\/+|^\\+/),
                        ""
                    );


                const filePath =
                    path.join(
                        __dirname,
                        "..",
                        relativePath
                    );


                if (
                    fs.existsSync(
                        filePath
                    )
                ) {

                    fs.unlink(
                        filePath,
                        () => {}
                    );

                }

            }


            return res.json({

                success: true,

                message:
                    "Resource deleted successfully."

            });


        } catch (error) {

            console.error(
                "DELETE RESOURCE ERROR:",
                error
            );


            return res.status(500).json({

                success: false,

                message:
                    "Failed to delete resource",

                error:
                    error.message

            });

        }

    }
);


// =====================================================
// EXPORT
// =====================================================

module.exports =
    router;