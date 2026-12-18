// TASKS.csv #5236 — where the ground cut a layer-cake seam's closed volume, the slab's edge was a sawtooth of node-sized steps (a staircase of
// 50 m steps in plan on the coal case): each node's roof and floor were clamped to the ground and whole grid triangles were drawn, so beyond
// the line where the seam's floor meets the ground the slab ran on as a wedge to the next node. Now each grid triangle is cut along that line
// (and split where the roof meets the ground): the edge lies on the ground line, the solid stays closed, and its volume is the seam's below
// the ground. Synthetic planes only.
import test from "node:test";
import assert from "node:assert/strict";
import { slabShell, meshVolume } from "../src/lib/unitVolumes.js";
import { isMeshClosed } from "../src/lib/meshQuery.js";

// 20 x 14 nodes, 10 m cells: a box 200 x 140 m, node (i, j) at x = 5 + 10 i, y = 135 - 10 j. The fields are held at the edge nodes out to the
// box (as layerCake's grids are), so the reference reads them at the point clamped to the nodes' range.
const NX = 20, NY = 14, CELL = 10;
const cx = (x) => Math.min(195, Math.max(5, x)), cy = (y) => Math.min(135, Math.max(5, y));
// a 2 m seam dipping east; the ground rising north-east, oblique to the grid: the floor meets it along 0.06 x + 0.02 y = 5 (x = 83 m at the
// south edge, 37 m at the north), the roof along 0.06 x + 0.02 y = 7
const T = (x, y) => 5 - 0.05 * cx(x), B = (x, y) => T(x, y) - 2, G = (x, y) => -2 + 0.01 * cx(x) + 0.02 * cy(y);
const field = (f) => { const a = new Float32Array(NX * NY); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) a[j * NX + i] = f(5 + CELL * i, 135 - CELL * j); return a; };
const slab = () => ({ nx: NX, ny: NY, xmin: 0, ymax: NY * CELL, cellX: CELL, cellY: CELL, tops: [field(T), field(B), field((x, y) => B(x, y) - 30)], ground: field(G), zmin: -100, zmax: 100 });

test("#5236 the ground cuts a seam along the ground line: no vertex beyond it, the edge on it, closed", () => {
  const sh = slabShell(slab(), 0), p = sh.positions;
  assert.equal(isMeshClosed(p, sh.indices).closed, true, "closed");
  let beyond = 0, onLine = 0, worst = 0;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], gap = B(x, y) - G(x, y); // > 0: the floor above the ground, no seam there
    if (gap > 0.02) beyond++;
    if (Math.abs(z - G(x, y)) < 0.02 && Math.abs(z - B(x, y)) < 0.02) { onLine++; worst = Math.max(worst, Math.abs(gap)); }
  }
  assert.equal(beyond, 0, `${beyond} vertices beyond the ground line (the sawtooth)`);
  assert.ok(onLine >= NY, `the edge: ${onLine} vertices on the ground line`);
  // every vertex on the roof or the floor as the fields give them: the roof at the top or the ground, whichever is lower
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], roof = Math.min(T(x, y), G(x, y)), floor = B(x, y);
    assert.ok(Math.abs(z - roof) < 0.01 || Math.abs(z - floor) < 0.01, `vertex (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(3)}) on neither`);
  }
});

test("#5236 the cut seam's volume is the seam below the ground", () => {
  const sh = slabShell(slab(), 0);
  let ref = 0; const n = 1000, m = 700, dA = (200 / n) * (140 / m);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * (200 / n), y = (j + 0.5) * (140 / m); ref += Math.max(0, Math.min(T(x, y), G(x, y)) - B(x, y)) * dA; }
  const v = meshVolume(sh.positions, sh.indices);
  assert.ok(Math.abs(v - ref) / ref < 0.00005, `${v.toFixed(1)} m3 against ${ref.toFixed(1)} m3`);
});

test("#5236 the unit under the seam is cut along its own ground line and still closed; a slab the ground does not reach is as before", () => {
  const s = slab(), low = slabShell(s, 1); // 30 m under the seam: the ground cuts its roof (the seam's floor) only
  assert.equal(isMeshClosed(low.positions, low.indices).closed, true);
  for (let i = 0; i < low.positions.length; i += 3) assert.ok(low.positions[i + 2] <= G(low.positions[i], low.positions[i + 1]) + 0.01, "under the ground");
  // no ground: the whole box, vertices only at the nodes and the ring
  const flat = slabShell({ ...s, ground: undefined }, 0);
  assert.ok(Math.abs(meshVolume(flat.positions, flat.indices) - 200 * 140 * 2) < 1e-3);
  assert.equal(flat.positions.length / 3, 2 * (NX + 2) * (NY + 2));
});
