const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const connectDB = require("../config/db");
const Course = require("../models/Course");
const Subject = require("../models/Subject");

async function restoreRealData() {
    console.log("🚀 Connecting to MongoDB...");
    await connectDB();

    console.log("🧹 1. Cleaning up test/junk courses and subjects...");

    // Remove junk courses if any with names bnn, bph, etc.
    await Course.deleteMany({
        name: { $in: ["bnn", "bph", "test", "demo"] }
    });

    // Remove junk subjects
    await Subject.deleteMany({
        $or: [
            { name: { $regex: /^(ttttt|web technology|uulalalal|aaaaaaaa|eeeeeeee|q$|sssss)/i } },
            { code: { $regex: /^(uu|aaaaa|csc4444|csc-555|r666|555|csc555|csc556|9827|csc454|csc444)/i } },
            { description: { $regex: /^(hi|bbbbbbbbbbbb|sssssssss|wwwww|sbjkdx|555|hgh|hjkhlk|ww$)/i } }
        ]
    });

    console.log("📦 2. Restoring clean standard Courses...");

    const realCourses = [
        {
            _id: new mongoose.Types.ObjectId("6a9c5098108d9c375a9a21f0"),
            name: "BCA",
            subtitle: "Bachelor of Computer Application",
            description: "Computer applications, software development, web systems and programming.",
            structureType: "semester",
            icon: "🎓",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68994"),
            name: "BSc CSIT",
            subtitle: "Bachelor of Science in Computer Science & Information Technology",
            description: "Core computer science, networking, artificial intelligence, database systems and software engineering.",
            structureType: "semester",
            icon: "⌨",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68993"),
            name: "BBA",
            subtitle: "Bachelor of Business Administration",
            description: "Business administration, marketing, financial management and organizational strategy.",
            structureType: "semester",
            icon: "💼",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68992"),
            name: "BBS",
            subtitle: "Bachelor of Business Studies",
            description: "Comprehensive business studies, accounting, business economics and trade analysis.",
            structureType: "semester",
            icon: "🏛",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68995"),
            name: "BIT",
            subtitle: "Bachelor of Information Technology",
            description: "Information technology systems, cybersecurity, network architecture and web computing.",
            structureType: "semester",
            icon: "⚙",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68996"),
            name: "BSC",
            subtitle: "Bachelor of Science",
            description: "Natural sciences curriculum covering Physics, Chemistry, Mathematics and Biology.",
            structureType: "semester",
            icon: "🎓",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68997"),
            name: "BA",
            subtitle: "Bachelor of Arts",
            description: "Humanities, sociology, political science, journalism, English and Nepali literature.",
            structureType: "semester",
            icon: "🎓",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68998"),
            name: "BIM",
            subtitle: "Bachelor of Information Management",
            description: "Integrated information management combining management theories and computer technology.",
            structureType: "semester",
            icon: "🎓",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68999"),
            name: "BHM",
            subtitle: "Bachelor of Hotel Management",
            description: "Hospitality management, food production, hotel front office, culinary arts and tourism operations.",
            structureType: "semester",
            icon: "🏨",
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6aa3a60f5bf51638cc1882b5"),
            name: "B.Ed",
            subtitle: "Bachelor of Education",
            description: "Pedagogy, educational administration, curriculum design and teaching methodologies.",
            structureType: "yearly",
            icon: "📚",
            status: "active"
        }
    ];

    for (const c of realCourses) {
        await Course.findByIdAndUpdate(c._id, c, { upsert: true, new: true, setDefaultsOnInsert: true });
    }
    console.log(`✅ Upserted ${realCourses.length} real Courses.`);

    console.log("📚 3. Restoring real academic curriculum Subjects...");

    const csitId = new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68994");
    const bhmId = new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68999");
    const bcaId = new mongoose.Types.ObjectId("6a9c5098108d9c375a9a21f0");
    const bbaId = new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68993");
    const bbsId = new mongoose.Types.ObjectId("6a9c5de22ed8ff337fc68992");

    const realSubjects = [
        // ============================================
        // BSc CSIT - Semester 1
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d80"),
            courseId: csitId,
            name: "Digital Logic",
            code: "CSC111",
            description: "Study boolean algebra, combinational and sequential logic circuits, flip-flops, counters and registers.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d81"),
            courseId: csitId,
            name: "Introduction to Information Technology",
            code: "CSC109",
            description: "Fundamental concepts of computer hardware, software, internet, data communication and information systems.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d82"),
            courseId: csitId,
            name: "C Programming",
            code: "CSC110",
            description: "Structured programming principles, functions, pointers, arrays, structures and file handling in C.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d83"),
            courseId: csitId,
            name: "Mathematics I",
            code: "MTH112",
            description: "Calculus, linear algebra, limits, differentiation, and integration for computer science applications.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d69"),
            courseId: csitId,
            name: "Physics",
            code: "PHY113",
            description: "Mechanics, electromagnetism, wave optics, semiconductor physics and modern physics applications.",
            level: 1,
            status: "active"
        },

        // ============================================
        // BSc CSIT - Semester 2
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d84"),
            courseId: csitId,
            name: "Discrete Structures",
            code: "CSC160",
            description: "Propositional logic, set theory, relations, functions, graph theory and combinatorics.",
            level: 2,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d85"),
            courseId: csitId,
            name: "Object Oriented Programming",
            code: "CSC161",
            description: "Object-oriented programming concepts, classes, inheritance, polymorphism, templates and exception handling in C++.",
            level: 2,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d86"),
            courseId: csitId,
            name: "Microprocessor",
            code: "CSC162",
            description: "Microprocessor architecture (8085/8086), assembly language programming, memory interfacing and I/O interrupts.",
            level: 2,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d87"),
            courseId: csitId,
            name: "Mathematics II",
            code: "MTH163",
            description: "Multivariable calculus, differential equations, linear algebra and infinite series.",
            level: 2,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d88"),
            courseId: csitId,
            name: "Statistics I",
            code: "STA164",
            description: "Probability theory, descriptive statistics, probability distributions and sampling distributions.",
            level: 2,
            status: "active"
        },

        // ============================================
        // BSc CSIT - Semester 3
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d64"),
            courseId: csitId,
            name: "Data Structures and Algorithms",
            code: "CSC206",
            description: "Study stacks, queues, linked lists, trees, heaps, graphs, searching and sorting algorithms.",
            level: 3,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d89"),
            courseId: csitId,
            name: "Numerical Method",
            code: "CSC207",
            description: "Non-linear equations, interpolation, numerical differentiation, integration and systems of linear equations.",
            level: 3,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d8a"),
            courseId: csitId,
            name: "Computer Architecture",
            code: "CSC208",
            description: "Processor design, arithmetic logic units, memory hierarchy, cache memory, pipelining and RISC/CISC architecture.",
            level: 3,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f51224ba2469b22c28a"),
            courseId: csitId,
            name: "Computer Graphics",
            code: "CSC209",
            description: "Rasterization, 2D and 3D transformations, viewing, clipping, illumination, shading and rendering.",
            level: 3,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d8b"),
            courseId: csitId,
            name: "Statistics II",
            code: "STA210",
            description: "Inferential statistics, estimation theory, hypothesis testing, ANOVA, correlation and regression.",
            level: 3,
            status: "active"
        },

        // ============================================
        // BSc CSIT - Semester 4
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d8c"),
            courseId: csitId,
            name: "Theory of Computation",
            code: "CSC256",
            description: "Finite automata, regular expressions, context-free grammars, pushdown automata and Turing machines.",
            level: 4,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d5f"),
            courseId: csitId,
            name: "Computer Networks",
            code: "CSC257",
            description: "Network architecture, TCP/IP reference model, routing protocols, transport layer, addressing and network security.",
            level: 4,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d5e"),
            courseId: csitId,
            name: "Operating Systems",
            code: "CSC258",
            description: "Process synchronization, CPU scheduling, deadlocks, memory management, virtual memory and file systems.",
            level: 4,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d8d"),
            courseId: csitId,
            name: "Database Management System",
            code: "CSC259",
            description: "Relational data models, ER diagrams, SQL queries, normalization, transaction management and concurrency control.",
            level: 4,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d8e"),
            courseId: csitId,
            name: "Artificial Intelligence",
            code: "CSC260",
            description: "Heuristic search, game playing algorithms, knowledge representation, expert systems and neural networks.",
            level: 4,
            status: "active"
        },

        // ============================================
        // BHM (Bachelor of Hotel Management) - Semester 1
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d90"),
            courseId: bhmId,
            name: "Food Production & Patisserie I",
            code: "BHM111",
            description: "Principles of culinary preparation, kitchen safety, culinary terms, kitchen tools and basic cooking methods.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d91"),
            courseId: bhmId,
            name: "Food & Beverage Service I",
            code: "BHM112",
            description: "Restaurant operations, dining room service techniques, beverage handling and customer hospitality etiquette.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d92"),
            courseId: bhmId,
            name: "Housekeeping Operations",
            code: "BHM113",
            description: "Hotel housekeeping management, guest room cleaning, linen maintenance and hygiene control.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d93"),
            courseId: bhmId,
            name: "Front Office Operations",
            code: "BHM114",
            description: "Front desk procedures, reservation management, check-in/check-out and hotel guest relations.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d94"),
            courseId: bhmId,
            name: "English Communication",
            code: "BHM115",
            description: "Hospitality business communication, technical report writing and professional English presentation skills.",
            level: 1,
            status: "active"
        },

        // ============================================
        // BHM - Semester 2
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d95"),
            courseId: bhmId,
            name: "Food Production & Patisserie II",
            code: "BHM121",
            description: "Bakery and pastry arts, international cuisine techniques and recipe standardization.",
            level: 2,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d96"),
            courseId: bhmId,
            name: "Food & Beverage Service II",
            code: "BHM122",
            description: "Bar management, wine studies, cocktail preparation, banquet operations and buffet services.",
            level: 2,
            status: "active"
        },

        // ============================================
        // BCA - Semester 1
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da0"),
            courseId: bcaId,
            name: "Computer Fundamentals & Applications",
            code: "CACS101",
            description: "Introduction to computers, operating systems, productivity software and internet fundamentals.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da1"),
            courseId: bcaId,
            name: "Society and Technology",
            code: "CACO102",
            description: "Impact of information technology on modern society, ethics, digital divide and legal issues.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da2"),
            courseId: bcaId,
            name: "English I",
            code: "CAEN103",
            description: "English language proficiency, reading comprehension, composition and professional communication.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da3"),
            courseId: bcaId,
            name: "Mathematics I",
            code: "CAMT104",
            description: "Calculus, matrices, coordinate geometry and basic algebraic structures for computer applications.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da4"),
            courseId: bcaId,
            name: "Digital Logic Systems",
            code: "CACS105",
            description: "Boolean algebra, digital logic gates, combinational and sequential circuit analysis.",
            level: 1,
            status: "active"
        },

        // ============================================
        // BCA - Semester 2
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da5"),
            courseId: bcaId,
            name: "C Programming",
            code: "CACS151",
            description: "Syntax, data types, control flow, functions, arrays, pointers and structures in C language.",
            level: 2,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4da6"),
            courseId: bcaId,
            name: "Financial Accounting",
            code: "CAAC152",
            description: "Principles of financial accounting, journals, ledgers, balance sheets and cash flow statements.",
            level: 2,
            status: "active"
        },

        // ============================================
        // BBA - Semester 1
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4db0"),
            courseId: bbaId,
            name: "English I",
            code: "ENG201",
            description: "Professional business English, communication, critical thinking and reading comprehension.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4db1"),
            courseId: bbaId,
            name: "Business Mathematics I",
            code: "MTH201",
            description: "Algebra, calculus, financial mathematics and mathematical models for business applications.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4db2"),
            courseId: bbaId,
            name: "Principles of Management",
            code: "MGT201",
            description: "Management functions, planning, organizing, staffing, leading and controlling in organizations.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4db3"),
            courseId: bbaId,
            name: "Microeconomics",
            code: "ECO201",
            description: "Market mechanisms, supply and demand, consumer behavior, production theory and market structures.",
            level: 1,
            status: "active"
        },

        // ============================================
        // BBS - Year 1 / Level 1
        // ============================================
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d5a"),
            courseId: bbsId,
            name: "Financial Accounting and Analysis",
            code: "MGT211",
            description: "Comprehensive financial accounting concepts, financial statements and corporate analysis.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4d5b"),
            courseId: bbsId,
            name: "Principles of Management",
            code: "MGT203",
            description: "Managerial philosophy, strategic planning, organization design and leadership dynamics.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4dc0"),
            courseId: bbsId,
            name: "Business English",
            code: "MGT201",
            description: "Corporate communication, business correspondence and professional reading in commerce.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4dc1"),
            courseId: bbsId,
            name: "Business Statistics",
            code: "MGT202",
            description: "Collection, presentation, analysis and interpretation of statistical data in business.",
            level: 1,
            status: "active"
        },
        {
            _id: new mongoose.Types.ObjectId("6a9c5f3af94eae69862f4dc2"),
            courseId: bbsId,
            name: "Business Economics",
            code: "MGT204",
            description: "Economic concepts, pricing policies, market equilibrium and national income determination.",
            level: 1,
            status: "active"
        }
    ];

    for (const s of realSubjects) {
        await Subject.findByIdAndUpdate(s._id, s, { upsert: true, new: true, setDefaultsOnInsert: true });
    }
    console.log(`✅ Upserted ${realSubjects.length} real Subjects.`);

    console.log("💾 4. Exporting to seeds/courses.json and seeds/subjects.json...");
    const allCourses = await Course.find({ status: "active" }).lean();
    const allSubjects = await Subject.find({ status: "active" }).lean();

    const seedsDir = path.join(__dirname, "../seeds");
    if (!fs.existsSync(seedsDir)) {
        fs.mkdirSync(seedsDir, { recursive: true });
    }

    fs.writeFileSync(
        path.join(seedsDir, "courses.json"),
        JSON.stringify(allCourses, null, 2),
        "utf-8"
    );
    fs.writeFileSync(
        path.join(seedsDir, "subjects.json"),
        JSON.stringify(allSubjects, null, 2),
        "utf-8"
    );

    console.log(`🎉 Success! Exported ${allCourses.length} courses and ${allSubjects.length} subjects to seed files.`);
    process.exit(0);
}

restoreRealData().catch(err => {
    console.error("❌ Restore failed:", err);
    process.exit(1);
});
