// TASKS.csv #4694 (Codex audit 09, GS-67) — changing the project CRS tested fin(Number(v)), and Number(null) = Number("") = Number("  ") = 0, so a
// missing value became a number: a DC/IP endpoint with null x0 / y0 became a point about 674 km west of the zone, and a null field-reference dip
// direction or an empty trend dip azimuth became a real bearing (4.92° on the audit's fixture). Blank values stay blank; real zeros and numeric
// strings are still converted.
import test from "node:test";
import assert from "node:assert/strict";
import { reprojectProject } from "../src/lib/projectReproject.js";

const live = () => ({
  project: { epsg: 32610 },
  collars: [{ hole_id: "DH-23-001", x: 500000, y: 6100000, z: 320 }],
  dcipLines: [
    { id: "L1", line: { x0: null, y0: null, x1: 500100, y1: 6100000 } },
    { id: "L2", line: { x0: "", y0: "  ", x1: "500100", y1: "6100000" } },
    { id: "L3", line: { x0: undefined, y0: 6100000, x1: 500100, y1: 6100000, pts: { x1: null, y1: null, x2: 500050, y2: 6100050 } } },
  ],
  fieldStructuralRefs: [{ id: "a", dipDirDeg: null }, { id: "b", dipDirDeg: "" }, { id: "c", dipDirDeg: 0 }, { id: "d", dipDirDeg: "90" }],
  structuralTrends: { trends: [{ id: "t1", dipAzimuth: "" }, { id: "t2", dipAzimuth: null }, { id: "t3", dipAzimuth: " " }, { id: "t4", dipAzimuth: 0 }, { id: "t5", dipAzimuth: "45" }] },
});

test("#4694 a DC/IP endpoint with no coordinates keeps none; the complete one moves", () => {
  const { fields } = reprojectProject(live(), 32610, 32611, {});
  const [L1, L2, L3] = fields.dcipLines.map((d) => d.line);
  assert.equal(L1.x0, null); assert.equal(L1.y0, null);
  assert.ok(L1.x1 > 100000 && L1.x1 < 200000, `x1 ${L1.x1}`);
  assert.equal(L2.x0, ""); assert.equal(L2.y0, "  ");
  assert.equal(typeof L2.x1, "string"); assert.ok(Number(L2.x1) > 100000 && Number(L2.x1) < 200000);
  assert.equal(L3.x0, undefined); assert.equal(L3.y0, 6100000, "half a point is left as it is");
  assert.equal(L3.pts.x1, null); assert.equal(L3.pts.y1, null);
  assert.ok(L3.pts.x2 > 100000 && L3.pts.x2 < 200000);
});

test("#4694 a blank dip direction or dip azimuth stays blank; zero and numeric strings turn", () => {
  const { fields } = reprojectProject(live(), 32610, 32611, {});
  const r = Object.fromEntries(fields.fieldStructuralRefs.map((x) => [x.id, x.dipDirDeg]));
  assert.equal(r.a, null); assert.equal(r.b, "");
  assert.ok(Math.abs(r.c - 4.92) < 0.05, `zero turned: ${r.c}`);
  assert.ok(Math.abs(r.d - 94.92) < 0.05, `"90" turned: ${r.d}`);
  const t = Object.fromEntries(fields.structuralTrends.trends.map((x) => [x.id, x.dipAzimuth]));
  assert.equal(t.t1, ""); assert.equal(t.t2, null); assert.equal(t.t3, " ");
  assert.ok(Math.abs(t.t4 - 4.92) < 0.05, `zero turned: ${t.t4}`);
  assert.ok(Math.abs(t.t5 - 49.92) < 0.05, `"45" turned: ${t.t5}`);
});
