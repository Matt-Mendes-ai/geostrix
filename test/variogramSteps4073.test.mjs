// TASKS.csv #5779 (before it #4073: three steps) — the Variogram in ONE window: no setting was lost when the steps went, Compute is the one gold button, a changed
// setting greys the result (which is then not sent to Estimation), its cautions stand beside the plot, the worst first, each opening to its full reasons.
import test from "node:test";
import assert from "node:assert/strict";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const m = readSrc("src/components/VariogramModal.jsx"), parts = readSrc("src/components/windowParts.jsx");
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, `${a} … ${b}`); return s.slice(i, j); };

test("#5779 every setting of the variogram dialog is still in the window", () => {
  const choices = between(m, "const choices = (", "const changes ="), tune = between(m, "const fineTune = (", "const fit = ");
  for (const k of ["setSymbol(", "setCompositeLength(", "setDomainKey(", "setDomainValue(", "setHoleMode(", "onChange={setModel}"]) assert.ok(choices.includes(k), k);
  for (const k of ["setSamplesFrom(", "setMinCoverage(", "<UnsampledColumn u={uns}", "setTransform(", "setCapPercentile(", "setEstimator(", "onChange={setDrift}", "setLagDistance(", "setNLags(", "setLagTolerance(", "setDirectional(", "setInPlane(", "setAzimuth(", "setDip(", "setAngleTol(", "setBandwidth(", "setPlaneKind(", "setPlaneHalf("]) assert.ok(tune.includes(k), k);
  for (const k of ["onClick={runBoth}", "vgClient.current.cancel()", "sendFlatSearchToEstimation(", "setStructuralTrends("]) assert.ok(m.includes(k), k);
});

test("#5779 one window on the shared shell, Compute the one gold button", () => {
  assert.ok(m.includes('<StepDialog title={tr("Variogram")}') && m.includes("steps={steps} at={0}") && !m.includes("setStepAt") && !m.includes("Next: "));
  assert.ok(m.includes("onClick: compute, disabled: !canRun") && m.includes("const canRun = !(running || !symbols.length || !uns.ready || metresBlock() /* #5340 */);"));
  assert.ok(!m.includes("gs-btn--primary") && !m.includes("useFocusTrap") && !m.includes("useEscapeKey"));
});

test("#5779 a result made with other settings is greyed and not sent to Estimation; Compute both leaves the choices it ran with", () => {
  assert.ok(m.includes("const stale = !!result && madeWith(holeMode, inPlane).some((v, k) => v !== result.made[k]);") && m.includes("made: madeWith(holeMode, inPlane)") && m.includes("{stale && <StaleLine />}"));
  assert.ok(m.includes("secondary: sendable ?") && m.includes('const runBoth = async () => { setHoleMode("all");'));
});

test("#5779 the cautions: a short line each, the worst three in view, the full reasons one press away; the description in the ? card", () => {
  const list = between(m, "const cautions = [], did = [];", "const semiUnit");
  const short = list.match(/cautions\.push\(\{ short: /g).length;
  assert.equal(short, list.match(/cautions\.push\(/g).length); assert.equal(short, 12); assert.equal(list.match(/, full: /g).length, 12, "each carries its full sentence");
  assert.ok(list.indexOf("if (fitWeak)") < list.indexOf("if (nuggetFree)") && list.indexOf("if (nuggetFree)") < list.indexOf("if (stat?.noSill)"));
  assert.ok(m.includes("<Cautions list={cautions} did={did} />") && parts.includes("show = 3") && parts.includes('tr("{n} more notes"'));
  const help = between(m, "const helpCard = (", "const box =");
  for (const k of ["<details open>", "Experimental variogram + fitted nugget / sill / range", "A diagnostic, not an estimator.", "It does", "Fitting here changes no estimate already run."]) assert.ok(help.includes(k), k);
  assert.ok(m.includes('tr("Changes no estimate until you send it to Estimation.")'));
});

test("#5779 its new messages are in every language", () => assert.deepEqual(localeMissing(["Fine-tune… (samples, values, lags, direction)", "Compute both", "Use in Estimation", "13 directions", "In a plane", "{n} more notes", "1 more note", "Weak fit: nugget, sill and range are not constrained.", "Lags in red: under 30 pairs.", "past the furthest lag ({max} m), not measured", "Changes no estimate until you send it to Estimation."]), []));
