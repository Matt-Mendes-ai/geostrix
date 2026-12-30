// TASKS.csv #5990 with #6052, #6053 and #6055 — a surface to follow, met by the rest of Grade estimation: the one-hole check makes a surface GeoStrix drew again without
// the hole; a drift by domain, blocks with no code, codes equally near and each hole's part are along a surface what they are without one. Made-up holes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crossValidate, estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";
import { checkColumns } from "../src/lib/estimationCells.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { oneHoleLine, oneHoleRecord, oneHoleRows, surfaceKnew } from "../src/lib/oneHole.js";
import { surfaceThroughOre } from "../src/lib/oreSurface.js";
import { ACROSS } from "../src/lib/surfaceFrame.js";

const rng = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
// upright holes 60 m apart through a bent sheet, a sample every 3 m; the richest hole stands on the crest
const bend = (x, y) => 45 * Math.sin(x / 70) + 20 * Math.cos(y / 80);
function samples({ half = 150, gap = 60, rich = 3 } = {}) {
  const u = rng(3), out = [];
  for (let x = -half; x <= half; x += gap) for (let y = -half; y <= half; y += gap) {
    const X = x + 8 * u(), Y = y + 8 * u(), h = bend(X, Y), top = h + 60, k0 = x === 90 && y === 30 ? rich : 1;
    for (let k = 0; k < 40; k++) { const z = top - 3 * k - 1.5; out.push({ x: X, y: Y, z, value: Math.abs(z - h) <= 5 ? k0 * (2 + 2 * u()) : 0.1 + 0.1 * u(), hole_id: `H${x}_${y}`, from: 3 * k, to: 3 * k + 3, length: 3 }); }
  }
  return out;
}
const pts = samples(), through = (p) => { const s = surfaceThroughOre(p, 1); return { vertices: s.vertices, indices: s.indices, across: ACROSS }; }, drawn = through(pts);
const box = { xmin: -160, xmax: 170, ymin: -160, ymax: 170, zmin: -90, zmax: 90 }, base = { bounds: box, cellSize: { dx: 15, dy: 15, dz: 10 }, method: "idw2", searchRadius: 90, minSamples: 2, maxSamples: 12, minHoles: 1, support: true };
const CUTS = [1, 2, 4], metal = (cells) => gradeTonnageTable(cells, { cutoffs: CUTS, density: 2.7, unit: "g/t" }).map((r) => r.metal);
function check(opts, points = pts) {
  const est = estimateBlockModel(points, opts), whole = metal(est.cells), asked = [];
  const estimate = async (kind, p, o, { checkOnly } = {}) => { asked.push(o); const r = estimateBlockModel(p, { ...o, columns: !!checkOnly }); return checkOnly ? { ...r, checkColumns: checkColumns(r.columns) } : r; };
  return { whole, asked, rows: () => oneHoleRows({ points, opts, grid: est.grid, trim: async (c) => c }, est.cells, { cells: est.cells, cutoffs: CUTS, whole, metal }, { estimate }) };
}
const without = (hole, surface, more = {}, points = pts) => metal(estimateBlockModel(points.filter((p) => p.hole_id !== hole), { ...base, ...more, surface }).cells);

test("the one-hole check estimates along the surface drawn without the hole, as by hand", async () => {
  const c = check({ ...base, surface: { ...drawn, made: { grade: 1 } } }), rows = await c.rows();
  let moved = 0;
  rows.forEach((r, i) => {
    assert.ok(r.hole != null);
    const again = without(r.hole, through(pts.filter((p) => p.hole_id !== r.hole)))[i], knew = without(r.hole, drawn)[i], pct = (m) => +(100 * (m / c.whole[i] - 1)).toFixed(1);
    assert.equal(r.changePct, pct(again)); assert.equal(r.surface, "again"); if (pct(knew) !== pct(again)) moved++;
  });
  assert.ok(moved > 0, "the surface that knew the hole gives other figures: the reason for all this"); assert.equal(surfaceKnew(rows), false);
});

test("a picked surface stays, and no surface is as it was: nothing more is asked or said", async () => {
  for (const surface of [drawn, undefined]) {
    const c = check({ ...base, surface }), rows = await c.rows();
    rows.forEach((r, i) => { assert.deepEqual(Object.keys(r), ["cutoff", "hole", "sharePct", "changePct"]); assert.equal(r.changePct, +(100 * (without(r.hole, surface)[i] / c.whole[i] - 1)).toFixed(1)); });
    assert.ok(c.asked.every((o) => o.leaveOut === undefined));
  }
});

test("it says so when the surface can't be drawn again: another element's ore, or too few holes left", async () => {
  const other = await check({ ...base, surface: { ...drawn, made: { grade: null } } }).rows(); assert.ok(other.every((r) => r.surface === "whole")); assert.equal(surfaceKnew(other), true);
  other.forEach((r, i) => assert.equal(r.changePct, +(100 * (without(r.hole, drawn)[i] / metal(estimateBlockModel(pts, { ...base, surface: drawn }).cells)[i] - 1)).toFixed(1)));
  const keep = new Set(["H-30_-30", "H30_-30", "H-30_30", "H30_30", "H90_30"]), few = pts.map((p) => (keep.has(p.hole_id) ? p : { ...p, value: 0.1 })), five = await check({ ...base, surface: { ...through(few), made: { grade: 1 } } }, few).rows();
  assert.ok(five.some((r) => r.hole != null)); assert.ok(five.filter((r) => r.hole != null).every((r) => r.surface === "whole"));
  const line = (rows) => oneHoleLine(oneHoleRecord(rows, { element: "Au", unit: "g/t", basis: "the whole model" }));
  assert.match(line(other), /the surface followed used every hole/); assert.match(line(await check({ ...base, surface: { ...drawn, made: { grade: 1 } } }).rows()), /the surface followed was drawn again without it/); assert.doesNotMatch(line(await check(base).rows()), /surface/);
});

// two codes, west and east of x = 5; the grade is each code's own straight trend
const coded = pts.map((p) => { const domain = p.x < 5 ? "A" : "B"; return { ...p, domain, value: domain === "A" ? 6 + 0.02 * p.z + 0.004 * p.x : 9 - 0.03 * p.z + 0.006 * p.y }; }), trendAt = (d, x, y, z) => (d === "A" ? 6 + 0.02 * z + 0.004 * x : 9 - 0.03 * z + 0.006 * y);
const vg = { model: "exponential", nugget: 0, sill: 1, range: 90 }, drifted = { ...base, method: "ok", variogram: vg, drift: "xyz", restrictToDomain: true, surface: drawn };

// the drift is held at its composites' range along each axis
const range = {}; for (const p of coded) { const r = (range[p.domain] ||= {}); for (const k of "xyz") r[k] = [Math.min(r[k]?.[0] ?? Infinity, p[k]), Math.max(r[k]?.[1] ?? -Infinity, p[k])]; }
const heldAt = (d, c) => trendAt(d, ...["x", "y", "z"].map((k) => Math.min(Math.max(c[k], range[d][k][0]), range[d][k][1])));

test("along a surface each domain keeps its own drift, taken at the real position: blocks, shell grid and hole-out", () => {
  const r = estimateBlockModel(coded, drifted); let n = 0; const seen = new Set();
  for (const c of r.cells) { const q = Math.min(...coded.map((p) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2)); if (q > 30 ** 2 || c.x < -140 || c.x > 140 || c.y < -140 || c.y > 140 || Math.abs(c.z) > 25) continue; seen.add(c.domain); n++; assert.ok(Math.abs(c.value - heldAt(c.domain, c)) < 1e-6, `${c.domain} ${c.x} ${c.y} ${c.z}: ${c.value}`); }
  assert.ok(n > 300 && seen.size === 2, `${n}`);
  const g = estimateDenseGrid(coded, drifted), at = (c) => Math.round((c.x - box.xmin) / 15 - 0.5) + g.nx * (Math.round((c.y - box.ymin) / 15 - 0.5) + g.ny * Math.round((c.z - box.zmin) / 10 - 0.5));
  for (const c of r.cells) assert.equal(g.values[at(c)], c.value);
  const cv = crossValidate(coded, { ...drifted, surface: { ...drawn, made: { grade: null } } }); let inside = 0; cv.actual.forEach((v, i) => { if (Math.abs(cv.xyz[3 * i]) < 60 && Math.abs(cv.xyz[3 * i + 1]) < 60 && cv.domains.logged[i] === cv.domains.used[i] && Math.abs(cv.xyz[3 * i + 2]) < 40) { inside++; assert.ok(Math.abs(cv.estimate[i] - v) < 1e-6); } }); assert.ok(inside > 50);
});

// a level surface is a level trend six times shorter across it: the same blocks, codes, ties and parts must come out
const flat = { vertices: Float64Array.from([-400, -400, 0, 400, -400, 0, 400, 400, 0, -400, 400, 0]), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]), across: ACROSS };
const level = { basis: { major: { x: 1, y: 0, z: 0 }, semiMajor: { x: 0, y: 1, z: 0 }, minor: { x: 0, y: 0, z: 1 } }, scales: { major: 1, semiMajor: 1, minor: ACROSS } };
const grid = []; { const u = rng(7); for (const [x, y] of [[0, 0], ...[-45, -15, 15, 45].flatMap((a) => [-60, -30, 0, 30, 60].map((b) => [a, b]))]) for (let k = -4; k <= 4; k++) grid.push({ hole_id: `G${x}_${y}`, x, y, z: 3 * k, length: 2, value: 0.2 + 5 * u(), domain: x === 0 ? null : x > 0 ? "A" : "B" }); }
const small = { bounds: { xmin: -65, xmax: 65, ymin: -65, ymax: 65, zmin: -13.5, zmax: 13.5 }, cellSize: { dx: 10, dy: 10, dz: 3 }, method: "idw2", searchRadius: 70, minSamples: 2, maxSamples: 12, minHoles: 1, support: true, columns: true };

test("codes equally near, and blocks with no code, are settled along a surface as they are along its plane", () => {
  for (const noCodeAsDomain of [false, true]) for (const more of [{}, { method: "nn" }, { method: "ok", variogram: vg }, { method: "ok", variogram: vg, drift: "z", noCodeAsDomain }]) {
    const o = { ...small, restrictToDomain: true, noCodeAsDomain, ...more }, a = estimateBlockModel(grid, { ...o, trend: level }), b = estimateBlockModel(grid, { ...o, surface: flat });
    assert.equal(b.domainTieBlocks, a.domainTieBlocks); assert.equal(b.noCodeBlocks, a.noCodeBlocks); assert.ok(a.domainTieBlocks > 0 && (noCodeAsDomain || a.noCodeBlocks > 0));
    assert.equal(b.columns.n, a.columns.n); for (let i = 0; i < a.columns.n; i++) { assert.equal(b.columns.x[i], a.columns.x[i]); assert.equal(b.columns.domain?.[i], a.columns.domain?.[i]); assert.ok(Math.abs(b.columns.value[i] - a.columns.value[i]) < 1e-6); }
    const turned = estimateBlockModel([...grid].reverse(), { ...o, surface: flat }); assert.equal(turned.columns.n, b.columns.n); assert.ok(b.columns.value.every((v, i) => Math.abs(v - turned.columns.value[i]) < 1e-9), "the order of the rows does not matter");
  }
});

test("each hole's part of a block along a surface: they add up to the metal the samples are credited with, on a sample too, and some blocks asked for are those of the whole run", () => {
  // two samples at one block's centre, of two holes: the block takes their mean, and each hole its share of that metal
  const spot = { x: -152.5 + 15 * 12, y: -152.5 + 15 * 9, z: -85 + 10 * 8 }, two = [{ ...spot, hole_id: "T1", length: 2, value: 6 }, { ...spot, hole_id: "T2", length: 1, value: 3 }], all = [...pts, ...two].map((p) => ({ ...p, domain: p.x < 5 ? "A" : "B" }));
  for (const [name, more] of Object.entries({ idw2: {}, nn: { method: "nn" }, "a drift by domain": { method: "ok", variogram: vg, drift: "xyz", restrictToDomain: true } })) {
    const o = { ...base, ...more, surface: drawn, columns: true }, r = estimateBlockModel(all, { ...o, byHole: true }), plain = estimateBlockModel(all, { ...o, carry: true }), b = r.byHole, of = new Map(), c = r.columns; let hit = -1;
    assert.deepEqual(c.value, plain.columns.value); assert.equal(b.start.length, c.n + 1);
    for (let i = 0; i < c.n; i++) { let t = 0; for (let k = b.start[i]; k < b.start[i + 1]; k++) { t += b.part[k]; const h = b.holes[b.hole[k]]; of.set(h, (of.get(h) || 0) + b.part[k] * c.value[i]); } assert.ok(Math.abs(t - 1) < 1e-9, name); if (Math.hypot(c.x[i] - spot.x, c.y[i] - spot.y, c.z[i] - spot.z) < 1e-9) hit = i; }
    const want = new Map(); all.forEach((p, i) => want.set(p.hole_id, (want.get(p.hole_id) || 0) + plain.carry[i])); for (const [h, v] of want) assert.ok(Math.abs(v - (of.get(h) || 0)) < 1e-6 * (1 + v), `${name} ${h}`);
    assert.ok(hit >= 0); const parts = Object.fromEntries(Array.from({ length: b.start[hit + 1] - b.start[hit] }, (_, k) => [b.holes[b.hole[b.start[hit] + k]], b.part[b.start[hit] + k]]));
    assert.ok(Math.abs(c.value[hit] - (name === "nn" ? c.value[hit] : 5)) < 1e-9, `${name}: ${c.value[hit]}`); assert.deepEqual(Object.keys(parts).sort(), ["T1", "T2"]); assert.ok(Math.abs(parts.T1 - 0.8) < 1e-9, `${name}: ${parts.T1}`);
    const { nx, ny } = r.grid, num = (i) => Math.round((c.x[i] - box.xmin) / 15 - 0.5) + nx * (Math.round((c.y[i] - box.ymin) / 15 - 0.5) + ny * Math.round((c.z[i] - box.zmin) / 10 - 0.5)), some = Array.from({ length: c.n }, (_, i) => i).filter((i) => i % 7 === 3), part = estimateBlockModel(all, { ...o, byHole: true, only: Uint32Array.from(some, num) });
    assert.deepEqual([...part.columns.value], some.map((i) => c.value[i]));
  }
});
