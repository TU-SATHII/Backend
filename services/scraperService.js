/**
 * TU Official Web Scraper & Sync Service
 * 
 * Scrapes real-time educational data from Tribhuvan University (TU)
 * Institute of Science and Technology (IOST) official portal:
 * - Bachelor Curriculum / Syllabus (Category 8): https://iost.tu.edu.np/downloads?category=8
 * - Model Questions (Category 6): https://iost.tu.edu.np/downloads?category=6
 * - Master Curriculum (Category 11): https://iost.tu.edu.np/downloads?category=11
 * - Latest Notices, Results & Schedules: https://iost.tu.edu.np/notices
 * - Custom URL scraping support for any official TU page
 */

const fs = require("fs");
const path = require("path");

const Notice = require("../models/Notice");
const Course = require("../models/Course");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");

const CACHE_DIR = path.join(__dirname, "../data-cache");
if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
}

const NOTICES_CACHE_FILE = path.join(CACHE_DIR, "notices-cache.json");
const DOWNLOADS_CACHE_FILE = path.join(CACHE_DIR, "downloads-cache.json");
const SCRAPER_LOG_FILE = path.join(CACHE_DIR, "scraper-log.json");

// Helper: Decode basic HTML entities
function decodeHtmlEntities(str) {
    if (!str) return "";
    return str
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&nbsp;/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

// Helper: Safe HTTP Fetch with Browser-like Headers
async function fetchHtml(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9,ne;q=0.8"
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch ${url} (HTTP ${response.status})`);
        }

        return await response.text();
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * 1. Scrape Downloads (Curriculum, Model Questions, Forms, etc.)
 * @param {number|string} category - e.g. 8 for Bachelors Curriculum, 6 for Model Questions
 */
async function scrapeDownloads(category = 8) {
    const targetUrl = `https://iost.tu.edu.np/downloads?category=${category}`;
    console.log(`[SCRAPER] Fetching downloads from: ${targetUrl}`);

    const html = await fetchHtml(targetUrl);
    const downloads = [];

    // Parse Table rows
    const trMatches = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];

    for (let i = 0; i < trMatches.length; i++) {
        const rowHtml = trMatches[i][1];

        // Extract cells
        const tdMatches = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)];
        if (tdMatches.length < 2) continue;

        const thMatch = rowHtml.match(/<th[^>]*>([\s\S]*?)<\/th>/i);
        const snText = thMatch ? thMatch[1].replace(/<[^>]+>/g, "").trim() : String(downloads.length + 1);

        const titleRaw = tdMatches[0] ? tdMatches[0][1].replace(/<[^>]+>/g, "").trim() : "";
        const typeRaw = tdMatches[1] ? tdMatches[1][1].replace(/<[^>]+>/g, "").trim() : "";

        // Extract PDF link
        const pdfMatch = rowHtml.match(/href=["']([^"']+\.pdf[^"']*)["']/i);
        const fileUrl = pdfMatch ? pdfMatch[1].trim() : "";

        const cleanTitle = decodeHtmlEntities(titleRaw);
        const cleanType = decodeHtmlEntities(typeRaw);

        if (cleanTitle && fileUrl) {
            const fileName = fileUrl.split("/").pop().split("?")[0];
            downloads.push({
                sn: parseInt(snText, 10) || downloads.length + 1,
                title: cleanTitle,
                category: cleanType || (category === 8 ? "Curriculum of bachelors" : category === 6 ? "Model Questions" : "Downloads"),
                fileUrl,
                fileName,
                sourceUrl: targetUrl,
                categoryId: Number(category),
                scrapedAt: new Date().toISOString()
            });
        }
    }

    console.log(`[SCRAPER] Found ${downloads.length} downloads from category ${category}`);
    return downloads;
}

/**
 * 2. Scrape Real-Time Notices from TU IOST
 * @param {number} limit - Maximum notices to process
 */
async function scrapeNotices(limit = 15) {
    const targetUrl = "https://iost.tu.edu.np/notices";
    console.log(`[SCRAPER] Fetching notices from: ${targetUrl}`);

    const html = await fetchHtml(targetUrl);
    const notices = [];
    const seenLinks = new Set();

    // Pattern to match notice links and titles
    const noticeLinkMatches = [...html.matchAll(/<a[^>]+href=["'](https:\/\/iost\.tu\.edu\.np\/notices\/\d+|\/notices\/\d+)["'][^>]*>([\s\S]*?)<\/a>/gi)];

    for (const m of noticeLinkMatches) {
        let link = m[1].trim();
        if (link.startsWith("/")) {
            link = "https://iost.tu.edu.np" + link;
        }

        if (seenLinks.has(link)) continue;
        seenLinks.add(link);

        const rawTitle = m[2].replace(/<[^>]+>/g, "").trim();
        const cleanTitle = decodeHtmlEntities(rawTitle);

        if (!cleanTitle || cleanTitle.length < 5 || cleanTitle.toLowerCase().includes("image")) {
            continue;
        }

        notices.push({
            title: cleanTitle,
            link,
            description: "Official announcement published by Tribhuvan University (IoST).",
            pdfUrl: "",
            date: new Date().toISOString().split("T")[0],
            source: "TU IOST Official",
            scrapedAt: new Date().toISOString()
        });

        if (notices.length >= limit) break;
    }

    // Attempt to extract direct PDF attachment links for the first 5 notices
    for (let i = 0; i < Math.min(notices.length, 5); i++) {
        try {
            const detailHtml = await fetchHtml(notices[i].link);
            const pdfMatch = detailHtml.match(/href=["']([^"']+\.pdf[^"']*)["']/i);
            if (pdfMatch) {
                notices[i].pdfUrl = pdfMatch[1].trim();
            }
        } catch (detailErr) {
            console.warn(`[SCRAPER] Could not load detail for notice ${notices[i].link}:`, detailErr.message);
        }
    }

    console.log(`[SCRAPER] Found ${notices.length} notices from TU IOST`);
    return notices;
}

/**
 * 3. Scrape Any Custom TU URL Provided by Admin
 * @param {string} url - Custom URL to scrape
 */
async function scrapeCustomUrl(url) {
    console.log(`[SCRAPER] Custom scrape requested for: ${url}`);
    const html = await fetchHtml(url);

    // Page Title
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]) : "Scraped Page";

    // All PDFs
    const pdfSet = new Set();
    const pdfs = [];
    const allPdfMatches = [...html.matchAll(/<a[^>]+href=["']([^"']+\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)];

    for (const m of allPdfMatches) {
        let pdfUrl = m[1].trim();
        if (pdfUrl.startsWith("/")) {
            const parsed = new URL(url);
            pdfUrl = `${parsed.protocol}//${parsed.host}${pdfUrl}`;
        }
        if (!pdfSet.has(pdfUrl)) {
            pdfSet.add(pdfUrl);
            const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, "").trim()) || pdfUrl.split("/").pop();
            pdfs.push({
                title: text,
                url: pdfUrl,
                fileName: pdfUrl.split("/").pop().split("?")[0]
            });
        }
    }

    // All Images
    const imageSet = new Set();
    const images = [];
    const imgMatches = [...html.matchAll(/<img[^>]+src=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/gi)];

    for (const m of imgMatches) {
        let imgUrl = m[1].trim();
        if (imgUrl.startsWith("/")) {
            const parsed = new URL(url);
            imgUrl = `${parsed.protocol}//${parsed.host}${imgUrl}`;
        }
        if (!imageSet.has(imgUrl)) {
            imageSet.add(imgUrl);
            images.push(imgUrl);
        }
    }

    // Categories / Options
    const categories = [];
    const optMatches = [...html.matchAll(/<option[^>]*value=["']([^"']+)["'][^>]*>([\s\S]*?)<\/option>/gi)];
    for (const m of optMatches) {
        const val = m[1].trim();
        const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, "").trim());
        if (val && text) {
            categories.push({ id: val, name: text });
        }
    }

    // All Table Rows
    const tables = [];
    const tableMatches = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)];
    for (const t of tableMatches) {
        const rows = [];
        const trs = [...t[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
        for (const tr of trs) {
            const cells = [...tr[1].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)]
                .map(c => decodeHtmlEntities(c[1].replace(/<[^>]+>/g, "").trim()));
            const pdf = tr[1].match(/href=["']([^"']+\.pdf[^"']*)["']/i);
            if (cells.length > 0) {
                rows.push({
                    cells,
                    pdfLink: pdf ? pdf[1].trim() : null
                });
            }
        }
        if (rows.length > 0) {
            tables.push(rows);
        }
    }

    return {
        url,
        pageTitle,
        totalPdfs: pdfs.length,
        totalImages: images.length,
        totalCategories: categories.length,
        pdfs,
        images: images.slice(0, 30),
        categories,
        tables,
        scrapedAt: new Date().toISOString()
    };
}

/**
 * Helper: Find matching Course for a given download title
 */
async function matchCourseForTitle(title) {
    const t = title.toUpperCase();
    let courseName = "";

    if (t.includes("CSIT") || t.includes("B.SC. CSIT") || t.includes("BSC-CSIT")) {
        courseName = "BSc CSIT";
    } else if (t.includes("BIT")) {
        courseName = "BIT";
    } else if (t.includes("FOOD")) {
        courseName = "B.Tech Food Technology";
    } else if (t.includes("B.SC.") || t.includes("BSC")) {
        courseName = "BSC";
    } else if (t.includes("BCA")) {
        courseName = "BCA";
    } else if (t.includes("BBA")) {
        courseName = "BBA";
    } else if (t.includes("BBS")) {
        courseName = "BBS";
    }

    if (!courseName) return null;

    try {
        let course = await Course.findOne({
            name: { $regex: new RegExp(`^${courseName}$`, "i") }
        });

        // Auto-create course if not yet present (e.g. B.Tech Food Technology)
        if (!course && courseName === "B.Tech Food Technology") {
            course = await Course.create({
                name: "B.Tech Food Technology",
                subtitle: "Bachelor of Technology in Food Technology",
                description: "Food science, food preservation, processing and quality technology.",
                structureType: "semester",
                icon: "🔬",
                status: "active"
            });
            console.log(`[SCRAPER] Auto-created course: B.Tech Food Technology`);
        }

        return course;
    } catch (err) {
        return null;
    }
}

/**
 * 4. Sync All Official TU Data into Database & Local Cache
 */
async function syncAllWithDatabase() {
    const logEntry = {
        startedAt: new Date().toISOString(),
        success: false,
        noticesSynced: 0,
        downloadsSynced: 0,
        errors: []
    };

    try {
        console.log("[SCRAPER] Starting Full TU Official Sync...");

        // A. Scrape Notices
        let notices = [];
        try {
            notices = await scrapeNotices(15);
            if (notices.length > 0) {
                fs.writeFileSync(NOTICES_CACHE_FILE, JSON.stringify(notices, null, 2), "utf8");

                // Save to MongoDB if available
                for (const item of notices) {
                    try {
                        await Notice.findOneAndUpdate(
                            { title: item.title },
                            {
                                title: item.title,
                                description: item.description,
                                link: item.pdfUrl || item.link,
                                date: item.date
                            },
                            { upsert: true, new: true }
                        );
                        logEntry.noticesSynced++;
                    } catch (dbErr) {
                        // DB might be offline, fallback cache is already saved
                    }
                }
            }
        } catch (noticeErr) {
            console.error("[SCRAPER] Notices sync error:", noticeErr.message);
            logEntry.errors.push(`Notices error: ${noticeErr.message}`);
        }

        // B. Scrape Downloads (Category 8 Curriculum + Category 6 Model Questions)
        let downloads = [];
        try {
            const cat8 = await scrapeDownloads(8); // Bachelor Curriculum
            const cat6 = await scrapeDownloads(6); // Model Questions
            downloads = [...cat8, ...cat6];

            if (downloads.length > 0) {
                fs.writeFileSync(DOWNLOADS_CACHE_FILE, JSON.stringify(downloads, null, 2), "utf8");

                // Sync each download as a verified Resource in MongoDB
                for (const dl of downloads) {
                    try {
                        const course = await matchCourseForTitle(dl.title);
                        if (course) {
                            // Find or create default syllabus subject for course
                            let subject = await Subject.findOne({
                                courseId: course._id,
                                level: 1
                            });

                            if (!subject) {
                                subject = await Subject.create({
                                    courseId: course._id,
                                    name: `${course.name} Curriculum & Syllabus`,
                                    code: "SYLLABUS",
                                    description: `Official TU IOST Curriculum for ${course.name}`,
                                    level: 1,
                                    status: "active"
                                });
                            }

                            const resType = dl.categoryId === 6 ? "papers" : "syllabus";

                            // Upsert Resource
                            await Resource.findOneAndUpdate(
                                { fileName: dl.fileName },
                                {
                                    courseId: course._id,
                                    subjectId: subject._id,
                                    level: 1,
                                    type: resType,
                                    title: dl.title,
                                    fileName: dl.fileName,
                                    filePath: dl.fileUrl,
                                    status: "active"
                                },
                                { upsert: true, new: true }
                            );
                            logEntry.downloadsSynced++;
                        }
                    } catch (resErr) {
                        // Silently handle DB offline
                    }
                }
            }
        } catch (dlErr) {
            console.error("[SCRAPER] Downloads sync error:", dlErr.message);
            logEntry.errors.push(`Downloads error: ${dlErr.message}`);
        }

        logEntry.success = true;
        logEntry.finishedAt = new Date().toISOString();
        console.log(`[SCRAPER] Sync Complete. Notices: ${logEntry.noticesSynced}, Downloads: ${logEntry.downloadsSynced}`);

    } catch (err) {
        logEntry.errors.push(err.message);
        console.error("[SCRAPER] Full sync critical error:", err);
    }

    // Save Scraper Log
    try {
        fs.writeFileSync(SCRAPER_LOG_FILE, JSON.stringify(logEntry, null, 2), "utf8");
    } catch (_) {}

    return logEntry;
}

// Get Cached Fallback Notices
function getCachedNotices() {
    try {
        if (fs.existsSync(NOTICES_CACHE_FILE)) {
            const raw = fs.readFileSync(NOTICES_CACHE_FILE, "utf8");
            return JSON.parse(raw);
        }
    } catch (_) {}
    return [];
}

// Get Cached Fallback Downloads
function getCachedDownloads() {
    try {
        if (fs.existsSync(DOWNLOADS_CACHE_FILE)) {
            const raw = fs.readFileSync(DOWNLOADS_CACHE_FILE, "utf8");
            return JSON.parse(raw);
        }
    } catch (_) {}
    return [];
}

module.exports = {
    scrapeDownloads,
    scrapeNotices,
    scrapeCustomUrl,
    syncAllWithDatabase,
    getCachedNotices,
    getCachedDownloads
};
