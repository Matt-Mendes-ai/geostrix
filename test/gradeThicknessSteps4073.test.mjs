// TASKS.csv #5779 (before it #4073: three steps) — Grade × thickness in ONE window: no setting was lost when the steps went, Estimate is the gold button and then
// Show on Maps, a changed setting greys the result (a greyed grid or figure is not exported), "Not a resource estimate." stands beside Close with its reasons in the "?" card.
import test from "node:test";
import assert from "node:assert/strict";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const m = readSrc("src/components/GradeThicknessModal.jsx"), l = readSrc("src/components/LongSectionGT.jsx");
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, `${a} … ${b}`); return s.slice(i, j); };

test("#5779 every setting of the plan and of the long section is still in the window", () => {
  const choices = between(m, "const choices = (", "const changed ="), tune = between(m, "const fineTune = (", "const counts ="), menu = between(m, "const planMenu =", "const planPrimary =");
  for (const k of ["setGtView", "setSymbol(", "setAsOxide(", "setCutoff", "setUnitCode(", "setGtCut", "setDensity"]) assert.ok(choices.includes(k), k);
  for (const k of ["setMinLength", "setDilution", "setDip", "setDipDir", "suggestions.map", "setCell", "setRadius", "setMethod(", "setPanelText"]) assert.ok(tune.includes(k), k);
  for (const k of ["onClick={exportCsv}", "onClick={exportGridCsv}", "onClick={exportGridTiff}", "gtContourLayer("]) assert.ok(menu.includes(k), k);
  for (const k of ["setMode(", "setAzText(", "setKind("]) assert.ok(between(l, "const choices = (", "const groups = (").includes(k), k);
  for (const k of ["setCell", "setRadius", "setMethod(", "setShowSd(", "setSteps(", "setMaskKind(", "setMaskText", "setLabels("]) assert.ok(between(l, "const groups = (", "const changes =").includes(k), k);
  for (const k of ["onClick={savePng}", "onClick={savePdf}", "onClick={saveCsv}"]) assert.ok(l.includes(k), k);
});

test("#5779 one window on the shared shell, one gold button", () => {
  assert.ok(m.includes("<StepDialog title={title}") && m.includes("steps={steps} at={0}") && !m.includes("setStepAt") && !m.includes("Next: "));
  assert.ok(m.includes("onClick: () => { setRunMethod(method); setMadeWith(settings); setRun((n) => n + 1); }, disabled: !canEstimate || busy"));
  assert.match(m, /const planPrimary = grid && !stale && !busy \? \{ label: tr\("Show on Maps"\)[^\n]*onClick: showOnPlan, disabled: !totals\?\.holes\?\.length \} : estimateIt;/);
  assert.match(l, /primary: drawn \? \{ label: tr\("Add to Layout"\), onClick: toLayout \} : drawIt, secondary: drawn \? drawIt : null/);
  assert.ok(!m.includes("gs-btn--primary") && !m.includes("useFocusTrap") && !m.includes("useEscapeKey"));
});

test("#5779 a result made with other settings is greyed, and neither exported nor placed", () => {
  assert.ok(m.includes("const settings = useMemo(() => [pts, cellM, radiusM, method], [pts, cellM, radiusM, method])"), "the holes' totals carry the cut-off, lengths, unit and body");
  for (const k of ["disabled={stale} onClick={exportGridCsv}", "disabled={stale} onClick={exportGridTiff}", "disabled={!contour.length || stale}"]) assert.ok(m.includes(k), k);
  assert.ok(m.includes("{stale && <StaleLine />}") && l.includes("{stale && <StaleLine />}"));
  assert.ok(l.includes("const drawn = !!fig && !stale && fig.grid.estimated > 0;") && l.includes("disabled={!drawn} onClick={savePng}") && l.includes("disabled={!drawn} onClick={savePdf}"));
});

test("#5779 Not a resource estimate. in the footer, its reasons and the view notes in the ? card", () => {
  assert.ok(m.includes("aside: <NotAnEstimate />") && readSrc("src/components/windowParts.jsx").includes('tr("Not a resource estimate.")') && readSrc("src/components/StepDialog.jsx").includes("step.aside"));
  const help = between(m, "const helpCard = (", "const text =");
  for (const k of ["<details open>", "For a steep vein or lode", "an assayed hole with no intercept counts as 0", 'openHelp("grade-thickness")', "long.how"]) assert.ok(help.includes(k), k);
});

test("#5779 its new messages are in every language", () => assert.deepEqual(localeMissing(["Fine-tune… (intercepts, dip, grid, panels)", "Fine-tune… (intercepts, grid, intervals, figure)", "With an intercept", "Assayed, none (read as 0)", "Flat body assumed", "Outside the holes", "Estimate again", "Show on Maps", "Draw again", "Best fit (strike {s}°, dip {d}°)", "Table: downhole. Totals: vertical, at GT {c} {u} or more.", "Settings changed since this run. Run again.", "Shade by kriging deviation"]), []));
