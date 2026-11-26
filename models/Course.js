const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true
        },

        subtitle: {
            type: String,
            required: true
        },

        description: {
            type: String,
            required: true
        },

        structureType: {
            type: String,
            enum: ["yearly", "semester"],
            required: true
        },

        icon: {
            type: String,
            default: "🎓"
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

const Course = mongoose.model("Course", courseSchema);

module.exports = Course;