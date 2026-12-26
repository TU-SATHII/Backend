const mongoose = require("mongoose");

const resourceSchema = new mongoose.Schema(
    {
        courseId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Course",
            required: true
        },

        subjectId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            required: true
        },

        level: {
            type: Number,
            required: true,
            min: 1
        },

        type: {
            type: String,
            enum: [
                "notes",
                "syllabus",
                "papers",
                "old_questions"
            ],
            required: true
        },

        title: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            default: "",
            trim: true
        },

        year: {
            type: String,
            default: "",
            trim: true
        },

        fileName: {
            type: String,
            required: true
        },

        filePath: {
            type: String,
            required: true
        },

        isExternal: {
            type: Boolean,
            default: false
        },

        source: {
            type: String,
            enum: ["admin", "contributor", "tu-official"],
            default: "admin"
        },

        contributorName: {
            type: String,
            default: "",
            trim: true
        },

        contributionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Contribution",
            default: null
        },

        chapterId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        status: {
            type: String,
            default: "active"
        }
    },
    {
        timestamps: true
    }
);

module.exports =
    mongoose.model(
        "Resource",
        resourceSchema
    );
