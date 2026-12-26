const express = require("express");
const router = express.Router();

const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const mongoose = require("mongoose");
const Contribution = require("../models/Contribution");
const Course = require("../models/Course");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");
const Notification = require("../models/notification");
const slugify = require("../utils/slugify");
const createNotification = require("../utils/createNotification");
const { requireAdmin } = require("../middleware/auth");
const { contributionLimiter } = require("../middleware/security");
const { logSecurityEvent } = require("../utils/auditLogger");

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

// ======================================================
// UPLOAD DIRECTORY
// ======================================================

const uploadDirectory = path.join(
    __dirname,
    "..",
    "uploads",
    "contributions"
);

if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, {
        recursive: true
    });
}

// ======================================================
// MULTER STORAGE
// ======================================================

const storage = multer.diskStorage({

    destination: function (req, file, cb) {
        cb(null, uploadDirectory);
    },

    filename: function (req, file, cb) {

        const extension = path
            .extname(file.originalname)
            .toLowerCase();

        const uniqueName =
            Date.now() +
            "-" +
            crypto.randomBytes(8).toString("hex") +
            extension;

        cb(null, uniqueName);
    }

});

// ======================================================
// FILE FILTER
// ONLY PDF
// ======================================================

const fileFilter = function (req, file, cb) {

    const extension = path
        .extname(file.originalname)
        .toLowerCase();

    const isPdf =
        file.mimetype === "application/pdf" &&
        extension === ".pdf";

    if (!isPdf) {
        return cb(
            new Error("Only PDF files are allowed.")
        );
    }

    cb(null, true);
};

// ======================================================
// MULTER
// MAX FILE SIZE = 10MB
// ======================================================

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024
    }
});

// ======================================================
// HELPER
// DELETE UPLOADED FILE
// ======================================================

function deleteUploadedFile(file) {

    if (
        file &&
        file.path &&
        fs.existsSync(file.path)
    ) {
        try {

            fs.unlinkSync(file.path);

        } catch (error) {

            console.error(
                "FILE DELETE ERROR:",
                error
            );
        }
    }
}

// ======================================================
// GET /api/contributions/contributors
// PUBLIC CONTRIBUTORS LIST
// ======================================================

router.get("/contributors", async (req, res) => {

    try {

        const contributors = await Contribution
            .find({
                status: "approved"
            })
            .select("name college")
            .sort({
                created_at: -1
            });

        return res.status(200).json({
            success: true,
            contributors
        });

    } catch (error) {

        console.error(
            "GET CONTRIBUTORS ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to fetch contributors.",
            error: error.message
        });
    }
});

// ======================================================
// POST /api/contributions
// CREATE NEW CONTRIBUTION
// ======================================================

router.post(
    "/",
    contributionLimiter,
    upload.single("file"),
    async (req, res) => {

        try {

            const {
                name,
                email,
                college,
                course,
                period,
                subject,
                title,
                type,
                message,
                permission
            } = req.body;

            // ==================================================
            // REQUIRED FIELDS
            // ==================================================

            if (
                !name ||
                !email ||
                !course ||
                !period ||
                !subject ||
                !title ||
                !type ||
                !permission
            ) {

                deleteUploadedFile(req.file);

                return res.status(400).json({
                    success: false,
                    message:
                        "Name, email, course, period, subject, title, type, permission and PDF are required."
                });
            }

            // ==================================================
            // PDF REQUIRED & MAGIC BYTES VERIFICATION
            // ==================================================

            if (!req.file) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Please upload a PDF file."
                });
            }

            if (!verifyPdfMagicBytes(req.file.path)) {
                deleteUploadedFile(req.file);
                return res.status(400).json({
                    success: false,
                    message: "Invalid PDF file. The uploaded document failed magic byte verification."
                });
            }

            // ==================================================
            // PERMISSION
            // ==================================================

            if (permission !== "accepted") {

                deleteUploadedFile(req.file);

                return res.status(400).json({
                    success: false,
                    message:
                        "Permission confirmation is required."
                });
            }

            // ==================================================
            // PERIOD
            // ==================================================

            const parsedPeriod = Number(period);

            if (
                !Number.isInteger(parsedPeriod) ||
                parsedPeriod < 1
            ) {

                deleteUploadedFile(req.file);

                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid semester/year."
                });
            }

            // ==================================================
            // TYPE
            // ==================================================

            const allowedTypes = [
                "notes",
                "syllabus",
                "papers",
                "old_questions"
            ];

            if (!allowedTypes.includes(type)) {

                deleteUploadedFile(req.file);

                return res.status(400).json({
                    success: false,
                    message:
                        "Invalid resource type."
                });
            }

            // ==================================================
            // CREATE CONTRIBUTION
            // ==================================================

            const contribution = new Contribution({

                name: name.trim(),

                email: email.trim(),

                college: (college || "").trim(),

                course: course.trim(),

                period: parsedPeriod,

                subject: subject.trim(),

                title: title.trim(),

                type: type.trim(),

                file: {

                    originalName:
                        req.file.originalname,

                    fileName:
                        req.file.filename,

                    path:
                        path
                            .relative(
                                path.join(
                                    __dirname,
                                    ".."
                                ),
                                req.file.path
                            )
                            .replace(/\\/g, "/"),

                    mimeType:
                        req.file.mimetype,

                    size:
                        req.file.size
                },

                message:
                    (message || "").trim(),

                permission,

                status: "pending"
            });

            // ==================================================
            // SAVE
            // ==================================================

            const savedContribution =
                await contribution.save();

            // ==================================================
            // CREATE NOTIFICATION
            // ==================================================

            try {

                await createNotification({

                    title:
                        "New Contribution Received",

                    message:
                        `${savedContribution.name} submitted "${savedContribution.title}".`,

                    type:
                        "contribution",

                    link:
                        `contributions.php?id=${savedContribution._id}`
                });

            } catch (notificationError) {

                console.error(
                    "NOTIFICATION ERROR:",
                    notificationError
                );

                // Contribution already saved,
                // so don't fail the whole request.
            }

            // ==================================================
            // RESPONSE
            // ==================================================

            return res.status(201).json({

                success: true,

                message:
                    "Contribution submitted successfully. It will be reviewed by the admin.",

                data:
                    savedContribution
            });

        } catch (error) {

            console.error(
                "POST CONTRIBUTION ERROR:",
                error
            );

            deleteUploadedFile(req.file);

            // ==================================================
            // MULTER FILE SIZE ERROR
            // ==================================================

            if (
                error instanceof multer.MulterError
            ) {

                if (
                    error.code === "LIMIT_FILE_SIZE"
                ) {

                    return res.status(400).json({
                        success: false,
                        message:
                            "PDF file must be 10MB or smaller."
                    });
                }
            }

            // ==================================================
            // PDF ERROR
            // ==================================================

            if (
                error.message ===
                "Only PDF files are allowed."
            ) {

                return res.status(400).json({
                    success: false,
                    message:
                        "Only PDF files are allowed."
                });
            }

            return res.status(500).json({

                success: false,

                message:
                    "Failed to save contribution.",

                error:
                    error.message
            });
        }
    }
);

// ======================================================
// GET /api/contributions
// ADMIN - GET ALL
// ======================================================

router.get("/", requireAdmin, async (req, res) => {

    try {

        const {
            status,
            course,
            subject
        } = req.query;

        const filter = {};

        if (
            status &&
            [
                "pending",
                "approved",
                "rejected"
            ].includes(status)
        ) {
            filter.status = status;
        }

        if (course) {
            filter.course = course.trim();
        }

        if (subject) {
            filter.subject = subject.trim();
        }

        const contributions =
            await Contribution
                .find(filter)
                .sort({
                    created_at: -1
                });

        return res.status(200).json({

            success: true,

            count:
                contributions.length,

            contributions
        });

    } catch (error) {

        console.error(
            "GET CONTRIBUTIONS ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to fetch contributions.",
            error:
                error.message
        });
    }
});

// ======================================================
// GET /api/contributions/pending/count
// ======================================================

router.get(
    "/pending/count",
    requireAdmin,
    async (req, res) => {

        try {

            const count =
                await Contribution.countDocuments({
                    status: "pending"
                });

            return res.status(200).json({

                success: true,

                pending:
                    count
            });

        } catch (error) {

            console.error(
                "PENDING CONTRIBUTION COUNT ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to get pending contribution count.",
                error:
                    error.message
            });
        }
    }
);

// ======================================================
// GET /api/contributions/approved
// PUBLIC APPROVED CONTRIBUTIONS
// ======================================================

router.get(
    "/approved",
    async (req, res) => {

        try {

            const contributions =
                await Contribution
                    .find({
                        status: "approved"
                    })
                    .select(
                        "name college course period subject title type created_at"
                    )
                    .sort({
                        created_at: -1
                    });

            return res.status(200).json({

                success: true,

                count:
                    contributions.length,

                contributions
            });

        } catch (error) {

            console.error(
                "GET APPROVED CONTRIBUTIONS ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to fetch approved contributions.",
                error:
                    error.message
            });
        }
    }
);

// ======================================================
// GET /api/contributions/:id
// GET SINGLE (ADMIN ONLY)
// ======================================================

router.get("/:id", requireAdmin, async (req, res) => {

    try {

        const contribution =
            await Contribution.findById(
                req.params.id
            );

        if (!contribution) {

            return res.status(404).json({
                success: false,
                message:
                    "Contribution not found."
            });
        }

        return res.status(200).json({

            success: true,

            contribution
        });

    } catch (error) {

        console.error(
            "GET SINGLE CONTRIBUTION ERROR:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "Failed to fetch contribution.",
            error:
                error.message
        });
    }
});

// ======================================================
// PATCH /api/contributions/:id/approve
// APPROVE (ADMIN ONLY)
// ======================================================

router.patch(
    "/:id/approve",
    requireAdmin,
    async (req, res) => {

        try {

            const reviewNote =
                (
                    req.body &&
                    req.body.reviewNote
                ) || "";

            const contribution =
                await Contribution.findByIdAndUpdate(

                    req.params.id,

                    {
                        status: "approved",

                        reviewedAt:
                            new Date(),

                        reviewNote:
                            String(
                                reviewNote
                            ).trim()
                    },

                    {
                        new: true,
                        runValidators: true
                    }
                );

            if (!contribution) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Contribution not found."
                });
            }

            await logSecurityEvent({
                action: "APPROVE_CONTRIBUTION",
                actor: "admin",
                ip: req.ip,
                details: { contributionId: req.params.id, title: contribution.title }
            });

            try {
                await Notification.updateMany(
                    { type: "contribution", link: new RegExp(req.params.id, "i") },
                    { isRead: true }
                );
            } catch (e) {}

            // Auto-publish approved contribution as an active Resource so it appears on the subject page
            let publishedResource = null;
            try {
                const existing = await Resource.findOne({ contributionId: contribution._id });
                if (!existing) {
                    const escapeRx = v => String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

                    // Resolve course by ID, slug, or name
                    let courseDoc = null;
                    if (mongoose.Types.ObjectId.isValid(contribution.course)) {
                        courseDoc = await Course.findById(contribution.course);
                    }
                    if (!courseDoc) {
                        courseDoc = await Course.findOne({
                            $or: [
                                { slug: slugify(contribution.course) },
                                { name: new RegExp("^" + escapeRx(contribution.course) + "$", "i") }
                            ]
                        });
                    }

                    // Resolve subject by ID, slug, or name
                    let subjectDoc = null;
                    if (mongoose.Types.ObjectId.isValid(contribution.subject)) {
                        subjectDoc = await Subject.findById(contribution.subject);
                    }
                    if (!subjectDoc) {
                        const subjFilter = { status: "active" };
                        if (courseDoc) subjFilter.courseId = courseDoc._id;
                        subjectDoc = await Subject.findOne({
                            ...subjFilter,
                            $or: [
                                { slug: slugify(contribution.subject) },
                                { name: new RegExp("^" + escapeRx(contribution.subject) + "$", "i") }
                            ]
                        });
                        if (!subjectDoc) {
                            const candidates = await Subject.find(subjFilter);
                            subjectDoc = candidates.find(s => slugify(s.name) === slugify(contribution.subject));
                        }
                    }

                    if (subjectDoc) {
                        const finalCourseId = courseDoc ? courseDoc._id : subjectDoc.courseId;
                        const filePath = contribution.file?.path
                            ? "/" + String(contribution.file.path).replace(/^\/+/, "").replace(/\\/g, "/")
                            : "";

                        if (filePath) {
                            publishedResource = await Resource.create({
                                courseId: finalCourseId,
                                subjectId: subjectDoc._id,
                                level: Number(contribution.period) || subjectDoc.level || 1,
                                type: contribution.type || "notes",
                                title: contribution.title,
                                description: contribution.message || `Contributed by ${contribution.name}${contribution.college ? " (" + contribution.college + ")" : ""}`,
                                fileName: contribution.file?.originalName || contribution.file?.fileName || "contributed-note.pdf",
                                filePath,
                                isExternal: false,
                                source: "contributor",
                                contributorName: contribution.name,
                                contributionId: contribution._id,
                                status: "active"
                            });
                        }
                    }
                } else {
                    publishedResource = existing;
                }
            } catch (pubErr) {
                console.warn("AUTO-PUBLISH CONTRIBUTION WARNING:", pubErr.message);
            }

            return res.status(200).json({

                success: true,

                message: publishedResource
                    ? "Contribution approved and published to the subject page!"
                    : "Contribution approved successfully (note: link manually to a subject if it was not auto-matched).",

                publishedResource,

                data:
                    contribution
            });

        } catch (error) {

            console.error(
                "APPROVE CONTRIBUTION ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to approve contribution.",
                error:
                    error.message
            });
        }
    }
);

// ======================================================
// PATCH /api/contributions/:id/reject
// REJECT (ADMIN ONLY)
// ======================================================

router.patch(
    "/:id/reject",
    requireAdmin,
    async (req, res) => {

        try {

            const reviewNote =
                (
                    req.body &&
                    req.body.reviewNote
                ) || "";

            const contribution =
                await Contribution.findByIdAndUpdate(

                    req.params.id,

                    {
                        status: "rejected",

                        reviewedAt:
                            new Date(),

                        reviewNote:
                            String(
                                reviewNote
                            ).trim()
                    },

                    {
                        new: true,
                        runValidators: true
                    }
                );

            if (!contribution) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Contribution not found."
                });
            }

            await logSecurityEvent({
                action: "REJECT_CONTRIBUTION",
                actor: "admin",
                ip: req.ip,
                details: { contributionId: req.params.id, title: contribution.title }
            });

            try {
                await Notification.updateMany(
                    { type: "contribution", link: new RegExp(req.params.id, "i") },
                    { isRead: true }
                );
            } catch (e) {}

            return res.status(200).json({

                success: true,

                message:
                    "Contribution rejected.",

                data:
                    contribution
            });

        } catch (error) {

            console.error(
                "REJECT CONTRIBUTION ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to reject contribution.",
                error:
                    error.message
            });
        }
    }
);

// ======================================================
// PATCH /api/contributions/:id/pending
// MOVE BACK TO PENDING (ADMIN ONLY)
// ======================================================

router.patch(
    "/:id/pending",
    requireAdmin,
    async (req, res) => {

        try {

            const contribution =
                await Contribution.findByIdAndUpdate(

                    req.params.id,

                    {
                        status: "pending",

                        reviewedAt: null,

                        reviewNote: ""
                    },

                    {
                        new: true,
                        runValidators: true
                    }
                );

            if (!contribution) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Contribution not found."
                });
            }

            return res.status(200).json({

                success: true,

                message:
                    "Contribution moved back to pending.",

                data:
                    contribution
            });

        } catch (error) {

            console.error(
                "PENDING CONTRIBUTION ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to update contribution.",
                error:
                    error.message
            });
        }
    }
);

// ======================================================
// DELETE /api/contributions/:id
// DELETE CONTRIBUTION + PDF (ADMIN ONLY)
// ======================================================

router.delete(
    "/:id",
    requireAdmin,
    async (req, res) => {

        try {

            const contribution =
                await Contribution.findById(
                    req.params.id
                );

            if (!contribution) {

                return res.status(404).json({
                    success: false,
                    message:
                        "Contribution not found."
                });
            }

            // ==================================================
            // DELETE PDF
            // ==================================================

            if (
                contribution.file &&
                contribution.file.path
            ) {

                const filePath =
                    path.join(
                        __dirname,
                        "..",
                        contribution.file.path
                    );

                if (fs.existsSync(filePath)) {

                    fs.unlinkSync(filePath);
                }
            }

            // ==================================================
            // DELETE DATABASE RECORD
            // ==================================================

            await Contribution.findByIdAndDelete(
                req.params.id
            );

            try {
                await Notification.deleteMany({
                    type: "contribution",
                    link: new RegExp(req.params.id, "i")
                });
            } catch (e) {}

            return res.status(200).json({

                success: true,

                message:
                    "Contribution deleted successfully."
            });

        } catch (error) {

            console.error(
                "DELETE CONTRIBUTION ERROR:",
                error
            );

            return res.status(500).json({
                success: false,
                message:
                    "Failed to delete contribution.",
                error:
                    error.message
            });
        }
    }
);

module.exports = router;