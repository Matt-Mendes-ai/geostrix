// TASKS.csv #5543 — Grade estimation can measure heights from the ground or a modelled surface: the search runs on z - surface(x, y), for the samples and
// the block centres alike, while the blocks, their volumes and every reported distance stay in real coordinates. Where the surface gives no single
// height, nothing is guessed: the sample is left out, the block is not estimated, both are counted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { heightsPrint, heightsStale } from "../src/lib/heightsPrint.js";
import { heightsOfSurface, heightsOfGround, placeOnHeights, columnHeights, groundInOutline, heightsRefusal, blocksWithoutHeight, heightSurfaces } from "../src/lib/estimationHeights.js";
import { estimateBlockModel, crossValidate } from "../src/lib/estimation.js";
import { flatSearchTrend } from "../src/lib/estimationShape.js";
import { trendBasis, trendSearchScales } from "../src/lib/trend.js";
import { packPoints, unpackPoints } from "../src/lib/pointColumns.js";

function gridSurface(top, x0, x1, y0, y1, step) {
  const vertices = [], indices = [], nx = Math.round((x1 - x0) / step) + 1, ny = Math.round((y1 - y0) / step) + 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * step, y = y0 + j * step; vertices.push(x, y, top(x, y)); }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; indices.push(a, b, d, a, d, c); }
  return { vertices, indices };
}
const fold = (x) => 100 + 15 * Math.sin(x / 40);
// vertical holes 25 m apart, 2 m samples from 30 m above the surface to 30 m below; the grade depends on the depth below the fold alone
function drilled(top) {
  const pts = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 6; j++) {
    const x = 5 + i * 25, y = 5 + j * 25;
    for (let d = 0; d < 60; d += 2) { const z = top(x, y) + 29 - d, u = top(x, y) - z; pts.push({ hole_id: `DH-23-${i}${j}`, x, y, z, from: d, to: d + 2, length: 2, value: u > 0 && u < 8 ? 2 + (((i * 7 + j * 3 + d) % 5) / 10) : 0.1 }); }
  }
  return pts;
}
const bounds = { xmin: 0, xmax: 210, ymin: 0, ymax: 160, zmin: 56, zmax: 156 }, cellSize = { dx: 10, dy: 10, dz: 4 };
const flat = flatSearchTrend(60, 3), trend = { basis: trendBasis(flat), scales: trendSearchScales(flat) };
const base = { bounds, cellSize, method: "idw2", minSamples: 1, maxSamples: 16, minHoles: 2, materialHoles: true, support: true };
const key = (c) => `${c.x}|${c.y}|${c.z}`;

test("a surface's height: one, none outside it or where it is vertical, and more than one where it folds over itself", () => {
  const s = gridSurface(fold, 0, 200, 0, 100, 5), at = heightsOfSurface(s.vertices, s.indices);
  assert.ok(Math.abs(at(50, 40).z - fold(50)) < 1e-9);
  assert.deepEqual([at(-3, 40).z, at(-3, 40).why], [null, "none"]);
  const over = { vertices: [...s.vertices, 40, 40, 140, 80, 40, 140, 40, 80, 140], indices: [...s.indices, ...[0, 1, 2].map((k) => k + s.vertices.length / 3)] };
  const at2 = heightsOfSurface(over.vertices, over.indices);
  assert.deepEqual([at2(50, 50).z, at2(50, 50).why], [null, "many"], "neither the highest nor the nearest sheet is taken");
  assert.ok(Number.isFinite(at2(150, 50).z));
  const doubled = heightsOfSurface([...s.vertices, ...s.vertices.map((v, i) => (i % 3 === 2 ? v + 0.005 : v))], [...s.indices, ...s.indices.map((k) => k + s.vertices.length / 3)]);
  assert.ok(Number.isFinite(doubled(50, 50).z), "two copies half a centimetre apart are one height");
  const wall = heightsOfSurface([0, 0, 0, 0, 100, 0, 0, 50, 100], [0, 1, 2]);
  assert.deepEqual([wall(0, 50).z, wall(0, 50).why], [null, "none"], "a vertical face has no height to give");
});

test("the slope of the surface comes with its height, in degrees", () => {
  const s = gridSurface((x) => 500 - Math.tan((65 * Math.PI) / 180) * x, 0, 100, 0, 100, 10), at = heightsOfSurface(s.vertices, s.indices);
  assert.ok(Math.abs(at(33, 41).dip - 65) < 1e-6);
});

test("samples and block columns without a height are left out and counted, by reason and by hole", () => {
  const s = gridSurface(fold, 0, 120, -10, 200, 5), pts = drilled(fold), at = heightsOfSurface(s.vertices, s.indices), placed = placeOnHeights(pts, at);
  const out = pts.filter((p) => p.x > 120);
  assert.equal(placed.none, out.length); assert.equal(placed.many, 0);
  assert.deepEqual([...placed.holes].sort(), [...new Set(out.map((p) => p.hole_id))].sort());
  assert.equal(placed.points.length, pts.length - out.length);
  for (const p of placed.points) assert.equal(p.level, at(p.x, p.y).z);
  assert.equal(pts[0].level, undefined, "the caller's samples are not changed");
  const c = columnHeights(bounds, { nx: 21, ny: 16, dx: 10, dy: 10 }, at);
  assert.equal(c.level.length, 21 * 16); assert.equal(c.none, 9 * 16);
  assert.ok(Number.isNaN(c.level[12])); assert.equal(c.level[11], at(115, 5).z);
});

test("the ground's height: outside the collars' outline there is none, never an extrapolated one", () => {
  const at = heightsOfGround((x) => (x > 100 ? NaN : 50));
  assert.equal(at(10, 10).z, 50); assert.deepEqual([at(110, 10).z, at(110, 10).why], [null, "none"]);
});

function runs(o = {}, mesh = gridSurface(fold, -10, 220, -10, 200, 2)) {
  const at = heightsOfSurface(mesh.vertices, mesh.indices), pts = drilled(fold), placed = placeOnHeights(pts, at);
  const heights = columnHeights(bounds, { nx: 21, ny: 16, dx: 10, dy: 10 }, at);
  return { at, pts, placed, heights, run: (x = {}) => estimateBlockModel(placed.points, { ...base, trend, searchRadius: 60, heights, ...o, ...x }) };
}

test("each block equals the same search among samples moved to their distance from the surface; the block itself does not move", () => {
  const { at, placed, run } = runs(), r = run(), moved = placed.points.map(({ level, ...p }) => ({ ...p, z: p.z - level }));
  assert.ok(r.cells.length > 500);
  for (const c of r.cells.filter((_, i) => i % 97 === 0)) {
    const z = c.z - at(c.x, c.y).z, one = estimateBlockModel(moved, { ...base, trend, searchRadius: 60, bounds: { xmin: c.x - 5, xmax: c.x + 5, ymin: c.y - 5, ymax: c.y + 5, zmin: z - 2, zmax: z + 2 } }).cells[0];
    assert.ok(Math.abs(one.value - c.value) < 1e-9, key(c)); assert.equal(one.nSamples, c.nSamples);
    assert.ok(Number.isInteger((c.x - 5) / 10) && Number.isInteger((c.z - 58) / 4), "on the grid of the box");
  }
});

test("on a folded body the grade follows the fold; at sea level the same search cuts across it", () => {
  // the share of the body's own blocks that come out as ore: a level search misses ore (what it does call ore is mostly right)
  const { pts, run } = runs(), found = (cells) => { const v = new Map(cells.map((c) => [key(c), c.value])); let n = 0, k = 0; for (let x = 15; x < 200; x += 10) for (let y = 15; y < 150; y += 10) for (let z = 58; z < 156; z += 4) { const u = fold(x) - z; if (u > 1 && u < 7) { n++; if (v.get(`${x}|${y}|${z}`) >= 1) k++; } } return k / n; };
  const on = found(run().cells), level = found(estimateBlockModel(pts, { ...base, trend, searchRadius: 60 }).cells);
  assert.ok(on > 0.95, `on the fold ${on}`); assert.ok(level < on - 0.2, `at sea level ${level}`);
});

test("the blocks in reach are found in the surface's frame: the same blocks with and without the mask, for a flat search and a sphere", () => {
  for (const o of [{}, { trend: undefined, searchRadius: 25 }]) {
    const { run } = runs(o), a = run(), b = run({ noReach: true });
    assert.deepEqual(a.cells.map((c) => [key(c), c.value]), b.cells.map((c) => [key(c), c.value]));
    assert.ok(a.cells.length > 300);
  }
});

test("a block column without a height is not estimated, with a mask and without", () => {
  const { run } = runs({}, gridSurface(fold, -10, 120, -10, 200, 2));
  for (const x of [{}, { noReach: true }, { noReach: true, searchRadius: null, trend: undefined }]) { const c = run(x).cells; assert.ok(c.length > 0); assert.ok(c.every((q) => q.x < 120)); }
});

test("distances and the heights of the samples used are real metres", () => {
  const { pts, run } = runs(), c = run().cells.find((q) => q.value > 1 && q.nearestSampleM > 0), d = Math.min(...pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)));
  assert.ok(c.nearestSampleM >= d - 1e-9 && c.nearestSampleM < 70);
});

test("the hole-out check takes each sample's own height, and scores a folded body better than at sea level", () => {
  const { pts, placed, heights } = runs(), o = { ...base, trend, searchRadius: 60 };
  const on = crossValidate(placed.points, { ...o, heights }), level = crossValidate(pts, o);
  assert.ok(on.n > 500); assert.ok(on.rmse < 0.7 * level.rmse, `${on.rmse} against ${level.rmse}`);
  assert.ok(pts.some((p) => p.x === on.xyz[0] && p.z === on.xyz[2]), "its positions are the real ones");
});

test("kriging with a drift: the drift stays on real elevation", () => {
  const { run } = runs({ method: "ok", variogram: { model: "spherical", nugget: 0, sill: 1, range: 60 }, drift: "z" });
  const r = run(), z = r.drift.range.z; assert.ok(z[0] > 50 && z[1] < 150 && z[1] - z[0] > 60);
});

test("a height grid that is not this block grid's is refused, and the height survives the worker's packing", () => {
  const { placed, run, heights } = runs();
  assert.throws(() => run({ heights: { level: heights.level.slice(1) } }), /heights/i);
  assert.equal(unpackPoints(packPoints(placed.points))[3].level, placed.points[3].level);
});

test("the ground from the collars ends at their outline, not at the box around them", () => {
  const at = heightsOfGround(groundInOutline(() => 70, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }]));
  assert.equal(at(20, 20).z, 70); assert.equal(at(80, 80).z, null);
  assert.equal(heightsOfGround(groundInOutline(() => 70, [{ x: 0, y: 0 }, { x: 100, y: 0 }]))(50, 0).z, null, "two collars have no outline");
});

test("a run is refused when over half the samples have no height, or over half its columns are steep", () => {
  const cols = (o) => ({ level: { length: 100 }, none: 0, many: 0, steep: 0, ...o }), pts = (n) => ({ points: { length: n }, none: 0, many: 0 });
  assert.equal(heightsRefusal({ ...pts(50), none: 30, many: 20 }, cols()), null, "half is not over half");
  assert.equal(heightsRefusal({ ...pts(49), none: 31, many: 20 }, cols()), "samples");
  assert.equal(heightsRefusal(pts(50), cols({ steep: 50 })), null);
  assert.equal(heightsRefusal(pts(50), cols({ none: 40, steep: 31 })), "steep", "of the columns that have a height");
});

test("the blocks lost to missing heights are those in reach of a sample, inside the run's own limits", async () => {
  const { pts, heights } = runs({}, gridSurface(fold, -10, 120, -10, 200, 2)), o = { bounds, cellSize, searchRadius: 60, trend, level: heights.level };
  const { lost: all, reached: whole } = await blocksWithoutHeight(pts, o), { lost: under } = await blocksWithoutHeight(pts, o, (p) => p.z < 100), cells = estimateBlockModel(pts, { ...base, minHoles: 1, materialHoles: false, trend, searchRadius: 60 }).cells, reached = cells.filter((c) => c.x > 120);
  const near = (a, b) => a >= b && a <= 1.01 * b; // the samples of a hole are joined into lines, so a block between two of them counts too
  assert.ok(near(all, reached.length), `${all} ${reached.length}`); assert.ok(near(whole, cells.length), `${whole} ${cells.length}`); assert.ok(near(under, reached.filter((c) => c.z < 100).length)); assert.ok(under > 0 && under < all);
  assert.deepEqual(await blocksWithoutHeight(pts, { ...o, level: heights.level.map(() => 1) }), { lost: 0, reached: 0 });
});

test("only open surfaces are offered, and the print tells a changed or removed one from the same one read back", () => {
  const s = { id: "a", ...gridSurface(fold, 0, 40, 0, 40, 10) }, box = { id: "b", vertices: [0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10], indices: [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2] };
  assert.deepEqual(heightSurfaces([s, box, { id: "c" }, null]).map((x) => x.id), ["a"]);
  const p = (surfaces, x = {}) => heightsPrint("surface:a", { surfaces, ...x }), one = p([s]);
  assert.equal(p([{ ...s, vertices: Float64Array.from(s.vertices) }]), one, "saved and opened again");
  const moved = [...s.vertices]; moved[2] += 0.5;
  assert.notEqual(p([{ ...s, vertices: moved }]), one); assert.equal(p([box]), null, "removed");
  const c = [{ x: 0, y: 0, z: 5 }], g = heightsPrint("ground", { collars: c }); assert.equal(heightsPrint("ground", { collars: [{ x: 0, y: 0, z: 5, name: "n" }] }), g); assert.notEqual(heightsPrint("ground", { collars: [{ x: 0, y: 0, z: 6 }] }), g);
});

test("a model's heights are out of date once their surface changed or went, and a terrain loaded later does not touch a ground from the collars", () => {
  const collars = [{ x: 0, y: 0, z: 5 }], terrain = { bbox: [0, 0, 1, 1], gridW: 2, gridH: 2, elevations: [1, 2, 3, 4] }, s = { id: "a", ...gridSurface(fold, 0, 40, 0, 40, 10) };
  const now = { surfaces: [s], terrain: null, collars }, rec = (from, x = now) => ({ from, print: heightsPrint(from, x) });
  assert.equal(heightsStale(rec("surface:a"), now), false); assert.equal(heightsStale(rec("surface:a"), { ...now, surfaces: [] }), true);
  assert.equal(heightsStale(rec("ground"), { ...now, terrain }), false); assert.equal(heightsStale(rec("ground"), { ...now, collars: [{ x: 0, y: 0, z: 6 }] }), true);
  const t = rec("ground", { ...now, terrain }); assert.equal(heightsStale(t, { ...now, terrain }), false); assert.equal(heightsStale(t, now), true);
  assert.equal(heightsStale(undefined, now), false, "sea level");
});
