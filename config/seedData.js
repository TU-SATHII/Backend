const fs = require("fs");
const path = require("path");
const Course = require("../models/Course");
const Subject = require("../models/Subject");

/**
 * Automatically seeds initial courses and subjects if the database is fresh/empty.
 * Also cleans up legacy test courses (bnn, bph) and ensures BHM exists.
 * Ensures anyone cloning or running the project on any computer has all real data immediately.
 */
async function autoSeedDatabase() {
    try {
        const coursesFile = path.join(__dirname, "../seeds/courses.json");
        const subjectsFile = path.join(__dirname, "../seeds/subjects.json");

        // Clean up legacy test courses if present
        await Course.deleteMany({ name: { $in: ["bnn", "bph", "test", "demo"] } }).catch(() => {});

        const courseCount = await Course.countDocuments();
        if (courseCount === 0 && fs.existsSync(coursesFile)) {
            const raw = fs.readFileSync(coursesFile, "utf-8");
            const coursesData = JSON.parse(raw);
            if (Array.isArray(coursesData) && coursesData.length > 0) {
                await Course.insertMany(coursesData);
                console.log(`🌱 Auto-seeded ${coursesData.length} courses into database.`);
            }
        } else {
            // Ensure BHM exists if missing
            const bhmExists = await Course.findOne({ name: "BHM" });
            if (!bhmExists && fs.existsSync(coursesFile)) {
                const raw = fs.readFileSync(coursesFile, "utf-8");
                const coursesData = JSON.parse(raw);
                const bhmData = coursesData.find(c => c.name === "BHM");
                if (bhmData) {
                    await Course.findByIdAndUpdate(bhmData._id, bhmData, { upsert: true });
                    console.log("🌱 Restored BHM course into database.");
                }
            }
        }

        const subjectCount = await Subject.countDocuments();
        if (subjectCount === 0 && fs.existsSync(subjectsFile)) {
            const raw = fs.readFileSync(subjectsFile, "utf-8");
            const subjectsData = JSON.parse(raw);
            if (Array.isArray(subjectsData) && subjectsData.length > 0) {
                await Subject.insertMany(subjectsData);
                console.log(`🌱 Auto-seeded ${subjectsData.length} subjects into database.`);
            }
        }
    } catch (err) {
        console.warn("⚠️ Auto-seeding skipped or encountered error:", err.message);
    }
}

module.exports = autoSeedDatabase;
