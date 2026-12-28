// TASKS.csv #3926 group G2 — coordinates and ground geometry: the number boxes read '0,05' as 0.05 (components/NumberInput.jsx), an empty box
// stays 'not set' where it meant that, a min / max is kept with a plain line, and a box that kept its text in state still gets text
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
// files whose number boxes are all G2 (none left as <input type="number">)
const DONE = [
  "components/plannedHoleFields.jsx" /* Planned holes' boxes, #5946 */, "components/ModelAreaRange.jsx", "components/LocalGridPanel.jsx", "components/SectionImageVerticalModal.jsx",
  "components/LevelPlanWindow.jsx", "components/ProjectCrsModal.jsx", "components/GeoreferencerModal.jsx",
  "components/tileParts.jsx" /* InterpretPane's boxes, #5853; SlicePlaceRow's, #5945 */, "components/ImportMappingModal.jsx", "components/AlterationBoxModal.jsx",
  "components/PlanModelsList.jsx", "components/SectionEditModal.jsx",
  "components/StereonetModal.jsx", "components/StripLog.jsx", "components/SurfaceGeologyProjection.jsx",
  "components/MapModelPanel.jsx", "components/SectionControls.jsx" /* the Section window's, #5950 */,
  "components/CoreOrientationCalculator.jsx", "components/SectionGeorefModal.jsx", "components/SurfaceMappingPanel.jsx", "components/SurveyPlannerPanel.jsx",
];

test("every G2 box in these files is a NumberInput", () => {
  for (const f of DONE) {
    const s = read(f);
    assert.match(s, /import NumberInput from "\.\/NumberInput\.jsx";/, f);
    assert.doesNotMatch(s, /<input[^>]*type="number"/, f);
    assert.match(s, /<NumberInput\s/, f);
  }
});

test("the wrapper and the rules: text state stays text, empty stays 'not set', min / max kept", () => {
  const p = read("components/PlannedHolePattern.jsx");
  assert.match(p, /<NumField value=\{value\} onChange=\{\(v\) => onChange\(v === "" \? "" : String\(v\)\)/);
  const g = read("components/LocalGridPanel.jsx");
  assert.match(g, /value=\{rl === "" \? null : rl\} onChange=\{\(v\) => \{ const s = v == null \? "" : String\(v\); setRl\(s\); setLocalGridDatum\(\{ rlOffset: s \}\); \}\}/);
  const a = read("components/AlterationBoxModal.jsx");
  assert.match(a, /<NumberInput min=\{0\} max=\{100\} value=\{boxes\[p\]\[axis\]\[i\]\} onChange=\{\(v\) => setLimit\(p, axis, i, v\)\}/);
  const l = read("components/LevelPlanWindow.jsx");
  assert.match(l, /<NumberInput min=\{0\.1\} value=\{half === "" \? null : half\} onChange=\{\(v\) => setHalf\(String\(v\)\)\}/);
});

test("the planned hole's fields: the azimuth wrapped and the dip held when the box commits (#3824), as on blur before", () => {
  const h = read("components/plannedHoleFields.jsx");
  for (const f of ["PlannedHoleParts", "PlannedHoleTargeting", "PlannedHolePattern"]) assert.doesNotMatch(read(`components/${f}.jsx`), /<input[^>]*type="number"|<NumberInput/, f);
  assert.match(h, /<NumberInput allowEmpty aria-label=\{label\} value=\{value === "" \? null : value\} placeholder=\{placeholder\} onChange=\{\(v\) => onChange\(v == null \? "" : limit && limit\(v\) !== v \? Math\.round\(limit\(v\) \* 1000\) \/ 1000 : v\)\}/);
  assert.match(read("components/PlannedHoleTargeting.jsx"), /allowEmpty value=\{value \?\? null\} placeholder="—"/);
  assert.match(read("components/StereonetModal.jsx"), /<NumberInput min=\{0\} max=\{89\} step=\{5\} value=\{roseMinDip\}/);
});

test("the section window's buffer sends the corridor when the box commits, as its Enter / blur did", () => {
  const w = (read("components/SectionWindow.jsx") + read("components/SectionControls.jsx"));
  assert.match(w, /<NumberInput min=\{1\} step=\{5\} value=\{data\.section\?\.corridor \?\? null\} onChange=\{sendBuffer\}/);
  assert.match(w, /const sendBuffer = \(v\) => \{ if \(v > 0 && v !== data\.section\?\.corridor\) sendSectionContacts\(\{ id: data\.id, corridor: v \}\); \};/);
  assert.doesNotMatch(w, /bufferDraft/);
});

test("a box that filled its row still does (wrapStyle), and the survey grid's azimuth still wraps", () => {
  assert.match(read("components/CoreOrientationCalculator.jsx"), /const numWrap = \{ flex: 1, minWidth: 0 \}, numFill = \{ \.\.\.num, width: "100%", boxSizing: "border-box" \};/);
  assert.match(read("components/SurfaceMappingPanel.jsx"), /<UnitBox key="x" label=\{tr\("Easting"\)\}/);
  const sp = read("components/SurveyPlannerPanel.jsx");
  assert.match(sp, /<NumberInput value=\{grid\.azimuth\} onChange=\{\(v\) => setGrid\(\(g\) => \(\{ \.\.\.g, azimuth: \(\(v % 360\) \+ 360\) % 360 \}\)\)\}/);
  assert.match(sp, /<NumberInput min=\{5\} value=\{grid\.lineSpacing\}/);
});

test("StrixViewer: the grid and the section buffer; the section, slice, series and offset boxes are tile boxes (#5945)", () => {
  const vp = read("modules/viewer/ViewerParts.jsx"), vm = viewerWithSidebar();
  assert.match(vp, /import NumberInput from "\.\.\/\.\.\/components\/NumberInput\.jsx";/);
  for (const [f, s] of [["ViewerParts", vp], ["ViewerModule", vm]]) assert.doesNotMatch(s, /<input[^>]*type="number"/, f);
  assert.equal((vp.match(/<NumberInput /g) || []).length, 3);
  assert.equal((vm.match(/<NumberInput /g) || []).length, 1); // a model card's
  assert.equal((read("modules/viewer/SectionTools.jsx").match(/<(?:StepBox|UnitBox) /g) || []).length, 8); // StepBox and UnitBox are NumberInput with their unit inside
  // the slice and series azimuths still wrap (no min / max to refuse 200 or 400)
  assert.match(vm, /min=\{-360\} max=\{360\} value=\{slice3d\.azimuth\} onChange=\{\(v\) => set\(\{ azimuth: \(\(v % 180\) \+ 180\) % 180 \}\)\}/);
  assert.match(vm, /min=\{-360\} max=\{720\} value=\{azimuth\} onChange=\{\(v\) => setAzimuth\(\(\(v % 360\) \+ 360\) % 360\)\}/);
});

test("NumberInput takes a wrapper style (a box that fills a row), and nothing else changes", () => {
  const n = read("components/NumberInput.jsx");
  assert.match(n, /wrapStyle = null/);
  assert.match(n, /<span style=\{\{ display: fullRow \? "flex" : "inline-flex", flexDirection: "column", gap: 2, \.\.\.\(fullRow \? \{ width: "100%" \} : \{\}\), \.\.\.own, \.\.\.\(wrapStyle \|\| \{\}\) \}\}>/); // #3926 G6: a full-row box fills the row; #5433 the box's flex; wrapStyle last
});
