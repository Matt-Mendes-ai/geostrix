// TASKS.csv #5233 — a layer-cake seam logged in two holes of twelve (250 m apart) and absent in the other ten was modelled 0.05-0.11 m thick
// at absent holes and 0.95 m at the logged ones, and a 1-10 cm skirt spread it over half the box: its thickness was exact at the picks but
// kept on nodes at half the hole spacing and read bilinearly, and the spline through 1, 1 and ten 0s swung above 0 between the absent holes.
// Now the seam's thickness is 0 at every absent hole and its logged thickness where present (the geometry: the tops on the grid, as the
// slabs, meshes and block read them), it is 0 everywhere beyond the absent holes, and the model check reports each unit's thickness miss.
// Synthetic holes and numbers only (DH-23-0xx ids).
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, gridAt, presenceOf, cakeGrid, nearestSpacing, topsByHole, CAKE_MISS_M } from "../src/lib/layerCake.js";
import { slabShell } from "../src/lib/unitVolumes.js";
import { isMeshClosed } from "../src/lib/meshQuery.js";

// 4 x 3 vertical holes 250 m apart; tops TA (gently dipping), TS (the seam's top) 6 m under it, TB under the seam (1 m in DH-23-005 and -006,
// absent elsewhere: TB = TS there), TC 20 m under TB
const holes = [];
for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: -375 + 250 * i, y: 250 - 250 * j });
const seam = new Set(["DH-23-005", "DH-23-006"]);
const zA = (h) => 50 - 0.02 * h.x + 0.01 * h.y;
const coalSpecs = () => {
  const at = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
  const zS = (h) => zA(h) - 6, zB = (h) => zS(h) - (seam.has(h.id) ? 1 : 0);
  return [{ meshName: "UA", points: at(zA) }, { meshName: "US", points: at(zS) }, { meshName: "UB", points: at(zB) }, { meshName: "UC", points: at((h) => zB(h) - 20) }];
};
const EXT = [-562.5, 562.5, -387.5, 387.5, -100, 100], RES = [69, 48, 20];
const seamAt = (r, x, y) => gridAt(r.slabs.tops[1], r.grid, x, y) - gridAt(r.slabs.tops[2], r.grid, x, y);

test("#5233 a seam logged in 2 holes of 12 is its logged thickness there and 0 at every absent hole, as the grid gives it", () => {
  const r = layerCake(coalSpecs(), EXT, RES);
  for (const h of holes) {
    const t = seamAt(r, h.x, h.y);
    if (seam.has(h.id)) assert.ok(Math.abs(t - 1) <= CAKE_MISS_M, `${h.id}: ${t.toFixed(3)} m, logged 1 m`);
    else assert.ok(Math.abs(t) <= CAKE_MISS_M, `${h.id}: ${t.toFixed(3)} m, logged absent`);
  }
});

test("#5233 the seam stops at the absent holes: 0 everywhere beyond them, no skirt over the box", () => {
  const r = layerCake(coalSpecs(), EXT, RES);
  // the logged holes are at x = -375 / -125 on the middle row; the absent ring around them reaches x = 125 and y = +-250. East of x = 125 and
  // outside y = +-250, nothing.
  let n = 0, over = 0, beyond = 0;
  for (let j = 0; j < 100; j++) for (let i = 0; i < 100; i++) {
    const x = EXT[0] + ((i + 0.5) * (EXT[1] - EXT[0])) / 100, y = EXT[3] - ((j + 0.5) * (EXT[3] - EXT[2])) / 100, t = seamAt(r, x, y);
    n++; if (t > 0.001) over++;
    if ((x > 125 + r.grid.cellX || Math.abs(y) > 250 + r.grid.cellY) && t > 1e-4) beyond++;
  }
  assert.equal(beyond, 0, "no seam beyond the absent holes");
  assert.ok(over / n < 0.4, `seam over ${(100 * over / n).toFixed(1)} % of the box (the skirt was 56 %)`);
  // its slab is closed and ends inside the box
  const sh = slabShell(r.slabs, 1);
  assert.equal(isMeshClosed(sh.positions, sh.indices).closed, true);
  let xmax = -Infinity; for (let i = 0; i < sh.positions.length; i += 3) xmax = Math.max(xmax, sh.positions[i]);
  assert.ok(xmax < 125 + 2 * r.grid.cellX, `slab's east edge at x = ${xmax.toFixed(0)}`);
});

test("#5233 the model check reports each unit's thickness miss at its picks, in stack order", () => {
  const r = layerCake(coalSpecs(), EXT, RES), tm = r.report.thicknessMiss;
  assert.deepEqual(tm.map((m) => m.unit), ["UA", "US", "UB"]);
  for (const m of tm) { assert.equal(m.holes, 12); assert.ok(m.worst <= CAKE_MISS_M, `${m.unit}: ${m.worst}`); }
  // a unit whose three picks lie on a line has no spline: since #5234 a thickness along the line, so the check reports a few cm (it was
  // their mean, 1.5 m off)
  const line = holes.filter((h) => h.x === -375), specs = [
    { meshName: "UL", points: line.map((h, q) => ({ x: h.x, y: h.y, z: 30 + [1, 2.5, 4][q], hole_id: h.id })) },
    { meshName: "UM", points: holes.map((h) => ({ x: h.x, y: h.y, z: 30, hole_id: h.id })) },
    { meshName: "UN", points: holes.map((h) => ({ x: h.x, y: h.y, z: 10, hole_id: h.id })) },
  ];
  const miss = layerCake(specs, EXT, RES).report.thicknessMiss.find((m) => m.unit === "UL");
  assert.ok(miss && miss.worst <= CAKE_MISS_M, `UL misses ${miss?.worst} m (1, 2.5, 4 along the line)`);
});

test("#5233 the grid is finer only where the holes need it", () => {
  // every unit present everywhere, smooth: the grid stays at half the hole spacing
  const at = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
  const specs = [["UA", 0], ["US", 6], ["UB", 7], ["UC", 27]].map(([meshName, dz]) => ({ meshName, points: at((h) => zA(h) - dz) }));
  const spacing = nearestSpacing(specs.flatMap((s) => [...topsByHole(s.points).by.values()]));
  const half = cakeGrid(EXT, 128, spacing / 2), r = layerCake(specs, EXT, RES);
  assert.deepEqual([r.grid.nx, r.grid.ny], [half.nx, half.ny], "no finer than half the spacing");
  // the pinching seam: finer, within maxNodes
  const p = layerCake(coalSpecs(), EXT, RES);
  assert.ok(p.grid.nx > half.nx && p.grid.nx <= 128, `${p.grid.nx} x ${p.grid.ny}`);
  // capped by maxNodes: the run still goes, and the miss is reported, not hidden
  const c = layerCake(coalSpecs(), EXT, RES, { maxNodes: 8 });
  assert.ok(c.grid.nx <= 8);
  assert.ok(c.report.thicknessMiss.find((m) => m.unit === "US").worst > CAKE_MISS_M, "a coarse grid's miss is said");
});

test("#5233 presenceOf: 1 where a unit is logged, 0 where absent, linear between, the outline's beyond; null when everywhere", () => {
  assert.equal(presenceOf([{ x: 0, y: 0, v: 1 }, { x: 10, y: 0, v: 2 }, { x: 0, y: 10, v: 0.5 }]), null);
  assert.equal(presenceOf([{ x: 0, y: 0, v: 0 }, { x: 10, y: 0, v: 0 }, { x: 0, y: 10, v: 0 }])(3, 3), 0);
  const w = presenceOf([{ x: 0, y: 0, v: 1.2 }, { x: 100, y: 0, v: 0 }, { x: 0, y: 100, v: 0 }, { x: 100, y: 100, v: 0 }]);
  assert.equal(w(0, 0), 1); assert.equal(w(100, 0), 0); assert.equal(w(100, 100), 0);
  assert.ok(Math.abs(w(50, 0) - 0.5) < 1e-9, "halfway along an edge");
  assert.ok(Math.abs(w(25, 25) - 0.5) < 1e-9, "inside a triangle, linear");
  assert.ok(Math.abs(w(-40, 0) - 1) < 1e-9, "west of the outline: the nearest outline point's");
  assert.ok(Math.abs(w(50, -30) - 0.5) < 1e-9, "south of the outline: linear along its edge");
  assert.ok(Math.abs(w(150, 50)) < 1e-9);
  // picks in a line: the nearest pick's
  const l = presenceOf([{ x: 0, y: 0, v: 1 }, { x: 10, y: 0, v: 0 }, { x: 20, y: 0, v: 0 }]);
  assert.equal(l(1, 5), 1); assert.equal(l(18, -5), 0);
});
