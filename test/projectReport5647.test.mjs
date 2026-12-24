// TASKS.csv #5647 — two one-metre samples and a repeat of the first read 3.0 m at 7.0 ppm with nothing said; a 20 m collar surveyed to 30 m added
// 30 m to the total while its row said 20
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleCoverage, holeDepths, projectReportRows } from "../src/lib/analysisExports.js";

const iv = (hole_id, from, to) => ({ hole_id, from, to });

test("#5647 metres covered once, and how many intervals repeat or overlap an earlier one", () => {
  assert.deepEqual(sampleCoverage([iv("A", 0, 1), iv("A", 1, 2), iv("A", 0, 1)]), { covered: 2, overlaps: 1 });
  assert.deepEqual(sampleCoverage([iv("A", 5, 7), iv("A", 0, 10), iv("A", 9, 12), iv("B", 0, 2)]), { covered: 14, overlaps: 2 });
  assert.deepEqual(sampleCoverage([iv("A", 0, 1), iv("A", 1, 2), iv("A", 3, 4)]), { covered: 3, overlaps: 0 }, "touching is not overlapping");
  assert.deepEqual(sampleCoverage([iv("A", 2, 2), iv("A", 3, 1), iv("A", "x", 4)]), { covered: 0, overlaps: 0 }, "no usable length");
  assert.deepEqual(sampleCoverage([iv(1, 0, 1), iv("1", 0, 1)]), { covered: 1, overlaps: 1 }, "hole 1 and hole \"1\" are one hole");
});

test("#5647 the depth used of each hole: the deeper of collar length and last survey, marked where it is not the length", () => {
  const collars = [{ hole_id: "A", length: 20 }, { hole_id: "B", length: 50 }, { hole_id: "C" }, { hole_id: "D" }, { hole_id: 5, length: 10 }];
  const survey = [{ hole_id: "A", depth: 30 }, { hole_id: "A", depth: 0 }, { hole_id: "B", depth: 40 }, { hole_id: "C", depth: 25 }, { hole_id: "5", depth: 12 }];
  assert.deepEqual(holeDepths(collars, survey), [{ used: 30, differs: true }, { used: 50, differs: false }, { used: 25, differs: true }, { used: null, differs: false }, { used: 12, differs: true }]);
});

const base = { layerCounts: [], surfaceStats: [], mediumCounts: {}, qaqcExcluded: 0 };
const table = (collars, survey, assayStats = []) => projectReportRows({ project: {}, collars, survey, surfaceSampleCount: 0, report: { ...base, totalMetres: 30, assayStats }, generated: "x" });
const col = { hole_id: "A", x: 1, y: 2, z: 3, azimuth: 0, dip: 90, length: 20 };

test("#5647 the drillhole table shows the depth used and marks it, only when a hole differs", () => {
  const rows = table([col, { ...col, hole_id: "B" }], [{ hole_id: "A", depth: 30, azimuth: 0, dip: 90 }]);
  const head = rows.find((r) => r[0] === "hole_id"), a = rows.find((r) => r[0] === "A"), b = rows.find((r) => r[0] === "B");
  assert.deepEqual(head, ["hole_id", "x", "y", "z", "azimuth", "dip", "length", "depth_used", "depth_note"]);
  assert.deepEqual(a.slice(6), [20, 30, "not the collar length"]);
  assert.deepEqual(b.slice(6), [20, 20, ""]);
  assert.deepEqual(table([col], []).find((r) => r[0] === "hole_id"), ["hole_id", "x", "y", "z", "azimuth", "dip", "length"]);
});

test("#5647 the assay table names its sum, and gives the metres covered once and the overlaps", () => {
  const rows = table([col], [], [{ symbol: "Au", unit: "g/t", n: 3, metres: "3.0", covered: "2.0", overlaps: 1, mean: "7.000", min: "1.000", max: "10.000", noLength: 0 }]);
  const at = rows.findIndex((r) => r[0] === "Element");
  assert.deepEqual(rows[at], ["Element", "Unit", "n", "Sum of sample lengths (m)", "Metres covered once", "Repeated or overlapping intervals", "Length-weighted mean", "Min", "Max", "Intervals without a usable length (not in the mean)"]);
  assert.deepEqual(rows[at + 1], ["Au", "g/t", 3, "3.0", "2.0", 1, "7.000", "1.000", "10.000", 0]);
});

test("#5647 the dialog totals the same depths and says the overlaps; nothing is left out of the mean", () => {
  const src = readFileSync(new URL("../src/components/ProjectReportModal.jsx", import.meta.url), "utf8");
  assert.match(src, /holeDepths\(collars, survey\)/);
  assert.match(src, /sampleCoverage\(/);
  assert.match(src, /tr\("Repeats or overlaps"\)/);
  assert.match(src, /const W = usable\.reduce\(\(s, p\) => s \+ p\.w, 0\);/);
});
