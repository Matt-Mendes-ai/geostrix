// TASKS.csv #4792 (Codex audit 19, GS-154) — a map layer's own vertex heights (GeoJSON [x, y, z], GPX <ele>, kept since #1601) were replaced by
// 0 on export unless the feature had a level_rl, and the export was marked flat: a 3D line came back from its GeoJSON at elevation 0. A vertex's
// own height now wins, then the feature's level, then the flat drape elevation (or 0) as before. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMapLayer } from "../src/lib/mapLayers.js";
import { mapLayerFeatures, featuresToGeoJson } from "../src/lib/overlayExport.js";
import { parseGeoJSON } from "../src/lib/gpxGeojson.js";

const identity = { toLonLat: (x, y) => [x, y] };
const roundTrip = (geojson, extra = {}) => {
  const read = parseGeoJSON(geojson).layers[0];
  const layer = { ...normalizeMapLayer(read), ...extra };
  const built = mapLayerFeatures(layer);
  return { built, back: JSON.parse(featuresToGeoJson(built, identity)).features.map((f) => f.geometry.coordinates) };
};
const line = (coords, properties = {}) => ({ type: "FeatureCollection", features: [{ type: "Feature", properties, geometry: { type: "LineString", coordinates: coords } }] });

test("a 3D line keeps its vertex heights through import and GeoJSON export", () => {
  const { built, back } = roundTrip(line([[1, 2, 310], [2, 3, 440]]));
  assert.equal(built.flat, false);
  assert.deepEqual(back, [[[1, 2, 310], [2, 3, 440]]]);
});

test("a genuine 0 beside other heights stays 0; a vertex height wins over a flat drape elevation", () => {
  assert.deepEqual(roundTrip(line([[1, 2, 0], [2, 3, 15]])).back, [[[1, 2, 0], [2, 3, 15]]]);
  assert.deepEqual(roundTrip(line([[1, 2, 310], [2, 3, 440]]), { drapeMode: "flat", elevation: 500 }).back, [[[1, 2, 310], [2, 3, 440]]]);
});

test("as before: 2D input exports flat; a flat drape gives its elevation; a level line keeps its RL", () => {
  const flat2d = roundTrip(line([[1, 2], [2, 3]]));
  assert.equal(flat2d.built.flat, true);
  assert.deepEqual(flat2d.back, [[[1, 2, 0], [2, 3, 0]]], "the writer is handed z 0 for a flat layer, as before");
  assert.deepEqual(roundTrip(line([[1, 2], [2, 3]]), { drapeMode: "flat", elevation: 500 }).back, [[[1, 2, 500], [2, 3, 500]]]);
  const lv = roundTrip(line([[1, 2], [2, 3]], { level_rl: 250 }));
  assert.equal(lv.built.flat, false);
  assert.deepEqual(lv.back, [[[1, 2, 250], [2, 3, 250]]]);
});

test("points and polygons keep their heights too", () => {
  const pts = roundTrip({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [5, 6, 123.45] } });
  assert.deepEqual(pts.back, [[5, 6, 123.45]]);
  const poly = roundTrip({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[0, 0, 10], [4, 0, 11], [4, 4, 12], [0, 4, 13], [0, 0, 10]]] } });
  assert.deepEqual(poly.back[0][0].map((v) => v[2]).sort((a, b) => a - b), [10, 10, 11, 12, 13]);
});
