// TASKS.csv #4212-#4226 (Kendal review batch 3, the grade tools) — the drilling-plane rule's three new doors, drill sites in the hole bracket, the
// Estimation dialog's per-element variogram, the Grade-tonnage density kept with the model, the grade shell's run lengths, the decimal comma and the
// small slips. Synthetic data only: made-up holes and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planeVsDrilling, MOST_SAMPLES, HOLES_IN, NOT_PLANE } from "../src/lib/drillingPlane.js";
import { samplesTrend } from "../src/lib/samplesTrend.js";
import { drillSitesOf } from "../src/lib/estimation.js";
import { shellResult } from "../src/lib/paneSteps.js";
import { decimalCommaFormula } from "../src/lib/blockCalc.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const rng = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
// three pads, five holes fanned at -50 to -65, 2 m samples, grade anywhere along them (no body of its own)
function pads(seed = 11) {
  const r = rng(seed), pts = [], holes = [[0, 0, 80, 50], [0, 0, 120, 60], [300, 40, 90, 55], [300, 40, 70, 65], [-280, 90, 100, 58]];
  holes.forEach(([x0, y0, az, dip], h) => {
    const a = (az * Math.PI) / 180, d = (dip * Math.PI) / 180;
    for (let m = 1; m < 300; m += 2) pts.push({ hole_id: `DH-23-00${h + 1}`, x: x0 + Math.sin(a) * Math.cos(d) * m, y: y0 + Math.cos(a) * Math.cos(d) * m, z: -Math.sin(d) * m, value: r() * 2 });
  });
  return pts;
}

test("#4212 a cut-off below every sample gives the plane of all the composites: the drilling's, whatever the holes do", () => {
  const P = pads(), at = P.filter((p) => p.value >= -1), f = samplesTrend(at);
  assert.ok(f, "a plane");
  const v = planeVsDrilling(f, P, at.length, { usedPts: at });
  assert.equal(v.mostSamples, true);
  assert.equal(v.drilling, true);
  assert.ok(MOST_SAMPLES > 0.5 && HOLES_IN > 0.5 && NOT_PLANE > 1);
  for (const k of ["notPlane", "mostSamples", "holesIn"]) assert.equal(typeof v[k], "boolean", k);
});

test("#4212 every caller of the rule goes through planeVsDrilling", () => {
  for (const p of ["lib/viewer/shellPlane.js", "lib/viewer/shellEnvelope.js", "lib/trendCandidates.js", "components/TrendsPanel.jsx"]) assert.match(src(p), /planeVsDrilling\(/, p);
});

test("#4213 two holes from one pad are one drill site; a hole on another pad is another", () => {
  const hole = (x, y, dx) => Array.from({ length: 20 }, (_, i) => ({ x: x + dx * i, y, z: -2 * i }));
  const byHole = new Map([["DH-23-001", hole(0, 0, 1)], ["DH-23-002", hole(2, 1, -1)], ["DH-23-003", hole(250, 0, 1)], ["DH-23-004", hole(0, 260, 1)]]);
  const s = drillSitesOf(byHole);
  assert.equal(s.get("DH-23-001"), s.get("DH-23-002"));
  assert.notEqual(s.get("DH-23-001"), s.get("DH-23-003"));
  assert.equal(new Set(s.values()).size, 3);
});

test("#4213 / #4216 the Estimation dialog: one-sided blocks are not 'surrounded'; each element keeps its own method and variogram", () => {
  const m = src("components/GradeEstimationModal.jsx");
  assert.match(m, /export const surroundedOf = \(sc\) => Math\.max\(0, \(sc\?\.interpolated \|\| 0\) - Math\.min\(sc\?\.interpolated \|\| 0, sc\?\.oneSided \|\| 0\)\);/);
  assert.match(m, /vgByElement\.current\[symbol\] = \{ method, vgModel, vgNugget, vgSill, vgRange, vgSent(, drift)? \};/);
  assert.match(m, /switchElement\(e\.target\.value\)/);
});

test("#4214 / #4225 Grade-tonnage: the typed density stays with the model and is named; the cut-offs are read as side 4's table reads them", () => {
  const g = src("components/GradeTonnageModal.jsx");
  assert.match(g, /useState\(\(\) => String\(modelTypedDensity\(model\) \?\? ""\)\)/);
  assert.match(g, /updateVoxelModel\?\.\(model\.id, \{ tonnageDensity: rho, tonnageTyped: true \}\)/);
  assert.match(g, /data-density-used=""/);
  assert.match(g, /import \{ readCutoffs \} from "\.\.\/lib\/cutoffTable\.js";/);
  assert.match(g, /data-cutoffs-read=""/);
  assert.ok(g.indexOf('{tr("Beyond the samples")}</th>') < g.lastIndexOf('<th style={th}>{tr("Tonnes")}</th>'), "the support columns before the tonnes");
});

test("#4217 the shell's result carries one hole's share and the run lengths; a shell three times its runs is the cells' doing", () => {
  const r = shellResult({ params: { alongHoles: { oneHoleVolumeShare: 0.6, insideRunMedianM: 30, atCutoffRunMedianM: 6 } } }, null);
  assert.equal(r.oneHole, 0.6);
  assert.equal(r.runsIn, 30);
  assert.equal(r.runsAt, 6);
  assert.equal(r.thick, true);
  const q = shellResult({ params: {} }, null);
  assert.equal(q.oneHole, null);
  assert.equal(q.thick, false);
});

test("#4225 a decimal comma between digits is a decimal point when the formula calls no function", () => {
  assert.equal(decimalCommaFormula("Cu + Mo * 4,5"), "Cu + Mo * 4.5");
  assert.equal(decimalCommaFormula("max(Cu, 4,5)"), "max(Cu, 4,5)");
  assert.equal(decimalCommaFormula("Cu, Mo"), "Cu, Mo");
  assert.match(src("components/BlockCalculatorModal.jsx"), /decimalCommaFormula\(formula\)/);
});

test("#4226 small slips: the suggestion's reason only while kept, no negative assay cut-off, the volume to three figures, no ounces for every metal", () => {
  assert.match(src("modules/viewer/guided/GuidedTool.jsx"), /\{sug\?\.reason && keptSuggestion /);
  const p = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(p, /<NumberInput allowEmpty min=\{numSrc \? null : 0/);
  assert.match(p, /fig\(shellVolumeText\(res\.volumeM3\)\)/); // fig: a dash where the project is not in metres; the three figures: test/volumeWithheld5720.test.mjs
  assert.ok(!/ounces/.test(src("components/GradeEstimationModal.jsx")) && !/changes the ounces/.test(src("components/GradeTonnageModal.jsx")));
  assert.ok(!/of those are above the/.test(src("components/GradeEstimationModal.jsx")));
});
