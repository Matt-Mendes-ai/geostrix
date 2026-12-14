// TASKS.csv #4800 (Codex audit 19, GS-162) — a GeoJSON LineString with a bad vertex ([1,2], null, [4,5]) was drawn as one line straight across
// the gap with nothing skipped, and a polygon ring of two vertices was kept. A line is now split at a bad vertex (no bridge); a ring needs every
// vertex and three distinct ones: a bad outer ring drops its polygon, a bad hole drops that hole. What was dropped or split is listed
// (damaged) and counted in skipped. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { parseGeoJSON } from "../src/lib/gpxGeojson.js";

const fc = (...geoms) => ({ type: "FeatureCollection", features: geoms.map((geometry, i) => ({ type: "Feature", id: `F${i + 1}`, properties: {}, geometry })) });
const sq = (a, b) => [[a, a], [b, a], [b, b], [a, b], [a, a]];

test("a line is split at a bad vertex, never bridged across it", () => {
  const r = parseGeoJSON(fc({ type: "LineString", coordinates: [[1, 2], [2, 3], null, [4, 5], [5, 6]] }));
  assert.deepEqual(r.layers[0].features[0].parts, [[[1, 2], [2, 3]], [[4, 5], [5, 6]]]);
  assert.deepEqual(r.damaged, [{ feature: "F1", part: 1, hole: false, why: "gap" }]);
});

test("a piece left with one vertex is dropped and counted; a line with nothing left is skipped", () => {
  const r = parseGeoJSON(fc({ type: "LineString", coordinates: [[1, 2], ["x", 3], [4, 5], [5, 6]] }, { type: "LineString", coordinates: [[1, 2], null, [4, 5]] }));
  assert.deepEqual(r.layers[0].features.map((f) => f.parts), [[[[4, 5], [5, 6]]]]);
  assert.equal(r.skipped, 2, "the one-vertex piece of F1, and F2 (two one-vertex pieces: nothing left)");
  assert.deepEqual(r.damaged.map((d) => d.feature), ["F1", "F2"]);
});

test("polygon rings: a two-vertex hole is dropped and the polygon kept; a bad outer ring drops the polygon; a hole with a bad vertex goes", () => {
  const r = parseGeoJSON(fc(
    { type: "Polygon", coordinates: [sq(0, 10), [[2, 2], [3, 3], [2, 2]]] },
    { type: "Polygon", coordinates: [[[0, 0], [1, 1], [0, 0]], sq(2, 3)] },
    { type: "Polygon", coordinates: [sq(0, 10), [[2, 2], [8, 2], null, [2, 8], [2, 2]]] },
  ));
  const polys = r.layers[0].features;
  assert.deepEqual(polys.map((f) => f.parts.length), [1, 1], "F1 and F3 kept with their outer ring only; F2 dropped");
  assert.deepEqual(r.damaged, [
    { feature: "F1", part: 2, hole: true, why: "ring" },
    { feature: "F2", part: 1, hole: false, why: "ring" },
    { feature: "F3", part: 2, hole: true, why: "ring" },
  ]);
  assert.equal(r.skipped, 3);
});

test("a MultiPolygon judges each polygon on its own; a good file is as before", () => {
  const r = parseGeoJSON(fc({ type: "MultiPolygon", coordinates: [[[[0, 0], [1, 0], [0, 0]]], [sq(5, 6)]] }));
  assert.deepEqual(r.layers[0].features[0].parts, [sq(5, 6)]);
  assert.deepEqual(r.damaged, [{ feature: "F1", part: 1, hole: false, why: "ring" }]);
  const ok = parseGeoJSON(fc({ type: "Polygon", coordinates: [sq(0, 10), sq(2, 8)] }, { type: "LineString", coordinates: [[0, 0, 5], [1, 1, 6]] }));
  assert.deepEqual(ok.damaged, []);
  assert.equal(ok.skipped, 0);
  assert.deepEqual(ok.layers.find((l) => l.geomType === "polygon").features[0].parts, [sq(0, 10), sq(2, 8)]);
  assert.deepEqual(ok.layers.find((l) => l.geomType === "polyline").features[0].parts, [[[0, 0, 5], [1, 1, 6]]]);
});
