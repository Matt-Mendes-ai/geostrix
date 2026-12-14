// TASKS.csv #4631 (audit GS-11) — an interval past the end of a hole's trace was written to the composite and intercept CSVs with the
// end-of-hole point as its coordinates (pointOnTrace holds the end point, right for drawing). A depth outside the trace has no position:
// its columns stay blank and the row says why.
import test from "node:test";
import assert from "node:assert/strict";
import { desurveyHole, intervalXYZ, pointOnTrace } from "../src/lib/desurvey.js";
import { compositeRows, interceptRows } from "../src/lib/drillReportExport.js";
import { interceptLocations } from "../src/lib/interceptLocation.js";

const collar = { hole_id: "V", x: 0, y: 0, z: 100, azimuth: 0, dip: 90, length: 100 }; // vertical, 100 m
const trace = desurveyHole(collar, [], "minimumCurvature");
const at = (from, to) => ({ hole_id: "V", from, to, length: to - from, avgGrade: 1, intervals: 1 });
const comp = (rows) => compositeRows(rows, { symbol: "Cu", unit: "ppm", traces: new Map([["V", trace]]) });
const COLS = ["x_from", "y_from", "z_from", "x_mid", "y_mid", "z_mid", "x_to", "y_to", "z_to"];
const z = (r) => [r.z_from, r.z_mid, r.z_to];

test("composites: partly and wholly past the end are blank there, and said so", () => {
  const rows = comp([at(10, 20), at(95, 105), at(110, 120)]);
  assert.deepEqual(z(rows[0]), ["90.00", "85.00", "80.00"]);
  assert.deepEqual(z(rows[1]), ["5.00", "0.00", ""]);
  assert.deepEqual(COLS.map((k) => rows[2][k]), COLS.map(() => ""));
  assert.equal(rows[0].xyz_note, "");
  for (const r of rows.slice(1)) assert.match(r.xyz_note, /outside the hole's trace \(0 to 100 m\)/);
  assert.deepEqual(Object.keys(rows[0]), Object.keys(rows[2]));
});

test("exactly at the end, and rounding noise, keep their coordinates; no note column then", () => {
  for (const to of [100, 100 + 1e-9, 100.005]) {
    const [r] = comp([at(98, to)]);
    assert.ok(r.z_to !== "" && Math.abs(Number(r.z_to)) <= 0.01, `to ${to}: ${r.z_to}`);
    assert.ok(!("xyz_note" in r));
  }
  assert.equal(comp([at(98, 100.5)])[0].z_to, "");
  const [s] = comp([at(-1e-9, 2)]);
  assert.equal(s.z_from, "100.00");
});

test("intercepts: the midpoint is blank past the trace, the collar columns stay", () => {
  const results = [at(10, 20), at(95, 105), at(110, 120)];
  const loc = interceptLocations(results, [collar], [], "minimumCurvature", null);
  const rows = interceptRows(results, { symbol: "Cu", unit: "ppm", loc });
  assert.deepEqual(rows.map((r) => [r.mid_z, r.collar_z]), [[85, 100], [0, 100], ["", 100]]); // 95-105: its midpoint is at the end
  assert.deepEqual(rows.map((r) => r.xyz_note !== ""), [false, false, true]);
  const inside = interceptLocations([results[0]], [collar], [], "minimumCurvature", null)(results[0]);
  assert.ok(!("xyz_note" in inside));
});

test("a hole with one survey station and no length has no position below its collar; drawing still holds the end point", () => {
  const t = desurveyHole({ x: 0, y: 0, z: 100 }, [{ depth: 0, azimuth: 0, dip: 90 }], "minimumCurvature");
  assert.equal(t.length, 1);
  assert.equal(intervalXYZ(t, 10, 12).mid, null);
  assert.equal(pointOnTrace(trace, 120).z, 0); // rendering: unchanged
});
