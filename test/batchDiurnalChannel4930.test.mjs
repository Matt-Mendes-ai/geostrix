// TASKS.csv #4930 (Codex audit 29, GS-282) — the batch import's diurnal correction ran whenever base files were loaded: switch the Value to
// AppRho after loading magnetic bases (the panel hides, the bases stay) and an apparent resistivity of 100 ohm-m at 10:00 became 130 (the
// magnetic drift added to it), and a reading outside the base recording became null and was dropped. Each file is now corrected only when the
// column it is read on is a magnetic one (or one the rules cannot name, as the panel's own test), checked at import, file by file.
// Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBaseStation } from "../src/lib/diurnal.js";
import { correctBatchRows } from "../src/lib/batchDiurnal.js";

const H = 3600;
const base = parseBaseStation(["/ID 1 file 01synth.b 01 VI 25", "10:00:00.0 50000.00 99", "10:01:00.0 50020.00 99", "11:00:00.0 50040.00 99", "11:01:00.0 50060.00 99"].join("\n"), { name: "Base1" });
const rows = [{ x: 1, y: 1, time: 10 * H, AppRho: 100, rawmag: 51000 }, { x: 2, y: 1, time: 12 * H, AppRho: 120, rawmag: 51010 }];
const columns = ["x", "y", "time", "AppRho", "rawmag"];

test("a resistivity column is never diurnal-corrected: values and rows as read", () => {
  const out = correctBatchRows(rows, { vCol: "AppRho", timeCol: "time", columns, dayBases: [base] });
  assert.equal(out.res, null);
  assert.equal(out.why, "notMag");
  assert.deepEqual(out.rows.map((r) => r.AppRho), [100, 120]);
});

test("a magnetic column is corrected, a reading outside the recording left out (the control)", () => {
  const out = correctBatchRows(rows, { vCol: "rawmag", timeCol: "time", columns, dayBases: [base] });
  assert.deepEqual(out.rows.map((r) => r.rawmag), [51030, null]);
  assert.equal(out.res.used, 1);
});

test("no base for the day, or no time column: as read", () => {
  assert.equal(correctBatchRows(rows, { vCol: "rawmag", timeCol: "time", columns, dayBases: [] }).why, "noBase");
  assert.equal(correctBatchRows(rows, { vCol: "rawmag", timeCol: "clock", columns, dayBases: [base] }).why, "noBase");
});

test("wired: the batch import corrects each file through it, on the column that file is read on", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /correctBatchRows\(cleaned\.rows, \{ vCol, timeCol, columns, dayBases, roverUtcOffsetH: hdr\.utcOffsetH, hints: dcHints \}\)/);
  assert.match(g, /const dcOn = \(batch\.bases \|\| \[\]\)\.length > 0 && diurnalApplies\(valueCol, dcHints\)/);
});
