// TASKS.csv #5782 — a temporary folder for a test, removed when the test process ends: passed, failed or thrown. Tests left about 80 MB on the disk per run (16 GB in five days).
// Used in place of fs.mkdtempSync, with the same argument; test/mkTemp5782.test.mjs keeps every test on it. Only a process killed from outside leaves its folder.
import fs from "node:fs";

const made = new Set();
process.on("exit", () => {
  for (const dir of made) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); } catch { /* still open in a program the test started */ }
});

export function mkTemp(prefix) {
  const dir = fs.mkdtempSync(prefix);
  made.add(dir);
  return dir;
}
