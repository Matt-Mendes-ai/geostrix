// TASKS.csv #3926 (G1 of the rollout plan: grades, cut-offs, thresholds, densities, detection limits) — these files read a typed number through NumberInput ('0,05' and '0.05'),
// not <input type="number"> (a comma there is silently dropped). Source-matching: no number box is left in a converted file, each one imports NumberInput, and a box
// that may be left empty says so (allowEmpty), so an empty entry still means 'no value'. The behaviour of the component itself is test/numberInput3926.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const DONE = [
  "src/components/AssayStyleModal.jsx", "src/components/BestIntercepts.jsx", "src/components/CompositingModal.jsx",
  "src/components/DataQCModal.jsx", "src/components/DomainCaps.jsx", "src/components/DownholeLogsPane.jsx", "src/components/EndInOreList.jsx",
  "src/components/EquivalentBuilder.jsx", "src/components/FlatPanels.jsx", "src/components/GradeStatistics.jsx", "src/components/GradeThicknessModal.jsx", "src/components/GradeTonnageModal.jsx",
  "src/components/EvidenceOverlayPane.jsx",
  "src/components/IsoconTool.jsx", "src/components/LayerInspector.jsx", "src/components/LayerStyleModal.jsx", "src/components/LogChannelsBox.jsx", "src/components/MineralPercentBox.jsx",
  "src/components/NumericSymbologyEditor.jsx", "src/components/OxideTotalsTab.jsx", "src/components/QAQCPanel.jsx", "src/components/SurfaceQaqcPanel.jsx",
  "src/components/StopValueInput.jsx", "src/components/SurfaceAnomalyControls.jsx", "src/components/SurfaceQueryModal.jsx", "src/components/UnsampledChoice.jsx", "src/components/VoxelRangeNumber.jsx",
  "src/modules/GeochemModule.jsx", "src/modules/viewer/SurfaceTonnage.jsx",
];

test("#3926 G1: converted files have no <input type=\"number\"> left and import NumberInput", () => {
  for (const f of DONE) {
    const s = src(f);
    assert.ok(!/<input[^>]*type=\{?["']number["']/.test(s) && !/<input\s*\n[^>]*type="number"/.test(s), `${f}: a number input is left`);
    assert.match(s, /import NumberInput from "(?:\.\.?\/)+(?:components\/)?NumberInput\.jsx"/, `${f}: import`);
    assert.ok((s.match(/<NumberInput /g) || []).length >= 1, f);
  }
  const hv = src("src/components/HoleValueGridPanel.jsx"); assert.ok(!/<input[^>]*type="number"/.test(hv) && /<StepBox /.test(hv) && /<UnitBox /.test(hv), "#5779: its boxes are style A's, which hold a NumberInput");
  const rc = src("src/components/RasterColourControls.jsx"); assert.ok(!/<input[^>]*type="number"/.test(rc) && /<NumBox /.test(rc) && /<UnitBox /.test(rc), "#5948: the same");
});

test("#3926 G1: all 31 files of the group are done (the plan's list), and none of the files held back for another side was touched", () => {
  assert.equal(DONE.length, 31 - 2, // HoleValueGridPanel, RasterColourControls (#5948): style A's boxes (#5779), read apart above
    "AssayStyleModal ... SurfaceTonnage");
  for (const held of ["src/modules/viewer/ModellingSidebar.jsx", "src/modules/viewer/ModellingToolPart.jsx", "src/modules/viewer/ModellingModelPart.jsx", "src/modules/ViewerModule.jsx", "src/modules/LayoutModule.jsx", "src/modules/GeophysicsModule.jsx", "src/modules/viewer/ModellingPanes.jsx"]) assert.ok(!DONE.includes(held), held);
});

test("#3926 G1: no step=\"any\" is passed on (the arrow keys use a numeric step), and an emptiable box says allowEmpty", () => {
  for (const f of DONE) {
    const s = src(f);
    assert.ok(!/<NumberInput [^>]*step="any"/.test(s), `${f}: step any`);
  }
  const bi = src("src/components/BestIntercepts.jsx");
  assert.match(bi, /<NumberInput allowEmpty min="0" value=\{includeCutoff === "" \? null/);
  assert.match(bi, /<NumberInput allowEmpty min="0" value=\{topCutKept === "" \? null/);
});

test("#3926 G1 (Main's check): where Number(x) || d became v ?? d, a typed 0 cannot slip through: every such box also has min at the floor it clamps to", () => {
  let checked = 0;
  for (const f of DONE) {
    const s = src(f);
    for (const m of s.matchAll(/<NumberInput [^\n]*?Math\.max\((\d+(?:\.\d+)?),[^\n]*?v \?\? (\d+(?:\.\d+)?)\)/g)) {
      const floor = Number(m[1]), fallback = Number(m[2]);
      if (fallback === 0) continue; // `|| 0`: the same either way
      const tag = m[0];
      const min = /min=\{?"?(\d+(?:\.\d+)?)"?\}?/.exec(tag);
      assert.ok(min && Number(min[1]) >= floor, `${f}: a fallback of ${fallback} behind a floor of ${floor} needs min >= ${floor}: ${tag.slice(0, 120)}`);
      checked++;
    }
  }
  assert.ok(checked >= 8, `checked ${checked} boxes: CompositingModal length, symbology classes, QAQC blank multiple (2), surface QAQC (2), anomaly controls (3)`);
});
