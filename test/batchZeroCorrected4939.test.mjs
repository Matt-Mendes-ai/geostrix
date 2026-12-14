// TASKS.csv #4939 (Codex audit 29, GS-291) — a survey file whose day had a base but none of whose readings fell in its recording came back all
// nulls; the batch import counted it as diurnal-corrected (dcFiles) and as imported, then dropped every row: "corrected" with zero points. Such a
// file is now its own outcome (why "noCover"), not counted as corrected, and named among the problems with its cause. Synthetic readings.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBaseStation } from "../src/lib/diurnal.js";
import { correctBatchRows } from "../src/lib/batchDiurnal.js";

const H = 3600;
const base = parseBaseStation(["10:00:00 50000", "10:01:00 50020", "10:02:00 50040"].join("\n"), { name: "Base1" });
const columns = ["x", "y", "time", "rawmag"];

test("every reading outside the base recording: no correction, and said so", () => {
  const out = correctBatchRows([{ x: 1, y: 1, time: 14 * H, rawmag: 51000 }, { x: 2, y: 1, time: 15 * H, rawmag: 51010 }], { vCol: "rawmag", timeCol: "time", columns, dayBases: [base] });
  assert.equal(out.why, "noCover");
  assert.equal(out.res.used, 0);
});

test("one reading covered: corrected, as before (the control)", () => {
  const out = correctBatchRows([{ x: 1, y: 1, time: 10 * H + 30, rawmag: 51000 }, { x: 2, y: 1, time: 15 * H, rawmag: 51010 }], { vCol: "rawmag", timeCol: "time", columns, dayBases: [base] });
  assert.equal(out.why, null);
  assert.equal(out.res.used, 1);
});

test("wired: the import counts a file as corrected only with readings corrected, and names a file that kept none", () => {
  const g = readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /if \(dc\.why === "noCover"\) throw new Error\(tr\("no reading"\)\);/);
  assert.ok(g.indexOf('dc.why === "noCover"') < g.indexOf("dcFiles++"));
});
