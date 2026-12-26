const mongoose = require("mongoose");
const slugify = require("../utils/slugify");

const courseSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        slug: {
            type: String,
            trim: true,
            lowercase: true,
            index: true
        },

        subtitle: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            required: true,
            trim: true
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

courseSchema.pre("save", function () {
    if (!this.slug || this.isModified("name")) {
        this.slug = slugify(this.name);
    }
});

const Course = mongoose.model("Course", courseSchema);

module.exports = Course;
