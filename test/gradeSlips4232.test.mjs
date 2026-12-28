// TASKS.csv #4232 (remainder of #4226, Kendal review) — grade-tool slips (1), (3), (8), (10), (11), (12). Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { elementCounts } from "../src/lib/paneSteps.js";
import { fillUnsampled } from "../src/lib/unsampledFill.js";
import { modellingPanesSource } from "./helpers/modellingPanesSource.mjs";

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("(1) one element across the grade tools: one remembered key, the lead commodity first among the shell's buttons", () => {
  const rows = [{ values: { Au: 1, Ag: 1, Cu: 1, Mo: 1 } }, { values: { Au: 1, Ag: 1, Cu: 1, Mo: 1 } }];
  assert.deepEqual(elementCounts(rows, ["Au", "Ag", "Cu", "Mo"]).map((c) => c.symbol), ["Au", "Ag", "Cu", "Mo"]); // a tie keeps the given order
  assert.deepEqual(elementCounts(rows, ["Au", "Ag", "Cu", "Mo"], "Mo").map((c) => c.symbol), ["Mo", "Au", "Ag", "Cu"]);
  assert.deepEqual(elementCounts([{ values: { Au: 1, Cu: 1 } }, { values: { Au: 1 } }], ["Au", "Cu"], "Cu").map((c) => c.symbol), ["Cu", "Au"]); // first whatever its count
  for (const f of ["components/GradeEstimationModal.jsx", "components/VariogramModal.jsx"]) {
    const s = src(f);
    assert.match(s, /preferredElement\(symbols, "grade", lead\)/, f);
    assert.match(s, /rememberElement\("grade", v\)/, f);
  }
  assert.match(modellingPanesSource(), /preferredElement\(shellSymbols, "grade", shellLead, shellBelow\)/);
  assert.match(modellingPanesSource(), /elementCounts\(rows, shellSymbols, shellLead\)/);
  const pane = src("modules/viewer/panes/GradeShellPane.jsx");
  assert.match(pane, /rememberElement\("grade", next\)/);
  assert.match(pane, /elements = \[\.\.\.ranked, \.\.\.symbols\.filter\(/); // #5779: one list with every element, so the one in use is always in it
});

test("(3) the spacing between samples of different holes has one name", () => {
  const runs = src("modules/viewer/modellingRuns.js"), est = src("components/GradeEstimationModal.jsx");
  assert.match(runs, /lies more than one sample spacing \(\{s\} m\) from every composite/);
  assert.match(runs, /is over one sample spacing \(\{s\} m\) from any sample/);
  assert.match(est, /is under the sample spacing \(\{s\} m\)\{v\}/);
  assert.match(est, /s: Math\.round\(v\.betweenHoleM\)/);
  assert.match(est, /2\.5 times the \{m\} m between holes' samples/);
  assert.match(est, /2\.5 times the \{m\} m sample spacing\)/);
  assert.ok(!/typical hole spacing \(\{s\} m\)/.test(est));
});

test("(8) Text size Larger: the current step keeps its label, a choice wraps, the Method box fits its text", () => {
  const sp = src("components/StepPane.jsx");
  assert.match(sp, /flex: on \? "1 0 auto" : 1, minWidth: on \? 0 : 24/);
  assert.match(sp, /<span style=\{\{ fontWeight: on \? 600 : 400, minWidth: 0, overflowWrap: "anywhere"/);
  assert.match(src("components/GradeEstimationModal.jsx"), /box\(210, <Field label=\{tr\("Method"\)\}>[\s\S]{0,300}?setMethod\(e\.target\.value\)\} style=\{choiceBox\}/);
});

test("(10) a run restricted to a solid says how many blocks the solid holds", () => {
  const est = src("components/GradeEstimationModal.jsx");
  assert.match(est, /about \{k\} inside it are kept/);
  assert.match(est, /k: reachSolid\.volumeM3 > 0 \? Math\.round\(reachSolid\.volumeM3 \/ \(cell3\.dx \* cell3\.dy \* cell3\.dz\)\)/);
  assert.match(est, /volumeM3: closed \? Math\.abs\(meshVolume\(sh\.positions, sh\.indices\)\) : null/);
});

test("(11) barren fill: nothing above a hole's first sample of any element; core sampled for another element is filled", () => {
  const collars = [{ hole_id: "DH-23-001", max_depth: 60 }, { hole_id: "DH-23-002", max_depth: 60 }];
  const assays = [
    { hole_id: "DH-23-001", from: 12, to: 20, values: { Cu: 800 } }, // 0-12 m: no sample of anything (casing, overburden)
    { hole_id: "DH-23-001", from: 30, to: 40, values: { Cu: 1200 } },
    { hole_id: "DH-23-002", from: 0, to: 12, values: { Au: 0.1 } }, // core, sampled for gold only
    { hole_id: "DH-23-002", from: 12, to: 20, values: { Cu: 500 } },
  ];
  const f = fillUnsampled(assays, collars, "Cu", "ppm", { Cu: "ppm", Au: "ppm" }, 10);
  const of = (h) => f.fills.filter((r) => r.hole_id === h).map((r) => [r.from, r.to]);
  assert.deepEqual(of("DH-23-001"), [[20, 30], [40, 60]]);
  assert.deepEqual(of("DH-23-002"), [[0, 12], [20, 60]]);
  assert.equal(f.filledM, 30 + 52);
});

test("(12) the geoML install button says geoML", () => {
  const p = src("components/PredictivePanel.jsx");
  assert.match(src("modules/viewer/PredictiveAddonCard.jsx"), /tr\("Install geoML…"\)/); // its own file since #5949
  assert.ok(!p.includes("Install predictive modelling"));
});
