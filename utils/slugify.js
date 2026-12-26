/**
 * Generate a URL-safe slug from text.
 * Example: "Data Structures & Algorithms" -> "data-structures-and-algorithms"
 */
function slugify(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

module.exports = slugify;
