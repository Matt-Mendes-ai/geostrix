// TASKS.csv #5857 — in Arabic the numbers on the page stand between two invisible marks (lib/ltrNumbers.js). Whatever reads text back from the page, to compare it, use it as a
// key or show it again, reads it through this; test/arabicNumbers5857.test.mjs fails on a reader that doesn't.
export const noMarks = (s) => String(s ?? "").replace(/[\u2066\u2069]/g, "");
