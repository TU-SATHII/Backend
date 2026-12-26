const mongoose = require("mongoose");
const slugify = require("../utils/slugify");

const chapterSchema = new mongoose.Schema(
    {
        number: {
            type: Number,
            required: true,
            min: 1
        },

        title: {
            type: String,
            required: true,
            trim: true
        },

        slug: {
            type: String,
            trim: true,
            lowercase: true
        },

        summary: {
            type: String,
            default: "",
            trim: true
        },

        content: {
            type: String,
            default: ""
        },

        pdfUrl: {
            type: String,
            default: "",
            trim: true
        },

        order: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

chapterSchema.pre("validate", function () {
    if (!this.slug && this.title) {
        this.slug = slugify(this.title);
    }
    if (!this.order && this.number) {
        this.order = this.number;
    }
});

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

        slug: {
            type: String,
            trim: true,
            lowercase: true,
            index: true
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

        chapters: {
            type: [chapterSchema],
            default: []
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

subjectSchema.pre("save", function () {
    if (!this.slug || this.isModified("name")) {
        this.slug = slugify(this.name);
    }
});

const Subject = mongoose.model("Subject", subjectSchema);

module.exports = Subject;
