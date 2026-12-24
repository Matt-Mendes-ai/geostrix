// TASKS.csv #5531 — a positive code (9999 beside 5.9 g/t) was kept as a grade with nothing said: asked at import, warned in Data QC,
// and it no longer strips the decimals from every other grade. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { gradeSpread, suspectSummary, readSuspect } from "../src/lib/suspectGrades.js";
import { scanAssayColumns } from "../src/lib/assayColumnScan.js";
import { columnFormat } from "../src/lib/interceptTable.js";
import { runDataQC } from "../src/lib/dataQC.js";

const judge = (values) => { const s = gradeSpread(); values.forEach((v) => s.add(v)); return s.judge(); };
const gold = Array.from({ length: 200 }, (_, i) => +(0.005 + (i % 40) * 0.05).toFixed(3)); // up to 1.955

test("#5531 9999 beside small grades is suspect; the grades are not", () => {
  const j = judge([...gold, 5.9, 9999]);
  assert.ok(j.is(9999));
  assert.ok(!j.is(5.9));
  assert.ok(!j.is(0.005));
  assert.equal(j.below, 5.9, "the next largest value");
  assert.deepEqual(j.found, [[9999, 1]]);
});

test("#5531 999 among copper values that run past it is a grade; a value over 100 x the 99th percentile is suspect", () => {
  const copper = Array.from({ length: 500 }, (_, i) => 10 + i * 40); // up to 19,970 ppm
  assert.ok(!judge([...copper, 999, 9999]).is(999));
  assert.ok(!judge([...copper, 999, 9999]).is(9999));
  assert.ok(judge([...gold, 600]).is(600), "600 g/t beside 2 g/t: asked, never dropped silently");
  assert.ok(!judge([...gold, 150]).is(150));
  assert.ok(!judge([1, 2, 500]).is(500), "three samples say nothing about percentiles");
  assert.ok(judge([0.1, 0.2, 99999]).is(99999), "all nines above the rest");
});

test("#5531 the import's scan finds them, per column and per analyte of a long file", async () => {
  const rows = [...gold.map((v) => ({ au: String(v), cu: "120" })), { au: "9999", cu: "999" }, { au: "-99", cu: "<5" }];
  const stats = await scanAssayColumns(rows, ["au", "cu"]);
  assert.deepEqual(suspectSummary(stats, ["au", "cu"]), [{ name: "au", found: [[9999, 1]] }, { name: "cu", found: [[999, 1]] }]);
  const long = [...gold.map((v) => ({ a: "Au", v: String(v) })), ...gold.map((v) => ({ a: "Cu", v: String(v * 5000) })), { a: "Au", v: "9999" }];
  const byAnalyte = await scanAssayColumns(long, ["v"], { group: "a" });
  assert.deepEqual(suspectSummary(byAnalyte, ["v"], (a) => a === "Au"), [{ name: "Au", found: [[9999, 1]] }]);
  assert.deepEqual(suspectSummary(byAnalyte, ["v"], (a) => a === "Cu"), []);
});

test("#5531 each answer: left blank, over range at the next largest, or the number itself", () => {
  const j = judge([...gold, 5.9, 9999]), cell = { value: 9999, qualifier: null, kind: null };
  assert.deepEqual(readSuspect(cell, j, "missing"), { value: null, qualifier: null, kind: "neg_missing" });
  assert.deepEqual(readSuspect(cell, j, "over"), { value: 5.9, qualifier: ">", kind: "code_over" });
  assert.deepEqual(readSuspect(cell, j, "real"), { value: 9999, qualifier: null, kind: "code_real" });
  const usual = { value: 1.2, qualifier: null, kind: null };
  assert.equal(readSuspect(usual, j, "missing"), usual);
  const flagged = { value: 9999, qualifier: ">", kind: null };
  assert.equal(readSuspect(flagged, j, "missing"), flagged, "the lab's own '>' stays");
});

test("#5531 Data QC names the value and where it is", () => {
  const assays = [...gold, 9999].map((v, i) => ({ hole_id: i === 200 ? "TK-06" : "TK-01", from: i, to: i + 1, values: { Au: v } }));
  const { issues } = runDataQC({ project: {}, collars: [{ hole_id: "TK-01", x: 0, y: 0, z: 0 }, { hole_id: "TK-06", x: 9, y: 9, z: 0 }], survey: [], layers: {}, boundaries: [], assays });
  const hit = issues.filter((i) => /9,?999/.test(i.message) && /Au/.test(i.message));
  assert.equal(hit.length, 1);
  assert.equal(hit[0].holeId, "TK-06");
});

test("#5531 one outlier does not take the decimals from the column", () => {
  const f = columnFormat([0.25, 0.5, 0.31, 1.2, 0.8, 9999]);
  assert.match(f(0.31), /^0\.3\d+$/);
});

test("#5531 the dialog asks before Import and the import reads the answer", () => {
  const dialog = fs.readFileSync(new URL("../src/components/AssayImportModal.jsx", import.meta.url), "utf8");
  const mod = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(dialog, /disabled: [^\n]*askSuspects/);
  assert.match(dialog, /suspectMode: /);
  assert.match(mod, /suspectReader\(/);
});
