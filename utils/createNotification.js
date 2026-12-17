const Notification = require("../models/notification");

async function createNotification({
    title,
    message,
    type = "system",
    link = ""
}) {
    try {

        const notification =
            await Notification.create({
                title,
                message,
                type,
                link,
                isRead: false
            });

        return notification;

    } catch (error) {

        console.error(
            "CREATE NOTIFICATION ERROR:",
            error
        );

        // Notification fail भए पनि
        // main operation fail नगराउने
        return null;
    }
}

module.exports =
    createNotification;