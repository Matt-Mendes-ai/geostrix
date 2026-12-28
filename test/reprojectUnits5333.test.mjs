// TASKS.csv #5333 — "Reproject all data" between a foot CRS and a metre one: block plan sizes change with the unit as their centres do, heights and typed
// distances keep their numbers and the report says so. A metre project is not offered the move into a foot CRS. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { installEpsgRegistry, pointTransform, isMetricProjectedEpsg } from "../src/lib/reproject.js";
import { emptyFields } from "../src/lib/projectFields.js";

installEpsgRegistry(JSON.parse(readFileSync(new URL("../src/lib/epsgRegistry.json", import.meta.url), "utf8")));
const UTM = 26910, FT = 2285, M = 6596; // NAD83 / UTM 10N; Washington North in US survey feet; the same zone in metres
const [E, N] = pointTransform(UTM, FT)(600000, 5350000);
const said = (r) => r.report.notes.filter((n) => /typed distances are unchanged/i.test(n));
function sample(epsg, x, y) {
  const live = emptyFields();
  live.project = { name: "T", epsg };
  live.collars = [{ hole_id: "DH-23-001", x, y, z: 500, azimuth: 90, dip: -45, length: 200 }];
  live.voxelModels = [{ id: "v1", name: "Blocks", cells: [0, 1, 2].map((i) => ({ x: x + 50 * i, y, z: 400, dx: 50, dy: 50, dz: 10, value: i })) }];
  return live;
}

test("#5333 feet to metres: neighbouring blocks still touch, their height is kept, and the report says what kept its number", () => {
  const live = sample(FT, E, N), r = reprojectProject(live, FT, UTM), c = r.fields.voxelModels[0].cells;
  const apart = Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y);
  assert.ok(Math.abs(apart - 15.24) < 0.02, `50 ft is ${apart} m`);
  assert.ok(Math.abs(c[0].dx - apart) < 0.02 && Math.abs(c[0].dy - apart) < 0.02, `a block ${c[0].dx} x ${c[0].dy} m, centres ${apart} m apart`);
  assert.deepEqual(c.map((b) => [b.z, b.dz, b.value]), [[400, 10, 0], [400, 10, 1], [400, 10, 2]]);
  assert.equal(r.fields.collars[0].length, 200);
  assert.equal(said(r).length, 1, r.report.notes.join(" | "));
  assert.equal(live.voxelModels[0].cells[0].dx, 50, "the project read from is not changed");
});

test("#5333 one unit on both sides: block sizes are exactly as they were, and nothing is said about units", () => {
  const [mx, my] = pointTransform(UTM, M)(600000, 5350000);
  for (const [live, from, to] of [[sample(UTM, 600000, 5350000), UTM, M], [sample(M, mx, my), M, UTM], [sample(FT, E, N), FT, 2927]]) {
    const r = reprojectProject(live, from, to);
    assert.deepEqual(r.fields.voxelModels[0].cells.map((b) => [b.dx, b.dy]), [[50, 50], [50, 50], [50, 50]], `${from} to ${to}`);
    assert.equal(said(r).length, 0, `${from} to ${to}`);
  }
});

test("#5333 a metre project is not offered the move into a foot CRS: the pane's test, and the button behind it", () => {
  assert.equal(isMetricProjectedEpsg(UTM), true); assert.equal(isMetricProjectedEpsg(FT), false); assert.equal(isMetricProjectedEpsg(M), true);
  const s = readFileSync(new URL("../src/modules/CartographyModule.jsx", import.meta.url), "utf8");
  assert.match(s, /const offMetric = !!changing && metric === true && !isGeographic\(newCrs\) && isMetricProjectedEpsg\(newCrs\) === false;/);
  assert.match(s, /\{!offMetric && <><Switch[\s\S]{0,1200}onClick=\{moveAll\}/);
});
