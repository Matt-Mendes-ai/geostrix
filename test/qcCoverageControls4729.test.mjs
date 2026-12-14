// TASKS.csv #4729 — a standard, blank or marked duplicate filled an unsampled assay gap in Data QC's coverage line, and made a hole with no
// drill sample count as assayed: the interval checks leave QC rows out (#601), the coverage infos did not. They now use the same rule
// (qaqcCore's isMarkedQcRow). Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { runDataQC } from "../src/lib/dataQC.js";
import { coverageInfos } from "../src/lib/dataQcCoverage.js";

const collars = ["DH-23-001", "DH-23-002", "DH-23-003"].map((hole_id, k) => ({ hole_id, x: k * 50, y: 0, z: 400, azimuth: 0, dip: 90, length: 30 }));
const s = (hole_id, from, to, sample_type = "sample") => ({ hole_id, from, to, sample_type, values: { Au: 0.5 } });
const base = [s("DH-23-001", 0, 10), s("DH-23-001", 20, 30), s("DH-23-002", 0, 30)];
const gapLine = (assays) => runDataQC({ project: { name: "t" }, collars, survey: [], layers: {}, boundaries: [], assays }).issues.map((i) => i.message).filter((m) => /unsampled gap/.test(m));

test("a control on the unsampled interval leaves the 10 m gap; a real sample fills it", () => {
  assert.equal(gapLine(base).length, 1);
  assert.match(gapLine(base)[0], /^1 unsampled gap\(s\) of more than 0\.05 m .* 1 hole\(s\), 10 m in all/);
  for (const type of ["standard", "blank", "duplicate", "CRM", "Field dup"]) {
    const g = gapLine([...base, s("DH-23-001", 10, 20, type)]);
    assert.equal(g.length, 1, type);
    assert.match(g[0], /10 m in all/, type);
  }
  assert.deepEqual(gapLine([...base, s("DH-23-001", 10, 20, "sample")]), []);
});

test("a hole whose only rows are controls has no assays in the hole counts", () => {
  const msgs = coverageInfos({ collars, assays: [...base, s("DH-23-003", 0, 1, "standard"), s("DH-23-003", 5, 6, "blank")] }).map((i) => i.message);
  assert.ok(msgs.some((m) => /^1 of 3 holes with a collar have no assays .*: DH-23-003\.$/.test(m)), msgs.join(" | "));
});
