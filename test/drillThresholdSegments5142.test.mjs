// TASKS.csv #5142 (Codex audit 40, GS-479) — the drill source of Anomaly thresholds weighted every row by its length: the last metre (20) repeated
// ten times moved the P90 from 18.5 to 20, thirty metres of weight on twenty metres of core. The rows are now resolved per element as Grade
// statistics resolves them (resolvedSegments): a repeated metre counts once, and rows that overlap with different grades are split at their ends
// and averaged in the overlap. Synthetic rows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drillThresholdSegments } from "../src/lib/drillThresholdData.js";
import { suggestThresholds } from "../src/lib/mcpGeo.js";
import { resolvedSegments } from "../src/lib/geochem.js";

const units = { Au: "ppm" };
const lab = Array.from({ length: 20 }, (_, i) => ({ hole_id: "DH-23-001", from: i, to: i + 1, values: { Au: i + 1 } }));
const p90 = (assays) => suggestThresholds({ assays, assayElements: [{ symbol: "Au", unit: "ppm" }] }, { element: "Au", source: "drill" }).populations[0].rules.p90;
const metres = (rows) => rows.reduce((a, r) => a + (r.to - r.from), 0);

test("ten exact repeats of the last metre leave the P90 at 18.5 and the length at 20 m", () => {
  const rep = Array.from({ length: 10 }, () => ({ hole_id: "DH-23-001", from: 19, to: 20, values: { Au: 20 } }));
  assert.equal(p90([...lab, ...rep]), 18.5);
  assert.equal(metres(drillThresholdSegments([...lab, ...rep], "Au", "ppm", units)), 20);
});

test("a conflicting overlap is read as Grade statistics reads it: split, averaged, no extra length", () => {
  const rows = [...lab, { hole_id: "DH-23-001", from: 18.5, to: 20, values: { Au: 2 } }];
  const segs = drillThresholdSegments(rows, "Au", "ppm", units);
  assert.equal(metres(segs), 20);
  assert.deepEqual(segs.map((s) => [s.from, s.to, s.values.Au]), resolvedSegments(rows, "Au", "ppm", units).map((s) => [s.from, s.to, s.value]));
});

test("a segment whose every result is '<' keeps the '<' flag", () => {
  const segs = drillThresholdSegments([{ hole_id: "DH-23-001", from: 0, to: 1, values: { Au: 0.01 }, qualifiers: { Au: "<" } }], "Au", "ppm", units);
  assert.equal(segs[0].qualifiers?.Au, "<");
});

test("the pane reads the resolved rows; the censoring floor stays on the file's rows (#3083)", () => {
  const t = readFileSync(new URL("../src/components/ThresholdToolkit.jsx", import.meta.url), "utf8");
  assert.match(t, /drillThresholdSegments\(drillAssays, symbol, /);
  assert.match(t, /fileCensoring\(data, symbol, unit, units\)/);
  assert.match(t, /populations\(popData, /);
});
