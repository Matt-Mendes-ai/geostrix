// TASKS.csv #5779, group 10 — the figures behind the rows of Undrilled zones, Probable grade and Evidence overlay, from the app's own results. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = process.env.GEOSTRIX_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), lib = (f) => import(pathToFileURL(path.join(root, "src/lib", f)).href);
const R = await import("../src/lib/targetingRows.js"), { undrilledZones } = await lib("undrilledZones.js"), { topCells } = await lib("evidence.js");

const box = (x0, x1, y0, y1, z0, z1) => { const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].flat();
  return { positions: Float64Array.from(p), indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) }; };

test("zones: the largest fills its bar, the rest follow their volume, and the aim is the zone's own point", () => {
  // a 400 x 60 x 60 m body cut across by a fence of holes at x = 130: a small part on one side, a large one on the other
  const traces = []; for (let y = 0; y <= 60; y += 10) traces.push([{ x: 130, y, z: 80 }, { x: 130, y, z: -20 }]);
  const r = undrilledZones({ solid: box(0, 400, 0, 60, 0, 60), traces, coverM: 15, cellM: 5 }); assert.equal(r.zones.length, 2);
  const { rows, more, moreM3 } = R.zoneRows(r);
  assert.deepEqual([rows.map((x) => x.n), rows[0].bar, more, moreM3], [[1, 2], 1, 0, 0]);
  assert.ok(Math.abs(rows[1].bar - r.zones[1].volumeM3 / r.zones[0].volumeM3) < 1e-12 && rows[1].bar < 0.6);
  assert.ok(Math.abs(rows.reduce((s, x) => s + x.ofUnit, 0) - r.uncoveredCells / r.unitCells) < 1e-6, "the shares add up to what is not covered");
  rows.forEach((x, i) => { assert.ok(x.aimed); assert.deepEqual(x.at, r.zones[i].target); });
  assert.ok(rows[0].at.x > 145 && rows[1].at.x < 115);
});
test("zones: more than fit are counted with their volume; no target falls back to the centre and says so; no result is an empty list", () => {
  const zones = Array.from({ length: 11 }, (_, i) => ({ volumeM3: 1100 - 100 * i, centre: { x: i, y: 0, z: 0 } })), v = R.zoneRows({ zones, unitCells: 1000, cellVolume: 10 });
  assert.deepEqual([v.rows.length, v.more, v.moreM3, v.rows[0].aimed, v.rows[3].at.x, v.rows[0].ofUnit], [8, 3, 600, false, 3, 0.11]);
  assert.deepEqual(R.zoneRows(null), { rows: [], more: 0, moreM3: 0 });
});

test("grade x metres: every hole on one scale, whose end is the highest 'high' that is drawn", () => {
  const P = [{ pHit: 1, gt: [24.6, 67.6, 158] }, { pHit: 0.78, gt: [0, 2.1, 17.1] }, { pHit: 0.98, gt: [1.3, 4.6, 17.9] }], end = R.gtScale(P); assert.equal(end, 158);
  assert.deepEqual(R.gtBar(P[0], end), { from: 24.6 / 158, mid: 67.6 / 158, to: 1 }); assert.deepEqual(R.gtBar(P[1], end), { from: 0, mid: 2.1 / 158, to: 17.1 / 158 });
  for (const p of P) { const b = R.gtBar(p, end); assert.ok(b.from <= b.mid && b.mid <= b.to && b.to <= 1); }
});
test("grade x metres: no bar where the app gives no range, and such a hole does not stretch the scale", () => {
  const good = { pHit: 0.5, gt: [1, 2, 4] }, none = [null, { beyond: true, pHit: 1, gt: [1, 2, 900] }, { pHit: 0.004, gt: [0, 0, 900] }, { pHit: 0.5, gt: [1, null, 900] }, { pHit: 0.5 }];
  assert.equal(R.gtScale([good, ...none]), 4); none.forEach((p) => assert.equal(R.gtBar(p, 4), null)); assert.equal(R.gtBar(good, 0), null); assert.equal(R.gtScale([]), 0);
  assert.deepEqual(R.gtBar({ pHit: 0.5, gt: [0, 0, 0] }, 4), { from: 0, mid: 0, to: 0 });
});

test("an evidence opens by itself when a point is missing or the same, or it has a warning; 0 is a point", () => {
  const f = R.evidenceNeedsLook; assert.equal(f({ low: 0, high: 5 }), false); assert.equal(f({ low: 9, high: 2 }), false);
  for (const l of [{ low: NaN, high: 5 }, { low: 0, high: null }, { low: 3, high: 3 }, {}, null]) assert.equal(f(l), true);
  assert.equal(f({ low: 0, high: 5 }, "None of these samples lies in the area."), true);
});
test("weights: bars against the strongest, the wrong way and the weak said, none without a figure", () => {
  assert.deepEqual(R.weightBars([{ id: 1, studC: 8 }, { id: 2, studC: -4 }, { id: 3, studC: 1 }, { id: 4, none: true }]), [
    { id: 1, studC: 8, bar: 1, against: false, weak: false }, { id: 2, studC: -4, bar: 0.5, against: true, weak: false }, { id: 3, studC: 1, bar: 0.125, against: false, weak: true }, { id: 4, studC: null, bar: null, against: false, weak: false }]);
  assert.deepEqual(R.weightBars([{ id: 1, studC: 0 }])[0].bar, 0);
});
test("best places: which numbers of the app's own list are tied", () => {
  const g = { nx: 60, ny: 1, dx: 10, dy: 10, x0: 0, yTop: 0 }, score = new Float32Array(60).fill(0.1); [[5, 0.9], [20, 0.9], [35, 0.7], [45, 0.6], [55, 0.6]].forEach(([i, v]) => { score[i] = v; });
  const top = topCells(score, g, { n: 5 }); assert.equal(top.length, 5); assert.deepEqual(R.tiedPlaces(top), [[1, 2], [4, 5]]);
  assert.deepEqual(R.tiedPlaces([{ score: 0.9 }, { score: 0.8 }]), []); assert.deepEqual(R.tiedPlaces(null), []);
});
