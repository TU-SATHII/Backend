const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const Course = require("./models/Course");
const connectDB = require("./config/db");


async function migrateCourses() {

    try {

        // Connect MongoDB
        await connectDB();

        // JSON file path (support both locations)
        let filePath = path.join(__dirname, "..", "Backend", "data", "courses.json");
        if (!fs.existsSync(filePath)) {
            filePath = path.join(__dirname, "data", "courses.json");
        }

        if (!fs.existsSync(filePath)) {
            throw new Error(`Cannot find courses.json at ${filePath}`);
        }

        // Read JSON file
        const fileData =
            fs.readFileSync(filePath, "utf-8");

        const courses =
            JSON.parse(fileData);


        if (!Array.isArray(courses)) {

            throw new Error(
                "courses.json must contain an array"
            );

        }


        console.log(
            `Found ${courses.length} courses in JSON`
        );


        let added = 0;
        let skipped = 0;


        for (const item of courses) {

            // Check duplicate course
            const existingCourse =
                await Course.findOne({
                    name: item.name.trim()
                });


            if (existingCourse) {

                console.log(
                    `Skipped: ${item.name}`
                );

                skipped++;

                continue;
            }


            // Convert old JSON structure
            // into new MongoDB structure

            const course =
                new Course({

                    name:
                        item.name.trim(),

                    subtitle:
                        item.subtitle ||
                        item.fullName ||
                        item.name,

                    description:
                        item.description ||
                        "Course description coming soon.",

                    structureType:
                        item.structureType ||
                        "semester",

                    icon:
                        item.icon ||
                        "🎓",

                    status:
                        "active"

                });


            await course.save();


            console.log(
                `Added: ${item.name}`
            );


            added++;

        }


        console.log("\n========================");
        console.log("Migration completed");
        console.log("========================");
        console.log(`Added: ${added}`);
        console.log(`Skipped: ${skipped}`);
        console.log(
            `Total JSON courses: ${courses.length}`
        );


        process.exit(0);


    } catch (error) {

        console.error(
            "Migration failed:",
            error
        );

        process.exit(1);

    }

}


migrateCourses();