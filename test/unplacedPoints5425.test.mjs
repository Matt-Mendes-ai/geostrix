// TASKS.csv #5425 — a point with no place in the project's CRS (latitude 90 in Web Mercator) was kept as NaN by the KML boundary route and by
// every map layer. As #5418: a line is split there, a ring goes (an outer one with its holes), and it is counted. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { kmlToProjectPolylines } from "../src/lib/kml.js";
import { normalizeMapLayer } from "../src/lib/mapLayers.js";
import { buildLayer } from "../src/lib/mapLayerBuild.js";
import { placeParts, damagedSaid } from "../src/lib/damagedParts.js";

const sq = (x, y, d) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
const bad = (ring) => [...ring.slice(0, 2), [ring[1][0], 90], ...ring.slice(2)];
const finite = (pls) => pls.flat().every((p) => Number.isFinite(p.x ?? p[0]) && Number.isFinite(p.y ?? p[1]));
const opts = { sourceName: "synth", projectEpsg: 3857, qml: null, sourceOverride: null };

test("KML boundaries: a line is split, a ring goes with its hole, another polygon of the placemark stays", () => {
  const f = [
    { geomType: "line", name: "road", placemark: 1, coords: [[10, 50], [11, 50], [12, 90], [13, 50], [14, 50]], attrs: {} },
    { geomType: "polygon", name: "claim", placemark: 2, coords: bad(sq(0, 0, 4)), attrs: {} },
    { geomType: "polygon", name: "claim", placemark: 2, coords: sq(1, 1, 1), attrs: {} },
    { geomType: "polygon", name: "claim", placemark: 2, coords: sq(20, 0, 4), attrs: {} },
    { geomType: "polygon", name: "whole", placemark: 3, coords: sq(30, 0, 4), attrs: {} },
    { geomType: "polygon", name: "whole", placemark: 3, coords: bad(sq(31, 1, 1)), attrs: {} },
  ];
  const r = kmlToProjectPolylines(f, 3857);
  assert.ok(finite(r.polylines)); assert.deepEqual(r.polylines.map((p) => p.length), [2, 2, 5, 5]); assert.equal(r.failed, 3);
  assert.deepEqual(r.partNames, ["road", "road", "claim", "whole"]); assert.deepEqual(r.featureOf, [0, 0, 1, 2]); assert.deepEqual(r.closedFlags, [false, false, true, true]);
  assert.equal(damagedSaid(r.damaged).text, "3 damaged part(s) left out: features road, claim, whole"); assert.match(damagedSaid(r.damaged).more, /Feature whole, part 2 \(hole\)/);
  const clean = kmlToProjectPolylines(f.map((x) => ({ ...x, coords: x.coords.filter((c) => c[1] < 90) })), 3857);
  assert.equal(clean.polylines.length, 6); assert.deepEqual(clean.damaged, []);
});

test("map layers: the same rule, said with the CRS note on every route, and the extent stays a number", () => {
  const poly = { geomType: "polygon", epsg: 4326, features: [{ parts: [bad(sq(0, 0, 4)), sq(1, 1, 1)], attributes: {} }, { parts: [sq(20, 0, 4), sq(21, 1, 1)], attributes: { UNIT: "A" } }] };
  const l = buildLayer(poly, opts);
  assert.equal(l.features.length, 1); assert.equal(l.features[0].parts.length, 2); assert.ok(l.bbox.every(Number.isFinite)); assert.match(l.crsNote, /; 1 damaged part\(s\) left out: features 1$/);
  const line = buildLayer({ geomType: "polyline", epsg: 4326, features: [{ parts: [[[10, 50], [11, 50], [12, 90], [13, 50], [14, 50]]], attributes: {} }] }, opts);
  assert.deepEqual(line.features[0].parts.map((p) => p.length), [2, 2]); assert.ok(finite(line.features[0].parts));
  const pts = buildLayer({ geomType: "point", epsg: 4326, features: [[1, 1], [2, 90]].map((p) => ({ parts: [[p]], attributes: {} })) }, opts);
  assert.equal(pts.features.length, 1); assert.match(pts.crsNote, /features 2$/);
  assert.equal(buildLayer({ geomType: "point", epsg: 4326, features: [{ parts: [[[2, 90]]], attributes: {} }] }, opts), null);
  assert.doesNotMatch(buildLayer({ ...poly, features: poly.features.slice(1) }, opts).crsNote, /damaged/);
});

test("a clean layer is as it was: single-point parts, heights kept to their vertices, a clip box in reach of a bad corner", () => {
  const n = normalizeMapLayer({ geomType: "polyline", features: [{ parts: [[[1, 2]], [[3, 4, 5], [6, 7, 8]]], attributes: { a: 1 } }] });
  assert.deepEqual(n.features[0].parts, [[[1, 2]], [[3, 4, 5], [6, 7, 8]]]); assert.equal(n.damaged, undefined);
  const z = normalizeMapLayer({ geomType: "polyline", features: [{ parts: [[[1, 2], [NaN, 2], [3, 4], [5, 6]]], zs: [10, 20, 30, 40], attributes: {} }] });
  assert.deepEqual(z.features[0].parts, [[[3, 4, 30], [5, 6, 40]]]); // the split keeps each vertex its own height; a lone point is no line
  const c = buildLayer({ geomType: "polyline", epsg: 4326, features: [{ parts: [[[1, 1], [2, 1], [2, 90]]], attributes: {} }] }, { ...opts, clipTo: [100000, 100000, 300000, 300000] });
  assert.equal(c.features?.length, 1);
});

test("holes: by the reader's word, else by where they lie; an island in a hole is its own polygon", () => {
  const parts = [sq(0, 0, 10), bad(sq(2, 2, 6)), sq(4, 4, 1)], place = ([x, y]) => (y === 90 ? null : { x, y });
  assert.deepEqual(placeParts(parts, place, { ring: true }).pieces.map((p) => p.k), [0, 2]);
  const outerBad = [bad(sq(0, 0, 10)), sq(2, 2, 6), sq(4, 4, 1)];
  assert.deepEqual(placeParts(outerBad, place, { ring: true }).pieces.map((p) => p.k), [2]);
  assert.deepEqual(placeParts(outerBad, place, { ring: true, rings: [[0, 1], [0, 2], [2, 1]] }).pieces.map((p) => p.k), [2]);
});

test("the boundary import says it", () => {
  const g = fs.readFileSync(new URL("../src/modules/GeophysicsModule.jsx", import.meta.url), "utf8");
  assert.match(g, /const hurt = damagedSaid\(\[.*\.\.\.damaged\]\); \/\/ #5425[\s\S]{0,700}hurt\?\.text/);
});
