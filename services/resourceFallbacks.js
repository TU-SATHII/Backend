// ============================================================
// TU SATHI - RESOURCE FALLBACKS SERVICE
// ============================================================
// When MongoDB is offline or has no seeded resources,
// this service provides official TU PDF links scraped from:
//   https://iost.tu.edu.np/downloads?category=8  (Curriculum)
//   https://iost.tu.edu.np/downloads?category=6  (Model Questions)
// ============================================================

const path = require("path");
const fs   = require("fs");


// ============================================================
// DOWNLOADS CACHE
// Read the scraper cache file for live-scraped PDFs
// ============================================================

function getScrapedDownloads() {
    try {
        const cachePath = path.join(__dirname, "../data-cache/downloads-cache.json");
        if (fs.existsSync(cachePath)) {
            const raw = fs.readFileSync(cachePath, "utf8");
            return JSON.parse(raw);
        }
    } catch (err) {
        console.error("FALLBACK: could not read downloads cache:", err.message);
    }
    return [];
}


// ============================================================
// STATIC KNOWN PDF MAP
// courseId → { syllabus, notes, papers }
//   ALL_SUBJECTS key applies when no specific subjectId match
// ============================================================

// Syllabus PDFs (category 8 – curriculum)
const BSCCSIT_SYLLABUS = [
    {
        title: "BSc CSIT Syllabus 2074 (Latest)",
        filePath: "https://portal.tu.edu.np/downloads/B_Sc_CSITSyllabus-2074_2026_04_2026_11_05_15_05_55.pdf",
        type: "syllabus",
        source: "TU Official"
    },
    {
        title: "BSc CSIT Course of Study 2074 (I & II Year)",
        filePath: "https://portal.tu.edu.np/downloads/bsccsit-first-two-years4541_2023_05_10_06_52_53.pdf",
        type: "syllabus",
        source: "TU Official"
    },
    {
        title: "BSc CSIT III & IV Year Revised Curriculum",
        filePath: "https://portal.tu.edu.np/downloads/syllabus34136_2023_05_10_06_50_22.pdf",
        type: "syllabus",
        source: "TU Official"
    }
];

const BSCCSIT_MODEL_QS = [
    {
        title: "BSc CSIT Entrance Model Question 2082",
        filePath: "https://portal.tu.edu.np/downloads/2025_10_26_14_22_24.pdf",
        type: "papers",
        source: "TU Official"
    }
];

const BIT_SYLLABUS = [
    {
        title: "BIT First to Sixth Semester Curriculum",
        filePath: "https://portal.tu.edu.np/downloads/BIT_First-to-Sixth-Semester-Sy_2023_05_14_06_47_29.pdf",
        type: "syllabus",
        source: "TU Official"
    },
    {
        title: "BIT 1st to 4th Semester Syllabus",
        filePath: "https://portal.tu.edu.np/downloads/bit-corrected-1654_2023_05_10_06_42_42.pdf",
        type: "syllabus",
        source: "TU Official"
    }
];

const BSC_SYLLABUS = [
    {
        title: "B.Sc. I & II Year Syllabus",
        filePath: "https://portal.tu.edu.np/downloads/bsc-i-ii-year-syallabus365_2023_05_10_06_48_38.pdf",
        type: "syllabus",
        source: "TU Official"
    },
    {
        title: "B.Sc. III & IV Year Syllabus",
        filePath: "https://portal.tu.edu.np/downloads/syllabus34136_2023_05_10_06_50_22.pdf",
        type: "syllabus",
        source: "TU Official"
    }
];

const BTECH_SYLLABUS = [
    {
        title: "B.Tech (Food Technology) Curriculum – Semester System",
        filePath: "https://portal.tu.edu.np/downloads/B.TechFoodTechnologySemes_2026_04_02_15_39_03.pdf",
        type: "syllabus",
        source: "TU Official"
    }
];

const BTECH_MODEL_QS = [
    {
        title: "B.Tech (Food Technology) Entrance Model Question 2082",
        filePath: "https://portal.tu.edu.np/downloads/2025_10_26_14_19_01.pdf",
        type: "papers",
        source: "TU Official"
    },
    {
        title: "B.Tech (Food Technology) Entrance Model Question 2080",
        filePath: "https://portal.tu.edu.np/downloads/B.Tech.Food2080modelque_2024_10_24_13_16_27.pdf",
        type: "papers",
        source: "TU Official"
    }
];


// ============================================================
// COURSE-LEVEL FALLBACK MAP
// key: courseId
// ============================================================

const COURSE_FALLBACKS = {

    // BSc CSIT
    "6a9c5de22ed8ff337fc68994": {
        syllabus: BSCCSIT_SYLLABUS,
        notes:    [],
        papers:   BSCCSIT_MODEL_QS
    },

    // BIT
    "6a9c5de22ed8ff337fc68995": {
        syllabus: BIT_SYLLABUS,
        notes:    [],
        papers:   []
    },

    // BSC (general)
    "6a9c5de22ed8ff337fc68996": {
        syllabus: BSC_SYLLABUS,
        notes:    [],
        papers:   []
    },

    // B.Tech Food Technology (mapped via BHM-id; adjust if you have a separate one)
    "6a9c5de22ed8ff337fc68999": {
        syllabus: BTECH_SYLLABUS,
        notes:    [],
        papers:   BTECH_MODEL_QS
    }

};


// ============================================================
// SUBJECT-SPECIFIC OVERRIDES
// key: `${courseId}__${subjectId}`
// Merged ON TOP of the course-level fallback
// ============================================================

const SUBJECT_OVERRIDES = {

    // ---- BSc CSIT Sem 1 ----

    // C Programming (CSC110)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d82": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Digital Logic (CSC111)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d80": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Intro to IT (CSC109)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d81": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Mathematics I (MTH112)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d83": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Physics (PHY113)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d69": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // ---- BSc CSIT Sem 2 ----

    // Discrete Structures (CSC160)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d84": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Object Oriented Programming (CSC161)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d85": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Microprocessor (CSC162)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d86": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Mathematics II (MTH163)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d87": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Statistics I (STA164)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d88": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // ---- BSc CSIT Sem 3 ----

    // Data Structures and Algorithms (CSC206)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d64": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Numerical Method (CSC207)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d89": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Computer Architecture (CSC208)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d8a": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Computer Graphics (CSC209)
    "6a9c5de22ed8ff337fc68994__6a9c5f51224ba2469b22c28a": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Statistics II (STA210)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d8b": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // ---- BSc CSIT Sem 4 ----

    // Operating Systems (CSC258)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d5e": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Computer Networks (CSC257)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d5f": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // Theory of Computation (CSC256)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d8c": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // DBMS (CSC259)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d8d": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    },

    // AI (CSC260)
    "6a9c5de22ed8ff337fc68994__6a9c5f3af94eae69862f4d8e": {
        notes:   [],
        papers:  BSCCSIT_MODEL_QS,
        syllabus: BSCCSIT_SYLLABUS
    }

};


// ============================================================
// GET FALLBACK RESOURCES
// Returns an array of resource-like objects for the given
// courseId / subjectId / type (notes | syllabus | papers)
// ============================================================

function getFallbackResources(courseId, subjectId, type) {

    const allowedTypes = ["notes", "syllabus", "papers"];

    if (!allowedTypes.includes(type)) {
        return [];
    }

    // 1. Subject-specific override
    const subjectKey = `${courseId}__${subjectId}`;
    if (SUBJECT_OVERRIDES[subjectKey]) {
        const result = SUBJECT_OVERRIDES[subjectKey][type] || [];
        if (result.length > 0) {
            return result.map(normalise);
        }
    }

    // 2. Course-level fallback
    if (COURSE_FALLBACKS[courseId]) {
        const result = COURSE_FALLBACKS[courseId][type] || [];
        if (result.length > 0) {
            return result.map(normalise);
        }
    }

    // 3. For syllabus: scan downloads-cache for PDFs whose filename hints
    //    at this course (by keyword)
    if (type === "syllabus") {
        const downloads = getScrapedDownloads();
        const keywords  = getKeywordsForCourse(courseId);

        const matched = downloads.filter(d => {
            const t = (d.title || "").toLowerCase();
            return keywords.some(kw => t.includes(kw));
        });

        if (matched.length > 0) {
            return matched.map(d => normalise({
                title:    d.title,
                filePath: d.fileUrl,
                type:     "syllabus",
                source:   "TU Official (scraped)"
            }));
        }
    }

    return [];
}


// ============================================================
// HELPERS
// ============================================================

function normalise(item) {
    return {
        _id:       `fallback_${Math.random().toString(36).slice(2, 9)}`,
        title:     item.title    || "TU Official Document",
        filePath:  item.filePath || "",
        type:      item.type     || "syllabus",
        status:    "active",
        source:    item.source   || "TU Official",
        fallback:  true,
        createdAt: null
    };
}

function getKeywordsForCourse(courseId) {
    const map = {
        "6a9c5de22ed8ff337fc68994": ["csit", "bsc csit", "b.sc. csit"],
        "6a9c5de22ed8ff337fc68995": ["bit", "bachelor in information technology"],
        "6a9c5de22ed8ff337fc68996": ["b.sc.", "bsc", "bachelor of science"],
        "6a9c5de22ed8ff337fc68999": ["food technology", "b.tech", "btech"]
    };
    return map[courseId] || [];
}


// ============================================================
// EXPORT
// ============================================================

module.exports = { getFallbackResources };
