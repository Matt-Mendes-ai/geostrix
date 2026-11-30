// TASKS.csv #4181 (the Kendal review) — the lab writes the sample id '600 10551', the sample table '60010551': 0 of 200 certificate samples matched, 194 do once the space is gone.
// A sample id with spaces, hyphens, underscores and dots taken out, upper case: the second way to match when the exact id finds nothing.
export const looseId = (id) => String(id ?? "").toUpperCase().replace(/[\s\-_.]+/g, "");
