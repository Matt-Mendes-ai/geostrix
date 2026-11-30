// TASKS.csv #4267 (Kendal review, a regression of #3855 by another door) — at a fixed scale a viewport's rock-sample symbols took their size from the
// live 3D zoom, on Refresh and in the export's print pass. A true-scale capture now sizes them (and the survey points and outcrop symbols) for its
// own metres per frame px, then puts them back. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sizeSymbolsFor, sameMpp } from "../src/lib/viewer/captureSymbols.js";
import { minSymbolRadiusM, cappedRadiusM } from "../src/lib/viewer/symbolScale.js";
import { fixedScaleHalfHeight } from "../src/lib/captureScale.js";

// a sample's drawn radius as buildSurfaceSamples sizes it, for the mpp it is built at
const radiusAt = (mpp, extentR = 1.8) => cappedRadiusM(extentR, minSymbolRadiusM(mpp, 6));

test("#4267 one fixed scale, two live zooms: the capture draws every sample at one size", () => {
  const frameW = 343, frameH = 343; // a 90.8 mm frame at 96 dpi
  const capMpp = (2 * fixedScaleHalfHeight(10000, frameW, frameW / frameH)) / frameH;
  const drawn = [];
  for (const liveMpp of [0.4, 2.6, 13]) { // zoomed in, fitted, zoomed out
    let builtFor = liveMpp;
    const back = sizeSymbolsFor(capMpp, [{ on: true, sizedFor: builtFor, size: (m) => { builtFor = m; }, back: () => { builtFor = liveMpp; } }]);
    drawn.push(radiusAt(builtFor));
    back();
    assert.equal(builtFor, liveMpp, "the live view gets its own size back");
  }
  assert.ok(drawn.every((r) => r === drawn[0]), JSON.stringify(drawn));
  assert.ok(Math.abs(capMpp - (10000 * 0.0254) / 96) < 1e-6 * capMpp, String(capMpp));
});

test("#4267 a kind already sized for the capture, switched off, or unable to resize is left as it is", () => {
  const calls = [];
  const back = sizeSymbolsFor(2, [
    { on: true, sizedFor: 2.001, size: () => calls.push("same") },
    { on: false, sizedFor: 1, size: () => calls.push("off") },
    { on: true, sizedFor: NaN, size: () => false, back: () => calls.push("no back") },
    { on: true, sizedFor: NaN, size: () => { throw new Error("x"); }, back: () => calls.push("thrown back") },
    { on: true, sizedFor: 1, size: () => calls.push("sized"), back: () => calls.push("back") },
  ]);
  assert.deepEqual(calls, ["sized"]);
  back();
  assert.deepEqual(calls, ["sized", "back"]);
  assert.equal(sameMpp(1, 1.005), true);
  assert.equal(sameMpp(1, 1.1), false);
  assert.doesNotThrow(sizeSymbolsFor(0, [{ on: true, size: () => { throw new Error("never"); } }]));
});

test("#4267 wiring: the true-scale capture sizes the samples, survey points and outcrop symbols for its frame, and puts them back", () => {
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /const buildSurfaceSamples = \(forMpp\) => \{/);
  assert.match(v, /const mpp = forMpp > 0 \? forMpp : metresPerPixel\(cameraRef\.current/);
  assert.match(v, /const symbolsBack = orthoHalfH != null \? sizeSymbolsFor\(\(2 \* orthoHalfH\) \/ outH, \[/);
  assert.match(v, /size: \(m\) => buildSurfaceSamplesRef\.current\(m\), back: \(\) => buildSurfaceSamplesRef\.current\(\)/);
  assert.match(v, /geophysPtsLib\.resizeSurveyPts\(gs\.geophys_pts, geoMin\(m\)\)/);
  assert.match(v, /size: \(m\) => setStructureFloor\(surfStructGroupRef\.current, m\)/);
  const cap = v.slice(v.indexOf("const symbolsBack ="), v.indexOf("if (labelsOverlapping)"));
  assert.equal((cap.match(/symbolsBack\?\.\(\);/g) || []).length, 2, "put back after the render and after a failed one");
  assert.match(cap, /for \(const lg of \[gs\.sample_labels, gs\.outcrop_labels, sectionLinesGroupRef\.current\?\.userData\.labels\]\)[^\n]*declutterHoleLabels\(lg, renderCamera, outW, outH, LABEL_PX, undefined, \{ force: true/);
});
