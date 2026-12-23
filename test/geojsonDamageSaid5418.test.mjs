// TASKS.csv #5418 (Codex review 2, A2-013 / A2-014 / A2-015) — what a GeoJSON import leaves out because it is damaged is said, on the boundary and the
// map-layer routes: a dropped hole filled its boundary, a line was split at a gap and MultiPoint members went, without a word; and a vertex the
// target CRS cannot hold came through as NaN. Synthetic shapes only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseGeoJSON, geojsonImportLayers, layersToBoundaryPolylines, damagedSaid } from "../src/lib/gpxGeojson.js";
import { lonLatMapLayers } from "../src/lib/lonLatMapFile.js";
import { reprojectXY } from "../src/lib/reproject.js";

const fc = (...geoms) => JSON.stringify({ type: "FeatureCollection", features: geoms.map((geometry, i) => ({ type: "Feature", ...(i === 1 ? { id: "B" } : {}), properties: {}, geometry })) });
const sq = (a, b) => [[a, a], [b, a], [b, b], [a, b], [a, a]];

test("bad MultiPoint members and a bad point are counted, the good ones kept", () => {
  const r = parseGeoJSON(fc({ type: "MultiPoint", coordinates: [[1, 2], null, ["x", 3], [4, 5]] }, { type: "Point", coordinates: [null, 5] }));
  assert.equal(r.layers[0].features.length, 2);
  assert.deepEqual(r.damaged, [{ feature: 1, part: 2, hole: false, why: "point" }, { feature: 1, part: 3, hole: false, why: "point" }, { feature: "B", part: 1, hole: false, why: "point" }]);
  assert.equal(r.skipped, 3); assert.equal(r.empty, 0);
});

test("a feature with no geometry is empty, not damaged; a line of one point is damaged", () => {
  const r = parseGeoJSON(fc(null, { type: "LineString", coordinates: [[1, 2]] }, { type: "Curve", coordinates: [] }, { type: "LineString", coordinates: [[1, 2], [3, 4]] }));
  assert.equal(r.empty, 2); assert.deepEqual(r.damaged.map((d) => [d.feature, d.why]), [["B", "short"]]);
});

test("the line said: a count, up to five features, every part behind More", () => {
  assert.equal(damagedSaid([]), null); assert.equal(damagedSaid(undefined), null);
  const s = damagedSaid([{ feature: 2, part: 3, hole: true }, { feature: 7, part: 1 }, { feature: 7, part: 2 }]);
  assert.equal(s.text, "3 damaged part(s) left out: features 2, 7"); assert.equal(s.more, "Feature 2, part 3 (hole)\nFeature 7, part 1\nFeature 7, part 2");
  const many = damagedSaid(Array.from({ length: 900 }, (_, i) => ({ feature: i + 1, part: 1 })));
  assert.equal(many.text, "900 damaged part(s) left out: features 1, 2, 3, 4, 5, …"); assert.equal(many.more.split("\n").length, 201);
});

test("both map-layer routes carry the damage beside the layers, also when no layer is left", async () => {
  const text = fc({ type: "Polygon", coordinates: [sq(0, 10), [[2, 2], [3, 3], [2, 2]]] }, { type: "LineString", coordinates: [[1, 2], [2, 3], null, [4, 5], [5, 6]] });
  assert.deepEqual(geojsonImportLayers(text).damaged.map((d) => [d.feature, d.why, d.hole]), [[1, "ring", true], ["B", "gap", false]]);
  const file = (t, name = "a.geojson") => ({ name, text: async () => t });
  assert.equal((await lonLatMapLayers(file(text))).damaged.length, 2);
  const none = await lonLatMapLayers(file(fc({ type: "MultiPoint", coordinates: [null] })));
  assert.equal(none.length, 0); assert.equal(none.damaged.length, 1);
  assert.equal((await lonLatMapLayers(file('<gpx><wpt lon="1" lat="2"/></gpx>', "a.gpx"))).damaged, undefined);
});

test("a vertex the target CRS cannot hold: a line is split there, a ring goes with its holes, and it is said", () => {
  assert.ok(!Number.isFinite(reprojectXY(0, 90, 4326, 3857)?.y ?? NaN), "latitude 90 has no place in Web Mercator");
  const bring = (...g) => layersToBoundaryPolylines(parseGeoJSON(fc(...g)).layers, 3857, reprojectXY);
  const line = bring({ type: "LineString", coordinates: [[0, 80], [1, 81], [2, 90], [3, 81], [4, 80]] });
  assert.deepEqual(line.polylines.map((p) => p.length), [2, 2]); assert.equal(line.failed, 1);
  assert.deepEqual(line.featureOf, [0, 0]); assert.deepEqual(line.damaged, [{ feature: 1, part: 1, hole: false, why: "crs" }]);
  const cap = [[0, 80], [10, 80], [5, 90], [0, 80]];
  const outer = bring({ type: "MultiPolygon", coordinates: [[cap, sq(81, 82)], [sq(1, 5), sq(2, 3)]] });
  assert.equal(outer.polylines.length, 2, "the first polygon and its hole are gone, the second is whole"); assert.deepEqual(outer.closedFlags, [true, true]);
  assert.deepEqual(outer.damaged, [{ feature: 1, part: 1, hole: false, why: "crs" }]);
  const hole = bring({ type: "Polygon", coordinates: [sq(1, 5), sq(2, 3), cap] });
  assert.equal(hole.polylines.length, 2); assert.deepEqual(hole.damaged, [{ feature: 1, part: 3, hole: true, why: "crs" }]);
  for (const r of [line, outer, hole]) assert.ok(r.polylines.flat().every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});

test("a whole file says nothing, and every ring and line comes through as before", () => {
  const p = parseGeoJSON(fc({ type: "Polygon", coordinates: [sq(0, 10), sq(2, 8)] }, { type: "LineString", coordinates: [[0, 0], [1, 1]] }));
  const r = layersToBoundaryPolylines(p.layers, 32610, reprojectXY);
  assert.deepEqual([p.damaged, r.damaged, r.failed, p.empty], [[], [], 0, 0]); assert.equal(r.polylines.length, 3);
});

test("wired: the boundary, claim, Geological Mapping and 3D View routes say it", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const g = read("modules/GeophysicsModule.jsx");
  assert.match(g, /const hurt = damagedSaid\(\[\.\.\.\(gj\?\.damaged \|\| \[\]\)\.filter\(\(d\) => d\.why !== "point"\), \.\.\.damaged\]\);/);
  assert.equal((g.match(/hurt\?\.text\]\.filter\(Boolean\)\.join\("; "\)/g) || []).length, 3, "with and without a CRS in the file, and a KML (#5425)");
  assert.equal((g.match(/withFailures\(msg, failed, [^;]*batch\.more\)/g) || []).length, 2, "boundaries and claims");
  assert.match(read("components/SurfaceMappingPanel.jsx"), /const hurt = damagedSaid\(layers\.damaged\);/);
  assert.match(read("modules/viewer/importPipelineImpl.js"), /if \(layers\.damaged\?\.length\) \{ const hurt = [^\n]*damagedSaid\(layers\.damaged\)/);
});
