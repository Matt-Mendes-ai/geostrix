// TASKS.csv #4786 — a sample with no coordinate (null or blank) is not placed at 0: missing Easting / Northing is skipped and counted, missing Elevation stays blank. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { structureRowsFromSamples } from "../src/lib/structureTable.js";
import { parseStructureRows } from "../src/lib/mapStructures.js";

const s = (id, x, y, z, dip = 40, strike = 50) => ({ sample_id: id, x, y, z, attrs: { Strike: strike, Dip: dip } });
const run = (list) => { const r = structureRowsFromSamples(list); return { r, out: parseStructureRows(r.rows, r.cols, {}) }; };

test("#4786 null or blank Easting / Northing: no point at zero, and the row is counted as having none", () => {
  const { r, out } = run([s("ok", 500, 600, 10), s("nullX", null, 2, null), s("spaceY", 3, "  ", 1), s("emptyX", "", 4, 1)]);
  assert.equal(r.n, 1);
  assert.deepEqual(out.rows.map((x) => x.station), ["ok"]);
  assert.equal(out.skipWhy.noXY, 3);
});

test("#4786 a missing Elevation stays missing", () => {
  const { out } = run([s("nullZ", 500, 600, null), s("blankZ", 501, 600, " "), s("noZ", 502, 600, undefined)]);
  assert.deepEqual(out.rows.map((x) => x.z), [null, null, null]);
});

test("#4786 a real zero is a coordinate, and blank angles are not zero", () => {
  const { out } = run([s("zero", 0, 0, 0)]);
  assert.deepEqual([out.rows[0].x, out.rows[0].y, out.rows[0].z], [0, 0, 0]);
  assert.equal(structureRowsFromSamples([s("blank", 1, 1, 1, "  ", " ")]), null);
});
