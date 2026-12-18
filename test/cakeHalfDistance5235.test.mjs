// TASKS.csv #5235 — a layer-cake seam logged in one hole and absent in the next ended at the absent hole (#5233's presence ramp reached 0
// there). Matt's decision: it ends halfway between them, the half-distance convention of coal modelling. Logged holes keep their logged
// thickness, absent holes stay at 0, a unit logged at every pick is unchanged. Synthetic holes and numbers only (DH-23-0xx ids).
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, gridAt, CAKE_MISS_M } from "../src/lib/layerCake.js";

// 4 x 3 vertical holes 250 m apart; tops TA (gently dipping), TS 6 m under it, TB under the seam (1 m in DH-23-005 at (-375, 0) and -006
// at (-125, 0), absent elsewhere: TB = TS there), TC 20 m under TB
const holes = [];
for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: -375 + 250 * i, y: 250 - 250 * j });
const zA = (x, y) => 50 - 0.02 * x + 0.01 * y, zS = (x, y) => zA(x, y) - 6;
const specsFor = (seam) => {
  const at = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
  const zB = (h) => zS(h.x, h.y) - (seam(h) || 0);
  return [{ meshName: "UA", points: at((h) => zA(h.x, h.y)) }, { meshName: "US", points: at((h) => zS(h.x, h.y)) },
    { meshName: "UB", points: at(zB) }, { meshName: "UC", points: at((h) => zB(h) - 20) }];
};
const coal = (h) => (h.id === "DH-23-005" || h.id === "DH-23-006" ? 1 : 0);
const EXT = [-562.5, 562.5, -387.5, 387.5, -100, 100], RES = [69, 48, 20];
// the fields themselves at a place: the unit just under the seam's top (3 = the seam, 4 = under it) tells whether the seam is thicker than 2 mm
const seamThere = (specs, pts) => layerCake(specs, EXT, RES, { evalPts: pts.map(([x, y]) => [x, y, zS(x, y) - 0.002]) }).evaluated.map((id) => id === 3);

test("#5235 the seam ends halfway between a logged hole and its absent neighbours, not at them", () => {
  // DH-23-006 (-125, 0) logged, -007 (125, 0) absent: the midpoint is (0, 0). -006 and -002 (-125, 250): (-125, 125). -006 and -010
  // (-125, -250): (-125, -125).
  const inside = [[-10, 0], [-60, 0], [-125, 110], [-125, -110], [-375, 0], [-125, 0], [-250, 60]];
  const outside = [[0, 0], [10, 0], [60, 0], [-125, 125], [-125, 140], [-125, -140], [-375, 135], [125, 0], [200, 200]];
  const got = seamThere(specsFor(coal), [...inside, ...outside]);
  inside.forEach((p, q) => assert.equal(got[q], true, `seam at (${p})`));
  outside.forEach((p, q) => assert.equal(got[inside.length + q], false, `no seam at (${p})`));
});

test("#5235 logged holes keep their logged thickness, absent holes 0, on the grid; the miss stays within tolerance", () => {
  const r = layerCake(specsFor(coal), EXT, RES), t = (x, y) => gridAt(r.slabs.tops[1], r.grid, x, y) - gridAt(r.slabs.tops[2], r.grid, x, y);
  for (const h of holes) assert.ok(Math.abs(t(h.x, h.y) - coal(h)) <= CAKE_MISS_M, `${h.id}: ${t(h.x, h.y).toFixed(3)} m, logged ${coal(h)} m`);
  for (const m of r.report.thicknessMiss) assert.ok(m.worst <= CAKE_MISS_M, `${m.unit}: ${m.worst}`);
  // on the grid too, nothing east of the midpoints (a cell's bilinear spread allowed)
  for (let x = r.grid.cellX; x < 560; x += 7) assert.ok(t(x, 0) < 1e-4, `seam at x = ${x}: ${t(x, 0)}`);
});

test("#5235 a seam logged at every pick is unchanged by the pinch-out rule", () => {
  const th = (h) => 1 + 0.002 * (h.x + 375) + 0.001 * h.y;
  const r = layerCake(specsFor(th), EXT, RES), t = (x, y) => gridAt(r.slabs.tops[1], r.grid, x, y) - gridAt(r.slabs.tops[2], r.grid, x, y);
  for (const h of holes) assert.ok(Math.abs(t(h.x, h.y) - th(h)) < 1e-6, `${h.id}`);
  // between the holes: the plane the picks lie on, no ramp
  for (const [x, y] of [[0, 0], [-250, 125], [250, -125]]) assert.ok(Math.abs(t(x, y) - th({ x, y })) < 1e-6, `(${x}, ${y}): ${t(x, y)}`);
});
