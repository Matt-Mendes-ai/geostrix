// TASKS.csv #5779 — Grade-tonnage as one screen: every setting of the three steps (#4073) is still there, Export CSV is the one gold button, the cautions are short lines in view with the
// whole sentences behind "In full", and no short line stands without its sentence.
import test from "node:test";
import assert from "node:assert/strict";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";
import { gradeCautions } from "../src/lib/gradeCautions.js";

const m = readSrc("src/components/GradeTonnageModal.jsx");

test("#5779 every setting of the three steps is on the screen, with one step, one gold button and Close", () => {
  for (const k of ["setCutoffText(", "setDensity(", "setDensityLayer(", "fillFromLog(", "setAllCodes(", "setLimits(", "setDensityKept(", "limited?.active", "setSolidId(", "setInsideMode(", "setByBench(", "setBenchH", "setBenchDatum", "setBenchCutoff", "setInterpOnly(", "setFromSg(true)", "<HeightsRecord", "<AssayStaleBadge", "<svg", "onClick: exportCsv, disabled: !rows.length", "benchRows"]) assert.ok(m.includes(k), k);
  assert.equal(m.split("{ key: \"").length, 2, "one step"); assert.match(m, /cancelLabel=\{tr\("Close"\)\} inlineHint/);
  assert.ok(!m.includes("gs-btn--primary") && !m.includes("useFocusTrap") && !m.includes("useEscapeKey"));
});

test("#5779 not a resource estimate is seen first; its reason behind Why and in Help", () => {
  assert.match(m, /<strong>\{tr\("Not a resource estimate\."\)\}<\/strong>\{" "\}<MoreFold summary=\{tr\("Why"\)\}[^>]*>\{tr\(NOT_A_RESOURCE\)\}\{" "\}\{tr\(EXPLORATION_TARGET_CAUTION\)\}<\/MoreFold>/);
  const help = m.slice(m.indexOf("const helpCard"), m.indexOf("const steps = ["));
  assert.ok(help.includes("<details open>") && help.includes("tr(EXPLORATION_TARGET_CAUTION)") && help.includes('openHelp("grade-tonnage")') && m.includes("help={helpCard}"));
});

const tr = (k, v = {}) => k.replace(/\{(\w+)\}/g, (_, x) => v[x]), say = (o) => gradeCautions({ tr, fmtNum: String, unitL: "g/t", ...o });
test("#5779 the short lines: their figures, and none when nothing is wrong", () => {
  assert.deepEqual(say({ params: {} }), []);
  const all = say({
    params: { capValue: 4.76, capAudit: { pctMetalRemoved: 31.04 }, estimateCheck: { departPct: 12.4 }, metalCarriers: { halfFrom: 9, composites: 800 }, closedAtSearch: true },
    shown: { interpolatedShare: 0.33, beyondShare: 0.15 }, lowSupport: true, beyondKnown: true, floorKept: [{ kind: "flagged", sharePct: 46, symbol: "Au" }, { sharePct: 60, symbol: "Ag", floor: 0.25 }], noMetalFor: ["Ag"],
    modelUse: { f: 12 }, untyped: [["A", 5]], pooled: { holes: 62, types: [["RC", 32], ["DD", 30]] },
  });
  assert.deepEqual(all, ["67 % of the volume is not interpolated", "Partly closed at its search or reach limit: volume depends on it.", "The 4.76 g/t cap removes 31.0 % of the metal", "The mean is 12 % above the nearest-neighbour model's", "Half of the metal is in 9 of 800 composites",
    "46 % of the Au results are below detection", "60 % of the Ag results are at 0.25", "No contained metal for Ag", "15 % of the metal is beyond the samples", "12 block(s) with no density", "No density typed for 1 code(s)", "No domain: 62 holes pooled (RC 32, DD 30)"]);
  assert.deepEqual(say({ topCut: { kind: "uncapped" }, params: { estimateCheck: { departPct: -20 } }, pooled: { holes: 3, domain: "Vein" } }), ["No top cut", "The mean is 20 % below the nearest-neighbour model's", "Domain Vein: 3 holes pooled"]);
  assert.deepEqual(say({ params: { estimateCheck: { departPct: 9.9 } }, beyondKnown: true, shown: { beyondShare: 0.1, interpolatedShare: 1 } }), [], "at the limits of the full sentences");
});

test("#5779 its new messages are in every language", () => {
  const keys = [...readSrc("src/lib/gradeCautions.js").matchAll(/"([A-Z{][^"\n]* [^"\n]*)"/g)].map((x) => x[1]); // #5904 — every sentence, not only those with a figure
  assert.ok(keys.length >= 13); assert.deepEqual(localeMissing([...keys, "In full", "Only interpolated blocks", "Tonnes ({unit})", "Volume ({unit})", "keep the density", "limits from the set", "density per code"]), []);
});
