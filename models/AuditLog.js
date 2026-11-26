const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        action: {
            type: String,
            required: true,
            trim: true,
            index: true
        },
        actor: {
            type: String,
            default: "system",
            trim: true
        },
        ip: {
            type: String,
            default: "127.0.0.1",
            trim: true
        },
        details: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },
        status: {
            type: String,
            enum: ["SUCCESS", "FAILURE", "ALERT"],
            default: "SUCCESS"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
