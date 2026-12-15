// TASKS.csv #5088 (audit GS-434) — matching sheets replaces the codes of the matched runs only; a failed or partial match keeps the rest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchSheets } from "../src/lib/sheetCorrelation.js";
import { readFileSync } from "node:fs";

const key = (r) => `${r.hole_id}|${r.from}`;
const run = (hole_id, from, to, code = "P") => ({ hole_id, code, from, to, rows: [{ hole_id, from, to, value: code }] });
const typed = { mode: "typed", dip: "0", dipDir: "0", gap: "5" };
const at = (ids) => (h, md) => (ids.includes(h) ? { x: ids.indexOf(h) * 50, y: 0, z: -md } : null);
const manual = { "A|10": "P1", "B|10": "P7", "C|10": "P9" };

test("#5088 too few placed runs: nothing matched, every code kept", () => {
  const r = matchSheets({ runs: [run("A", 10, 11)], bases: ["P"], positionAt: at(["A"]), sheetAtt: typed, assign: { "A|10": "P1" }, rowKey: key });
  assert.equal(r.matched.size, 0);
  assert.deepEqual(r.assign, { "A|10": "P1" });
  assert.equal(r.results[0].kind, "few");
});

test("#5088 a run with no trace keeps its code and is counted", () => {
  const r = matchSheets({ runs: [run("A", 10, 11), run("B", 10, 11), run("C", 10, 11)], bases: ["P"], positionAt: at(["A", "B"]), sheetAtt: typed, assign: manual, rowKey: key });
  assert.deepEqual(r.assign, { "A|10": "P1", "B|10": "P1", "C|10": "P9" });
  assert.equal(r.results[0].unplaced, 1);
  assert.equal(r.matched.size, 2);
});

test("#5088 one code fails, the other is written", () => {
  const r = matchSheets({ runs: [run("A", 10, 11), run("B", 10, 11), run("A", 50, 51, "Q")], bases: ["P", "Q"], positionAt: at(["A", "B"]), sheetAtt: typed, assign: { "A|50": "Qx" }, rowKey: key });
  assert.equal(r.assign["A|50"], "Qx");
  assert.equal(r.assign["B|10"], "P1");
  assert.match(readFileSync(new URL("../src/components/ModellingCodesPane.jsx", import.meta.url), "utf8"), /if \(!matched\.size\) \{ setSheetMsg\(msgs\.join\(" "\)\); return; \}/);
});
