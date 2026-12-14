// TASKS.csv #4787 — samples offered as structures are read by the import's own parser: flat beds, degree signs and labels read as in a direct import. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { structureRowsFromSamples } from "../src/lib/structureTable.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const list = [["flat0", "", "0"], ["flatWord", "", "horizontal"], ["deg", "90°", "45°"], ["degWord", "120 deg", "90 deg"], ["plain", "30", "40"],
  ["noDip", "30", ""], ["noDir", "", "25"], ["quadrant", "N45E", "30"], ["steep", "30", "95"], ["none", "", ""]]
  .map(([id, Strike, Dip], i) => ({ sample_id: id, x: 500 + i, y: 600, z: 10, attrs: { Strike, Dip } }));
const direct = list.map((s) => ({ Station: s.sample_id, Easting: s.x, Northing: s.y, Elevation: s.z, ...s.attrs }));
const cols = { x: "Easting", y: "Northing", z: "Elevation", station: "Station", strike: "Strike", dip: "Dip" };

test("#4787 the same rows give the same readings and the same exclusions as a direct import", () => {
  const r = structureRowsFromSamples(list), a = parseStructureRows(r.rows, r.cols, {}), b = parseStructureRows(direct, cols, {});
  assert.deepEqual(a.rows.map((x) => [x.station, x.dip, x.dipDir]), [["flat0", 0, 0], ["flatWord", 0, 0], ["deg", 45, 180], ["degWord", 90, 210], ["plain", 40, 120]]);
  assert.deepEqual(a.rows.map((x) => x.station), b.rows.map((x) => x.station));
  assert.equal(r.n, 5);
  // a sample with no measurement is not a structure row at all; the others are reported for their reason
  assert.deepEqual([a.skipWhy.noDip, a.skipWhy.noDirection, a.skipWhy.bearingUnread, a.skipWhy.badDip, a.skipWhy.noMeasurement], [1, 1, 1, 1, 0]);
});

test("#4787 flat beds alone are offered", () => {
  const r = structureRowsFromSamples([{ sample_id: "f", x: 1, y: 2, attrs: { Strike: "", Dip: "0" } }, { sample_id: "d", x: 1, y: 2, attrs: { Strike: "10", Dip: "" } }]);
  assert.equal(r.n, 1);
});
