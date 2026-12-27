// TASKS.csv #5894 — "Project contact to depth": past the edge of the terrain the contact took the height of the edge, and over a gap in it the filled (mean) height,
// without a word. The message and the surface's record say how much of the contact and which height; the surface itself is as it was.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { projectContact } from "../src/modules/viewer/projectContactRun.js";
import { projectedContact } from "../src/lib/projectedContact.js";
import { sampleTerrainElevation } from "../src/lib/viewer/geomath.js";
import { noticeLevel, noticeText } from "../src/lib/notices.js";

// ground 1,000 m wide, 11 x 11 nodes, 500 m at the west edge to 600 m at the east one; cols: columns of nodes with no data, filled with 550
const terrain = (cols = []) => {
  const n = 11, elevations = [], noDataMask = new Uint8Array(Math.ceil((n * n) / 8));
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const i = r * n + c, gap = cols.includes(c); elevations.push(gap ? 550 : 500 + 10 * c); if (gap) noDataMask[i >> 3] |= 1 << (i & 7); }
  return { bbox: [0, 0, 1000, 1000], gridW: n, gridH: n, elevations, ...(cols.length ? { noDataMask } : {}) };
};
const run = (line, t = terrain()) => {
  const said = [], listed = [], drawn = [];
  projectContact({ settings: { depth: 100, radius: 500, manualDip: 60, manualDipDir: 90, tolerance: 2, classes: [] }, contact: { key: "a|b", units: ["A", "B"], lines: [line], lengthM: 1000 }, layer: { name: "Map", styleField: "UNIT", categories: [] }, measurements: [] },
    { implicitGroupRef: { current: { add: (m) => drawn.push(m) } }, implicitMeshesRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } }, terrain: t, setImplicitSurfaces: (f) => listed.push(...f([])), setNotices: (f) => said.push(...f([])) });
  assert.equal(listed.length, 1); assert.equal(noticeLevel(said[0]), "info");
  return { text: noticeText(said[0]), params: listed[0].params, pos: [...drawn[0].geometry.attributes.position.array] };
};

test("a contact on the terrain, up to its edge: nothing more is said", () => {
  for (const line of [[[100, 500], [900, 500]], [[0, 0], [1000, 1000]]]) {
    const r = run(line);
    assert.match(r.text, /\(\d[\d,]* vertices\)\. Dip came/); assert.doesNotMatch(r.text, /terrain|\{/);
    assert.ok(!("traceOutsideTerrain" in r.params) && !("traceOverTerrainGaps" in r.params));
  }
});

test("past the edge: the share of the length and the height used", () => {
  const r = run([[600, 500], [1400, 500]]);
  assert.match(r.text, /vertices\); 50% of it is outside the terrain, at the nearest edge's height \(600 m\)\. Dip came/);
  assert.equal(r.params.traceOutsideTerrain, "50% of the length, at 600 m (the height of the terrain's nearest edge)");
  assert.match(run([[-500, 1200], [1500, 1200]]).text, /; 100% of it is outside the terrain, at the nearest edge's height \(500–600 m\)/, "heights along an edge");
  assert.match(run([[0, 500], [1000, 500], [1004, 500]]).text, /; <1% of it is outside/);
});

test("over a gap: the share and the height it is filled at; both at once", () => {
  const t = terrain([4, 5, 6]), g = run([[0, 500], [1000, 500]], t);
  assert.match(g.text, /vertices\); 40% of it crosses gaps in the terrain, filled at 5\d\d–5\d\d m\. Dip came/); assert.doesNotMatch(g.text, /outside/);
  assert.match(g.params.traceOverTerrainGaps, /^40% of the length, at .* m \(the fill of the terrain's gaps, its mean height\)$/);
  const both = run([[0, 500], [2000, 500]], t).text; assert.match(both, /; 50% of it is outside/); assert.match(both, /; 20% of it crosses gaps/);
});

test("the surface is the same as without the check", () => {
  const t = terrain([4]), line = [[-300, 200], [500, 700], [1300, 900]], r = run(line, t);
  const plain = projectedContact([line], () => ({ dip: 60, dipDir: 90 }), (x, y) => sampleTerrainElevation(t, x, y), { depth: 100 });
  const scene = []; for (let i = 0; i < plain.vertices.length; i += 3) scene.push(plain.vertices[i], plain.vertices[i + 2], -plain.vertices[i + 1]);
  assert.deepEqual(r.pos, [...new Float32Array(scene)].map((v) => v)); assert.deepEqual(plain.off, { edge: null, gap: null });
});

test("the two sentences are in the four other languages, with their share and height", () => {
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    for (const k of ["; {p}% of it is outside the terrain, at the nearest edge's height ({z} m)", "; {p}% of it crosses gaps in the terrain, filled at {z} m"]) assert.ok(d[k] && d[k].includes("{p}") && d[k].includes("{z}"), `${l}: ${k}`); }
});
