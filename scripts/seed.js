const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Course = require("../models/Course");
const Subject = require("../models/Subject");
const fs = require("fs");
const path = require("path");

async function manualSeed() {
    await connectDB();

    console.log("Reading seeds...");
    const coursesFile = path.join(__dirname, "../seeds/courses.json");
    const subjectsFile = path.join(__dirname, "../seeds/subjects.json");

    await Course.deleteMany({ name: { $in: ["bnn", "bph", "test", "demo"] } }).catch(() => {});

    if (fs.existsSync(coursesFile)) {
        const courses = JSON.parse(fs.readFileSync(coursesFile, "utf-8"));
        for (const c of courses) {
            await Course.findByIdAndUpdate(c._id, c, { upsert: true, returnDocument: "after" });
        }
        console.log(`✅ Upserted ${courses.length} courses.`);
    }

    if (fs.existsSync(subjectsFile)) {
        const subjects = JSON.parse(fs.readFileSync(subjectsFile, "utf-8"));
        for (const s of subjects) {
            await Subject.findByIdAndUpdate(s._id, s, { upsert: true, returnDocument: "after" });
        }
        console.log(`✅ Upserted ${subjects.length} subjects.`);
    }

    console.log("🎉 Database seeding complete!");
    process.exit(0);
}

manualSeed().catch(err => {
    console.error("❌ Seed error:", err);
    process.exit(1);
});
