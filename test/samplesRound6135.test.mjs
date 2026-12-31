// TASKS.csv #6135 (Matt, 2026-12-31: "Add the test") — a block between holes along east, north and up can still have every sample on one side of a tilted plane: it was counted as
// interpolated. The samples' outline is now held against the block, exactly. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { samplesTouchBlock, blockHalfEdges } from "../src/lib/samplesRound.js";
import { estimateBlockModel, estimateDenseGrid } from "../src/lib/estimation.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { trendBasis, trendSearchScales } from "../src/lib/trend.js";
import { surfaceFrame } from "../src/lib/surfaceFrame.js";

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const box = (x, y, z) => [[x, 0, 0], [0, y, 0], [0, 0, z]];
const P = (x, y, z, h, more = {}) => ({ x, y, z, value: 2, hole_id: h, length: 2, from: 0, to: 2, ...more });
const four = [[30, 30], [30, -30], [-30, 30], [-30, -30]];
const tilted = four.flatMap(([x, y], i) => [-3, 3].map((d) => P(x, y, 0.5 * x + 10 + d, `T${i}`))); // every sample 5.5 m or more over the plane z = x / 2
const around = four.flatMap(([x, y], i) => [-3, 3].map((z) => P(x, y, z, `A${i}`)));
const one = { method: "idw2", support: true, searchRadius: 100, minSamples: 3, maxSamples: 12, minHoles: 2, cellSize: { dx: 2, dy: 2, dz: 2 }, bounds: { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -1, zmax: 1 } };

test("the outline against the block: as 4,000 directions find it, never less", () => {
  const D = Array.from({ length: 4000 }, (_, i) => { const z = 1 - (2 * i + 1) / 4000, a = i * 2.399963, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; });
  const h = [3, 2, 1.5];
  let apart = 0, touch = 0;
  for (let t = 0; t < 300; t++) {
    const n = 4 + Math.floor(rnd() * 30), o = [0, 1, 2].map(() => rnd() * 50 - 25), flat = t % 3 ? 1 : 0.02, Q = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) { Q[3 * i] = o[0] + (rnd() - 0.5) * 60; Q[3 * i + 1] = o[1] + (rnd() - 0.5) * 60; Q[3 * i + 2] = o[2] + (rnd() - 0.5) * 60 * flat; }
    let gap = -Infinity; // the widest gap any of the directions finds; under 0: they overlap along it
    for (const d of D) { let m = Infinity; for (let i = 0; i < n; i++) m = Math.min(m, Q[3 * i] * d[0] + Q[3 * i + 1] * d[1] + Q[3 * i + 2] * d[2]); gap = Math.max(gap, m - h[0] * Math.abs(d[0]) - h[1] * Math.abs(d[1]) - h[2] * Math.abs(d[2])); }
    const got = samplesTouchBlock(Q, n, box(...h));
    if (gap > 1e-4) { assert.equal(got, false, `case ${t}: ${gap} m apart`); apart++; } else if (gap < -2) { assert.equal(got, true, `case ${t}`); touch++; } // between them the directions are too coarse to tell
  }
  assert.ok(apart > 50 && touch > 50, `${apart} apart, ${touch} touching`);
  assert.equal(samplesTouchBlock(new Float64Array(0), 0, box(1, 1, 1)), false);
  assert.equal(samplesTouchBlock(Float64Array.of(0.5, 0, 0), 1, box(1, 1, 1)), true); // a sample in the block
});

test("eight samples over a tilted plane do not surround the block under it; the same holes round it do", () => {
  const t = estimateBlockModel(tilted, one), a = estimateBlockModel(around, one);
  assert.equal(t.cells[0].support, "interpolated"); assert.equal(t.cells[0].oneSided, true); assert.equal(t.supportCounts.oneSided, 1);
  assert.equal(a.cells[0].support, "interpolated"); assert.equal(a.cells[0].oneSided, undefined);
  assert.equal(t.cells[0].value, 2);
  const row = (r) => gradeTonnageTable(r.cells, { cutoffs: [1], density: 3, interpolatedOnly: true })[0].blocks;
  assert.equal(row(t), 0); assert.equal(row(a), 1);
  assert.equal(estimateDenseGrid(tilted, one).supportCounts.oneSided, 1); // the grade shell's grid: the same rule
});

const rad = Math.PI / 180, incl = (x0, y0, id) => Array.from({ length: 80 }, (_, k) => { const d = 2 * k + 1; return P(x0 - d * Math.cos(60 * rad), y0, -d * Math.sin(60 * rad), id, { value: 1 + (k % 5) }); });
const pair = { method: "idw2", support: true, searchRadius: 60, minSamples: 1, maxSamples: 16, minHoles: 2, cellSize: { dx: 10, dy: 10, dz: 10 }, bounds: { xmin: -120, xmax: 40, ymin: -5, ymax: 5, zmin: -140, zmax: 0 } };
const kept = (r) => r.cells.filter((c) => c.support === "interpolated" && !c.oneSided);

test("between two parallel inclined holes only the blocks their plane passes through are left, whatever the search or its limit", () => {
  const pts = [...incl(0, -40, "A"), ...incl(0, 40, "B")];
  const off = (c) => Math.abs(c.x * Math.sin(60 * rad) - c.z * Math.cos(60 * rad)), reach = 5 * (Math.sin(60 * rad) + Math.cos(60 * rad)); // from the holes' plane; the half width of a block along it
  for (const searchRadius of [60, null]) {
    const k = kept(estimateBlockModel(pts, { ...pair, searchRadius }));
    assert.ok(k.length >= 15 && k.every((c) => off(c) <= reach + 1e-6), `${searchRadius}: ${k.length} blocks, farthest ${Math.max(...k.map(off))} m`);
  }
});

test("a plane to search along changes nothing: the answer is the same in its stretched frame", () => {
  const T = { dip: 35, dipAzimuth: 70, pitch: 40, ratios: { max: 6, int: 2, min: 1 } }, trend = { basis: trendBasis(T), scales: trendSearchScales(T) };
  const pts = Array.from({ length: 40 }, (_, i) => P(rnd() * 80, rnd() * 80, rnd() * 80, `H${i % 8}`)), o = { ...one, searchRadius: null, cellSize: { dx: 10, dy: 10, dz: 5 }, bounds: { xmin: -20, xmax: 100, ymin: -20, ymax: 100, zmin: -20, zmax: 100 } };
  const Q = Float64Array.from(pts.flatMap((p) => [p.x, p.y, p.z])), outside = (c) => !samplesTouchBlock(Q.map((v, i) => v - [c.x, c.y, c.z][i % 3]), pts.length, box(5, 5, 2.5));
  for (const r of [estimateBlockModel(pts, o), estimateBlockModel(pts, { ...o, trend })]) {
    const k = kept(r);
    assert.ok(k.length > 100, `${k.length}`); assert.equal(k.filter(outside).length, 0);
    assert.ok(r.cells.filter((c) => c.oneSided && outside(c)).length > 10); // and some were taken out by it
  }
});

test("only the samples of the block's own domain count", () => {
  const low = four.flatMap(([x, y], i) => [-3, 3].map((d) => P(x, y, 0.5 * x - 60 + d, `T${i}`, { domain: "B" }))), pts = [...tilted.map((p) => ({ ...p, domain: "A" })), ...low];
  assert.equal(estimateBlockModel(pts, one).cells[0].oneSided, undefined); // above and below: round it
  assert.equal(estimateBlockModel(pts, { ...one, restrictToDomain: true }).cells[0].oneSided, true);
});

test("along a folded surface the sides are the surface's: a block in the fold's crest is still between its holes", () => {
  const xs = [-100, -50, 0, 50, 100], vertices = [], indices = []; // a ridge: 50 m down over 100 m on each side
  for (const y of [-100, 100]) for (const x of xs) vertices.push(x, y, -Math.abs(x) / 2);
  for (let i = 0; i < 4; i++) indices.push(i, i + 1, i + 5, i + 1, i + 6, i + 5);
  const surface = { vertices: Float64Array.from(vertices), indices: Uint32Array.from(indices), across: 3 };
  assert.ok(surfaceFrame(surface));
  const pts = [[-40, -30], [40, -30], [-40, 30], [40, 30]].flatMap(([x, y], i) => [-4, -2, 0, 2, 4].map((d) => P(x, y, -Math.abs(x) / 2 + d, `F${i}`)));
  const at = (more) => estimateBlockModel(pts, { ...one, minSamples: 1, searchRadius: 90, bounds: { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -2, zmax: 0 }, ...more }).cells[0];
  assert.equal(at({ surface }).support, "interpolated"); assert.equal(at({ surface }).oneSided, undefined);
  assert.notEqual(at({}).support === "interpolated" && !at({}).oneSided, true); // in straight distances every sample is under it
});

test("the block's half edges: its own when nothing is turned, the frame's when it is", () => {
  assert.deepEqual(blockHalfEdges({ dx: 10, dy: 6, dz: 4 }), box(5, 3, 2));
  assert.deepEqual(blockHalfEdges({ dx: 10, dy: 6, dz: 4 }, (x, y, z) => [y, x, 3 * z], [0, 0, 0]), [[0, 5, 0], [3, 0, 0], [0, 0, 6]]);
  assert.deepEqual(blockHalfEdges({ dx: 10, dy: 6, dz: 4 }, () => [0, 0, 0], [0, 0, 0], 3), box(5, 5, 15));
});
