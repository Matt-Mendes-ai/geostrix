// TASKS.csv #5265 (found in #5264, study #5256) — a fault block with fewer than 3 picks of a top took that top from every block's picks,
// unoffset, so the block's tops sat one throw off (45 m on the study's north-east block). Now the cake's anchor (the top fitted on heights)
// comes from the neighbouring block across the fault with the most picks, moved by the step measured at the sparse block's own picks near
// that fault; with no step to measure, today's rule. Made-up holes, units and faults only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake } from "../src/lib/layerCake.js";

const D = Math.PI / 180;
const box = [0, 2000, 0, 2000, 0, 500];
const topAt = (r, name, x, y, R = 75) => { // the modelled top about (x, y): the mean of its mesh's vertices within R
  const s = r.surfaces.find((q) => q.name === name);
  let sum = 0, n = 0;
  for (const [vx, vy, vz] of s.vertices) if (Math.hypot(vx - x, vy - y) < R) { sum += vz; n++; }
  return n ? sum / n : NaN;
};

// a normal fault striking north through the box (x = 1000 at z = 400, dipping 70 east), the east side 40 m down; two tops gently dipping
// north (300 and 250 at y = 0, 2 m per 100 m). The west is drilled every 200 m; the east has only the holes given in `east` (x, y), so
// each east top has fewer than 3 picks there
const T = 40, fx = (z) => 1000 + (400 - z) / Math.tan(70 * D), lvl = (z0, y) => z0 - 0.02 * y;
function sparseCase(east) {
  const pts = [[], []];
  for (let x = 100; x < 1000; x += 200) for (let y = 100; y < 2000; y += 200) [300, 250].forEach((z0, k) => { if (x < fx(lvl(z0, y))) pts[k].push({ x, y, z: lvl(z0, y), hole_id: `DH-W-${x}-${y}` }); });
  for (const [x, y] of east) [300, 250].forEach((z0, k) => pts[k].push({ x, y, z: lvl(z0, y) - T, hole_id: `DH-E-${x}-${y}` }));
  const specs = [{ meshName: "Top of B", points: pts[0], orientations: [] }, { meshName: "Top of C", points: pts[1], orientations: [] }];
  const ev = Array.from({ length: 21 }, (_, i) => i * 100).map((y) => ({ x: fx(380), y, z: 380 }));
  const fault = { meshName: "Fault A", points: ev, orientations: [{ ...ev[10], dip: 70, azimuth: 90, polarity: 1 }] };
  return layerCake(specs, box, [40, 40, 20], { faults: [fault] });
}

test("a block with two picks per top near the fault: its tops are the west's moved down by the measured step", () => {
  const r = sparseCase([[1150, 700], [1200, 1300]]);
  assert.ok(!r.error, r.error);
  for (const [name, z0] of [["Top of B", 300], ["Top of C", 250]]) {
    for (const [x, y] of [[1700, 300], [1700, 1000], [1800, 1700]]) { // far from the east picks, where all picks unoffset gave the west's level
      const z = topAt(r, name, x, y), want = lvl(z0, y) - T;
      assert.ok(Math.abs(z - want) < 4, `${name} at ${x}, ${y}: ${z.toFixed(1)}, true ${want.toFixed(1)}`);
    }
    const w = topAt(r, name, 500, 1000);
    assert.ok(Math.abs(w - lvl(z0, 1000)) < 2, `${name} west: ${w.toFixed(1)}`);
  }
  // said: the anchor's sparse block, the block it came from and the step
  const moved = r.report.blocks.fromAll.filter((f) => f.from);
  assert.ok(moved.length >= 1 && moved.every((f) => Math.abs(f.stepM + T) < 3), JSON.stringify(r.report.blocks.fromAll));
});

test("a block whose picks are far from the fault: no step to measure, today's rule (all picks)", () => {
  const near = sparseCase([[1150, 700], [1200, 1300]]), far = sparseCase([[1900, 300], [1900, 1700]]);
  assert.ok(!far.error, far.error);
  assert.ok(far.report.blocks.fromAll.length > 0 && far.report.blocks.fromAll.every((f) => !f.from), JSON.stringify(far.report.blocks.fromAll));
  assert.ok(near.report.blocks.fromAll.some((f) => f.from));
});

test("every block well drilled: nothing moved, the report as before", () => {
  const east = [];
  for (let x = 1300; x < 2000; x += 200) for (let y = 100; y < 2000; y += 400) east.push([x, y]);
  const r = sparseCase(east);
  assert.ok(!r.error, r.error);
  assert.deepEqual(r.report.blocks.fromAll, []);
  const z = topAt(r, "Top of B", 1700, 1000);
  assert.ok(Math.abs(z - (lvl(300, 1000) - T)) < 2, `east ${z.toFixed(1)}`);
});
