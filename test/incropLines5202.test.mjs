// TASKS.csv #5202 (user-sourced, from #5157's coal check) — incrop lines: where each modelled top meets the ground, as one Maps line layer
// (a 'unit' field coloured by seam, so the Layout legend lists each seam; exported like any map layer: DXF / shapefile / KML). The only incrop
// view was the predicted geological map, a picture of >= 25 m cells where a 1-2 m seam is a cell or missing. Synthetic geometry only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { incropLines, incropLayer, INCROP_TOOL } from "../src/lib/incropLines.js";
import { mapLayerFeatures } from "../src/lib/overlayExport.js";
import { mapLayerLegendGroups } from "../src/lib/legendGroups.js";

// a grid mesh of z = f(x, y) over [0, 400] x [0, 300], every `cell` m, two triangles a cell
const gridMesh = (f, cell = 10, nx = 40, ny = 30) => {
  const vertices = [], faces = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) vertices.push([i * cell, j * cell, f(i * cell, j * cell)]);
  const w = nx + 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * w + i; faces.push([a, a + w, a + 1], [a + 1, a + w, a + w + 1]); }
  return { vertices, faces };
};
const ground = (x) => 100 + 0.2 * x; // the ground rises east
const seam = (x, y) => 120 - 0.05 * x + 0.01 * y; // the top dips east: it meets the ground where 100 + 0.2x = 120 - 0.05x + 0.01y

test("#5202 the incrop of a dipping top under rising ground: one line, on the ground, where the top meets it", () => {
  const { vertices, faces } = gridMesh(seam);
  const lines = incropLines(vertices, faces, (x) => ground(x));
  assert.equal(lines.length, 1, "one joined line");
  const L = lines[0];
  assert.ok(L.length >= 30, `crosses the whole grid north-south (${L.length} points)`);
  for (const [x, y, z] of L) {
    const xTrue = (20 + 0.01 * y) / 0.25; // 0.25x = 20 + 0.01y
    assert.ok(Math.abs(x - xTrue) < 1e-6, `x ${x} vs ${xTrue} at y ${y}`);
    assert.ok(Math.abs(z - ground(x)) < 1e-6, "on the ground");
  }
  const ys = L.map((p) => p[1]);
  assert.ok(Math.min(...ys) < 1e-9 && Math.max(...ys) > 300 - 1e-9, "edge to edge");
});

test("#5202 a top wholly under the ground, or off the terrain, gives no line; a closed outcrop gives a ring", () => {
  const { vertices, faces } = gridMesh(() => 50);
  assert.deepEqual(incropLines(vertices, faces, (x) => ground(x)), []);
  assert.deepEqual(incropLines(vertices, faces, () => NaN), []);
  // a dome poking through flat ground at 100: a closed ring of radius 50 round (200, 150)
  const dome = gridMesh((x, y) => 150 - Math.hypot(x - 200, y - 150), 5, 80, 60);
  const ring = incropLines(dome.vertices, dome.faces, () => 100);
  assert.equal(ring.length, 1);
  const r = ring[0];
  assert.deepEqual(r[0], r[r.length - 1], "closed");
  for (const [x, y] of r) assert.ok(Math.abs(Math.hypot(x - 200, y - 150) - 50) < 0.6, "on the circle (linear between nodes)");
});

test("#5202 a node exactly on the ground does not break the line", () => {
  // ground 100, a plane through z = 100 at x = 200: nodes on x = 200 are exactly on it
  const { vertices, faces } = gridMesh((x) => 100 + 0.1 * (200 - x));
  const lines = incropLines(vertices, faces, () => 100);
  assert.equal(lines.length, 1);
  for (const [x] of lines[0]) assert.ok(Math.abs(x - 200) < 1e-9);
});

test("#5202 the layer: one line layer, a 'unit' field coloured by seam, the legend lists each seam, exported as lines with heights", () => {
  const a = gridMesh(seam), b = gridMesh((x, y) => seam(x, y) - 4);
  const l = incropLayer([
    { unit: "Top of SA", color: "#111111", lines: incropLines(a.vertices, a.faces, (x) => ground(x)) },
    { unit: "Top of SB", color: "#222222", lines: incropLines(b.vertices, b.faces, (x) => ground(x)) },
    { unit: "Top of SC", color: "#333333", lines: [] },
  ], { name: "Incrop lines (test)" });
  assert.equal(l.geomType, "polyline"); assert.equal(l.styleField, "unit"); assert.equal(l.provenance.tool, INCROP_TOOL);
  assert.deepEqual(l.categories.map((c) => [c.value, c.color]), [["Top of SA", "#111111"], ["Top of SB", "#222222"]], "a top with no line is left out");
  assert.equal(l.features.length, 2);
  assert.ok(l.features.every((f) => f.attributes.length_m > 300));
  const [x0, y0, x1, y1] = l.bbox;
  assert.ok(x0 > 60 && x0 < 66 && x1 > 90 && x1 < 95 && y0 === 0 && y1 === 300, `bbox ${l.bbox}`);
  const g = mapLayerLegendGroups([l]);
  assert.deepEqual(g[0].items.map((it) => it[0]), ["Top of SA", "Top of SB"]);
  assert.equal(g[0].items[0][2].kind, "line");
  const ex = mapLayerFeatures(l);
  assert.equal(ex.geomType, "polyline");
  assert.ok(ex.features[0].parts[0].every((p) => Number.isFinite(p[2]) && p[2] > 100), "each vertex keeps its height (DXF 3D, PolyLineZ, KML absolute)");
  assert.equal(incropLayer([{ unit: "Top of SC", color: "#333333", lines: [] }], { name: "x" }), null, "no line at all: no layer");
});

test("#5202 the run adds the layer lazily (no startup growth) and a rerun replaces its own", () => {
  const src = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(src, /await import\("\.\.\/\.\.\/lib\/incropLines\.js"\)/);
  assert.doesNotMatch(src, /^import [^\n]*incropLines/m);
  assert.match(src, /ic\.incropRerun\(mapLayers, layer/); // #5248: found by the stack that made it (lib/incropLines.js incropRerun)
  // the top as modelled, not the surface trimmed near its contacts: the incrop lies up-dip of the drilling (live, synthetic coal: 1 of 6 tops had a line)
  assert.match(src, /incropSrc\.push\(\{ unit: spec\.label, color: [^}]*\.\.\.preReach \}\)/);
});
