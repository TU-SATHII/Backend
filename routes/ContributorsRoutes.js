const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();

const Contributor = require("../models/Contributors");
const { requireAdmin } = require("../middleware/auth");

// ======================================================
// CACHE FILE
// ======================================================

const CACHE_DIR = path.join(__dirname, "..", "data-cache");
const CACHE_FILE = path.join(
    CACHE_DIR,
    "contributors.json"
);


// ======================================================
// MAKE SURE CACHE DIRECTORY EXISTS
// ======================================================

function ensureCacheDirectory() {

    if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, {
            recursive: true
        });
    }

    if (!fs.existsSync(CACHE_FILE)) {

        fs.writeFileSync(
            CACHE_FILE,
            JSON.stringify([], null, 2),
            "utf8"
        );
    }
}


// ======================================================
// SAVE CONTRIBUTORS TO CACHE
// ======================================================

function saveContributorsToCache(contributors) {

    try {

        ensureCacheDirectory();

        fs.writeFileSync(
            CACHE_FILE,
            JSON.stringify(contributors, null, 2),
            "utf8"
        );

        console.log(
            "CONTRIBUTORS CACHE UPDATED"
        );

    } catch (error) {

        console.error(
            "SAVE CONTRIBUTORS CACHE ERROR:",
            error
        );
    }
}


// ======================================================
// LOAD CONTRIBUTORS FROM CACHE
// ======================================================

function loadContributorsFromCache() {

    try {

        ensureCacheDirectory();

        const data = fs.readFileSync(
            CACHE_FILE,
            "utf8"
        );

        const contributors = JSON.parse(data);

        if (!Array.isArray(contributors)) {
            return [];
        }

        return contributors;

    } catch (error) {

        console.error(
            "LOAD CONTRIBUTORS CACHE ERROR:",
            error
        );

        return [];
    }
}


// ======================================================
// GET ALL CONTRIBUTORS
// GET /api/contributions/contributors
// ======================================================

router.get("/", async (req, res) => {

    try {

        console.log(
            "Loading contributors from MongoDB..."
        );

        const contributors = await Contributor
            .find()
            .sort({
                createdAt: -1
            })
            .lean();


        // ==================================================
        // UPDATE CACHE
        // ==================================================

        saveContributorsToCache(
            contributors
        );


        // ==================================================
        // RETURN MONGODB DATA
        // ==================================================

        return res.json({
            success: true,
            source: "mongodb",
            count: contributors.length,
            contributors
        });


    } catch (error) {

        console.error(
            "GET CONTRIBUTORS MONGODB ERROR:",
            error.message
        );


        // ==================================================
        // MONGODB FAILED
        // USE CACHE
        // ==================================================

        console.log(
            "MongoDB unavailable."
        );

        console.log(
            "Loading contributors from JSON cache..."
        );


        const cachedContributors =
            loadContributorsFromCache();


        if (cachedContributors.length > 0) {

            return res.json({
                success: true,
                source: "cache",
                count: cachedContributors.length,
                contributors: cachedContributors
            });
        }


        // ==================================================
        // NOTHING IN CACHE
        // ==================================================

        return res.status(503).json({
            success: false,
            source: "cache",
            message:
                "MongoDB is unavailable and no cached contributors are available.",
            contributors: []
        });
    }
});


// ======================================================
// ADD CONTRIBUTOR (ADMIN ONLY)
// POST /api/contributions/contributors
// ======================================================

router.post("/", requireAdmin, async (req, res) => {

    try {

        const {
            name
        } = req.body;


        // ==================================================
        // VALIDATE NAME
        // ==================================================

        if (
            !name ||
            !String(name).trim()
        ) {

            return res.status(400).json({
                success: false,
                message:
                    "Contributor name is required"
            });
        }


        const cleanName =
            String(name).trim();


        // ==================================================
        // CREATE CONTRIBUTOR
        // ==================================================

        const contributor =
            new Contributor({
                name: cleanName
            });


        // ==================================================
        // SAVE TO MONGODB
        // ==================================================

        await contributor.save();


        // ==================================================
        // UPDATE CACHE
        // ==================================================

        const currentCache =
            loadContributorsFromCache();


        currentCache.unshift(
            contributor.toObject()
        );


        saveContributorsToCache(
            currentCache
        );


        // ==================================================
        // RESPONSE
        // ==================================================

        return res.status(201).json({

            success: true,

            message:
                "Contributor added successfully",

            contributor,

            source: "mongodb"
        });


    } catch (error) {

        console.error(
            "ADD CONTRIBUTOR ERROR:",
            error
        );


        return res.status(500).json({

            success: false,

            message:
                "Unable to add contributor",

            error:
                error.message
        });
    }
});


// ======================================================
// DELETE CONTRIBUTOR (ADMIN ONLY)
// DELETE /api/contributions/contributors/:id
// ======================================================

router.delete("/:id", requireAdmin, async (req, res) => {

    try {

        // ==================================================
        // DELETE FROM MONGODB
        // ==================================================

        const contributor =
            await Contributor.findByIdAndDelete(
                req.params.id
            );


        if (!contributor) {

            return res.status(404).json({

                success: false,

                message:
                    "Contributor not found"
            });
        }


        // ==================================================
        // UPDATE CACHE
        // ==================================================

        const cachedContributors =
            loadContributorsFromCache();


        const updatedCache =
            cachedContributors.filter(
                item =>
                    String(item._id) !==
                    String(req.params.id)
            );


        saveContributorsToCache(
            updatedCache
        );


        // ==================================================
        // RESPONSE
        // ==================================================

        return res.json({

            success: true,

            message:
                "Contributor removed successfully",

            source: "mongodb"
        });


    } catch (error) {

        console.error(
            "DELETE CONTRIBUTOR ERROR:",
            error
        );


        return res.status(500).json({

            success: false,

            message:
                "Unable to remove contributor",

            error:
                error.message
        });
    }
});


// ======================================================
// EXPORT
// ======================================================

module.exports = router;