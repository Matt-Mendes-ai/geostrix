// TASKS.csv #4073 (Main's list, side 4) — the three crowded Geochem windows on StepDialog: Surface QA/QC, Level surveys and Grade statistics.
// The reachable set of each: every tool and setting the window offered before the steps is still in it (a step, a fold, the one gold primary).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const qaqc = read("../src/components/SurfaceQaqcPanel.jsx");
const level = read("../src/components/LevellingPanel.jsx");
const stats = read("../src/components/GradeStatistics.jsx");
const missing = (text, list) => list.filter((k) => !text.includes(k));

test("Surface QA/QC (#5779): one window, a button per check with its rules beside it, the report's gold button on every check, and every control is still there", () => {
  assert.match(qaqc, /<StepDialog title=\{tr\("Surface QA\/QC"\)\}/);
  assert.match(qaqc, /const CHECKS = \[\["standards", tr\("Standards"\), counts\.standard\], \["blanks", tr\("Blanks"\), counts\.blank\], \["duplicates", tr\("Duplicates"\), counts\.duplicate\], \["batches", tr\("Batches"\)\], \["limits", tr\("Detection limits"\)\]\];/);
  assert.match(qaqc, /steps=\{steps\} at=\{0\} onAt=\{\(\) => \{\}\} inlineHint/, "no steps");
  // each rule stands on the check it controls
  const view = (k) => { const i = qaqc.indexOf(`const ${k}View = () => {`); assert.ok(i > 0, k); return qaqc.slice(i, qaqc.indexOf("\n  };\n", i)); };
  assert.match(view("batches"), /setSettings\(\{ batchBy[\s\S]*setSettings\(\{ targets/);
  assert.match(view("blanks"), /setSettings\(\{ blankMultiple/);
  assert.match(view("duplicates"), /setSettings\(\{ rpd[\s\S]*setSettings\(\{ pairFloorMultiple/);
  assert.match(view("limits"), /"More than one method: not comparable\."/);
  assert.match(qaqc, /label: tr\("QC report \(CSV\)"\), onClick: exportReport/);
  assert.deepEqual(missing(qaqc, ["addCertificates", "setSettings({ batchBy", "settings.targets", "settings.blankMultiple", "settings.rpd", "settings.pairFloorMultiple",
    "setStdCode", "setCrmCertificate(std.code", "setSymbol(", "<ControlChart ", "Add lab certificates…", "data-flag-offer", "No QC results yet: add lab certificates", "* sample count from the certificate", 'aria-label={tr("Original against duplicate")}', "setSurfaceQc(", "Remove QC results"]), []);
  assert.match(read("../src/components/QAQCControlChart.jsx"), /aria-label=\{tr\("Control chart"\)\}/); // shared with the drillhole QAQC
  assert.match(qaqc, /<DialogHelpCard page="qaqc"/);
});

test("Level surveys: Surveys, Ties and Result, Write as the one primary, the method choices and the distance in Fine-tune", () => {
  assert.match(level, /<StepDialog title=\{tr\("Level surveys"\)\}/);
  for (const k of ['key: "surveys"', 'key: "ties"', 'key: "result"']) assert.ok(level.includes(k), k);
  assert.match(level, /<AdvancedFold summary=\{tr\("Fine-tune…"\)\} changes=\{changed\} data-fine-tune="levelling">/);
  assert.match(level, /label: tr\("Write \{col\}"[^}]*\}\), onClick: write/);
  assert.deepEqual(missing(level, ["setMedium", "setSymbol", "setColumn", "setRefPick", "setSurPick", "setRadiusM", 'setMethodPick(e.target.checked ? "huber"', 'setMethodPick(e.target.checked ? "quantile"',
    "TieScatterPlot", "levellingPreview", "writeLevelled"]), []);
});

test("Grade statistics: Data, Distribution, Cap and Cut-offs, Export as the one primary, Log scale and Length-weight in Fine-tune", () => {
  assert.match(stats, /<StepDialog title=\{tr\("Grade statistics"\)\}/);
  for (const k of ['key: "data"', 'key: "distribution"', 'key: "cap"', 'key: "cutoffs"']) assert.ok(stats.includes(k), k);
  assert.match(stats, /<AdvancedFold data-fine-tune="grade-stats" changes=/); // #5286: the Advanced fold, with what changed
  assert.match(stats, /label: tr\("Export statistics \(CSV\)"\), onClick: exportCSV/);
  assert.deepEqual(missing(stats, ["setSource(", "setSymbolRaw(", "setDisplayUnit(symbol", "setDomainKey(e.target.value)", "setLogScale(e.target.checked)", "setLengthWeighted(e.target.checked)",
    "setIncludeQAQC(e.target.checked)", "setCapTest(", "setCutText(", "setAlsoSyms(", "addCutoff(", "markOverLimit", "setDrawAll(true)", "<Histogram", "<BoxPlots", "<ProbPlot", "<MetalAtRiskTable"]), []);
  assert.doesNotMatch(stats, /role="dialog"/, "StepDialog owns the dialog role, Escape and the focus trap");
});

// TASKS.csv #4088 — the rest of the row: QAQC, the per-hole grid and Isocon
const qc = read("../src/components/QAQCPanel.jsx");
const hv = read("../src/components/HoleValueGridPanel.jsx");
const iso = read("../src/components/IsoconTool.jsx");

test("QAQC: one window (#5779), a button per check (Standards, Blanks, Duplicates, Method pairs, pXRF vs lab, Totals), the check in view exported by the gold button, every control still there", () => {
  assert.match(qc, /<StepDialog title=\{tr\("QAQC"\)\}/);
  assert.match(qc, /tabs\.map\(\(k\) => <button key=\{k\} type="button" className="gs-btn" data-qc-check=\{k\} aria-pressed=\{k === tab\}/);
  assert.match(qc, /primary: \{ label: EXPORT_LABEL\[tab\]\(\), onClick: exportCSV, disabled: !exportCount \}/);
  assert.deepEqual(missing(qc, ["setSymbol(", "setDetectionLimit(", "setBlankMult(", "setBlankThreshold(", "setPerMethod(", "setMethodLimit(", "setDupMin(", "setRepeatedAsDup(", "setSelectedStdId(",
    "setReviewOpen(true)", "<MethodPairsTab", "useOxideTotals({", "<QcPairReview", "<CertInputs", "<ControlChart", 'aria-label={tr("Detection limit")}', 'aria-label={tr("Minimum pair mean")}']), []);
  assert.doesNotMatch(qc, /role="dialog"/);
});

test("Grid a per-hole value: one form (#5779), Grid to raster the one action, the result in numbers", () => {
  assert.match(hv, /<StepPane id="maps-hole-value"/);
  assert.match(hv, /label=\{tr\("Grid a per-hole value"\)\} column steps=\{\[\{ key: "what", body: whatCard\(\) \}, \{ key: "how", body: howCard\(\) \}\]\}/);
  assert.match(hv, /action=\{\{ label: tr\("Grid to raster"\), icon: [^\n]*, onClick: run/);
  // the step bodies are functions: built eagerly they read source.id while the panel is closed (source null) and crashed the Maps tab (found live, #4088)
  for (const k of ["const whatCard = () =>", "const howCard = () =>"]) assert.ok(hv.includes(k), k);
  assert.deepEqual(missing(hv, ["setSourceId(", "setCodes(", "onChange={setStat}", "setThreshold(", "onChange={setPlaceAtChoice}", "onChange={setDepthAs}", "onChange={setMethod}", "typed(setCell)", "typed(setBlank)", "setLogChoice(", "<PanelFigures"]), []);
});

test("Isocon: Groups, Immobile and Result, Export as the result's primary, 'only samples with every immobile element' in Fine-tune", () => {
  assert.match(iso, /<StepDialog title=\{tr\("Isocon \/ mass-change calculator"\)\}/);
  for (const k of ['key: "groups"', 'key: "immobile"', 'key: "result"']) assert.ok(iso.includes(k), k);
  assert.match(iso, /<AdvancedFold data-fine-tune="isocon" changes=/); // #5286
  assert.match(iso, /label: tr\("Export mass-balance table \(CSV\)"\), onClick: exportCSV/);
  assert.deepEqual(missing(iso, ["setFlt(", "addMatches(setPrecursorIds)", "addMatches(setAlteredIds)", "setPrecursorIds(new Set())", "setAlteredIds(new Set())", "setFilterText(", "toggle(immobile, setImmobile, s)", "setCommonOnly(", "<IntervalList"]), []);
});

test("the new labels are in every language", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(read(`../src/locales/${lang}.json`));
    for (const k of ["Rules", "Limits", "Certificates", "Told apart by", "Reference", "Adjust", "Ties", "Quantile matching", "Fit a line (Huber)", "Distribution", "Cap", "Cut-offs", "Include QC samples"]) assert.ok(d[k], `${lang}: ${k}`);
  }
});
