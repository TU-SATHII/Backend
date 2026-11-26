const mongoose = require("mongoose");
const autoSeedDatabase = require("./seedData");

const LOCAL_FALLBACK_URI = "mongodb://127.0.0.1:27017/tu_sathi";

const connectDB = async () => {
    const rawUri = process.env.MONGO_URI || LOCAL_FALLBACK_URI;
    const cleanUri = rawUri.trim().replace(/;+$/, "");

    try {
        console.log(`🔌 Attempting MongoDB connection to: ${cleanUri.includes("@") ? cleanUri.split("@")[1] : cleanUri}`);
        await mongoose.connect(cleanUri, {
            serverSelectionTimeoutMS: 6000
        });
        console.log("✅ MongoDB Connected Successfully");

        // Seed initial courses & subjects if collection is empty
        await autoSeedDatabase();

    } catch (primaryError) {
        console.warn(`⚠️ Primary MongoDB connection failed (${primaryError.message}).`);

        // If primary URI was not local, try fallback to local MongoDB
        if (!cleanUri.includes("127.0.0.1") && !cleanUri.includes("localhost")) {
            console.log(`🔄 Attempting fallback to local MongoDB: ${LOCAL_FALLBACK_URI}`);
            try {
                await mongoose.connect(LOCAL_FALLBACK_URI, {
                    serverSelectionTimeoutMS: 5000
                });
                console.log("✅ Connected to Local MongoDB Fallback Successfully");

                // Seed initial courses & subjects if collection is empty
                await autoSeedDatabase();
                return;
            } catch (fallbackError) {
                console.error("❌ Local MongoDB Fallback also failed:", fallbackError.message);
            }
        }

        console.error("❌ MongoDB Connection Error. Please verify your MongoDB service or MONGO_URI in .env");
    }
};

module.exports = connectDB;