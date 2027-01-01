const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const Subject = require("../models/Subject");
const Course = require("../models/Course");
const slugify = require("../utils/slugify");
const { requireAdmin } = require("../middleware/auth");
const { logSecurityEvent } = require("../utils/auditLogger");

const router = express.Router();

// ==========================================================
// HELPERS
// ==========================================================
function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSyllabus(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const units = Array.isArray(s.units)
        ? s.units
              .filter(u => u && String(u.title || "").trim())
              .map((u, idx) => ({
                  ...(u._id ? { _id: u._id } : {}),
                  unitNumber: Number(u.unitNumber) || idx + 1,
                  title: String(u.title || "").trim(),
                  hours: String(u.hours || "").trim(),
                  content: String(u.content || "").trim()
              }))
              .sort((a, b) => a.unitNumber - b.unitNumber)
        : [];
    return {
        university: String(s.university || "Tribhuvan University").trim(),
        faculty: String(s.faculty || "").trim(),
        program: String(s.program || "").trim(),
        natureOfCourse: String(s.natureOfCourse || "").trim(),
        fullMarks: String(s.fullMarks || "").trim(),
        passMarks: String(s.passMarks || "").trim(),
        creditHours: String(s.creditHours || "").trim(),
        courseDescription: String(s.courseDescription || "").trim(),
        courseObjective: String(s.courseObjective || "").trim(),
        units,
        labWorks: String(s.labWorks || "").trim(),
        textBooks: String(s.textBooks || "").trim()
    };
}

function normalizeQuestionBank(raw) {
    const b = raw && typeof raw === "object" ? raw : {};
    let qRunning = 1;
    const sections = Array.isArray(b.sections)
        ? b.sections
              .filter(sec => sec && (String(sec.title || "").trim() || (Array.isArray(sec.questions) && sec.questions.length > 0)))
              .map(sec => ({
                  ...(sec._id ? { _id: sec._id } : {}),
                  title: String(sec.title || "Section A").trim(),
                  instruction: String(sec.instruction || "").trim(),
                  questions: Array.isArray(sec.questions)
                      ? sec.questions
                            .filter(q => q && String(q.text || "").trim())
                            .map(q => {
                                const num = Number(q.number) || qRunning;
                                qRunning = num + 1;
                                return {
                                    ...(q._id ? { _id: q._id } : {}),
                                    number: num,
                                    text: String(q.text || "").trim(),
                                    marks: String(q.marks || "").trim()
                                };
                            })
                      : []
              }))
        : [];

    return {
        ...(b._id ? { _id: b._id } : {}),
        title: String(b.title || "").trim(),
        year: String(b.year || "").trim(),
        university: String(b.university || "Tribhuvan University").trim(),
        faculty: String(b.faculty || "").trim(),
        examTitle: String(b.examTitle || "").trim(),
        levelInfo: String(b.levelInfo || "").trim(),
        programInfo: String(b.programInfo || "").trim(),
        subjectTitle: String(b.subjectTitle || "").trim(),
        fullMarks: String(b.fullMarks || "").trim(),
        passMarks: String(b.passMarks || "").trim(),
        time: String(b.time || "3 Hours").trim(),
        instructions: String(
            b.instructions !== undefined
                ? b.instructions
                : "Candidates are required to give their answers in their own words as far as practicable.\nThe figures in the margin indicate full marks."
        ).trim(),
        sections,
        order: Number(b.order) || 0,
        ...(b.createdAt ? { createdAt: b.createdAt } : {}),
        ...(b.updatedAt ? { updatedAt: b.updatedAt } : {})
    };
}

function normalizeQuestionBanks(list) {
    if (!Array.isArray(list)) return [];
    return list
        .map(normalizeQuestionBank)
        .filter(b => b.title)
        .sort((a, b) => {
            if ((a.order || 0) !== (b.order || 0)) return (a.order || 0) - (b.order || 0);
            return String(b.year || "").localeCompare(String(a.year || ""), undefined, { numeric: true });
        });
}

function normalizeSubject(doc) {
    const obj = doc && doc.toObject ? doc.toObject() : { ...doc };
    obj.slug = obj.slug || slugify(obj.name);
    if (!Array.isArray(obj.chapters)) {
        obj.chapters = [];
    } else {
        obj.chapters = obj.chapters
            .map(ch => ({
                ...ch,
                slug: ch.slug || slugify(ch.title)
            }))
            .sort((a, b) => (a.order || a.number || 0) - (b.order || b.number || 0));
    }
    obj.syllabus = normalizeSyllabus(obj.syllabus);
    obj.questionBanks = normalizeQuestionBanks(obj.questionBanks);
    return obj;
}

function getFallbackSubjects() {
    try {
        const seedPath = path.join(__dirname, "../seeds/subjects.json");
        if (fs.existsSync(seedPath)) {
            return JSON.parse(fs.readFileSync(seedPath, "utf8")).map(normalizeSubject);
        }
    } catch (_) {}
    return [];
}

// ==========================================================
// MULTER FOR CHAPTER PDF UPLOAD
// ==========================================================
const uploadDir = path.join(__dirname, "../uploads/chapters");
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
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

const chapterStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        cb(null, `chapter-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.pdf`);
    }
});

const uploadChapterPdf = multer({
    storage: chapterStorage,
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

async function resolveCourse(courseParam) {
    if (!courseParam) return null;
    const raw = String(courseParam).trim();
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

// ==========================================================
// GET ALL SUBJECTS (supports ?courseId=, ?course=, ?level=, ?search=)
// GET /api/subjects
// ==========================================================
router.get("/", async (req, res) => {
    try {
        const filter = { status: "active" };

        const courseParam = req.query.courseId || req.query.course;
        if (courseParam) {
            const course = await resolveCourse(courseParam);
            if (course) {
                filter.courseId = course._id;
            } else if (mongoose.Types.ObjectId.isValid(courseParam)) {
                filter.courseId = courseParam;
            }
        }

        if (req.query.level || req.query.semester) {
            const lvl = Number(req.query.level || req.query.semester);
            if (Number.isInteger(lvl) && lvl >= 1) {
                filter.level = lvl;
            }
        }

        if (req.query.search && req.query.search.trim()) {
            const rx = new RegExp(escapeRegex(req.query.search.trim()), "i");
            filter.$or = [{ name: rx }, { code: rx }, { slug: rx }];
        }

        let subjects = await Subject.find(filter)
            .populate("courseId", "name slug structureType icon")
            .sort({ level: 1, name: 1 });

        if ((!subjects || subjects.length === 0) && !req.query.courseId && !req.query.course && !req.query.search) {
            subjects = getFallbackSubjects();
        } else {
            subjects = subjects.map(normalizeSubject);
        }

        return res.json({
            success: true,
            count: subjects.length,
            subjects
        });
    } catch (error) {
        console.warn("GET ALL SUBJECTS FALLBACK:", error.message);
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
// GET SUBJECT BY SLUG (supports ?course=<idOrSlug>&level=<n>)
// GET /api/subjects/slug/:slug
// ==========================================================
router.get("/slug/:slug", async (req, res) => {
    try {
        const rawSlug = String(req.params.slug || "").trim().toLowerCase();
        const normalizedSlug = slugify(rawSlug);
        const filter = { status: "active" };

        const courseParam = req.query.course || req.query.courseId;
        if (courseParam) {
            const course = await resolveCourse(courseParam);
            if (course) filter.courseId = course._id;
        }

        if (req.query.level || req.query.semester) {
            const lvl = Number(req.query.level || req.query.semester);
            if (Number.isInteger(lvl) && lvl >= 1) filter.level = lvl;
        }

        let subject = await Subject.findOne({
            ...filter,
            $or: [
                { slug: rawSlug },
                { slug: normalizedSlug },
                { code: new RegExp("^" + escapeRegex(rawSlug) + "$", "i") }
            ]
        }).populate("courseId", "name slug subtitle structureType icon");

        // Fallback: match by slugified name in case older DB record lacks slug field
        if (!subject) {
            const candidates = await Subject.find(filter)
                .populate("courseId", "name slug subtitle structureType icon");
            subject = candidates.find(s =>
                slugify(s.name) === normalizedSlug ||
                (s.code && slugify(s.code) === normalizedSlug)
            );
        }

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: "Subject not found"
            });
        }

        return res.json({
            success: true,
            subject: normalizeSubject(subject)
        });
    } catch (error) {
        console.error("GET SUBJECT BY SLUG ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch subject",
            error: error.message
        });
    }
});

// ==========================================================
// GET SUBJECTS BY COURSE + SEMESTER/YEAR
// ==========================================================
const getSubjectsByCourseAndPeriod = async (req, res) => {
    try {
        const { courseId, semester, level } = req.params;
        const periodParam = semester || level;

        const course = await resolveCourse(courseId);
        if (!course) {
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

        const subjects = await Subject.find({
            courseId: course._id,
            level: selectedLevel,
            status: "active"
        }).sort({ name: 1 });

        return res.json({
            success: true,
            course: {
                _id: course._id,
                name: course.name,
                slug: course.slug || slugify(course.name),
                structureType: course.structureType
            },
            semester: selectedLevel,
            level: selectedLevel,
            count: subjects.length,
            subjects: subjects.map(normalizeSubject)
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

// ==========================================================
// GET SINGLE SUBJECT BY ID OR SLUG
// GET /api/subjects/:idOrSlug
// ==========================================================
router.get("/:idOrSlug", async (req, res) => {
    try {
        const param = String(req.params.idOrSlug || "").trim();
        let subject = null;

        if (mongoose.Types.ObjectId.isValid(param)) {
            subject = await Subject.findById(param)
                .populate("courseId", "name slug subtitle structureType icon");
        }

        if (!subject) {
            const normalized = slugify(param);
            subject = await Subject.findOne({
                status: "active",
                $or: [{ slug: param.toLowerCase() }, { slug: normalized }]
            }).populate("courseId", "name slug subtitle structureType icon");

            if (!subject) {
                const all = await Subject.find({ status: "active" })
                    .populate("courseId", "name slug subtitle structureType icon");
                subject = all.find(s => slugify(s.name) === normalized);
            }
        }

        if (!subject) {
            return res.status(404).json({
                success: false,
                message: "Subject not found"
            });
        }

        return res.json({
            success: true,
            subject: normalizeSubject(subject)
        });
    } catch (error) {
        console.error("GET SINGLE SUBJECT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch subject",
            error: error.message
        });
    }
});

// ==========================================================
// CHAPTERS CRUD
// ==========================================================

// GET /api/subjects/:id/chapters
router.get("/:id/chapters", async (req, res) => {
    try {
        const param = String(req.params.id || "").trim();
        let subject = mongoose.Types.ObjectId.isValid(param)
            ? await Subject.findById(param)
            : await Subject.findOne({ slug: slugify(param), status: "active" });

        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const normalized = normalizeSubject(subject);
        return res.json({
            success: true,
            subjectId: normalized._id,
            subjectName: normalized.name,
            count: normalized.chapters.length,
            chapters: normalized.chapters
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
});

// POST /api/subjects/:id/chapters (ADMIN ONLY)
router.post("/:id/chapters", requireAdmin, uploadChapterPdf.single("pdf"), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }

        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        if (req.file && !verifyPdfMagicBytes(req.file.path)) {
            fs.unlink(req.file.path, () => {});
            return res.status(400).json({ success: false, message: "Invalid PDF file." });
        }

        const { number, title, summary, content, pdfUrl, order } = req.body;
        if (!title || !String(title).trim()) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(400).json({ success: false, message: "Chapter title is required." });
        }

        const chapterNumber = Number(number) || (subject.chapters.length + 1);
        let finalPdfUrl = pdfUrl ? String(pdfUrl).trim() : "";
        if (req.file) {
            finalPdfUrl = `/uploads/chapters/${req.file.filename}`;
        }

        const cleanTitle = String(title).trim();
        subject.chapters.push({
            number: chapterNumber,
            title: cleanTitle,
            slug: slugify(cleanTitle),
            summary: summary ? String(summary).trim() : "",
            content: content ? String(content) : "",
            pdfUrl: finalPdfUrl,
            order: Number(order) || chapterNumber
        });

        await subject.save();
        const created = subject.chapters[subject.chapters.length - 1];

        await logSecurityEvent({
            action: "CREATE_CHAPTER",
            actor: "admin",
            ip: req.ip,
            details: { subjectId: subject._id, chapterTitle: cleanTitle }
        });

        return res.status(201).json({
            success: true,
            message: "Chapter added successfully.",
            chapter: created,
            chapters: normalizeSubject(subject).chapters
        });
    } catch (error) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error("ADD CHAPTER ERROR:", error);
        return res.status(500).json({ success: false, message: "Failed to add chapter", error: error.message });
    }
});

// PUT /api/subjects/:id/chapters/:chapterId (ADMIN ONLY)
router.put("/:id/chapters/:chapterId", requireAdmin, uploadChapterPdf.single("pdf"), async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }

        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const chapter = subject.chapters.id(req.params.chapterId);
        if (!chapter) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(404).json({ success: false, message: "Chapter not found" });
        }

        if (req.file && !verifyPdfMagicBytes(req.file.path)) {
            fs.unlink(req.file.path, () => {});
            return res.status(400).json({ success: false, message: "Invalid PDF file." });
        }

        const { number, title, summary, content, pdfUrl, order } = req.body;
        if (number !== undefined) chapter.number = Number(number) || chapter.number;
        if (title !== undefined && String(title).trim()) {
            chapter.title = String(title).trim();
            chapter.slug = slugify(chapter.title);
        }
        if (summary !== undefined) chapter.summary = String(summary).trim();
        if (content !== undefined) chapter.content = String(content);
        if (order !== undefined) chapter.order = Number(order) || chapter.number;
        if (req.file) {
            chapter.pdfUrl = `/uploads/chapters/${req.file.filename}`;
        } else if (pdfUrl !== undefined) {
            chapter.pdfUrl = String(pdfUrl).trim();
        }

        await subject.save();

        return res.json({
            success: true,
            message: "Chapter updated successfully.",
            chapter,
            chapters: normalizeSubject(subject).chapters
        });
    } catch (error) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error("UPDATE CHAPTER ERROR:", error);
        return res.status(500).json({ success: false, message: "Failed to update chapter", error: error.message });
    }
});

// DELETE /api/subjects/:id/chapters/:chapterId (ADMIN ONLY)
router.delete("/:id/chapters/:chapterId", requireAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }

        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const chapter = subject.chapters.id(req.params.chapterId);
        if (!chapter) {
            return res.status(404).json({ success: false, message: "Chapter not found" });
        }

        // Remove local uploaded PDF if exists
        if (chapter.pdfUrl && chapter.pdfUrl.startsWith("/uploads/chapters/")) {
            const fullPath = path.join(__dirname, "..", chapter.pdfUrl.replace(/^\/+/, ""));
            if (fs.existsSync(fullPath)) fs.unlink(fullPath, () => {});
        }

        chapter.deleteOne();
        await subject.save();

        return res.json({
            success: true,
            message: "Chapter deleted successfully.",
            chapters: normalizeSubject(subject).chapters
        });
    } catch (error) {
        console.error("DELETE CHAPTER ERROR:", error);
        return res.status(500).json({ success: false, message: "Failed to delete chapter", error: error.message });
    }
});

// ==========================================================
// GET SUBJECT SYLLABUS
// GET /api/subjects/:id/syllabus
// ==========================================================
router.get("/:id/syllabus", async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }
        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }
        return res.json({
            success: true,
            syllabus: normalizeSyllabus(subject.syllabus)
        });
    } catch (error) {
        console.error("GET SYLLABUS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch syllabus",
            error: error.message
        });
    }
});

// ==========================================================
// UPDATE SUBJECT SYLLABUS (ADMIN ONLY)
// PUT /api/subjects/:id/syllabus
// ==========================================================
router.put("/:id/syllabus", requireAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }
        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        subject.syllabus = normalizeSyllabus(req.body);
        const saved = await subject.save();

        await logSecurityEvent({
            action: "UPDATE_SUBJECT_SYLLABUS",
            actor: "admin",
            ip: req.ip,
            details: {
                subjectId: subject._id,
                subjectName: subject.name,
                unitCount: saved.syllabus?.units?.length || 0
            }
        });

        const normalized = normalizeSubject(saved);
        return res.json({
            success: true,
            message: "Syllabus saved successfully",
            syllabus: normalized.syllabus,
            subject: normalized
        });
    } catch (error) {
        console.error("UPDATE SYLLABUS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to save syllabus",
            error: error.message
        });
    }
});

// ==========================================================
// QUESTION BANKS PER SUBJECT
// GET /api/subjects/:id/question-banks
// ==========================================================
router.get("/:id/question-banks", async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }
        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }
        return res.json({
            success: true,
            questionBanks: normalizeQuestionBanks(subject.questionBanks)
        });
    } catch (error) {
        console.error("GET QUESTION BANKS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch question banks",
            error: error.message
        });
    }
});

// POST /api/subjects/:id/question-banks (ADMIN ONLY)
router.post("/:id/question-banks", requireAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }
        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const clean = normalizeQuestionBank(req.body);
        if (!clean.title) {
            return res.status(400).json({ success: false, message: "Question bank title is required" });
        }

        subject.questionBanks.push(clean);
        const saved = await subject.save();

        await logSecurityEvent({
            action: "ADD_QUESTION_BANK",
            actor: "admin",
            ip: req.ip,
            details: { subjectId: subject._id, subjectName: subject.name, title: clean.title }
        });

        const normalized = normalizeSubject(saved);
        return res.status(201).json({
            success: true,
            message: "Question bank added successfully",
            questionBanks: normalized.questionBanks,
            subject: normalized
        });
    } catch (error) {
        console.error("ADD QUESTION BANK ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add question bank",
            error: error.message
        });
    }
});

// PUT /api/subjects/:id/question-banks/:bankId (ADMIN ONLY)
router.put("/:id/question-banks/:bankId", requireAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }
        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const bank = subject.questionBanks.id(req.params.bankId);
        if (!bank) {
            return res.status(404).json({ success: false, message: "Question bank not found" });
        }

        const clean = normalizeQuestionBank(req.body);
        if (!clean.title) {
            return res.status(400).json({ success: false, message: "Question bank title is required" });
        }

        bank.title = clean.title;
        bank.year = clean.year;
        bank.university = clean.university;
        bank.faculty = clean.faculty;
        bank.examTitle = clean.examTitle;
        bank.levelInfo = clean.levelInfo;
        bank.programInfo = clean.programInfo;
        bank.subjectTitle = clean.subjectTitle;
        bank.fullMarks = clean.fullMarks;
        bank.passMarks = clean.passMarks;
        bank.time = clean.time;
        bank.instructions = clean.instructions;
        bank.sections = clean.sections;
        bank.order = clean.order;

        const saved = await subject.save();

        await logSecurityEvent({
            action: "UPDATE_QUESTION_BANK",
            actor: "admin",
            ip: req.ip,
            details: { subjectId: subject._id, bankId: req.params.bankId, title: clean.title }
        });

        const normalized = normalizeSubject(saved);
        return res.json({
            success: true,
            message: "Question bank updated successfully",
            questionBanks: normalized.questionBanks,
            subject: normalized
        });
    } catch (error) {
        console.error("UPDATE QUESTION BANK ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update question bank",
            error: error.message
        });
    }
});

// DELETE /api/subjects/:id/question-banks/:bankId (ADMIN ONLY)
router.delete("/:id/question-banks/:bankId", requireAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }
        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const bank = subject.questionBanks.id(req.params.bankId);
        if (!bank) {
            return res.status(404).json({ success: false, message: "Question bank not found" });
        }

        const deletedTitle = bank.title;
        bank.deleteOne();
        const saved = await subject.save();

        await logSecurityEvent({
            action: "DELETE_QUESTION_BANK",
            actor: "admin",
            ip: req.ip,
            details: { subjectId: subject._id, bankId: req.params.bankId, title: deletedTitle }
        });

        const normalized = normalizeSubject(saved);
        return res.json({
            success: true,
            message: "Question bank deleted successfully",
            questionBanks: normalized.questionBanks,
            subject: normalized
        });
    } catch (error) {
        console.error("DELETE QUESTION BANK ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete question bank",
            error: error.message
        });
    }
});

// ==========================================================
// ADD SUBJECT (ADMIN ONLY)
// POST /api/subjects
// ==========================================================
router.post("/", requireAdmin, async (req, res) => {
    try {
        const {
            courseId,
            name,
            slug,
            code,
            description,
            semester,
            level
        } = req.body;

        if (!courseId || !name) {
            return res.status(400).json({
                success: false,
                message: "Course and subject name are required"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid course ID"
            });
        }

        const selectedLevel = Number(level || semester);
        if (!Number.isInteger(selectedLevel) || selectedLevel < 1) {
            return res.status(400).json({
                success: false,
                message: "Valid year/semester is required"
            });
        }

        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({
                success: false,
                message: "Course not found"
            });
        }

        const structureType = String(course.structureType || "").trim().toLowerCase();
        const maxLevel = (structureType === "yearly" || structureType === "year") ? 4 : 8;

        if (selectedLevel > maxLevel) {
            return res.status(400).json({
                success: false,
                message: (structureType === "yearly" || structureType === "year")
                    ? "Year must be between 1 and 4"
                    : "Semester must be between 1 and 8"
            });
        }

        const cleanName = String(name).trim();
        if (!cleanName) {
            return res.status(400).json({
                success: false,
                message: "Subject name is required"
            });
        }

        const existingSubject = await Subject.findOne({
            courseId: course._id,
            level: selectedLevel,
            status: "active",
            name: { $regex: `^${escapeRegex(cleanName)}$`, $options: "i" }
        });

        if (existingSubject) {
            return res.status(400).json({
                success: false,
                message: "This subject already exists in this year/semester"
            });
        }

        const subject = new Subject({
            courseId: course._id,
            name: cleanName,
            slug: slug ? slugify(slug) : slugify(cleanName),
            code: code ? String(code).trim() : "",
            description: description ? String(description).trim() : "",
            level: selectedLevel,
            chapters: [],
            status: "active"
        });

        const savedSubject = await subject.save();

        await logSecurityEvent({
            action: "CREATE_SUBJECT",
            actor: "admin",
            ip: req.ip,
            details: { subjectId: savedSubject._id, name: savedSubject.name }
        });

        return res.status(201).json({
            success: true,
            message: "Subject added successfully",
            subject: normalizeSubject(savedSubject)
        });
    } catch (error) {
        console.error("ADD SUBJECT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add subject",
            error: error.message
        });
    }
});

// ==========================================================
// UPDATE SUBJECT (ADMIN ONLY)
// PUT /api/subjects/:id
// ==========================================================
router.put("/:id", requireAdmin, async (req, res) => {
    try {
        const { courseId, semester, level, name, slug, code, description } = req.body;

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }

        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        const finalCourseId = courseId || subject.courseId;
        if (!mongoose.Types.ObjectId.isValid(finalCourseId)) {
            return res.status(400).json({ success: false, message: "Invalid course ID" });
        }

        const course = await Course.findById(finalCourseId);
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }

        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: "Subject name is required" });
        }

        const cleanName = String(name).trim();
        const selectedLevel = Number(level || semester || subject.level);
        if (!Number.isInteger(selectedLevel) || selectedLevel < 1) {
            return res.status(400).json({ success: false, message: "Valid year/semester is required" });
        }

        const structureType = String(course.structureType || "").trim().toLowerCase();
        const maxLevel = (structureType === "yearly" || structureType === "year") ? 4 : 8;
        if (selectedLevel > maxLevel) {
            return res.status(400).json({
                success: false,
                message: (structureType === "yearly" || structureType === "year")
                    ? "Year must be between 1 and 4"
                    : "Semester must be between 1 and 8"
            });
        }

        const duplicate = await Subject.findOne({
            _id: { $ne: subject._id },
            courseId: finalCourseId,
            level: selectedLevel,
            status: "active",
            name: { $regex: `^${escapeRegex(cleanName)}$`, $options: "i" }
        });

        if (duplicate) {
            return res.status(400).json({
                success: false,
                message: "Another subject with this name already exists in this year/semester"
            });
        }

        subject.courseId = finalCourseId;
        subject.name = cleanName;
        subject.slug = slug ? slugify(slug) : slugify(cleanName);
        subject.code = code !== undefined ? String(code).trim() : subject.code;
        subject.description = description !== undefined ? String(description).trim() : subject.description;
        subject.level = selectedLevel;

        const updatedSubject = await subject.save();

        return res.json({
            success: true,
            message: "Subject updated successfully",
            subject: normalizeSubject(updatedSubject)
        });
    } catch (error) {
        console.error("UPDATE SUBJECT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update subject",
            error: error.message
        });
    }
});

// ==========================================================
// DELETE SUBJECT (ADMIN ONLY)
// DELETE /api/subjects/:id
// ==========================================================
router.delete("/:id", requireAdmin, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ success: false, message: "Invalid subject ID" });
        }

        const subject = await Subject.findById(req.params.id);
        if (!subject) {
            return res.status(404).json({ success: false, message: "Subject not found" });
        }

        await Subject.findByIdAndDelete(req.params.id);

        await logSecurityEvent({
            action: "DELETE_SUBJECT",
            actor: "admin",
            ip: req.ip,
            details: { subjectId: req.params.id, name: subject.name }
        });

        return res.json({
            success: true,
            message: "Subject deleted successfully"
        });
    } catch (error) {
        console.error("DELETE SUBJECT ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete subject",
            error: error.message
        });
    }
});

module.exports = router;
