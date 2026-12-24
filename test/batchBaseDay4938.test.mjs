// TASKS.csv #4938 (Codex audit 29, GS-290) — the batch preview matched each survey file to a base day by its file name, the import by its header
// date first: 20250601.xyz whose GEM header is dated 2 June 2025, with a 2 June base, was previewed as having no base and then corrected (and
// with the dates the other way round, a file previewed as matched was imported raw). Each file's day is now resolved once (roverDate: the
// header's, else the name's), from its header when the files are dropped, and both the preview and the import use it; a header that disagrees
// with the name is shown. Synthetic files.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBaseStation, batchDiurnalPlan, roverDate } from "../src/lib/diurnal.js";

const base2 = parseBaseStation(["/ID 1 file 01synth.b 02 VI 25", "10:00:00 50000", "10:01:00 50010"].join("\n"), { name: "Base.tbl" });
const header = "/Gem Systems GSM-19 synthetic\n/ID 1 file 01synth.wmv 02 VI 25\n10:00:30 51000\n";

test("one day per file: the header's, the name's as the fallback, and a disagreement named", () => {
  const d = roverDate(header, "20250601.xyz");
  assert.deepEqual(d, { date: "2025-06-02", from: "id", nameDate: "2025-06-01", conflict: true });
  assert.deepEqual(roverDate("/no date\n", "20250601.xyz"), { date: "2025-06-01", from: "filename", nameDate: "2025-06-01", conflict: false });
  assert.deepEqual(roverDate("", "survey.xyz"), { date: null, from: null, nameDate: null, conflict: false });
});

test("the preview uses the resolved day: the file the import corrects is shown with its base", () => {
  const dates = { "20250601.xyz": roverDate(header, "20250601.xyz") };
  const plan = batchDiurnalPlan(["20250601.xyz"], [base2], dates);
  assert.equal(plan.files[0].date, "2025-06-02");
  assert.equal(plan.withoutBase.length, 0);
  assert.deepEqual(plan.conflicts.map((f) => [f.name, f.date, f.nameDate]), [["20250601.xyz", "2025-06-02", "2025-06-01"]]);
});

test("no resolved days given: by file name, as before (the control)", () => {
  const plan = batchDiurnalPlan(["20250601.xyz"], [base2]);
  assert.equal(plan.files[0].date, "2025-06-01");
  assert.equal(plan.withoutBase.length, 1);
  assert.deepEqual(plan.conflicts, []);
});

test("wired: the days are read at the drop, and the preview and the import both use them", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /const days = await readEach\(files, async \(f\) => \[f\.name, roverDate\(await f\.slice\(0, 16384\)\.text\(\), f\.name\)\]\);[^]*dates: Object\.fromEntries\(days\.values\)/);
  assert.match(g, /batchDiurnalPlan\(xyzPending\.batch\.files\.map\(\(f\) => f\.name\), xyzPending\.batch\.bases, xyzPending\.batch\.dates\)/);
  assert.match(g, /const day = \(batch\.dates\?\.\[f\.name\] \|\| roverDate\(text, f\.name\)\)\.date;/);
});
