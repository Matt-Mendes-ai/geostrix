// TASKS.csv #3926 group G4 — geophysics method and inversion parameters: the number boxes read '0,05' as 0.05 (components/NumberInput.jsx), a box
// that kept its text in state still gets text (an empty one stays empty: 'not set' as before), a min / max is kept with a plain line, and a box that
// parsed at once gets the number.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5944, #5947

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// files whose number boxes are all G4 (none left as <input type="number">)
const DONE = ["components/InversionPanel.jsx",
  "components/DcipPanel.jsx", "components/Dcip3dParts.jsx",
  "components/FdemPane.jsx", "components/TemPane.jsx", "components/LevellingPanel.jsx"];
const imp = (f) => (f.startsWith("modules/") ? /import NumberInput from "\.\.\/components\/NumberInput\.jsx";/ : /import NumberInput from "\.\/NumberInput\.jsx";/);

test("#3926 G4 every number box in these files is a NumberInput", () => {
  for (const f of DONE) {
    const s = read(f);
    assert.match(s, imp(f), f);
    assert.doesNotMatch(s, /<input[^>]*type="number"/, f);
    assert.match(s, /<NumberInput\s/, f);
  }
  assert.doesNotMatch(geophysicsSource(), /<input[^>]*type="number"/, "the Geophysics module and the panes that left it (#5944, #5947, #5948)");
});

test("#3926 G4 the raster panel's boxes are the shared ones, each a NumberInput (#5948)", () => {
  const s = read("modules/RasterModule.jsx") + moved("RasterModule"); assert.match(s, /<UnitBox /); assert.match(s, /<NumBox /); assert.doesNotMatch(s, /<input[^>]*type="number"/);
});

test("#3926 G4 the 3D DC / IP tools' boxes are the shared ones, each a NumberInput (#5779)", () => {
  for (const f of ["components/EqsGridBox.jsx", "components/GravityReductionBox.jsx", "modules/geophysics/SurveyPane.jsx", "modules/geophysics/SurveyPicker.jsx"]) { const s = read(f); assert.match(s, /<StepBox /, f); assert.doesNotMatch(s, /<input[^>]*type="number"/, f); } // #5947
  { const s = read("components/TemInvertPanel.jsx"); assert.match(s, /<UnitBox /); assert.doesNotMatch(s, /<input[^>]*type="number"/); }
  for (const f of ["Dcip3dPanel", "Dcip3dArrayPanel", "DcipMergePanel"]) { const s = read(`components/${f}.jsx`); assert.match(s, /<StepBox allowEmpty /, f); assert.doesNotMatch(s, /<input[^>]*(type="number"|inputMode)/, f); }
});

test("#3926 G4 text kept in state stays text, an empty box stays empty (the [k, l] map helpers too)", () => {
  const inv = read("components/InversionPanel.jsx");
  assert.match(inv, /const text = \(v\) => \(v == null \? "" : String\(v\)\);/); // #5779: UnitBox is a NumberInput with allowEmpty
  assert.match(inv, /<UnitBox key=\{k\} label=\{l\} value=\{field\[k\]\} onChange=\{\(v\) => setField\(\(p\) => \(\{ \.\.\.p, \[k\]: text\(v\), source: "entered by user" \}\)\)\}/);
  assert.match(inv, /<NumberInput allowEmpty value=\{plate\[k\]\} onChange=\{\(v\) => setPlate\(\(p\) => \(\{ \.\.\.p, \[k\]: k === "contrast" \? \{ \.\.\.p\.contrast, \[method\]: text\(v\) \} : text\(v\) \}\)\)\}/); // #5779: the contrast, a method's own
  assert.match(inv, /<UnitBox [^\n]*min=\{1\} value=\{planned\.line\}/);
  assert.match(read("components/InversionSeen.jsx"), /<NumberInput key="contrast" min=\{0\.0001\} step=\{0\.01\} value=\{contrast\}/); // #5877: in place of the support cut-off
  const tem = read("components/TemInvertPanel.jsx");
  assert.match(tem, /<UnitBox [^\n]*allowEmpty=\{false\} min=\{0\.01\} value=\{w\.onMs\} onChange=\{\(v\) => setWave\(k, \{ onMs: v \}\)\}/, "parsed at once: the number, its min kept (an empty entry no longer stores 0)");
  assert.match(tem, /<UnitBox [^\n]*allowEmpty=\{false\} min=\{0\} value=\{w\.rampUs\} onChange=\{\(v\) => setWave\(k, \{ rampUs: v \}\)\}/);
});

test("#3926 G4 GeophysicsModule: silent clamps are min / max with the plain line; the azimuth still wraps; the contour interval still says its raise", () => {
  const g = geophysicsSource();
  assert.match(g, /<StepBox label=\{tr\("Power"\)\}[^\n]* min=\{0\.5\} value=\{idwPower\} onChange=\{g\.setIdwPower\}/, "Number(x) || 2 -> v, with a min that blocks 0");
  assert.match(g, /<StepBox label=\{tr\("Tension"\)\}[^\n]* min=\{0\} max=\{1\} value=\{idwTension\}/);
  assert.match(g, /<UnitBox [^\n]*allowEmpty=\{false\} min=\{1\} max=\{90\} value=\{hillshadeAltitude\}/);
  assert.match(g, /onChange=\{\(v\) => setHillshadeAzimuth\(\(v % 360 \+ 360\) % 360\)/);
  assert.match(g, /<StepBox label=\{tr\("drop under"\)\}[^\n]* min=\{0\} max=\{99\} value=\{p\.minQuality \?\? 50\}/);
  assert.match(g, /allowEmpty min=\{MIN_CELL_BUDGET\} max=\{MAX_BLOCK_MODEL_BUDGET\} value=\{voxelCellBudget \?\? MAX_CELLS\} onChange=\{\(v\) => setVoxelCellBudget\(v\)\}/, "empty: the default, as before");
  assert.match(g, /const effectiveMaxCells = clampCellBudget\(voxelCellBudget\) \|\| MAX_CELLS;/, "still clamped on use");
  assert.match(g, /<NumberInput min=\{2\} max=\{64\} step=\{1\} value=\{classCount\} onChange=\{\(v\) => setClassCount\(Math\.round\(v\)\)\}/);
});

test("#3926 G4 the last files: Number(x) || d became v only behind a min that blocks 0", () => {
  assert.match(read("components/FdemPane.jsx"), /<NumberInput min=\{1\} step=\{1\} value=\{s\.every\}[^\n]*onChange=\{\(v\) => set\(\{ every: Math\.round\(v\) \}\)\}/);
  assert.match(read("components/LevellingPanel.jsx"), /<NumberInput min=\{1\} step=\{5\} value=\{radiusM\} onChange=\{\(v\) => setRadiusM\(v\)\}/);
  assert.match((read("modules/RasterModule.jsx") + moved("RasterModule")), /<NumBox value=\{Math\.round\(r\.elevation \* 10\) \/ 10[^\n]*onChange=\{\(v\) => updateRaster\(r\.id, \{ elevation: v \}\)\}/);
});

test("#3926 G4 a handler whose updater names its own `v` takes the typed value under another name (the level set's step, from and to)", () => {
  const g = geophysicsSource();
  for (const k of ["step", "lo", "hi"]) assert.ok(g.includes(`{box("${k}", `), k);
  assert.ok(g.includes('onChange={(v) => setLevelSet((q) => ({ ...q, [key]: v == null ? "" : String(v) }))}'));
  assert.ok(!/onChange=\{\(v\) => set[A-Za-z]+\(\(v\) =>/.test(g), "no handler parameter shadowed by its updater's");
});
