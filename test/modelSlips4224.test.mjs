// TASKS.csv #4224 (Kendal review) — small slips met in 3D Modelling A. Fixed here: (1) a trend the helper named keeps the helper's name after 'Set the plane from';
// (2) a typed 187.5 read 188 for the plane and 187 for its major axis; (4) the trend helper read gold in ppm and opened on the first element; (7) the Vein pane's
// line with nothing logged; (8) 'Core orient..'; (9) the Conformable tooltip's stray '}' and 'Add 1 units'; (14) 'Save contacts' while a fault is drawn; (15) the
// guided builds changed Model settings › Detail without a word. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeTrend } from "../src/lib/trend.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4224 (2) a typed 187.5 reads the same for the plane and its major axis", () => {
  const d = describeTrend({ name: "t", dip: 63, dipAzimuth: 187.5, pitch: 90, ratios: { max: 3, int: 3, min: 1 } });
  const m = /dip 63° → (\d+)°.*major axis plunges 63° → (\d+)°/.exec(d);
  assert.ok(m, d);
  assert.equal(m[1], m[2], d);
});

test("#4224 (1) the helper's trend names are auto-names, replaced when the plane changes", () => {
  const p = read("../src/components/TrendsPanel.jsx");
  assert.ok(p.includes('|| /^Trend: (strike \\d+°|\\d+° → \\d+°)$/.test(t.name || "")'));
  const re = /^Trend: (strike \d+°|\d+° → \d+°)$/;
  assert.ok(re.test("Trend: 63° → 188°") && re.test("Trend: strike 45°") && !re.test("Trend: my shear zone"));
});

test("#4224 (4) the trend helper: g/t for gold, the grade shell's element first", () => {
  const p = read("../src/modules/viewer/ModellingPanes.jsx");
  assert.ok(p.includes('unit: gradeUnitLabel(sym, (assayElements || []).find((e) => e.symbol === sym)?.unit || "")'));
  // one memo with side 5's #4208 list (no element mostly below detection): that list, the grade shell's element (else the lead commodity) first; SettingsPane reads it as trendSymbols
  assert.ok(p.includes("const trendSymbols = useMemo(() => { const list = shellSymbols.filter((s) => !shellBelow.has(s)), lead = list.includes(numericSymbol) ? numericSymbol : list.includes(shellLead) ? shellLead : null; return lead ? [lead, ...list.filter((s) => s !== lead)] : list; }"));
  assert.equal(p.split("const trendSymbols").length, 2, "one definition");
  assert.ok(read("../src/modules/viewer/panes/SettingsPane.jsx").includes("sampleElements={trendSymbols}"));
});

test("#4224 (7) (8) (9) (14) (15) the wording slips", () => {
  assert.ok(read("../src/modules/viewer/panes/VeinPane.jsx").includes('tr("No Veins log or cross-cutting code yet.")'));
  const f = read("../src/modules/viewer/FaultsPanel.jsx");
  assert.ok(f.includes('.join(", ").replace(/\\.$/, "")'));
  assert.equal(["Stereonet", "Core orient."].join(", ").replace(/\.$/, "") + ".", "Stereonet, Core orient.");
  const s = read("../src/modules/viewer/panes/StackPane.jsx");
  assert.ok(s.includes('use Erode for discontinuous units.")]'));
  assert.doesNotMatch(s, /discontinuous units\."\)\}\}`/);
  assert.ok(read("../src/modules/viewer/AddAllUnits.jsx").includes('final.added.length === 1 ? tr("Add {n} unit", { n: 1 }) : tr("Add {n} units", { n: final.added.length })'));
  assert.ok((read("../src/components/SectionWindow.jsx") + read("../src/components/SectionControls.jsx")).includes('drawing && kindPick === "fault" ? tr("Save fault")'));
  const g = read("../src/modules/viewer/guided/GuidedTool.jsx");
  assert.ok(g.includes("res0: api.modelResolution /* #4224 (15) */"));
  assert.ok(g.includes('tr("Detail set to {n} (was {m}).", { n: api.modelResolution, m: p.res0 })'));
});
