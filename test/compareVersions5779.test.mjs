// TASKS.csv #5779 (group 16) — Compare model versions: what the user set is in the table, what the runs gave is in the fold. 19 of the 26 rows of "Parameters that
// changed" were results of a Grade shell's run (wallShare, alongHoles.atCutoffM and so on), and they buried the cut-off. Made-up records.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { diffParams } from "../src/lib/surfaceVersions.js";
import { besideGrade, comparedRows, inOneUnit, paramRows, shownUnit } from "../src/lib/paramRows.js";
import { surfaceCompareRows } from "../src/lib/tableExports.js";
import { gradeUnitLabel } from "../src/lib/geochemColumns.js";

// as the window does it: the two records in one unit, then what differs
const compare = (a, b) => { const one = inOneUnit(a, b), d = diffParams(one.a, one.b), r = comparedRows(one, d);
  return { ...r, d, cut: r.changed.find((c) => c.key === "cutoff"), csv: surfaceCompareRows({ paramDiff: d, beside: (k) => besideGrade(k, one) }).filter((x) => /^(parameter|outcome) changed$/.test(x[0])) }; };

const base = { tool: "numeric grade shell", element: "Au", unit: "g/t", method: "idw2", searchRadiusM: 60, minHoles: 2 };
const A = { ...base, cutoff: 1, cellM: [8, 8, 9], wallShare: 0.02, alongHoles: { insideRunMedianM: 6, atCutoffM: 900 }, compositesInShell: { above: 90, inside: 80 }, meanGradeInShell: 2.1, samplePoints: 500, beyondDrilling: { share: 0.1 }, bodiesRemoved: { bodies: 3 }, okCounts: { neg: 1 },
  searchPlanes: [{ dip: 45, dipAzimuth: 120 }, null, { dip: 45, dipAzimuth: 120 }] };
const B = { ...base, cutoff: 2, cellM: [8, 8, 8], wallShare: 0.01, alongHoles: { insideRunMedianM: 4, atCutoffM: 300 }, compositesInShell: { above: 30, inside: 25 }, meanGradeInShell: 3.4, samplePoints: 500, reachLimit: { fromCompositesAtCutoffM: 35 }, gradeAreas: { grids: 4 } };

test("the settings that changed, and only those, whichever run has them", () => {
  const r = compare(A, B);
  assert.deepEqual(r.changed.map((c) => [c.label, c.a, c.b]), [["Cut-off (g/t)", "1", "2"], ["Cell size (m)", "8 × 8 × 9", "8 × 8 × 8"], ["Search planes", "45° → 120°", null], ["Reach limit (m)", null, "35"]]);
  assert.equal(r.more, 0, "no result is counted as a setting");
});

test("the runs' results: those of both, and those only one run has", () => {
  const { d, ...r } = compare(A, B), labels = r.results.map((c) => c.label);
  assert.ok(labels.includes("Mean grade") && labels.includes("Bodies removed") && labels.includes("Beyond the drilling"), labels.join());
  assert.ok(!labels.some((l) => l.startsWith("Cut-off")));
  assert.deepEqual(r.results.find((c) => c.label === "Composites inside"), { key: "compositesInShell", label: "Composites inside", a: "80 of 90", b: "25 of 30" });
  assert.equal(r.moreResults, 4, "wallShare, alongHoles, okCounts and gradeAreas have no short name: counted, not hidden");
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

// Matt, 2026-12-27: "Au > 1 g/t shell" said "Cut-off (ppm)"
const shell = (element, unit, cutoff, more = {}) => ({ tool: "numeric grade shell", element, unit, cutoff, meanGradeInShell: cutoff * 2, ...more });
const details = (p) => Object.fromEntries(paramRows(p).map((r) => [r.label, r.text]));

test("the cut-off has the unit of the shell's name: gold in ppm reads g/t, gold in ppb, copper in ppm and in % stay", () => {
  for (const [element, unit, a, b, shown] of [["Au", "ppm", 1, 2, "g/t"], ["Ag", "ppm", 30, 50, "g/t"], ["Au", "ppb", 500, 1000, "ppb"], ["Cu", "ppm", 2000, 5000, "ppm"], ["Cu", "%", 0.2, 0.5, "%"]]) {
    const A1 = shell(element, unit, a), r = compare(A1, shell(element, unit, b)), before = JSON.stringify(A1);
    assert.equal(shown, gradeUnitLabel(element, unit), "the rule of the name");
    assert.deepEqual([r.cut.label, r.cut.a, r.cut.b], [`Cut-off (${shown})`, a.toLocaleString("en-US"), b.toLocaleString("en-US")]);
    assert.deepEqual(r.csv[0], ["parameter changed", `cutoff (${shown})`, String(a), String(b)]);
    const d = details(A1); assert.equal(d[`Cut-off (${shown})`], a.toLocaleString("en-US")); assert.equal(d.Unit, shown); assert.equal(shownUnit(A1), shown);
    assert.equal(JSON.stringify(A1), before, "the record is not changed");
  }
});

test("two versions recorded in two units: both in one, and the number goes with it", () => {
  const g = compare(shell("Au", "ppm", 1), shell("Au", "ppb", 500));
  assert.deepEqual([g.cut.label, g.cut.a, g.cut.b], ["Cut-off (g/t)", "1", "0.5"]);
  assert.deepEqual(g.csv, [["parameter changed", "cutoff (g/t)", "1", "0.5"], ["parameter changed", "unit", "g/t", "ppb"], ["outcome changed", "meanGradeInShell (g/t)", "2", "1"]]);
  assert.deepEqual(g.results.map((x) => [x.label, x.a, x.b]), [["Mean grade (g/t)", "2", "1"]], "a grade beside it is converted with it, and says so");
  const turned = compare(shell("Au", "ppb", 500), shell("Au", "ppm", 1)); assert.deepEqual([turned.cut.label, turned.cut.a, turned.cut.b], ["Cut-off (g/t)", "0.5", "1"]);
  const c = compare(shell("Cu", "ppm", 2000), shell("Cu", "%", 0.5)); assert.deepEqual([c.cut.label, c.cut.a, c.cut.b], ["Cut-off (%)", "0.2", "0.5"]);
  const small = compare(shell("Cu", "ppm", 5), shell("Cu", "%", 0.5)); assert.equal(small.cut.a, "0.0005", "not rounded to 0.001");
  const same = compare(shell("Au", "ppm", 1), shell("Au", "ppb", 1000)); assert.equal(same.cut, undefined, "the same cut-off is no change"); assert.deepEqual(same.changed.map((x) => x.label), ["Unit"]); assert.equal(same.more, 0);
});

test("units that do not convert, two elements, or no unit: each keeps its own, none is made up", () => {
  const o = compare(shell("Au", "ppm", 1), shell("Au", "oz/t", 0.05)); assert.deepEqual([o.cut.label, o.cut.a, o.cut.b], ["Cut-off", "1 g/t", "0.05 oz/t"]);
  assert.deepEqual(o.csv[0], ["parameter changed", "cutoff", "1 g/t", "0.05 oz/t"]);
  const e = compare(shell("Au", "ppm", 1), shell("Cu", "%", 0.5)); assert.deepEqual([e.cut.label, e.cut.a, e.cut.b], ["Cut-off", "1 g/t", "0.5 %"]);
  const n = compare(shell("Au", undefined, 1), shell("Au", undefined, 2)); assert.deepEqual([n.cut.label, n.cut.a], ["Cut-off", "1"]);
  const p = { ...shell("Au", "ppb", 500), byProduct: { gradeUnit: "%", meanGrade: 0.4 } }; assert.equal(inOneUnit(shell("Au", "ppm", 1), p).b.byProduct.meanGrade, 0.4, "a by-product's grade has its own unit");
});

test("a Grade shell's details sentence takes its unit from the same place", () => {
  const s = fs.readFileSync(new URL("../src/modules/viewer/ModelCardParts.jsx", import.meta.url), "utf8");
  assert.match(s, /cutoff: s\.params\.cutoff, unit: shownUnit\(s\.params\)/); assert.doesNotMatch(s, /unit: s\.params\.unit/);
});

test("an open surface: the line says there is no volume difference, and no longer that the separations are exact", () => {
  const s = fs.readFileSync(new URL("../src/components/SurfaceCompareModal.jsx", import.meta.url), "utf8"), key = "(a draped contact, fault plane, or shell clipped by a domain or grid edge), so there is no volume difference.";
  assert.ok(s.includes(`tr("${key}")`)); assert.ok(!s.includes("still exact"));
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")); assert.ok(d[key]?.length > 40 && /\.$/.test(d[key]), l); assert.ok(!Object.keys(d).some((k) => k.includes("separations below are still exact")), l); }
});
