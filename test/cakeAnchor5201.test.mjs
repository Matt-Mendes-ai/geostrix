// TASKS.csv #5201 (user-sourced, from #5157's coal check) — the layer-cake hung every top from its package's FIRST top. A coal pile dipping
// under a terrain that erodes the young seams has its first top picked in a few holes on a line: that top was extrapolated flat, and every
// lower top ("the one above minus a thickness, never below 0") missed its own picks wherever the flat top lay under them. A cake now hangs
// from its best-sampled top (most picks, then the widest spread, then the youngest): the tops above it are it plus thicknesses, those below
// it minus thicknesses, so every top passes through its own picks. Synthetic holes DH-23-001 .. DH-23-012.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, cakeAnchor } from "../src/lib/layerCake.js";

// a 4 x 3 grid of holes, 100 m apart; the pile rises 4 m per 100 m east, the ground 1 m per 100 m: the young seams are eroded in the east
const holes = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: i * 100, y: j * 100 });
const ground = (x, y) => 97 + 0.01 * x + 0.01 * y;
const TOPS = [["Top of SA", 0], ["Top of IB1", -0.5], ["Top of SB", -6], ["Top of IB2", -8], ["Top of SC", -15], ["Top of IB3", -16.5]];
const topZ = (off, x, y) => 95 + 0.04 * x + 0.01 * y + off;
const specs = TOPS.map(([meshName, off]) => ({ meshName, points: holes.filter((h) => topZ(off, h.x, h.y) < ground(h.x, h.y)).map((h) => ({ x: h.x, y: h.y, z: topZ(off, h.x, h.y), hole_id: h.id })) }));
const extent = [-50, 350, -50, 250, 50, 110], resolution = [8, 6, 30];

// every pick of top k, 5 cm above and below it: above reads as a unit at or over top k, below as one under it
const misses = (res, eps = 0.05) => {
  const pts = [], want = [];
  specs.forEach((s, k) => s.points.forEach((p) => { pts.push([p.x, p.y, p.z + eps], [p.x, p.y, p.z - eps]); want.push({ k, above: true, p }, { k, above: false, p }); }));
  const r = layerCake(specs, extent, resolution, { evalPts: pts });
  const bad = [];
  r.evaluated.forEach((id, q) => { const w = want[q]; if (w.above ? id > w.k + 1 : id < w.k + 2) bad.push(`${specs[w.k].meshName} at ${w.p.hole_id} (${w.above ? "above" : "below"})`); });
  return { bad, report: r.report };
};

test("#5201 the case: the first top has three picks on a line, the lower tops nine and twelve", () => {
  assert.deepEqual(specs.map((s) => s.points.length), [3, 3, 9, 12, 12, 12]);
});

test("#5201 the anchor is the best-sampled top: most picks, then the widest spread, then the youngest", () => {
  assert.equal(cakeAnchor(specs.map((s) => s.points), 0, specs.length - 1), 3); // Top of IB2: 12 picks, the youngest of the three with 12
  const one = [[{ x: 0, y: 0, z: 1 }, { x: 10, y: 0, z: 1 }, { x: 0, y: 10, z: 1 }], [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 0, y: 100, z: 0 }]];
  assert.equal(cakeAnchor(one, 0, 1), 1, "a tie on picks goes to the wider spread");
  assert.equal(cakeAnchor([one[1], one[1]], 0, 1), 0, "a full tie keeps the youngest, as before");
});

test("#5201 every top passes through its own picks", () => {
  const { bad, report } = misses();
  assert.deepEqual(bad, []);
  assert.equal(report.units.find((u) => u.packageTop)?.unit, "Top of IB2");
});

test("#5201 a pile whose first top is the best sampled is unchanged (it stays the anchor)", () => {
  const full = TOPS.map(([meshName, off]) => ({ meshName, points: holes.map((h) => ({ x: h.x, y: h.y, z: topZ(off, h.x, h.y) - 20, hole_id: h.id })) }));
  assert.equal(cakeAnchor(full.map((s) => s.points), 0, full.length - 1), 0);
  const r = layerCake(full, [-50, 350, -50, 250, 30, 110], resolution);
  assert.equal(r.report.units[0].packageTop, true);
  assert.equal(r.report.units[0].unit, "Top of SA");
});
