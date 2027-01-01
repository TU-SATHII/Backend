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

const syllabusUnitSchema = new mongoose.Schema(
    {
        unitNumber: {
            type: Number,
            required: true,
            min: 1
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        hours: {
            type: String,
            default: "",
            trim: true
        },
        content: {
            type: String,
            default: "",
            trim: true
        }
    },
    { _id: true }
);

const syllabusSchema = new mongoose.Schema(
    {
        university: {
            type: String,
            default: "Tribhuvan University",
            trim: true
        },
        faculty: {
            type: String,
            default: "",
            trim: true
        },
        program: {
            type: String,
            default: "",
            trim: true
        },
        natureOfCourse: {
            type: String,
            default: "",
            trim: true
        },
        fullMarks: {
            type: String,
            default: "",
            trim: true
        },
        passMarks: {
            type: String,
            default: "",
            trim: true
        },
        creditHours: {
            type: String,
            default: "",
            trim: true
        },
        courseDescription: {
            type: String,
            default: "",
            trim: true
        },
        courseObjective: {
            type: String,
            default: "",
            trim: true
        },
        units: {
            type: [syllabusUnitSchema],
            default: []
        },
        labWorks: {
            type: String,
            default: "",
            trim: true
        },
        textBooks: {
            type: String,
            default: "",
            trim: true
        }
    },
    { _id: false }
);

const questionItemSchema = new mongoose.Schema(
    {
        number: {
            type: Number,
            default: 1
        },
        text: {
            type: String,
            required: true,
            trim: true
        },
        marks: {
            type: String,
            default: "",
            trim: true
        }
    },
    { _id: true }
);

const questionSectionSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            default: "Section A",
            trim: true
        },
        instruction: {
            type: String,
            default: "",
            trim: true
        },
        questions: {
            type: [questionItemSchema],
            default: []
        }
    },
    { _id: true }
);

const questionBankSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true
        },
        year: {
            type: String,
            default: "",
            trim: true
        },
        university: {
            type: String,
            default: "Tribhuvan University",
            trim: true
        },
        faculty: {
            type: String,
            default: "",
            trim: true
        },
        examTitle: {
            type: String,
            default: "",
            trim: true
        },
        levelInfo: {
            type: String,
            default: "",
            trim: true
        },
        programInfo: {
            type: String,
            default: "",
            trim: true
        },
        subjectTitle: {
            type: String,
            default: "",
            trim: true
        },
        fullMarks: {
            type: String,
            default: "",
            trim: true
        },
        passMarks: {
            type: String,
            default: "",
            trim: true
        },
        time: {
            type: String,
            default: "3 Hours",
            trim: true
        },
        instructions: {
            type: String,
            default: "Candidates are required to give their answers in their own words as far as practicable.\nThe figures in the margin indicate full marks.",
            trim: true
        },
        sections: {
            type: [questionSectionSchema],
            default: []
        },
        order: {
            type: Number,
            default: 0
        }
    },
    { timestamps: true }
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

        syllabus: {
            type: syllabusSchema,
            default: () => ({ units: [] })
        },

        questionBanks: {
            type: [questionBankSchema],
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
