// TASKS.csv #4761 — the export renders a frame at the scale of the picture it shows, not at a scale asked for and never captured. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { printPassItems, pagesWithPrintSrcs } from "../src/lib/layoutPrintPass.js";
import { viewportScaleText } from "../src/lib/layoutGeometry.js";
import { viewPxPerMetre } from "../src/lib/layoutLinks.js";

const M = 0.0254 / 96, ground = 5000 * 400 * M; // a 400 px frame at 1 : 5,000
const cap = (more) => ({ id: "v", type: "viewport", src: "data:a", trueScale: true, w: 400, h: 400, capW: 400, capH: 400, worldHeightAtTarget: ground, targetWorld: { x: 0, y: 0 }, ...more });
const item = (el) => printPassItems([{ id: "p", elements: [el] }])[0];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test("#4761 Custom chosen but not captured: the print keeps the capture's metres per px", () => {
  const it = item(cap({ fixedScale: 1000 }));
  assert.equal(it.fixedScale, null);
  near(it.mPerPx, ground / 400);
});

test("#4761 a new scale waiting on a refresh: the print uses the captured one", () => {
  assert.equal(item(cap({ fixedScale: 1000, capturedFixedScale: 5000 })).fixedScale, 5000);
  assert.equal(item(cap({ fixedScale: 0, capturedFixedScale: 5000 })).fixedScale, 5000);
});

test("#4761 a perspective capture marked true-scale by a pending change prints, and is captioned, as captured", () => {
  const el = cap({ fixedScale: 1000, capturedTrueScale: false });
  const it = item(el);
  assert.deepEqual([it.trueScale, it.fixedScale, it.centreWorld], [false, null, null]);
  near(it.mPerPx, ground / 400);
  const shown = pagesWithPrintSrcs([{ id: "p", elements: [el] }], {})[0].elements[0];
  assert.equal(viewportScaleText(shown), "≈ 1 : 5,000");
});

test("#4761 100 m stays 100 m: the caption and the bar read the capture the print pass repeats", () => {
  const el = cap({ fixedScale: 1000 });
  assert.equal(viewportScaleText(el), "1 : 5,000");
  near(item(el).mPerPx * viewPxPerMetre(el) * 100, 100);
});

test("#4761 an old capture with no measured extent still uses its fixed scale; a capture records its projection", () => {
  assert.equal(item({ id: "v", type: "viewport", src: "data:a", trueScale: true, fixedScale: 2000, w: 500, h: 300 }).fixedScale, 2000);
  const s = fs.readFileSync("src/lib/store.jsx", "utf8");
  assert.equal(s.match(/capturedTrueScale: !!res\.trueScale/g)?.length, 2);
  assert.match(fs.readFileSync("src/lib/layoutTitleBlock.js", "utf8"), /"capturedTrueScale"/);
});
