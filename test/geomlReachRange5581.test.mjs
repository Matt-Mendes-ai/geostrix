// TASKS.csv #5581 / #5584 (Codex Predictive review ML03, ML06) — a grade run's reach is taken along each assay interval at the composite length, not from its
// middle; and a block whose P10 / P90 is missing or upside down has no range. Made-up hole and blocks.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { supportIntervals, makeNearData, clipBlocks, withRange, blockCells } from "../src/lib/geomlClip.js";
import { gradeShells } from "../src/lib/geomlBodies.js";
import { samplePointsFromIntervals } from "../src/lib/estimation.js";
import { desurveyHole } from "../src/lib/desurvey.js";

const place = (rows, dip = 90) => samplePointsFromIntervals(rows.map((r) => ({ ...r, avgGrade: r.value })), [{ hole_id: "DH-1", x: 0, y: 0, z: 0, azimuth: 90, dip, length: 100 }], [], desurveyHole, "minimumCurvature").points;
const s = (from, to, value = 1) => ({ hole_id: "DH-1", from, to, value });
const split = (n, a = 0, b = 100) => Array.from({ length: n }, (_, i) => s(a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n));

test("one 100 m interval keeps the same blocks as the same grade in twenty 5 m ones, vertical or inclined", () => {
  for (const dip of [90, 50]) {
    const r = (dip * Math.PI) / 180, at = (d, off = 0) => ({ x: d * Math.cos(r), y: off, z: -d * Math.sin(r) });
    const blocks = [2.5, 20, 50, 80, 97.5].flatMap((d) => [at(d), at(d, 15), at(d, 25)]);
    const keep = (rows) => clipBlocks(blocks, { near: makeNearData(place(rows, dip).map((p) => [p.x, p.y, p.z]), 20) }).keep;
    assert.equal(keep(split(1))[0], false); // the fault: the block at 2.5 m left out
    assert.deepEqual(keep(supportIntervals(split(1), { spacing: 5 })), keep(split(20)), `dip ${dip}`);
    assert.deepEqual(keep(supportIntervals(split(1), { spacing: 5 })), [2.5, 20, 50, 80, 97.5].flatMap(() => [true, true, false]));
  }
});

test("a gap with no sample stays out of reach", () => {
  const near = makeNearData(place(supportIntervals([s(0, 30), s(70, 100)], { spacing: 5 })).map((p) => [p.x, p.y, p.z]), 10);
  assert.equal(near(0, 0, -50), false); assert.equal(near(0, 0, -28), true); assert.equal(near(0, 0, -72), true);
});

const grid = (value) => { const b = { cell: 10, x: [], y: [], z: [], prediction: [] }; for (let k = 0; k < 10; k++) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { b.x.push(i * 10); b.y.push(j * 10); b.z.push(-5 - k * 10); b.prediction.push(value(i, j)); } return b; };

test("a shell runs along the whole interval, and its samples are still counted once each", () => {
  const b = grid((i, j) => (Math.abs(i) < 2 && Math.abs(j) < 2 ? 3 : 0)), one = place([s(0, 100, 3)]), along = place(supportIntervals([s(0, 100, 3)], { spacing: 5 }));
  const [before] = gradeShells(b, { cutoffs: [2], samples: one }), [now] = gradeShells(b, { cutoffs: [2], samples: one, support: along });
  assert.ok(before.farLeftOut > 0 && now.farLeftOut === 0, `${before.farLeftOut} -> ${now.farLeftOut}`);
  assert.ok(now.body.volumeM3 > 1.5 * before.body.volumeM3);
  assert.equal(now.above, 1); assert.deepEqual([now.inside.inside, now.inside.of], [1, 1]);
});

test("no range where P10 or P90 is missing or P10 is above P90; equal values are a range", () => {
  const b = { cell: 1, x: [0, 1, 2, 3, 4], y: [0, 0, 0, 0, 0], z: [0, 0, 0, 0, 0], prediction: [1, 1, 1, 1, 1] };
  const r = withRange(b, { ...b, p10: [1, 10, null, 2, 3], p90: [4, 8, 8, null, 3] });
  assert.deepEqual(r.noRange, [false, true, true, true, false]);
  assert.deepEqual(blockCells(r, b.x.map(() => true), (i) => r.p90[i] - r.p10[i]).map((c) => [c.x, c.value]), [[0, 3], [4, 0]]);
  const fine = { ...b, p10: [1, 1, 1, 1, 1], p90: [2, 2, 2, 2, 2] }, k = withRange(b, fine);
  assert.equal(k.p10, fine.p10); assert.equal(k.noRange.includes(true), false);
  assert.throws(() => withRange(b, { ...fine, x: [9, 1, 2, 3, 4] }));
});

test("a block with no range is in no P10 or P90 shell", () => {
  const b = grid((i, j) => (Math.abs(i) < 2 && Math.abs(j) < 2 ? 3 : 0)), upside = withRange(b, { ...b, p10: b.prediction.map((v) => v + 5), p90: b.prediction.map((v) => v + 4) });
  for (const g of gradeShells(upside, { cutoffs: [2], bands: true, mean: false })) assert.equal(g.body.positions.length, 0, g.kind);
});

test("the panel uses both, and says how many blocks have no range", () => {
  const p = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.match(p, /clipper\(supportIntervals\(samples, \{ spacing: gq\.composite \}\), range\)/);
  assert.match(p, /samples: own, support: gclip\.points \}/);
  assert.match(p, /if \(noRange\) \{ const said = tr\("Blocks with no sound range: \{n\}"/);
});
