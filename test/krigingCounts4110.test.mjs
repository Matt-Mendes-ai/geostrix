// TASKS.csv #4110 and #4112 (#4108's correctness review) — the kriging floor was zero, not the poorest sample used (a negative-weight block could
// read below its lowest sample), and the Grade shell's kriging path (estimateDenseGrid) returned no counts at all. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateBlockModel, estimateDenseGrid, newOkCounts, countOk } from "../src/lib/estimation.js";
import { shellResult } from "../src/lib/paneSteps.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// three holes in a row, rich / middling / poor, and blocks past the poor one: a smooth (Gaussian) variogram carries the fall on past the poorest
// value through negative weights
const rowHoles = () => {
  const pts = [];
  for (const [x, v] of [[0, 10], [20, 5], [40, 1]]) for (let md = 1; md < 60; md += 2) pts.push({ x, y: 0, z: 100 - md, value: v, hole_id: `DH-23-0${x}`, length: 2 });
  return pts;
};
const OPTS = { bounds: { xmin: -10, xmax: 70, ymin: -10, ymax: 10, zmin: 40, zmax: 100 }, cellSize: { dx: 5, dy: 20, dz: 10 }, searchRadius: 80, minSamples: 1, maxSamples: 40, minHoles: 1,
  method: "ok", variogram: { model: "gaussian", nugget: 0.01, sill: 1, range: 60 } };

test("#4110 a kriged block is never below the poorest sample it used, and the run counts the ones held up", () => {
  const r = estimateBlockModel(rowHoles(), OPTS);
  let low = Infinity; for (const c of r.cells) low = Math.min(low, c.value);
  assert.ok(low >= 1 - 1e-9, `a kriged block at ${low}, the poorest sample 1`);
  assert.ok(r.okCounts.clampedLow > 0, JSON.stringify(r.okCounts));
  assert.ok(!("clampedNegative" in r.okCounts), "the zero floor's counter is gone");
  // a signed variable (a numeric log below zero): held within its own samples, not at 0 (the old floor cut it to 0)
  const signed = estimateBlockModel(rowHoles().map((p) => ({ ...p, value: p.value - 6 })), OPTS); // -5 .. 4
  let sLow = Infinity; for (const c of signed.cells) sLow = Math.min(sLow, c.value);
  assert.ok(sLow >= -5 - 1e-9 && sLow < 0, `the signed floor at ${sLow}, the poorest sample -5`);
});

test("#4112 the Grade shell's grid (estimateDenseGrid) returns the same kriging counts; other methods none", () => {
  const g = estimateDenseGrid(rowHoles(), { ...OPTS, method: "ok" });
  assert.deepEqual(Object.keys(g.okCounts).sort(), Object.keys(newOkCounts()).sort());
  assert.ok(g.okCounts.kriged + g.okCounts.exact + g.okCounts.fallbackIdw === g.estimated, JSON.stringify(g.okCounts));
  assert.ok(g.okCounts.negativeWeights > 0 && g.okCounts.clampedLow > 0, JSON.stringify(g.okCounts));
  assert.equal(estimateDenseGrid(rowHoles(), { ...OPTS, method: "idw2" }).okCounts, undefined);
  const c = newOkCounts();
  countOk(c, { okMode: "kriged", okNeg: true, okLow: true }); countOk(c, { okMode: "fallbackIdw" }); countOk(c, null); countOk(c, { value: 1 });
  assert.deepEqual(c, { kriged: 1, exact: 0, negativeWeights: 1, fallbackIdw: 1, beyondRange: 0, clampedLow: 1, clampedHigh: 0 });
});

test("#4110 / #4112 the words: the dialog says the floor; the shell says the same counts in its result's Details fold", () => {
  const m = src("components/GradeEstimationModal.jsx");
  assert.match(m, /\{result\.okCounts\.clampedLow \? ` \$\{tr\("\{n\} kriged grade\(s\) below their samples were set to the lowest\.", \{ n: result\.okCounts\.clampedLow\.toLocaleString\(\) \}\)\}` : "" \/\* #4110 \*\/\}/);
  assert.ok(!/below zero were set to 0/.test(m) && !/clampedNegative/.test(m), "the zero floor's sentence is gone");
  const p = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(p, /\{res\.okCounts && <MoreFold summary=\{tr\("Details"\)\} data-ok-counts=""[^>]*>\{tr\("\{kriged\} block\(s\) kriged\{v\}\{v2\}\{v3\}\."/);
  for (const k of ["clampedLow ? ` ${tr(\"{n} kriged grade(s) below their samples were set to the lowest.\"", "clampedHigh ? ` ${tr(\"{n} kriged grade(s) above their samples were set to the highest.\""]) assert.ok(p.includes(`res.okCounts.${k}`), k);
});

test("#4112 wiring: the shell run sums its grids' counts, keeps them with the shell, and its result says them", () => {
  const runs = src("modules/viewer/modellingRuns.js");
  assert.match(runs, /okCounts: grid\.okCounts \? \{\} : null \/\* #4112 \*\//);
  assert.match(runs, /if \(gridSum\.okCounts && g\.okCounts\) for \(const \[k, v\] of Object\.entries\(g\.okCounts\)\) gridSum\.okCounts\[k\] = \(gridSum\.okCounts\[k\] \|\| 0\) \+ \(Number\(v\) \|\| 0\);/);
  assert.match(runs, /\.\.\.\(gridSum\.okCounts \? \{ okCounts: gridSum\.okCounts \} : \{\}\)/);
  assert.deepEqual(shellResult({ params: { okCounts: { kriged: 4 } } }, null).okCounts, { kriged: 4 });
  assert.equal(shellResult({ params: {} }, null).okCounts, null);
});
