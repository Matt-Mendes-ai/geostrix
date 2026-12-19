// TASKS.csv #5257 — the stereonet printed a fold axis of "5.0° → 360.0°": a trend of 359.97 rounded to one decimal
// reads 360.0. Every azimuth, trend and dip direction it shows (the panel, the tooltips, the exported caption) wraps to
// 0-359.9. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { azPrinted } from "../src/lib/dipText.js";
import { stereonetFurniture } from "../src/lib/figureFurniture.js";
import { stereonetTrendName } from "../src/lib/stereonetGroups.js";

test("azPrinted: one decimal, 0-359.9, never 360.0", () => {
  assert.equal(azPrinted(359.97), "0.0");
  assert.equal(azPrinted(360), "0.0");
  assert.equal(azPrinted(359.94), "359.9");
  assert.equal(azPrinted(-0.3), "359.7");
  assert.equal(azPrinted(-0.01), "0.0");
  assert.equal(azPrinted(725), "5.0");
  assert.equal(azPrinted(5), "5.0");
  assert.equal(azPrinted("90"), "90.0");
  assert.equal(azPrinted(NaN), "?");
  assert.equal(azPrinted(null), "?");
});

test("the exported caption wraps the mean and the fold axis", () => {
  const stats = { n: 20, meanDip: 12.04, meanDipDir: 359.98, meanPlunge: 77.96, meanTrend: 179.98, k: 40, alpha95: 5, s1: 0.6, s2: 0.35, s3: 0.05,
    betaPlunge: 5.02, betaTrend: 359.97, terzaghi: null };
  const { caption } = stereonetFurniture({ view: "stereonet", projection: "equalArea", plotted: 20, filtered: 20, total: 20, source: "downhole", stats, showMean: true, shape: "girdle", types: [] });
  const text = caption.join("\n");
  assert.doesNotMatch(text, /360\.0/);
  assert.match(text, /Mean plane 12\.0° \/ 0\.0°/);
  assert.match(text, /→ 0\.0°/);
});

test("the panel and its tooltips print azimuths through azPrinted", () => {
  const src = readFileSync(new URL("../src/components/StereonetModal.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /(Trend|DipDir)\.toFixed\(/, "a trend or dip direction printed with toFixed can read 360.0");
  assert.match(src, /azimuth: azPrinted\(p\.azimuth\)/, "a pick's tooltip dip direction");
});

test("a trend added from the stereonet is named 0°, not 360°", () => {
  assert.equal(stereonetTrendName({ dip: 5.2, azimuth: 359.6 }), "Stereonet mean (5° → 0°)");
  assert.equal(stereonetTrendName({ dip: 40, azimuth: 123.4, label: "FLT" }), "Mean of FLT (40° → 123°)");
});
