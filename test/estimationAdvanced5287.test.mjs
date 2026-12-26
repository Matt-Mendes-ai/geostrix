// TASKS.csv #5287 — Grade estimation and the variogram on the standard pieces (#5214): every "Fine-tune…" fold is an Advanced fold that says
// how many of its choices differ from the usual and which (a result-changing choice is never hidden), by a short label; a failed run says what failed and how to go on, the raw message behind More (lib/runFailure.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5287 Grade estimation: its three Fine-tune folds count their changed choices", () => {
  const m = src("components/GradeEstimationModal.jsx");
  assert.ok(!m.includes('<MoreFold summary={tr("Fine-tune…")}>'));
  assert.equal(m.split("<AdvancedFold changes={changedOnce([").length - 1, 3);
  for (const pair of ["[adv.log, logValues, false]", "[adv.qc, includeQAQC, false]", "[adv.plane, planePref, true]", "[adv.flat, flatReach, \"\"]", "[adv.minHoles, minHoles, 2]",
    "[adv.minHoles, materialHoles, true]", "[adv.maxSamples, maxSamples, 16]", "[adv.maxPerHole, maxPerHole, 0]", "[adv.hgMin, hgMin, \"\"]", "[adv.hgMin, hgFactor, 0.5]",
    "[adv.below, belowGround, true]", "[adv.shell, gradeLimit ? \"\" : shellId, \"\"]", "[adv.support, classifySupport, true]", "[adv.budget, blockBudget, MAX_BLOCKS]"]) assert.ok(m.includes(pair), pair);
  // a cap (typed, automatic or per domain) and a floor rule count too
  assert.ok(m.includes("[adv.cap, capOn, false]") && m.includes("[adv.floor, floorOn, false]"));
  // short labels for the count; the controls keep their own (still behind the fold), and two settings of one control share a label
  assert.match(m, /const adv = \{ log: tr\("log10"\), cap: tr\("Cap"\), floor: tr\("Floor"\), qc: tr\("QC samples"\)/);
  assert.ok(m.includes("const changedOnce = (pairs) => [...new Set(changedOf(pairs))];"));
  assert.match(m, /else setError\(e\.cancelled \? tr\("Estimation cancelled\."\) : describeError\(runFailure\(tr\("Estimation failed\."\), e\)\)\);/);
  assert.match(m, /<ErrorDetails error=\{error\} \/>/);
});

test("#5287 the variogram: its Fine-tune fold counts its changed choices; a failure in the standard shape", () => {
  const v = src("components/VariogramModal.jsx");
  assert.ok(!v.includes('<MoreFold summary={tr("Fine-tune…")}>'));
  assert.ok(v.includes('<AdvancedFold data-fine-tune="variogram" style={{ marginBottom: 0 }} changes={changes}') && v.includes("const changes = changedOf([")); // one window: #5779
  assert.match(v, /if \(!e\?\.cancelled\) setError\(describeError\(runFailure\(tr\("Variogram calculation failed\."\), e\)\)\);/);
  assert.match(v, /<ErrorDetails error=\{error\} \/>/);
  const c = src("components/GradeEstimationCrossVal.jsx");
  assert.match(c, /if \(!e\.cancelled\) setState\(\{ error: describeError\(runFailure\(tr\("Hole-out check failed\."\), e\)\) \}\);/);
  assert.match(c, /<ErrorDetails error=\{state\.error\} \/>/);
});

test("#5287 ErrorDetails draws a string as it is and a notice's details behind More", () => {
  const e = src("components/ErrorDetails.jsx");
  assert.match(e, /if \(typeof error === "string"\) return error;/);
  assert.match(e, /error\.more && <MoreFold/);
});

test("#5287 the Strat. stack pane: its Fine-tune fold counts the drawn contacts when they are left out (on by default, #810)", () => {
  const s = src("modules/viewer/panes/StackPane.jsx");
  assert.match(s, /fineTune=\{<AdvancedFold changes=\{changedOf\(\[\[tr\("Drawn contacts"\), includeSectionContacts, true\]\]\)\} summary=\{tr\("Fine-tune…"\)\} note="" data-fine-tune="stack">/);
  assert.ok(src("modules/ViewerModule.jsx").includes("const [includeSectionContacts, setIncludeSectionContacts] = useState(true);"), "the usual is the default");
});
