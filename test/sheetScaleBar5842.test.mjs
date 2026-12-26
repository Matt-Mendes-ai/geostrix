// TASKS.csv #5842 — on a framed sheet the scale bar's round length could be chosen wider than its column, and the key beside it was drawn over its
// end ("500 m" cut off on a portrait plan). A sheet's bar now takes the largest round length that fits its column. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { planSheet, refitSheet } from "../src/lib/layoutSheets.js";
import { sheetBoxElements, sheetFrameRects } from "../src/lib/sheetFrame.js";
import { bindScaleBar, withLiveScaleBars } from "../src/lib/layoutLinks.js";
import { pxPerMetre } from "../src/lib/drillPlan.js";

const collars = (step) => Array.from({ length: 12 }, (_, i) => ({ hole_id: `DH-${i + 1}`, x: 500000 + (i % 4) * step, y: 6000000 + Math.floor(i / 4) * step, z: 100, length: 80, azimuth: 90, dip: -60 }));
const presets = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 50000]; // the app's own (LayoutModule SCALE_PRESETS)
const PORTRAIT = { size: "a4", orientation: "portrait" }, LANDSCAPE = { size: "a4", orientation: "landscape" };
const at = (els, id) => els.find((e) => e.id === id);
const column = (format) => { const { box, strip } = sheetFrameRects(format); return strip ? Math.floor((box.w - 4 * 14) / 3) : box.w - 2 * 14; };
const length = (els) => { const bar = at(els, "scale"); return bar.meters * pxPerMetre(at(els, "drillplan_7").scale); };

test("#5842 on every paper and spread of holes the bar stays in its column", () => {
  let wide = 0;
  for (const format of [PORTRAIT, LANDSCAPE]) for (const step of [40, 90, 150, 260, 420, 700, 1100, 1800]) {
    const els = planSheet({ format, collars: collars(step), presets, stamp: 7, framed: 2, legendItems: [["Drill hole", "#111"]] }).elements, px = length(els);
    assert.ok(px <= column(format) - 4 + 0.5 && px >= 40, `${format.orientation} ${step}: a ${Math.round(px)} px bar in a ${column(format)} px column`);
    // the live pass leaves it alone
    assert.equal(at(withLiveScaleBars(els), "scale").meters, at(els, "scale").meters);
    if (px > 150) wide++;
  }
  assert.ok(wide, "some bars are long ones");
});

test("#5842 a section's strip column is narrower, and a bar on any other page is as before", () => {
  const items = sheetBoxElements({ format: PORTRAIT, stamp: 7, figure: "Cross-section", north: false, look: "{sectionlook}", key: [["Drill hole", "#111"]] });
  assert.equal(at(items, "scale").maxPx, 186);
  const view = { id: "v", type: "drillplan", scale: 2000 }, bar = { id: "s", type: "scale", meters: 100 };
  assert.ok(bindScaleBar(bar, view).meters * pxPerMetre(2000) > 0);
  const long = bindScaleBar(bar, view).meters;
  assert.ok(bindScaleBar({ ...bar, maxPx: 100 }, view).meters * pxPerMetre(2000) <= 100);
  assert.equal(bindScaleBar(bar, view).meters, long);
});

test("#5842 a length typed by hand stays until the map's scale changes", () => {
  const els = planSheet({ format: PORTRAIT, collars: collars(150), presets, stamp: 7, framed: 2, legendItems: [] }).elements;
  const typed = els.map((e) => (e.id === "scale" ? { ...e, meters: e.meters * 2 } : e));
  assert.equal(at(withLiveScaleBars(typed), "scale").meters, at(typed, "scale").meters);
  const zoomed = typed.map((e) => (e.id === "drillplan_7" ? { ...e, scale: e.scale / 2 } : e));
  const next = withLiveScaleBars(zoomed), bar = at(next, "scale");
  assert.ok(bar.meters * pxPerMetre(at(next, "drillplan_7").scale) <= bar.maxPx + 0.5);
});

test("#5842 a change of paper gives the bar its new column", () => {
  const ctx = { collars: collars(150), presets }, args = { format: LANDSCAPE, ...ctx, stamp: 7, framed: 2, legendItems: [] };
  const made = planSheet(args).elements, moved = withLiveScaleBars(refitSheet(made, { kind: "plan", stamp: 7, frame: 2 }, LANDSCAPE, PORTRAIT, ctx).elements);
  assert.equal(at(moved, "scale").maxPx, column(PORTRAIT) - 4);
  assert.ok(length(moved) <= column(PORTRAIT) - 4 + 0.5);
});
