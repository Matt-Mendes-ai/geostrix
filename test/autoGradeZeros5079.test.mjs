// TASKS.csv #5079 (Codex audit 37, GS-425) — 14 of 40 one-metre samples above the cut-off read 35 %; adding 80 measured zeros left it at 35 % though
// only 14 of 120 m are above (11.67 %). Zeros are left out of the log-scale split but are sampled length: they now count in the share. A missing
// assay is no sample and still does not. Synthetic grades.
import test from "node:test";
import assert from "node:assert/strict";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const collars = HOLES.map((hole_id, i) => ({ hole_id, x: (i % 2) * 100, y: Math.floor(i / 2) * 100, z: 500 }));
const base = Array.from({ length: 40 }, (_, i) => ({ hole_id: HOLES[i % 4], from: i, to: i + 1, value: i < 26 ? 0.3 + i / 100 : 4 + i / 20 }));
const extra = (value) => Array.from({ length: 80 }, (_, i) => ({ hole_id: HOLES[i % 4], from: 100 + i, to: 101 + i, value }));

test("measured zeros count in the length; missing assays do not; the cut-off is the same", () => {
  const a = autoGradeShell({ collars, samples: base, unit: "ppm" });
  assert.equal(a.ok, true, JSON.stringify(a.verdict));
  assert.equal(Math.round(1000 * a.values.shareAbove), 350);
  const z = autoGradeShell({ collars, samples: [...base, ...extra(0)], unit: "ppm" });
  assert.equal(Math.round(10000 * z.values.shareAbove), 1167);
  assert.equal(z.values.cutoff, a.values.cutoff);
  assert.match(z.reasons.find((r) => r.field === "cutoff").text, /\(12 % of the sampled length/);
  for (const missing of [null, NaN, undefined]) assert.equal(autoGradeShell({ collars, samples: [...base, ...extra(missing)], unit: "ppm" }).values.shareAbove, a.values.shareAbove);
});
