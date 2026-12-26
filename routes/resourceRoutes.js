const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const Resource = require("../models/Resource");
const Course = require("../models/Course");
const Subject = require("../models/Subject");
const slugify = require("../utils/slugify");

const createNotification = require("../utils/createNotification");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");
const { getFallbackResources } = require("../services/resourceFallbacks");

const router = express.Router();

const ALLOWED_TYPES = ["notes", "syllabus", "papers", "old_questions"];
const ALLOWED_PROXY_HOSTS = [
    "portal.tu.edu.np",
    "iost.tu.edu.np",
    "tu.edu.np",
    "tuexam.edu.np",
    "fomecd.edu.np",
    "backend-8imn.onrender.com"
];

// =====================================================
// UPLOAD DIRECTORY
// =====================================================
const uploadDirectory = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, { recursive: true });
}

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function verifyPdfMagicBytes(filePath) {
    try {
        const buffer = Buffer.alloc(5);
        const fd = fs.openSync(filePath, "r");
        fs.readSync(fd, buffer, 0, 5, 0);
        fs.closeSync(fd);
        return buffer.toString("utf8") === "%PDF-";
    } catch {
        return false;
    }
}

function isValidExternalPdfUrl(urlStr) {
    try {
        const parsed = new URL(String(urlStr).trim());
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

function isAllowedProxyUrl(urlStr) {
    try {
        const parsed = new URL(String(urlStr).trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
        return ALLOWED_PROXY_HOSTS.some(
            host => parsed.hostname === host || parsed.hostname.endsWith("." + host)
        );
    } catch {
        return false;
    }
}

async function resolveCourse(param) {
    if (!param) return null;
    const raw = String(param).trim();
    if (mongoose.Types.ObjectId.isValid(raw)) {
        const byId = await Course.findById(raw);
        if (byId) return byId;
    }
    return Course.findOne({
        $or: [
            { slug: raw.toLowerCase() },
            { slug: slugify(raw) },
            { name: new RegExp("^" + escapeRegex(raw) + "$", "i") }
        ]
    });
}

async function resolveSubject(param, courseId = null) {
    if (!param) return null;
    const raw = String(param).trim();
    if (mongoose.Types.ObjectId.isValid(raw)) {
        const byId = await Subject.findById(raw);
        if (byId) return byId;
    }
    const baseFilter = { status: "active" };
    if (courseId) baseFilter.courseId = courseId;

    const normalized = slugify(raw);
    let subject = await Subject.findOne({
        ...baseFilter,
        $or: [
            { slug: raw.toLowerCase() },
            { slug: normalized },
            { code: new RegExp("^" + escapeRegex(raw) + "$", "i") },
            { name: new RegExp("^" + escapeRegex(raw) + "$", "i") }
        ]
    });

    if (!subject) {
        const candidates = await Subject.find(baseFilter);
        subject = candidates.find(s => slugify(s.name) === normalized);
    }
    return subject;
}

// =====================================================
// MULTER - PDF UPLOAD (Accepts "file" OR "pdf" field)
// =====================================================
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDirectory),
    filename: (req, file, cb) => {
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
        if (file.mimetype === "application/pdf" && ext === ".pdf") {
            cb(null, true);
        } else {
            cb(new Error("Only PDF files are allowed."));
        }
    },
    limits: { fileSize: 15 * 1024 * 1024 }
});

const acceptPdfFields = upload.fields([
    { name: "file", maxCount: 1 },
    { name: "pdf", maxCount: 1 }
]);

function getUploadedFile(req) {
    if (req.file) return req.file;
    if (req.files) {
        if (req.files.file && req.files.file[0]) return req.files.file[0];
        if (req.files.pdf && req.files.pdf[0]) return req.files.pdf[0];
    }
    return null;
}

// =====================================================
// CLEAN INLINE PDF PROXY FOR OFFICIAL TU PDFS
// GET /api/resources/proxy-pdf?url=<encodedUrl>
// Allows direct clean PDF iframe display without full website wrapper
// =====================================================
router.get("/proxy-pdf", async (req, res) => {
    const targetUrl = String(req.query.url || "").trim();
    if (!targetUrl || !isAllowedProxyUrl(targetUrl)) {
        return res.status(400).json({
            success: false,
            message: "Invalid or non-whitelisted PDF URL."
        });
    }

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);

        const upstream = await fetch(targetUrl, {
            signal: controller.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (compatible; TU-Sathi/1.0)",
                "Accept": "application/pdf,*/*"
            }
        });
        clearTimeout(timeout);

        if (!upstream.ok) {
            return res.status(upstream.status).json({
                success: false,
                message: `Upstream returned ${upstream.status}`
            });
        }

        const arrayBuf = await upstream.arrayBuffer();
        const buffer = Buffer.from(arrayBuf);

        // Verify response is actually a PDF (check magic bytes %PDF-)
        const header = buffer.slice(0, 5).toString("utf8");
        if (header !== "%PDF-") {
            return res.status(415).json({
                success: false,
                message: "Target URL did not return a valid PDF document."
            });
        }

        res.removeHeader("X-Frame-Options");
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "inline");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.setHeader("Content-Length", buffer.length);
        return res.end(buffer);
    } catch (error) {
        console.error("PDF PROXY ERROR:", error.message);
        return res.status(502).json({
            success: false,
            message: "Unable to load remote PDF right now."
        });
    }
});

// =====================================================
// GET ALL RESOURCES (supports ?type=, ?courseId=, ?subjectId=, ?level=)
// GET /api/resources
// =====================================================
router.get("/", async (req, res) => {
    try {
        const filter = { status: "active" };
        if (req.query.type && ALLOWED_TYPES.includes(req.query.type)) {
            filter.type = req.query.type;
        }
        if (req.query.courseId) {
            const c = await resolveCourse(req.query.courseId);
            if (c) filter.courseId = c._id;
        }
        if (req.query.subjectId) {
            const s = await resolveSubject(req.query.subjectId, filter.courseId);
            if (s) filter.subjectId = s._id;
        }
        if (req.query.level || req.query.semester) {
            const lvl = Number(req.query.level || req.query.semester);
            if (Number.isInteger(lvl) && lvl >= 1) filter.level = lvl;
        }

        const resources = await Resource.find(filter)
            .populate("courseId", "name slug structureType")
            .populate("subjectId", "name slug code level")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: resources.length,
            resources
        });
    } catch (error) {
        console.error("GET RESOURCES ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch resources",
            error: error.message
        });
    }
});

// =====================================================
// GET FILTERED RESOURCES
// GET /api/resources/filter
// Query: courseId/course, level/semester, subjectId/subject/slug, type
// =====================================================
router.get("/filter", async (req, res) => {
    let resolvedCourseId = req.query.courseId || req.query.course || "";
    let resolvedSubjectId = req.query.subjectId || req.query.subject || req.query.slug || "";
    const reqType = req.query.type || "notes";

    try {
        const filter = { status: "active" };

        if (resolvedCourseId) {
            const course = await resolveCourse(resolvedCourseId);
            if (course) {
                filter.courseId = course._id;
                resolvedCourseId = String(course._id);
            } else if (mongoose.Types.ObjectId.isValid(resolvedCourseId)) {
                filter.courseId = resolvedCourseId;
            }
        }

        if (resolvedSubjectId) {
            const subject = await resolveSubject(resolvedSubjectId, filter.courseId);
            if (subject) {
                filter.subjectId = subject._id;
                resolvedSubjectId = String(subject._id);
                if (!filter.courseId && subject.courseId) {
                    filter.courseId = subject.courseId;
                    resolvedCourseId = String(subject.courseId);
                }
            } else if (mongoose.Types.ObjectId.isValid(resolvedSubjectId)) {
                filter.subjectId = resolvedSubjectId;
            }
        }

        const levelParam = req.query.level || req.query.semester;
        if (levelParam) {
            const level = Number(levelParam);
            if (!Number.isInteger(level) || level < 1) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid level"
                });
            }
            filter.level = level;
        }

        if (req.query.type) {
            if (!ALLOWED_TYPES.includes(req.query.type)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid resource type"
                });
            }
            filter.type = req.query.type;
        }

        const resources = await Resource.find(filter)
            .populate("courseId", "name slug structureType")
            .populate("subjectId", "name slug code level")
            .sort({ createdAt: -1 });

        if (resources.length === 0) {
            // Map old_questions to papers fallback when DB has no specific old_questions yet
            const fallbackType = reqType === "old_questions" ? "papers" : reqType;
            const fallbackResources = getFallbackResources(
                resolvedCourseId,
                resolvedSubjectId,
                fallbackType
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
            count: resources.length,
            resources
        });
    } catch (error) {
        console.error("FILTER RESOURCES ERROR:", error);
        try {
            const fallbackType = reqType === "old_questions" ? "papers" : reqType;
            const fallbackResources = getFallbackResources(
                resolvedCourseId,
                resolvedSubjectId,
                fallbackType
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
            message: "Failed to filter resources",
            error: error.message
        });
    }
});

// =====================================================
// ADD RESOURCE (Local PDF Upload OR External TU PDF URL)
// POST /api/resources
// =====================================================
router.post("/", requireAdmin, acceptPdfFields, async (req, res) => {
    const uploadedFile = getUploadedFile(req);

    try {
        const {
            courseId,
            subjectId,
            level,
            type,
            title,
            description,
            year,
            filePath: externalUrl,
            fileName: customFileName,
            source,
            contributorName,
            chapterId
        } = req.body;

        if (!courseId || !subjectId || !type || !title) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(400).json({
                success: false,
                message: "Course, subject, type and title are required."
            });
        }

        if (!ALLOWED_TYPES.includes(type)) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(400).json({
                success: false,
                message: "Invalid resource type."
            });
        }

        const hasExternal = externalUrl && String(externalUrl).trim().length > 0;
        if (!uploadedFile && !hasExternal) {
            return res.status(400).json({
                success: false,
                message: "Please upload a PDF file or provide a valid external PDF URL."
            });
        }

        if (uploadedFile && !verifyPdfMagicBytes(uploadedFile.path)) {
            fs.unlink(uploadedFile.path, () => {});
            return res.status(400).json({
                success: false,
                message: "Invalid PDF file. Failed magic byte verification."
            });
        }

        if (!uploadedFile && !isValidExternalPdfUrl(externalUrl)) {
            return res.status(400).json({
                success: false,
                message: "External URL must start with http:// or https://."
            });
        }

        const course = await resolveCourse(courseId);
        if (!course) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(404).json({ success: false, message: "Course not found." });
        }

        const subject = await resolveSubject(subjectId, course._id);
        if (!subject) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(404).json({ success: false, message: "Subject not found." });
        }

        const selectedLevel = Number(level || subject.level);
        if (!Number.isInteger(selectedLevel) || selectedLevel < 1 || selectedLevel > 8) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(400).json({
                success: false,
                message: "Level must be between 1 and 8."
            });
        }

        const cleanTitle = String(title).trim();
        let finalFilePath = "";
        let finalFileName = "";
        let isExternal = false;

        if (uploadedFile) {
            finalFilePath = `/uploads/${uploadedFile.filename}`;
            finalFileName = uploadedFile.originalname;
            isExternal = false;
        } else {
            finalFilePath = String(externalUrl).trim();
            finalFileName = customFileName
                ? String(customFileName).trim()
                : finalFilePath.split("/").pop().split("?")[0] || "document.pdf";
            isExternal = true;
        }

        const resource = new Resource({
            courseId: course._id,
            subjectId: subject._id,
            level: selectedLevel,
            type,
            title: cleanTitle,
            description: description ? String(description).trim() : "",
            year: year ? String(year).trim() : "",
            fileName: finalFileName,
            filePath: finalFilePath,
            isExternal,
            source: ["admin", "contributor", "tu-official"].includes(source)
                ? source
                : (isExternal ? "tu-official" : "admin"),
            contributorName: contributorName ? String(contributorName).trim() : "",
            chapterId: (chapterId && mongoose.Types.ObjectId.isValid(chapterId)) ? chapterId : null,
            status: "active"
        });

        const savedResource = await resource.save();

        try {
            await createNotification({
                title: "New Resource Added",
                message: `${savedResource.title} has been added to TU Sathi.`,
                type: "resource",
                link: `/resources/${savedResource._id}`
            });
        } catch (notificationError) {
            console.error("RESOURCE NOTIFICATION ERROR:", notificationError);
        }

        return res.status(201).json({
            success: true,
            message: "Resource saved successfully.",
            resource: savedResource
        });
    } catch (error) {
        console.error("ADD RESOURCE ERROR:", error);
        if (uploadedFile && uploadedFile.path) {
            fs.unlink(uploadedFile.path, () => {});
        }
        return res.status(500).json({
            success: false,
            message: "Failed to add resource",
            error: error.message
        });
    }
});

// =====================================================
// UPDATE RESOURCE (ADMIN ONLY)
// PUT /api/resources/:id
// =====================================================
router.put("/:id", requireAdmin, acceptPdfFields, async (req, res) => {
    const uploadedFile = getUploadedFile(req);
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(400).json({ success: false, message: "Invalid resource ID" });
        }

        const resource = await Resource.findById(id);
        if (!resource) {
            if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
            return res.status(404).json({ success: false, message: "Resource not found" });
        }

        const { title, type, level, year, description, filePath, status, contributorName } = req.body;

        if (title !== undefined && String(title).trim()) resource.title = String(title).trim();
        if (type !== undefined && ALLOWED_TYPES.includes(type)) resource.type = type;
        if (level !== undefined) {
            const lvl = Number(level);
            if (Number.isInteger(lvl) && lvl >= 1 && lvl <= 8) resource.level = lvl;
        }
        if (year !== undefined) resource.year = String(year).trim();
        if (description !== undefined) resource.description = String(description).trim();
        if (contributorName !== undefined) resource.contributorName = String(contributorName).trim();
        if (status && ["active", "inactive"].includes(status)) resource.status = status;

        if (uploadedFile) {
            if (!verifyPdfMagicBytes(uploadedFile.path)) {
                fs.unlink(uploadedFile.path, () => {});
                return res.status(400).json({ success: false, message: "Invalid PDF file." });
            }
            // Delete previous local file if it exists
            if (!resource.isExternal && resource.filePath && resource.filePath.startsWith("/uploads/")) {
                const oldPath = path.join(__dirname, "..", resource.filePath.replace(/^\/+/, ""));
                if (fs.existsSync(oldPath)) fs.unlink(oldPath, () => {});
            }
            resource.filePath = `/uploads/${uploadedFile.filename}`;
            resource.fileName = uploadedFile.originalname;
            resource.isExternal = false;
        } else if (filePath !== undefined && String(filePath).trim()) {
            const cleanUrl = String(filePath).trim();
            if (!isValidExternalPdfUrl(cleanUrl) && !cleanUrl.startsWith("/uploads/")) {
                return res.status(400).json({ success: false, message: "Invalid file path or URL." });
            }
            resource.filePath = cleanUrl;
            resource.isExternal = /^https?:\/\//i.test(cleanUrl);
            if (resource.isExternal) {
                resource.fileName = cleanUrl.split("/").pop().split("?")[0] || resource.fileName;
            }
        }

        await resource.save();

        return res.json({
            success: true,
            message: "Resource updated successfully",
            resource
        });
    } catch (error) {
        if (uploadedFile) fs.unlink(uploadedFile.path, () => {});
        console.error("UPDATE RESOURCE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update resource",
            error: error.message
        });
    }
});

// =====================================================
// DELETE RESOURCE (ADMIN ONLY)
// DELETE /api/resources/:id
// =====================================================
router.delete("/:id", requireAdmin, async (req, res) => {
    try {
        const resource = await Resource.findById(req.params.id);
        if (!resource) {
            return res.status(404).json({ success: false, message: "Resource not found." });
        }

        await Resource.findByIdAndDelete(req.params.id);

        await logSecurityEvent({
            action: "DELETE_RESOURCE",
            actor: "admin",
            ip: req.ip,
            details: { resourceId: req.params.id, title: resource.title, file: resource.filePath }
        });

        if (resource.filePath && !resource.isExternal && !/^https?:\/\//i.test(resource.filePath)) {
            const relativePath = resource.filePath.replace(/^\/+|^\\+/, "");
            const filePath = path.join(__dirname, "..", relativePath);
            if (fs.existsSync(filePath)) {
                fs.unlink(filePath, () => {});
            }
        }

        return res.json({
            success: true,
            message: "Resource deleted successfully."
        });
    } catch (error) {
        console.error("DELETE RESOURCE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete resource",
            error: error.message
        });
    }
});

module.exports = router;
