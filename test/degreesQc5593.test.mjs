// TASKS.csv #5593 — "Check my data" names collars that are degrees, or thousands of km from the rest. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { runDataQC } from "../src/lib/dataQC.js";

const projected = { epsg: 32610 };

const qc = (collars, project = projected) => runDataQC({ project, collars, survey: [], layers: {}, boundaries: [], assays: [] }).issues;
const collar = (hole_id, x, y) => ({ hole_id, x, y, z: 900, azimuth: 0, dip: 60, length: 120 });

test("Data QC names collars thousands of km from the rest, and collars that are all degrees", () => {
  const metres = [1, 2, 3].map((i) => collar(`M${i}`, 520000 + 50 * i, 5500000));
  const mixed = qc([...metres, collar("D1", -122.72, 49.65), collar("D2", -122.721, 49.651)]).filter((i) => /km from the other collars/.test(i.message));
  assert.deepEqual(mixed.map((i) => i.holeId ?? i.hole_id), ["D1", "D2"]);
  const all = qc([collar("D1", -122.72, 49.65), collar("D2", -122.721, 49.651)]);
  assert.ok(all.some((i) => /degrees/.test(i.message) && i.severity !== "info"));
  assert.ok(!qc(metres).some((i) => /degrees|km from the other/.test(i.message)));
  assert.ok(!qc([collar("L1", 0, 0), collar("L2", 100, 75)]).some((i) => /degrees|km from the other/.test(i.message)));
});
