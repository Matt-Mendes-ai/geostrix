// A standard or blank reported as "<x" or ">x" is not the result x: it fails only when the limit itself proves it, else it can't be judged,
// and it never counts in a standard's mean, SD or bias. Synthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { standardSeries, blankRows } from "../src/lib/qaqc.js";
import { standardsByCode, blankResults, qcRecordFromFileRow } from "../src/lib/surfaceQaqc.js";
import { qaqcStandardRows, qaqcBlankRows } from "../src/lib/analysisExports.js";
import { readAssayCell } from "../src/lib/geochem.js";

const units = { Au: "g/t" };
// one result cell as the drill import and the surface file import store it: "<x" at x / 2, ">x" at x, each marked
const row = (cell, kind, i = 0) => {
  const c = readAssayCell(cell);
  return {
    hole_id: `QC${i}`, from: i, to: i + 1, sample_id: `QC${i}`, sample_type: kind, kind, code: "C", source: "lab", batch: "B1",
    values: { Au: c.value }, qualifiers: c.qualifier ? { Au: c.qualifier } : undefined, bdl: c.qualifier === "<" ? ["Au"] : [], over: c.qualifier === ">" ? ["Au"] : [],
  };
};
const rows = (cells, kind) => cells.map((v, i) => row(v, kind, i));
const drill = (cells, cert) => standardSeries(rows(cells, "standard"), "Au", units, cert);
const surface = (cells, cert) => standardsByCode(rows(cells, "standard"), "Au", units, cert ? { C: { Au: cert } } : {})[0];
const verdicts = (cells, cert) => ({
  drill: drill(cells, cert).points.map((p) => (p.outside3sd ? "fail" : p.unresolved ? "unresolved" : "pass")),
  surface: surface(cells, cert).points.map((p) => (p.out3 ? "fail" : p.unresolved ? "unresolved" : "pass")),
});
const both = (list) => ({ drill: list, surface: list });

test("a standard below the lab's limit is not the half limit: no bias, and it fails only when the limit proves it", () => {
  const cert = { mean: 1, sd: 0.1 };
  assert.deepEqual(verdicts(["<2", "<2", "<2"], cert), both(["unresolved", "unresolved", "unresolved"]));
  for (const s of [drill(["<2", "<2"], cert), surface(["<2", "<2"], cert)]) { assert.equal(s.biasPct, null); assert.equal(s.observed, null); }
  assert.deepEqual(verdicts(["<0.5"], cert), both(["fail"]));
  assert.deepEqual(verdicts(["<0.01", "<0.002"], { mean: 0.004, sd: 0.0005 }), both(["unresolved", "fail"]));
});

test("a standard above the lab's range fails only when the limit is above the certificate's band", () => {
  const cert = { mean: 12, sd: 0.4 };
  assert.deepEqual(verdicts([">10", ">10", ">14"], cert), both(["unresolved", "unresolved", "fail"]));
  assert.equal(drill([">10"], cert).biasPct, null);
  const warn = drill([">13"], cert).points[0]; // above mean + 2 SD for certain, above 3 SD unknown
  assert.deepEqual([warn.outside2sd, warn.outside3sd, !!warn.unresolved], [true, false, false]);
});

test("bias, mean and SD come from the exact results only", () => {
  const cert = { mean: 1, sd: 0.1 };
  for (const s of [drill(["1.0", "1.02", "<2", ">0.5"], cert), surface(["1.0", "1.02", "<2", ">0.5"], cert)]) {
    assert.equal(s.observed.n, 2);
    assert.equal(s.biasPct.toFixed(2), "1.00");
  }
  for (const s of [drill(["5", "5.2", "<1"]), surface(["5", "5.2", "<1"])]) assert.equal(s.limits.mean.toFixed(2), "5.10");
});

test("with no certificate and no exact result there is no figure, and the results are still listed", () => {
  for (const s of [drill(["<2", "<2", "<2"]), surface(["<2", "<2", "<2"])]) {
    assert.equal(s.limits, null);
    assert.equal(s.points.length, 3);
    assert.ok(s.points.every((p) => p.unresolved));
  }
});

test("a blank above the lab's range fails when the limit is at or above the blank limit, else it can't be judged", () => {
  const cells = [">0.05", ">0.01", ">1", "<1", "<0.01"], want = ["fail", "unresolved", "fail", "unresolved", "pass"];
  assert.deepEqual(blankRows(rows(cells, "blank"), "Au", units, 0.05).map((b) => (b.flagged ? "fail" : b.unresolved ? "unresolved" : "pass")), want);
  assert.deepEqual(blankResults(rows(cells, "blank"), "Au", units, 0.05).map((b) => (b.fails ? "fail" : b.unresolved ? "unresolved" : "pass")), want);
});

test("the exports keep the qualifier and say what could not be judged", () => {
  const s = drill(["<2", "1.0"], { mean: 1, sd: 0.1 });
  assert.deepEqual(qaqcStandardRows(s.points, "C", "Au").map((r) => [r.qualifier ?? "", r.result ?? ""]), [["<2", "can't be judged"], ["", ""]]);
  const b = blankRows(rows([">0.01"], "blank"), "Au", units, 0.05);
  assert.equal(qaqcBlankRows(b, "Au", 0.05)[0].qualifier, ">0.01");
});

test("a surface file's QC row keeps the above-range mark", () => {
  assert.deepEqual(qcRecordFromFileRow({ sample_id: "S1", type: "standard", values: { Au: 10 }, bdl: [], over: ["Au"] }).over, ["Au"]);
});
