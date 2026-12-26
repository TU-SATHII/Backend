const mongoose = require("mongoose");

const noticeSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 250
        },

        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1000
        },

        link: {
            type: String,
            required: true,
            trim: true
        },

        faculty: {
            type: String,
            default: "All",
            trim: true,
            maxlength: 100
        },

        category: {
            type: String,
            default: "Notice",
            trim: true,
            maxlength: 50
        },

        source: {
            type: String,
            default: "Tribhuvan University",
            trim: true,
            maxlength: 100
        },

        date: {
            type: String,
            required: true
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Notice", noticeSchema);
