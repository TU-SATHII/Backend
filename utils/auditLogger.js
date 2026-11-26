const mongoose = require("mongoose");
const AuditLog = require("../models/AuditLog");

/**
 * Log security and administrative events.
 * Writes to MongoDB collection and logs to console/file.
 */
async function logSecurityEvent({ action, actor = "admin", ip = "127.0.0.1", details = {}, status = "SUCCESS" }) {
    const timestamp = new Date().toISOString();
    console.log(`[AUDIT ${timestamp}] [${status}] Action: ${action} | Actor: ${actor} | IP: ${ip}`);

    if (mongoose.connection && mongoose.connection.readyState === 1) {
        try {
            await AuditLog.create({
                action,
                actor,
                ip,
                details,
                status
            });
        } catch (err) {
            console.error("Failed to write to AuditLog collection:", err.message);
        }
    }
}

module.exports = {
    logSecurityEvent
};
