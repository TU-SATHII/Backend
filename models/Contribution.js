const mongoose = require("mongoose");

const contributionSchema = new mongoose.Schema(
    {
        // Contributor
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            maxlength: 150
        },

        college: {
            type: String,
            trim: true,
            maxlength: 150,
            default: ""
        },

        // Academic information
        course: {
            type: String,
            required: true,
            trim: true
        },

        period: {
            type: Number,
            required: true,
            min: 1
        },

        subject: {
            type: String,
            required: true,
            trim: true
        },

        // Resource information
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200
        },

        type: {
            type: String,
            required: true,
            enum: [
                "notes",
                "syllabus",
                "papers",
                "old_questions"
            ]
        },

        // Uploaded PDF
        file: {
            originalName: {
                type: String,
                required: true
            },

            fileName: {
                type: String,
                required: true
            },

            path: {
                type: String,
                required: true
            },

            mimeType: {
                type: String,
                required: true,
                default: "application/pdf"
            },

            size: {
                type: Number,
                required: true
            }
        },

        // Contributor message
        message: {
            type: String,
            trim: true,
            maxlength: 2000,
            default: ""
        },

        // Permission checkbox
        permission: {
            type: String,
            required: true,
            enum: ["accepted"]
        },

        // Review status
        status: {
            type: String,
            enum: [
                "pending",
                "approved",
                "rejected"
            ],
            default: "pending"
        },

        // Admin review information
        reviewedAt: {
            type: Date,
            default: null
        },

        reviewNote: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: ""
        }
    },

    {
        timestamps: {
            createdAt: "created_at",
            updatedAt: "updated_at"
        }
    }
);


// Useful indexes
contributionSchema.index({
    status: 1,
    created_at: -1
});

contributionSchema.index({
    email: 1
});

contributionSchema.index({
    course: 1,
    period: 1,
    subject: 1
});


module.exports =
    mongoose.model(
        "Contribution",
        contributionSchema
    );