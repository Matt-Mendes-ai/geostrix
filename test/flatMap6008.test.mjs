// TASKS.csv #6008 — a map whose scored cells were all equal (0 everywhere under fuzzy AND) still listed five places with a Plan button each
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flatScore, topCells } from "../src/lib/evidence.js";

test("every scored cell equal, to 1e-6: flat, whatever the value and however many cells have none", () => {
  for (const v of [0, 0.01, 0.4, 1]) assert.ok(Math.abs(flatScore(new Float32Array(100).fill(v)) - v) < 1e-6);
  assert.equal(flatScore(Float32Array.from([NaN, 0.5, NaN, 0.5])), 0.5);
  assert.ok(flatScore([0.5, 0.5 + 9e-7]) != null);
  assert.equal(flatScore([0.5, 0.5 + 2e-6]), null);
});

test("one peak is not flat and gives its place; no scored cell is neither", () => {
  const s = new Float32Array(400); s[7 * 20 + 3] = 0.8;
  assert.equal(flatScore(s), null);
  const top = topCells(s, { nx: 20, ny: 20, dx: 10, dy: 10, x0: 0, yTop: 0 }, { n: 1 })[0];
  assert.deepEqual([top.i, top.j], [3, 7]);
  assert.equal(flatScore(new Float32Array(9).fill(NaN)), null); assert.equal(flatScore(null), null);
});

test("the pane: one sentence in place of the list, and the two warnings about ties do not say it again", () => {
  const p = readFileSync(new URL("../src/components/EvidenceOverlayPane.jsx", import.meta.url), "utf8");
  assert.match(p, /\{flat != null \? <div style=\{warnNote\}>\{tr\("Every scored cell is at \{v\}: this map cannot rank places\."[^\n]*<\/div> : <PlaceRows wide /);
  assert.match(p, /const top = useMemo\(\(\) => \(flat != null \? \[\] : topCells\(/);
  assert.match(p, /\{!result\.flat && result\.nValid > 0 && result\.atMin \/ result\.nValid > 0\.5 &&/);
  assert.match(p, /\{!result\.flat && result\.topShare && /);
});
