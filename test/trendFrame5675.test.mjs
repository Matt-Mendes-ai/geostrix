// TASKS.csv #5675 — the Trend helper measured how far the outcrops are from the drilling with the outcrops in map coordinates and the drilling relative to
// the 3D view's origin: 2,062.6 km for readings 1.5 km away. SYNTHETIC data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gatherTrendData } from "../src/lib/trendHelperData.js";
import { trendCandidates } from "../src/lib/trendCandidates.js";
import { positionFromTraces } from "../src/lib/sheetCorrelation.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const E = 654000, N = 6100000, Z = 800;
// as the importer writes them and the store keeps them: sets, each with its rows
const set = (id, rows, more = {}) => ({ visible: true, size: 25, snapToTerrain: true, name: id, id, rows, ...more });
const beds = (n, dx = 0, type = "bedding", dip = 40, dipDir = 90) => parseStructureRows(Array.from({ length: n }, (_, i) => ({ e: E + dx + i * 5, n: N + i * 3, dip: dip + (i % 3), dd: dipDir + (i % 4), t: type })), { x: "e", y: "n", dip: "dip", dipDir: "dd", type: "t" }).rows;
// three holes on a 100 m line, as the 3D view holds them: relative to its origin, y up, z = -north
const origin = { x: E, y: N, z: Z };
const traces = [0, 50, 100].map((x, i) => ({ hole_id: `DH-23-00${i + 1}`, pts: [{ md: 0, x, y: 0, z: 0 }, { md: 100, x: x + 50, y: -80, z: 0 }] }));
const at = positionFromTraces(traces);
const drilling = () => traces.flatMap((t) => [10, 30, 50, 70, 90].map((md) => at(t.hole_id, md)));
const outcropCard = (d) => trendCandidates(d).candidates.find((c) => c.source === "structures");

test("#5675 outcrops beside the holes are not 'far'; 1.5 km away is said as 1.5 km", () => {
  const far = (dx) => outcropCard(gatherTrendData({ surfaceStructures: [set("a", beds(12, dx))], drillingPoints: drilling, origin })).warnings.filter((w) => /far from this zone/.test(w));
  assert.deepEqual(far(20), []);
  const noPlace = gatherTrendData({ surfaceStructures: [set("a", beds(12).map((r) => ({ ...r, x: null, y: null })))], drillingPoints: drilling, origin });
  assert.deepEqual([noPlace.structures[0].x, outcropCard(noPlace).warnings], [null, []], "a reading with no place is not placed 654 km west");
  assert.deepEqual(far(1645), ["The readings are far from this zone (about 1.5 km)."]); // the drilling ends 145 m east (90 m down the third hole)
});

test("#5675 surfaces, outcrops and the map's contacts are handed on from the view's origin, where the points on the holes are; those stay the same objects", () => {
  const rel = [{ x: 1, y: 2, z: -3 }], map = [{ x: E + 1, y: N + 2, z: Z - 3 }], hole = [{ ...rel[0], hole_id: "DH-23-001" }], ring = (x0) => [[x0, 0], [x0 + 100, 0], [x0 + 100, 500], [x0, 500], [x0, 0]].map(([x, y]) => [E + x, N + y]);
  const d = gatherTrendData({ origin, units: ["UNIT-A"], unitTopPoints: () => rel, gradeElement: "Au", samplePoints: () => ({ pts: rel, cutoff: 0.5, unit: "g/t", floor: null }),
    drillingPoints: () => hole, surfaces: [{ id: "s", name: "S" }], surfacePoints: () => map, surfaceStructures: [set("a", beds(1))],
    mapLayers: [{ geomType: "polygon", styleField: "unit", features: [{ attributes: { unit: "A" }, parts: [ring(0)] }, { attributes: { unit: "B" }, parts: [ring(100)] }] }] });
  assert.ok(d.units[0].pts === rel && d.grade.pts === rel && d.drillingPts === hole);
  assert.deepEqual(d.surfaces[0].pts, rel);
  assert.deepEqual([d.structures[0].x, d.structures[0].y], [0, 0]);
  const xs = d.mapContacts.flatMap((c) => c.lines.flat()); // the shared edge, 100 m east of the origin
  assert.ok(xs.length >= 2 && xs.every(([x, y]) => Math.abs(x - 100) < 1 && y > -1 && y < 501), JSON.stringify(xs));
  assert.deepEqual(map, [{ x: E + 1, y: N + 2, z: Z - 3 }], "the caller's points are not changed");
});

test("#5675 the shift moves no plane: surfaces and map contacts give the same cards with and without it", () => {
  const zAt = (x, y) => -0.3 * x + 0.12 * y, grid = []; for (let x = 0; x <= 300; x += 50) for (let y = 0; y <= 200; y += 40) grid.push({ x, y, z: zAt(x, y) + ((x * 7 + y * 3) % 11) / 10 });
  const mesh = grid.map((p) => ({ x: p.x + E, y: p.y + N, z: p.z + Z })), ring = (x0) => [[x0, 0], [x0 + 100, 0], [x0 + 140, 500], [x0 + 40, 500], [x0, 0]].map(([x, y]) => [E + x, N + y]);
  const mapLayers = [{ geomType: "polygon", styleField: "unit", features: [{ attributes: { unit: "A" }, parts: [ring(0)] }, { attributes: { unit: "B" }, parts: [ring(100)] }] }];
  const cards = (o) => trendCandidates(gatherTrendData({ origin: o, surfaces: [{ id: "s", name: "S" }], surfacePoints: () => mesh, mapLayers })).candidates;
  const a = cards(null), b = cards(origin);
  assert.ok(a.length >= 2);
  assert.deepEqual(b.map((c) => [c.id, c.strength, c.words, c.numbers, c.warnings, c.suggested]), a.map((c) => [c.id, c.strength, c.words, c.numbers, c.warnings, c.suggested]));
  for (const [i, c] of a.entries()) assert.ok(Math.abs(c.dip - b[i].dip) < 1e-3 && Math.abs(c.dipAzimuth - b[i].dipAzimuth) < 1e-3, `${c.id}: ${c.dip} ${b[i].dip}`);
});

test("#5675 the grade's plane is the one the samples gave before: its areas are cut on a grid from the origin's zero, so the samples are never shifted", () => {
  // two groups 700 m apart: with a 500 m grid from zero they are apart, from map coordinates they could be joined
  const pts = [...Array(40)].map((_, i) => ({ x: 400 + (i % 8) * 10, y: (i >> 3) * 20, z: -(i % 8) * 5 })).concat([...Array(6)].map((_, i) => ({ x: 1150 + i, y: i * 9, z: -i })));
  const g = (o) => trendCandidates(gatherTrendData({ origin: o, gradeElement: "Au", samplePoints: () => ({ pts, cutoff: 1, unit: "g/t" }), drillingPoints: () => pts })).candidates;
  const off = { x: 654300, y: N, z: Z }; // not on the grid: samples shifted by it fall in one group, dip 1° for 27°
  assert.match(g(null)[0].numbers, /^dip 27°/); assert.deepEqual(g(off), g(null));
});

test("#5675 the pane hands the helper the view's origin", () => {
  assert.match(read("../src/modules/viewer/TrendHelper.jsx"), /gatherTrendData\(\{ \.\.\.sources, gradeElement, origin: originRef\?\.current, /);
  assert.match(read("../src/modules/viewer/panes/SettingsPane.jsx"), /<TrendHelper [^\n]*originRef=\{originRef\}/);
});
