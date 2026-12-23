// TASKS.csv #4800 (follow-up, Main 2026-12-14) — a GeoJSON polygon dropped for a bad vertex was counted in parseGeoJSON's skipped, but the map
// import never passed the count on, so the import said nothing of it (checked live: a line split and a polygon dropped, no notice). The first
// layer of the file now carries the file's count (skippedCount), which the import's result line already says: "(n empty/unsupported skipped)".
// Synthetic file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geojsonImportLayers } from "../src/lib/gpxGeojson.js";

const doc = JSON.stringify({ type: "FeatureCollection", features: [
  { type: "Feature", properties: { name: "Synthetic broken line" }, geometry: { type: "LineString", coordinates: [[-123.002, 55.04], [-123.001, 55.0405], ["x", 55.041], [-122.999, 55.0415], [-122.998, 55.042]] } },
  { type: "Feature", properties: { name: "Synthetic bad ring" }, geometry: { type: "Polygon", coordinates: [[[-123.0, 55.03], [-122.99, 55.03], [null, 55.035], [-123.0, 55.035], [-123.0, 55.03]]] } },
] });

test("the polygon dropped for a bad vertex is counted on the layer the import reports", () => {
  const layers = geojsonImportLayers(doc);
  assert.equal(layers.length, 1);
  assert.equal(layers[0].geomType, "polyline");
  assert.equal(layers[0].skippedCount, 0); // #5418 — damage is said on its own, with the features named
  assert.deepEqual(layers.damaged.map((d) => [d.feature, d.why]), [[1, "gap"], [2, "ring"]]);
});

test("a whole file: no count (the control)", () => {
  const ok = JSON.stringify({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[-123, 55], [-122.9, 55.1]] } });
  assert.equal(geojsonImportLayers(ok)[0].skippedCount ?? 0, 0);
});

test("wired: the map-layer import reads GeoJSON through it", () => {
  const src = readFileSync(new URL("../src/components/SurfaceMappingPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /geojsonImportLayers\(text\)/);
});
