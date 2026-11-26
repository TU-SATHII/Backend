const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        // Sender
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },

        // Subject
        subject: {
            type: String,
            required: true,
            trim: true
        },

        // Message
        message: {
            type: String,
            required: true,
            trim: true
        },

        // Status
        read: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: {
            createdAt: "created_at",
            updatedAt: "updated_at"
        }
    }
);

module.exports = mongoose.model("Message", messageSchema);