// TASKS.csv #4279 (Kendal review) — 'Scale 1 : 50,000' on a Maps picture dragged its tied north arrow and scale bar wholly off the sheet, and a
// snapshot that went to a page of its own came without either, at 1 : 61,950. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { followResize, elementBox, FOLLOW_MARGIN } from "../src/lib/layoutPlace.js";
import { tieStarterFurniture } from "../src/lib/layoutLinks.js";
import { roundScaleSize } from "../src/lib/layoutGeometry.js";

const page = { w: 1123, h: 794 }; // A4 landscape at 96 dpi
const pic = { id: "map1", type: "image", x: 40, y: 90, w: 434, h: 212, aspect: 434 / 212, worldWidthAtCaptureM: 434 * (100000 * 0.0254 / 96), cameraAzimuthDeg: 0, planView: true };
const north = { id: "north", type: "north", x: 1000, y: 40, rotation: 0, boundTo: "map1" };
const bar = { id: "scale", type: "scale", x: 40, y: 681, meters: 2500, boundTo: "map1", pxPerMeter: 0.004 };

test("#4279 doubling a picture's scale keeps its tied arrow and bar on the sheet", () => {
  const before = followResize([pic, north, bar], "map1", { w: 867, h: 424 }); // no page: as before, moved by the growth
  assert.ok(before[1].x > page.w || before[2].y > page.h, "the old move put them off the sheet");
  const out = followResize([pic, north, bar], "map1", { w: 867, h: 424 }, page);
  for (const e of out.slice(1)) {
    const b = elementBox(e);
    assert.ok(b.x >= FOLLOW_MARGIN && b.x + b.w <= page.w - FOLLOW_MARGIN + 0.5, JSON.stringify(b));
    assert.ok(b.y >= FOLLOW_MARGIN && b.y + b.h <= page.h - FOLLOW_MARGIN + 0.5, JSON.stringify(b));
  }
  // with a data credit at the page's foot, the bar stays above it
  const credit = { id: "credits", type: "text", x: 40, y: 739, w: 1043, text: "{credits}" };
  const withCredit = followResize([pic, north, bar, credit], "map1", { w: 867, h: 424 }, page);
  const bb = elementBox(withCredit[2]);
  assert.ok(bb.y + bb.h <= credit.y - 6 + 0.5, JSON.stringify(bb));
  // a move that stays on the sheet is the move it was
  const small = followResize([pic, north, bar], "map1", { w: 500, h: 244 }, page);
  assert.equal(small[2].y, 681 + 32);
});

test("#4279 a map picture on a page of its own: a round scale, and the starter's arrow and bar tied to it", () => {
  const fit = roundScaleSize({ worldWidthAtCaptureM: pic.worldWidthAtCaptureM, aspect: pic.aspect }, [10000, 25000, 50000, 100000, 250000], page.w - 80, 600);
  assert.equal(fit.n, 50000);
  const view = { ...pic, w: fit.w, h: fit.h };
  const els = tieStarterFurniture([view, { id: "north", type: "north", x: 1000, y: 40 }, { id: "scale", type: "scale", x: 40, y: 681, meters: 100 }], view);
  assert.equal(els[1].boundTo, "map1");
  assert.equal(els[2].boundTo, "map1");
  assert.ok(Math.abs(els[2].pxPerMeter - fit.w / pic.worldWidthAtCaptureM) < 1e-9);
  const m = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(m, /const fit = a\.worldWidthAtCaptureM > 0 && !a\.keyDrawn \? roundScaleSize\(\{ worldWidthAtCaptureM: a\.worldWidthAtCaptureM, aspect: a\.aspect \}, FIT_SCALES,/); // #5228
  assert.match(m, /const furniture = map0 \? \[\{ id: "north", type: "north", x: S\.north\.x, y: S\.north\.y \}, \{ id: "scale", type: "scale", x: 40, y: S\.scale\.y, meters: 100 \}\] : \[\];/);
});
