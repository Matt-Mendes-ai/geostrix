// TASKS.csv #5447 — map vertices were stored to 2 decimals whatever their units: 1 cm in metres, but about 1 km in degrees. A layer kept in
// longitude / latitude (a project with no CRS, or a geographic one) collapsed points some hundred metres apart into one. Made-up coordinates.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMapLayer } from "../src/lib/mapLayers.js";

const stored = (...pts) => normalizeMapLayer({ name: "m", geomType: "point", features: pts.map((p) => ({ parts: [[p]] })) }).features.map((f) => f.parts[0][0]);

test("longitude / latitude keeps 7 decimals (about 1 cm)", () => {
  assert.deepEqual(stored([-123.0012341, 54.1483129], [-123.0043212, 54.1498764]), [[-123.0012341, 54.1483129], [-123.0043212, 54.1498764]]);
  assert.deepEqual(stored([-123.001234449, 54.148312451]), [[-123.0012344, 54.1483125]]);
});

test("an elevation beside degrees is in metres: still to the cm", () => {
  assert.deepEqual(stored([-123.0012341, 54.1483129, 812.3456]), [[-123.0012341, 54.1483129, 812.35]]);
});

test("metres as before: to the cm", () => {
  assert.deepEqual(stored([500010.123456, 6000010.987654], [500020.004, 6000020.006]), [[500010.12, 6000010.99], [500020, 6000020.01]]);
});

test("a layer reprojected from degrees to metres is rounded as metres", () => {
  const r = normalizeMapLayer({ name: "m", geomType: "point", features: [{ parts: [[[-123.0012341, 54.1483129]]] }] }, () => [499919.4567, 6000001.2345]);
  assert.deepEqual(r.features[0].parts[0][0], [499919.46, 6000001.23]);
});
