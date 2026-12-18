// TASKS.csv #5237 — a layer-cake seam's closed volume ended where its gridded thickness reached 0, and the grid's bilinear tops carry a few
// cm of seam a cell past where the seam ends: in plan the pinch-out edge was a staircase of the cake's cells. The slab is now cut where the
// seam ends: its half-distance line (#5235; the cake hands the slab the seam's picks and its nodes take q = 2 w - 1 from them, 0 on the
// line) and where its thickness spline is 0. Synthetic holes and numbers only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, refineSlabs, slabFactor, presenceOf, gridAt } from "../src/lib/layerCake.js";
import { slabShell, meshVolume } from "../src/lib/unitVolumes.js";
import { isMeshClosed } from "../src/lib/meshQuery.js";

// 4 x 3 vertical holes 250 m apart (as #5235's test); the seam US (unit 1) 1 m thick in DH-23-005 (-375, 0) and -006 (-125, 0), absent
// elsewhere, so it ends on the line through the midpoints to their neighbours
const holes = [];
for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: -375 + 250 * i, y: 250 - 250 * j });
const zA = (x, y) => 50 - 0.02 * x + 0.01 * y, zS = (x, y) => zA(x, y) - 6;
const coal = (h) => (h.id === "DH-23-005" || h.id === "DH-23-006" ? 1 : 0);
const at = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
const zB = (h) => zS(h.x, h.y) - coal(h);
const specs = [{ meshName: "UA", points: at((h) => zA(h.x, h.y)) }, { meshName: "US", points: at((h) => zS(h.x, h.y)) },
  { meshName: "UB", points: at(zB) }, { meshName: "UC", points: at((h) => zB(h) - 20) }];
const EXT = [-562.5, 562.5, -387.5, 387.5, -100, 100], RES = [69, 48, 20];
const presence = presenceOf(holes.map((h) => ({ x: h.x, y: h.y, v: coal(h) })));

const build = () => {
  const r = layerCake(specs, EXT, RES), sl = refineSlabs(r.slabs, slabFactor(r.slabs, EXT, RES));
  const s = slabShell(sl, 1);
  const P = s.positions, V = [];
  for (let i = 0; i < P.length; i += 3) V.push([P[i], P[i + 1], P[i + 2]]);
  return { r, sl, s, V };
};

test("#5237 the seam's pinch-out edge lies on the half-distance line, with no seam past it", () => {
  const { s, V } = build();
  assert.ok(isMeshClosed(s.positions, s.indices), "closed");
  // the presence is linear between the picks, 1/250 per metre: 0.004 is a metre
  let onLine = 0, worst = 1;
  for (const [x, y] of V) { const w = presence(x, y); worst = Math.min(worst, w); if (Math.abs(w - 0.5) < 0.004) onLine++; }
  assert.ok(worst > 0.5 - 0.004, `a slab vertex ${((0.5 - worst) * 250).toFixed(1)} m past the half-distance line`);
  assert.ok(onLine >= 20, `${onLine} vertices on the line`);
});

test("#5237 the slab keeps the seam's volume (within #5231's 1 %) and a unit with no pinch-out is unchanged", () => {
  const { r, sl, s } = build();
  // the cake's thickness where the seam is (on its side of the half-distance line), as a midpoint sum on a 2.5 m grid
  const g = r.slabs;
  assert.ok(g.presence?.[1] && sl.pinch?.[1], "the cake hands the slab the seam's picks, and its nodes get q");
  let ref = 0;
  const d = 2.5;
  for (let x = EXT[0] + d / 2; x < EXT[1]; x += d) for (let y = EXT[2] + d / 2; y < EXT[3]; y += d) {
    if (presence(x, y) >= 0.5) ref += (gridAt(g.tops[1], g, x, y) - gridAt(g.tops[2], g, x, y)) * d * d;
  }
  const vol = Math.abs(meshVolume(s.positions, s.indices));
  assert.ok(Math.abs(vol - ref) < 0.01 * ref, `${vol.toFixed(0)} m3 against ${ref.toFixed(0)}`);
  // UA (unit 0) is at every pick: no pinch-out, a full-box slab 6 m thick
  assert.equal(g.presence[0], null);
  const u = slabShell(sl, 0);
  assert.ok(isMeshClosed(u.positions, u.indices));
  assert.ok(Math.abs(Math.abs(meshVolume(u.positions, u.indices)) - 6 * 1125 * 775) < 1, "UA 6 m over the box");
});

test("#5237 a seam logged in every hole that thins out ends where its thickness spline is 0, with no seam past it", () => {
  // 2.5 m in the west to 0.1 m in the east holes (x = 375): the spline is that plane, 0 at x = 406.25, inside the box
  const th = (h) => 2.5 - 0.0032 * (h.x + 375), zT = (h) => zS(h.x, h.y) - th(h);
  const sp = [specs[0], specs[1], { meshName: "UB", points: at(zT) }, { meshName: "UC", points: at((h) => zT(h) - 20) }];
  const r = layerCake(sp, EXT, RES), sl = refineSlabs(r.slabs, slabFactor(r.slabs, EXT, RES)), s = slabShell(sl, 1);
  assert.ok(isMeshClosed(s.positions, s.indices), "closed");
  let east = -Infinity, onLine = 0;
  for (let i = 0; i < s.positions.length; i += 3) { const x = s.positions[i]; east = Math.max(east, x); if (Math.abs(x - 406.25) < 1) onLine++; }
  assert.ok(east < 406.25 + 1, `the slab reaches x = ${east.toFixed(1)}`);
  assert.ok(onLine >= 20, `${onLine} vertices on the line`);
});
