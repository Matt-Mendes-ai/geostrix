// TASKS.csv #5990 (Matt, 2026-12-28: "Test then build the surface") — estimates whose search follows a surface: distances along it, across it six times over.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, estimateDenseGrid, crossValidate, unlimitedReach } from "../src/lib/estimation.js";
import { surfaceFrame, surfaceReachMask, ACROSS } from "../src/lib/surfaceFrame.js";
import { surfaceThroughOre, stiffnessOf, ORE_MIN_HOLES } from "../src/lib/oreSurface.js";
import { experimentalVariogram } from "../src/lib/variogram.js";
import { buildMeshQuery, closestPointOnMesh } from "../src/lib/meshQuery.js";

const rng = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
// a sheet z = h(x, y) on a grid
function sheet(h, { from = -300, to = 300, step = 20, flip = false } = {}) {
  const n = Math.round((to - from) / step) + 1, vertices = [], indices = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = from + i * step, y = from + j * step; vertices.push(x, y, h(x, y)); }
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { const a = i + n * j, b = a + 1, c = a + n, d = c + 1; for (const [k, t] of [[0, [a, b, d]], [1, [a, d, c]]]) indices.push(...(flip && (i + j + k) % 2 ? [t[0], t[2], t[1]] : t)); }
  return { vertices: Float64Array.from(vertices), indices: Uint32Array.from(indices) };
}
// upright holes on a grid, a sample every 3 m, the grade high near z = h(x, y)
function samples(h, { gap = 60, half = 200, down = 60, seed = 3, thick = 6 } = {}) {
  const u = rng(seed), out = [];
  for (let x = -half; x <= half; x += gap) for (let y = -half; y <= half; y += gap) { const X = x + 8 * u(), Y = y + 8 * u(), top = h(X, Y) + down; for (let k = 0; k < (2 * down) / 3; k++) { const z = top - 3 * k - 1.5; out.push({ x: X, y: Y, z, value: Math.abs(z - h(X, Y)) <= thick ? 2 + 3 * u() : 0.05 + 0.2 * u(), hole_id: `H${x}_${y}`, from: 3 * k, to: 3 * k + 3, length: 3 }); } }
  return out;
}
const bounds = { xmin: -150, xmax: 150, ymin: -150, ymax: 150, zmin: -60, zmax: 60 }, flat = () => 0, bend = (x) => 60 * Math.sin(x / 90);
const TREND = { basis: { major: { x: 1, y: 0, z: 0 }, semiMajor: { x: 0, y: 1, z: 0 }, minor: { x: 0, y: 0, z: 1 } }, scales: { major: 1, semiMajor: 1, minor: ACROSS } };

test("along a flat surface every method gives what a flat trend six times shorter across gives", () => {
  const pts = samples(flat), surface = sheet(flat, { flip: true });
  for (const method of ["idw2", "idw3", "nn", "mls", "ok"]) {
    const opts = { bounds, cellSize: { dx: 20, dy: 20, dz: 5 }, searchRadius: 90, minSamples: 2, maxSamples: 12, method, support: true, variogram: { model: "exponential", nugget: 0.2, sill: 1.5, range: 80 } };
    const a = estimateBlockModel(pts, { ...opts, trend: TREND }), b = estimateBlockModel(pts, { ...opts, surface });
    assert.equal(b.cells.length, a.cells.length, method); assert.ok(a.cells.length > 1000);
    let worst = 0; for (let i = 0; i < a.cells.length; i++) worst = Math.max(worst, Math.abs(a.cells[i].value - b.cells[i].value));
    assert.ok(worst < 1e-6, `${method}: ${worst}`);
  }
});

test("a surface past its edge goes on flat: the same numbers from a small sheet and a large one", () => {
  const pts = samples(flat), opts = { bounds, cellSize: 20, searchRadius: 90, minSamples: 2, method: "idw2" };
  const a = estimateBlockModel(pts, { ...opts, surface: sheet(flat) }).cells, b = estimateBlockModel(pts, { ...opts, surface: sheet(flat, { from: -60, to: 60 }) }).cells;
  assert.equal(a.length, b.length); assert.ok(a.every((c, i) => Math.abs(c.value - b[i].value) < 1e-6));
});

test("the blocks in reach are never too few, and the estimate is the same without the reach", () => {
  const pts = samples(bend), surface = sheet(bend), f = surfaceFrame(surface), R = 50, cell = { dx: 15, dy: 15, dz: 6 };
  const m = surfaceReachMask(pts, bounds, cell, R, f), P = pts.map((p) => f(p.x, p.y, p.z)); let missed = 0, held = 0;
  for (let iz = 0, i = 0; iz < m.nz; iz++) for (let iy = 0; iy < m.ny; iy++) for (let ix = 0; ix < m.nx; ix++, i++) { const q = f(bounds.xmin + (ix + 0.5) * m.dx, bounds.ymin + (iy + 0.5) * m.dy, bounds.zmin + (iz + 0.5) * m.dz), hit = P.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3]) <= R); if (hit) held++; if (hit && !m.mask[i]) missed++; }
  assert.equal(missed, 0); assert.ok(held > 500 && m.reach < 1.6 * held, `${m.reach} for ${held}`);
  const opts = { bounds, cellSize: cell, searchRadius: R, minSamples: 2, method: "idw2", surface }, a = estimateBlockModel(pts, opts), b = estimateBlockModel(pts, { ...opts, noReach: true });
  assert.deepEqual(a.cells.map((c) => c.value), b.cells.map((c) => c.value));
  const d = estimateDenseGrid(pts, { ...opts, minHoles: 1 }), e = estimateDenseGrid(pts, { ...opts, minHoles: 1, noReach: true });
  assert.deepEqual(d.values || d.data, e.values || e.data);
});

test("no search limit reaches every sample from every block", () => {
  const pts = samples(bend), surface = sheet(bend), f = surfaceFrame(surface), r = unlimitedReach([pts], bounds, null, surface), P = pts.map((p) => f(p.x, p.y, p.z));
  let far = 0; for (const x of [-150, 0, 150]) for (const y of [-150, 150]) for (const z of [-60, 60]) { const q = f(x, y, z); for (const p of P) far = Math.max(far, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3])); }
  assert.ok(far <= r && Number.isFinite(r));
});

test("on a bend the search along the surface estimates left-out holes better than a flat one", () => {
  const pts = samples(bend), opts = { searchRadius: 90, minSamples: 2, maxSamples: 12, method: "idw2", cellSize: 10 };
  const err = (o) => { const r = crossValidate(pts, { ...opts, ...o }); return r.actual.reduce((t, a, i) => t + Math.abs(a - r.estimate[i]), 0) / r.actual.length; };
  const along = err({ surface: sheet(bend) }), plane = err({ trend: TREND }); assert.ok(along < 0.7 * plane, `${along} against ${plane}`);
});

test("kriging along a surface is exponential, whatever model is asked for", () => {
  const pts = samples(bend), opts = { bounds, cellSize: 25, searchRadius: 90, minSamples: 2, method: "ok", surface: sheet(bend) }, v = { nugget: 0.2, sill: 1.5, range: 80 };
  const a = estimateBlockModel(pts, { ...opts, variogram: { ...v, model: "spherical" } }).cells, b = estimateBlockModel(pts, { ...opts, variogram: { ...v, model: "exponential" } }).cells;
  assert.ok(a.length > 200); assert.deepEqual(a.map((c) => c.value), b.map((c) => c.value));
});

test("the frame: the nearest point, whatever is asked before it, and offsets that agree across flipped triangles", () => {
  const s = sheet(bend, { flip: true }), f = surfaceFrame(s), g = surfaceFrame(s), q = buildMeshQuery(s.vertices, s.indices), u = rng(11), P = Array.from({ length: 400 }, () => [400 * u() - 200, 400 * u() - 200, 160 * u() - 80]);
  const a = P.map((p) => f(...p)); P.map((_, i) => P.length - 1 - i).forEach((i) => assert.ok(Math.hypot(...g(...P[i]).map((v, k) => v - a[i][k])) < 1e-9));
  P.forEach((p, i) => { const h = closestPointOnMesh(q, { x: p[0], y: p[1], z: p[2] }).distance; assert.ok(Math.abs(Math.abs(a[i][2]) / ACROSS - h) < 1e-6); if (h > 1) assert.equal(Math.sign(a[i][2]), Math.sign(p[2] - bend(p[0]))); });
});

test("the surface through the ore follows a bend, stays straight on a straight lode and says why it cannot be made", () => {
  for (const h of [bend, (x, y) => 0.4 * x + 0.2 * y]) { const O = surfaceThroughOre(samples(h), 1), f = surfaceFrame(O), e = []; for (let x = -180; x <= 180; x += 15) for (let y = -180; y <= 180; y += 15) e.push(Math.abs(f.offset(x, y, h(x, y)))); e.sort((p, q) => p - q); assert.ok(e[Math.floor(0.9 * e.length)] < 5, `${e[Math.floor(0.9 * e.length)]}`); assert.equal(O.left, 0); }
  const few = samples(flat).filter((p) => ["H-200_-200", "H-200_-140", "H-140_-200"].includes(p.hole_id)); assert.deepEqual(surfaceThroughOre(few, 1), { why: "few", holes: 3 }); assert.ok(few.length && ORE_MIN_HOLES === 5);
  const line = samples(flat).filter((p) => p.hole_id.endsWith("_-200")).map((p) => ({ ...p, y: -200 })); assert.equal(surfaceThroughOre(line, 1).why, "line");
  const Q = []; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) Q.push([60 * i, 60 * j, i % 2 ? 1 : -1]); assert.equal(stiffnessOf(Q, 60), 1000);
});

test("a second lode beside the first does not pull the surface over to it", () => {
  const u = rng(5), pts = samples(flat, { down: 90 }).map((p) => ({ ...p, value: Math.abs(p.z + 45) <= 6 ? 2 + 3.4 * u() : p.value })), O = surfaceThroughOre(pts, 1), f = surfaceFrame(O), z = [0, 60, 120].map((x) => f.offset(x, x / 2, 0));
  assert.ok(Math.max(...z) - Math.min(...z) < 4, z.join()); assert.ok(z.every((d) => Math.abs(d) < 4 || Math.abs(Math.abs(d) - 45) < 4));
});

test("a variogram of samples placed along a surface measures all four numbers", () => {
  const f = surfaceFrame(sheet(bend)), pts = samples(bend).map((p) => { const [x, y, z, s4] = f(p.x, p.y, p.z); return { ...p, x, y, z, s4 }; }), three = pts.map(({ s4, ...p }) => p);  
  const a = experimentalVariogram(pts, { lagDistance: 30, nLags: 6 }), b = experimentalVariogram(three, { lagDistance: 30, nLags: 6 }); let n = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z, pts[i].s4 - pts[j].s4), k = Math.round(d / 30); if (k === 2) n++; }
  assert.equal(a.bins[1].nPairs, n); assert.notEqual(b.bins[1].nPairs, n);
});
