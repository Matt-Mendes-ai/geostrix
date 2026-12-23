// TASKS.csv #5460 — the same rounding to 2 decimals (about 1 km in degrees) elsewhere: moving a project into a geographic CRS rounded map layers
// and generated surfaces; a raster's cells read as survey points kept 3 (about 100 m). And a layer saved that way is named. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { gridToSurveyRows } from "../src/lib/raster.js";
import { roundedDegrees } from "../src/lib/mapLayers.js";
import { f32ToB64 } from "../src/lib/inversion.js";

const toDegrees = (x, y) => [-123 + (x - 500000) / 1e5, 54 + (y - 6000000) / 1e5];

test("a move into degrees keeps 7 decimals on map layers and generated surfaces; metres stay at 1 cm", () => {
  const live = { mapLayers: [{ name: "m", features: [{ parts: [[[500123.4, 6000456.7]]] }] }], generatedSurfaces: [{ id: "s", vertices: [500123.4, 6000456.7, 800, 500223.4, 6000456.7, 800, 500123.4, 6000556.7, 800] }] };
  const { fields: f } = reprojectProject(live, 32610, 4326, { transform: Object.assign(toDegrees, { geographic: true }) });
  assert.deepEqual(f.mapLayers[0].features[0].parts[0][0], [-122.998766, 54.004567]);
  assert.deepEqual(f.generatedSurfaces[0].vertices.slice(0, 2), [-122.998766, 54.004567]);
  const back = reprojectProject(live, 32610, 32609, { transform: (x, y) => [x + 0.12345, y] }).fields;
  assert.deepEqual(back.mapLayers[0].features[0].parts[0][0], [500123.52, 6000456.7]);
});

test("a geographic raster's cells keep 7 decimals as survey points", () => {
  const raster = { name: "g", grid: { nx: 2, ny: 1, x0: -123.0012341, yTop: 54.1483129, dx: 0.0001, dy: 0.0001, values: f32ToB64(new Float32Array([1, 2])) } };
  assert.deepEqual(gridToSurveyRows(raster).rows.map((r) => [r.x, r.y]), [[-123.0012341, 54.1483129], [-123.0011341, 54.1483129]]);
});

test("a layer saved rounded is told apart from a graticule, a metric layer and a good one", () => {
  const layer = (pts, sourceEpsg = 4326) => ({ sourceEpsg, features: [{ parts: [pts] }] });
  assert.equal(roundedDegrees(layer([[-123, 54.15], [-123.01, 54.14], [-122.99, 54.13]])), true);
  assert.equal(roundedDegrees(layer([[-123.0012, 54.15], [-123.01, 54.14], [-122.99, 54.13]])), false); // good: more decimals
  assert.equal(roundedDegrees(layer([[-123, 54], [-122.5, 54], [-122.5, 54.5]])), false); // a graticule / box in round steps
  assert.equal(roundedDegrees(layer([[120.25, 35.12], [130.57, 40.11], [121.33, 36.18]], 32610)), false); // a metric source
  assert.equal(roundedDegrees(layer([[120.25, 35.12], [130.57, 40.11], [121.33, 36.18]], null)), false); // no CRS of its own: can't tell
  assert.equal(roundedDegrees(layer([[500000.25, 6000000.12], [500010.57, 6000000.11], [500020.33, 6000010.18]])), false); // reprojected to metres
});
