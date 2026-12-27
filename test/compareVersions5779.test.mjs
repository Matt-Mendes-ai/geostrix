// TASKS.csv #5779 (group 16) — Compare model versions: what the user set is in the table, what the runs gave is in the fold. 19 of the 26 rows of "Parameters that
// changed" were results of a Grade shell's run (wallShare, alongHoles.atCutoffM and so on), and they buried the cut-off. Made-up records.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { diffParams } from "../src/lib/surfaceVersions.js";
import { comparedRows, paramRows } from "../src/lib/paramRows.js";

const base = { tool: "numeric grade shell", element: "Au", unit: "g/t", method: "idw2", searchRadiusM: 60, minHoles: 2 };
const A = { ...base, cutoff: 1, cellM: [8, 8, 9], wallShare: 0.02, alongHoles: { insideRunMedianM: 6, atCutoffM: 900 }, compositesInShell: { above: 90, inside: 80 }, meanGradeInShell: 2.1, samplePoints: 500, beyondDrilling: { share: 0.1 }, bodiesRemoved: { bodies: 3 }, okCounts: { neg: 1 },
  searchPlanes: [{ dip: 45, dipAzimuth: 120 }, null, { dip: 45, dipAzimuth: 120 }] };
const B = { ...base, cutoff: 2, cellM: [8, 8, 8], wallShare: 0.01, alongHoles: { insideRunMedianM: 4, atCutoffM: 300 }, compositesInShell: { above: 30, inside: 25 }, meanGradeInShell: 3.4, samplePoints: 500, reachLimit: { fromCompositesAtCutoffM: 35 }, gradeAreas: { grids: 4 } };

test("the settings that changed, and only those, whichever run has them", () => {
  const r = comparedRows(A, B, diffParams(A, B));
  assert.deepEqual(r.changed.map((c) => [c.label, c.a, c.b]), [["Cut-off (g/t)", "1", "2"], ["Cell size (m)", "8 × 8 × 9", "8 × 8 × 8"], ["Search planes", "45° → 120°", null], ["Reach limit (m)", null, "35"]]);
  assert.equal(r.more, 0, "no result is counted as a setting");
});

test("the runs' results: those of both, and those only one run has", () => {
  const d = diffParams(A, B), r = comparedRows(A, B, d), labels = r.results.map((c) => c.label);
  assert.ok(labels.includes("Mean grade") && labels.includes("Bodies removed") && labels.includes("Beyond the drilling"), labels.join());
  assert.ok(!labels.some((l) => l.startsWith("Cut-off")));
  assert.deepEqual(r.results.find((c) => c.label === "Composites inside"), { key: "compositesInShell", label: "Composites inside", a: "80 of 90", b: "25 of 30" });
  assert.equal(r.moreResults, 4, "wallShare, alongHoles, okCounts and gradeAreas have no short name: counted, not hidden");
  const other = { ...B, unit: "ppm" }; assert.ok(comparedRows(A, other, diffParams(A, other)).changed.some((c) => c.label === "Cut-off"), "two units: none beside the cut-off");
  assert.ok(!d.changed.some((c) => /wallShare|alongHoles|compositesInShell/.test(c.key)) && d.outcomes.some((c) => c.key === "alongHoles.atCutoffM"));
  assert.deepEqual([...d.onlyResults].sort(), ["beyondDrilling.share", "bodiesRemoved.bodies", "gradeAreas.grids", "okCounts.neg"]);
  assert.ok(d.onlyA.includes("bodiesRemoved.bodies"), "the exported table keeps every key");
});

test("a surface's details show the planes it was searched along, each once", () => {
  assert.deepEqual(paramRows({ searchPlanes: A.searchPlanes }).map((r) => [r.label, r.text]), [["Search planes", "45° → 120°"]]);
  assert.deepEqual(paramRows({ searchPlanes: [null] }), []);
});

test("the window: another version clears the numbers; the largest distance is said to be a lower bound; no run time", () => {
  const s = fs.readFileSync(new URL("../src/components/SurfaceCompareModal.jsx", import.meta.url), "utf8");
  assert.match(s, /const pick = \(set\) => \(e\) => \{ set\(e\.target\.value\); setResult\(null\);/);
  assert.match(s, /onChange=\{pick\(setAId\)\}/); assert.match(s, /onChange=\{pick\(setBId\)\}/);
  assert.match(s, /result\.identical \? "" : "≥ "/);
  assert.match(s, /onClick: runCompare, disabled: !surfA \|\| !surfB \|\| same \}/, "the button pressed keeps the keyboard while it works"); assert.match(s, /!surfB \|\| busy\) return;/);
  assert.doesNotMatch(s, /Computed in|performance\.now/);
});
