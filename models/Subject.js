const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
    {
        courseId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Course",
            required: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        code: {
            type: String,
            default: "",
            trim: true
        },

        description: {
            type: String,
            default: "",
            trim: true
        },

        // Year number OR Semester number
        level: {
            type: Number,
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

const Subject = mongoose.model("Subject", subjectSchema);

module.exports = Subject;