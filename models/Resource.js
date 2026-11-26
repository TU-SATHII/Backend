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
                "papers"
            ],
            required: true
        },

        title: {
            type: String,
            required: true,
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