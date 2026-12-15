// TASKS.csv #5206's follow-up (Main, 2026-12-15: startup JS 1,823.6 -> 1,828.8 kB) — lib/holeEdit.js (renaming and deleting a hole in every table that keys rows by it) runs on a user action, so it
// loads when that action begins and not at startup. loadHoleEdit() is called as the Rename / Delete prompt opens (and again, harmlessly, where the answer is used): by the time the user has answered it
// is here, holeEditNow() gives it synchronously, and the store's setters still run in one batch (one Undo step). Pure, no static import of holeEdit.
let mod = null, pending = null;
export const holeEditNow = () => mod;
export const loadHoleEdit = () => mod ? Promise.resolve(mod) : (pending ||= import("./holeEdit.js").then((m) => { mod = m; return m; }));
