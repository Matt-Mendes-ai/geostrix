// TASKS.csv #5238 — the block model and the surfaces end a unit where its slab does (#5237): the grid's bilinear tops carried a few cm of a
// seam a cell past its half-distance line, so blocks there were coded as the seam and its top and base surfaces stayed apart. Synthetic
// holes and numbers only.
import test from "node:test";
import assert from "node:assert/strict";
import { layerCake, refineSlabs, slabFactor, presenceOf } from "../src/lib/layerCake.js";
import { slabShell, meshVolume } from "../src/lib/unitVolumes.js";

// 4 x 3 vertical holes 250 m apart (as #5235's and #5237's tests): the seam US (unit 1) 1 m thick in DH-23-005 (-375, 0) and -006 (-125, 0),
// absent elsewhere
const holes = [];
for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) holes.push({ id: `DH-23-${String(holes.length + 1).padStart(3, "0")}`, x: -375 + 250 * i, y: 250 - 250 * j });
const zA = (x, y) => 50 - 0.02 * x + 0.01 * y, zS = (x, y) => zA(x, y) - 6;
const coal = (h) => (h.id === "DH-23-005" || h.id === "DH-23-006" ? 1 : 0);
const at = (f) => holes.map((h) => ({ x: h.x, y: h.y, z: f(h), hole_id: h.id }));
const zB = (h) => zS(h.x, h.y) - coal(h);
const specs = [{ meshName: "UA", points: at((h) => zA(h.x, h.y)) }, { meshName: "US", points: at((h) => zS(h.x, h.y)) },
  { meshName: "UB", points: at(zB) }, { meshName: "UC", points: at((h) => zB(h) - 20) }];
const presence = presenceOf(holes.map((h) => ({ x: h.x, y: h.y, v: coal(h) })));
// blocks 2 cm tall over the seam's depths, so a few cm of tail holds block centres
const EXT = [-562.5, 562.5, -387.5, 387.5, 25, 62], RES = [45, 31, 1850];

// the z of a mesh at (x, y): the face whose plan triangle holds it
const meshZ = (m, x, y) => {
  for (const [a, b, c] of m.faces) {
    const A = m.vertices[a], B = m.vertices[b], C = m.vertices[c];
    const d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
    if (Math.abs(d) < 1e-12) continue;
    const l0 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / d, l1 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / d, l2 = 1 - l0 - l1;
    if (l0 >= -1e-9 && l1 >= -1e-9 && l2 >= -1e-9) return l0 * A[2] + l1 * B[2] + l2 * C[2];
  }
  return NaN;
};

test("#5238 no block past the seam's half-distance line is coded as the seam", () => {
  const r = layerCake(specs, EXT, RES), { ids, labels } = r.block, us = labels.indexOf("US") + 1; // a unit's blocks: its label's index + 1 (unitShell)
  const [bx, by, bz] = RES, dx = (EXT[1] - EXT[0]) / bx, dy = (EXT[3] - EXT[2]) / by;
  let inside = 0, past = 0, worst = 1;
  for (let ix = 0; ix < bx; ix++) for (let iy = 0; iy < by; iy++) {
    const x = EXT[0] + (ix + 0.5) * dx, y = EXT[2] + (iy + 0.5) * dy, w = presence(x, y);
    for (let iz = 0; iz < bz; iz++) if (ids[ix * by * bz + iy * bz + iz] === us) { if (w < 0.5) { past++; worst = Math.min(worst, w); } else inside++; }
  }
  assert.ok(inside > 0, "the seam has blocks");
  assert.equal(past, 0, `${past} seam blocks past the line, up to ${((0.5 - worst) * 250).toFixed(1)} m`);
});

test("#5238 past the line the seam's top and base surfaces coincide, and they stay unbroken", () => {
  const r = layerCake(specs, EXT, RES), top = r.surfaces[1], base = r.surfaces[2];
  let n = 0, gap = 0;
  for (let x = -535; x <= 535; x += 9) for (let y = -360; y <= 360; y += 9) { // inside the grid's node centres
    if (presence(x, y) >= 0.5) continue;
    const d = meshZ(top, x, y) - meshZ(base, x, y);
    n++; gap = Math.max(gap, Math.abs(d));
  }
  assert.ok(n > 1000);
  assert.ok(gap < 1e-4, `the seam's top and base are up to ${gap.toFixed(3)} m apart past the line`);
  // the base's edge where it leaves the top is on the exact line, as the blocks and the slab read it: its points on the grid's edges
  const G = r.grid, N = G.nx * G.ny, X0 = base.vertices[0][0], Y0 = base.vertices[0][1], sx = base.vertices[1][0] - X0, sy = base.vertices[G.nx][1] - Y0;
  const whole = (v) => Math.abs(v - Math.round(v)) < 1e-6;
  let on = 0;
  for (let i = N; i < base.vertices.length; i++) {
    const [x, y] = base.vertices[i], u = (x - X0) / sx, v = (y - Y0) / sy;
    if (!(whole(u) || whole(v) || whole(u - Math.floor(u) + v - Math.floor(v)))) continue; // a centre a piece is fanned from
    on++;
    assert.ok(Math.abs(presence(x, y) - 0.5) < 1e-4, `a point of the edge ${(Math.abs(presence(x, y) - 0.5) * 250).toFixed(2)} m off the line`);
  }
  assert.ok(on >= 20, `${on} points on the line`);
  // no cracks: an edge used by one face only lies on the grid's outline
  for (const m of [top, base, r.surfaces[3]]) {
    const xs = m.vertices.map((v) => v[0]), ys = m.vertices.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const use = new Map();
    for (const f of m.faces) for (let e = 0; e < 3; e++) { const a = f[e], b = f[(e + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; use.set(k, (use.get(k) || 0) + 1); }
    const on = (v) => Math.abs(v[0] - x0) < 1e-6 || Math.abs(v[0] - x1) < 1e-6 || Math.abs(v[1] - y0) < 1e-6 || Math.abs(v[1] - y1) < 1e-6;
    for (const [k, c] of use) { const [a, b] = k.split(",").map(Number); if (c === 1) assert.ok(on(m.vertices[a]) && on(m.vertices[b]), `${m.name}: an open edge inside the grid`); else assert.equal(c, 2, `${m.name}: an edge used ${c} times`); }
  }
});

test("#5238 the seam's blocks and its slab agree within the block size", () => {
  // 12.5 m blocks, 5 cm tall: the tails made the blocks 3 % more than the slab; the slab's own nodes and the blocks' columns differ by under 1 %
  const res = [90, 62, 740], r = layerCake(specs, EXT, res), { ids, labels } = r.block, us = labels.indexOf("US") + 1; // a unit's blocks: its label's index + 1 (unitShell)
  const [bx, by, bz] = res, cell = ((EXT[1] - EXT[0]) / bx) * ((EXT[3] - EXT[2]) / by) * ((EXT[5] - EXT[4]) / bz);
  let count = 0;
  for (let i = 0; i < ids.length; i++) if (ids[i] === us) count++;
  const sl = refineSlabs(r.slabs, slabFactor(r.slabs, EXT, res)), s = slabShell(sl, 1), slab = Math.abs(meshVolume(s.positions, s.indices));
  assert.ok(Math.abs(count * cell - slab) < 0.01 * slab, `blocks ${(count * cell).toFixed(0)} m3, slab ${slab.toFixed(0)} m3`);
});

test("#5238 a seam that thins out ends in the blocks and the surfaces where its thickness spline is 0", () => {
  // logged in every hole, 2.5 m in the west to 0.1 m in the east holes (x = 375): the spline is that plane, 0 at x = 406.25 (#5237's test)
  const th = (h) => 2.5 - 0.0032 * (h.x + 375), zT = (h) => zS(h.x, h.y) - th(h);
  const sp = [specs[0], specs[1], { meshName: "UB", points: at(zT) }, { meshName: "UC", points: at((h) => zT(h) - 20) }];
  const r = layerCake(sp, EXT, RES), { ids, labels } = r.block, us = labels.indexOf("US") + 1;
  const [bx, by, bz] = RES, dx = (EXT[1] - EXT[0]) / bx;
  let past = 0;
  for (let ix = 0; ix < bx; ix++) { const x = EXT[0] + (ix + 0.5) * dx; if (x > 406.25) for (let i = ix * by * bz; i < (ix + 1) * by * bz; i++) if (ids[i] === us) past++; }
  assert.equal(past, 0, `${past} seam blocks east of x = 406.25`);
  let gap = 0;
  const G = r.grid, x1 = G.xmin + (G.nx - 0.5) * G.cellX, y1 = G.ymax - 0.5 * G.cellY, y0 = G.ymax - (G.ny - 0.5) * G.cellY; // the grid's node centres
  for (let x = 410; x <= x1; x += 7) for (let y = y0; y <= y1; y += 9) gap = Math.max(gap, Math.abs(meshZ(r.surfaces[1], x, y) - meshZ(r.surfaces[2], x, y)));
  assert.ok(gap < 1e-4, `the seam's top and base are up to ${gap.toFixed(3)} m apart east of x = 406.25`);
});
