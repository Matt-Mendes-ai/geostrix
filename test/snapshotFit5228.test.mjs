// TASKS.csv #5228 — a first section snapshot: a round scale that fills the room, text drawn again at a readable size without leaving that room,
// and a paper change that keeps the section and its labels on the sheet. Synthetic geometry.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { FIT_SCALES, readableTextFactor, refitDrawnAgain, roundScaleSize, sectionScaleDenom, sectionTextPt, sectionWidthForScale } from "../src/lib/layoutGeometry.js";
import { refitStarter, starterLayout } from "../src/lib/layoutCredits.js";
import { pagePx } from "../src/lib/pageFormats.js";
import { LOOK_SHIFT } from "../src/lib/layoutLinks.js";
import { turnsPortrait } from "../src/lib/layoutPlace.js";

// a figure 243.5 m wide, taller than wide (the pilot's case): 1:2,500 is too tall for the band, the old list jumped to 1:5,000
const fig = { worldWidthAtCaptureM: 243.5, aspect: 0.545 };

test("#5228 the fitted scale uses the room: 1 : 3,000, not half the size at 1 : 5,000", () => {
  const fit = roundScaleSize(fig, FIT_SCALES, 1000, 610);
  assert.equal(fit.n, 3000);
  assert.ok(fit.h > 0.85 * 610 && fit.h <= 610, String(fit.h));
  assert.ok(FIT_SCALES.every((n, i) => i === 0 || n / FIT_SCALES[i - 1] <= 1.5), "no step halves the picture");
});

const placed = (n, over = {}) => { const w = sectionWidthForScale(fig, n); return { id: "a", type: "image", sectionTabId: "s", w, h: w / fig.aspect, worldWidthAtCaptureM: fig.worldWidthAtCaptureM, textFactor: 1, ...over }; };

test("#5228 text too small to read asks for the figure again at 7 pt; readable text, a strip log or a plain image does not", () => {
  const el = placed(3000), f = readableTextFactor(el);
  assert.ok(sectionTextPt(el) < 6);
  assert.ok(Math.abs(sectionTextPt({ ...el, textFactor: f }) - 7) < 0.05);
  assert.equal(readableTextFactor({ ...el, textFactor: f }), null);
  assert.equal(readableTextFactor({ ...el, keyDrawn: true }), null);
  assert.equal(readableTextFactor({ ...el, sectionTabId: null }), null);
});

test("#5228 drawn again with bigger margins it steps down a scale to stay in its room, unless the user resized it", () => {
  const el = placed(3000); el.autoFit = { w: el.w, maxW: 1000, maxH: 610 };
  const wider = 300, aspect = 0.58; // the redrawn figure spans more metres
  const r = refitDrawnAgain(el, wider, aspect);
  assert.ok(r.w <= 1000 && r.h <= 610);
  assert.equal(Math.round(sectionScaleDenom({ ...el, w: r.w, worldWidthAtCaptureM: wider })), 4000);
  assert.equal(r.autoFit.w, r.w);
  assert.equal(refitDrawnAgain(el, 244, fig.aspect).w.toFixed(2), sectionWidthForScale({ worldWidthAtCaptureM: 244 }, 3000).toFixed(2)); // still fits: same scale
  assert.equal(refitDrawnAgain({ ...el, w: el.w + 20 }, wider, aspect), null);
  assert.equal(refitDrawnAgain(placed(3000), wider, aspect), null);
});

test("#5228 landscape to portrait: 'Looking N' follows the north corner and tied pieces stay on the sheet", () => {
  const L = { size: "A4", orientation: "landscape" }, P = { size: "A4", orientation: "portrait" }, was = starterLayout(L), now = starterLayout(P), W = pagePx(P).w;
  const els = [
    { id: "look_a", type: "text", boundTo: "a", x: was.north.x - LOOK_SHIFT, y: was.north.y, w: 160, text: "Looking N" },
    { id: "a", type: "image", sectionTabId: "s", worldWidthAtCaptureM: 243.5, x: 700, y: 90, w: 300, h: 500 },
    { id: "legend_a", type: "legend", boundViewportId: "a", x: 900, y: 90 },
    { id: "mine", type: "text", x: 900, y: 200, w: 100, text: "note" },
  ];
  const out = refitStarter(els, L, P);
  assert.equal(out[0].x, now.north.x - LOOK_SHIFT);
  assert.ok(out[1].x + out[1].w <= W && out[2].x + 170 <= W);
  assert.equal(out[3], els[3]); // the user's own element stays (the export warns about it)
  assert.equal(refitStarter(els, L, L)[1], els[1]); // no size change: nothing is pulled about
});

test("#5228 Layout fits with these scales, marks the fit and asks for readable text", () => {
  const src = fs.readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.equal((src.match(/roundScaleSize\([^\n]*?FIT_SCALES/g) || []).length, 2);
  assert.match(src, /readableTextFactor\(a\)/);
  assert.match(src, /refitDrawnAgain\(el, world, aspect\)/);
});

test("#5228 a tall section arriving on a blank landscape page turns it portrait; anything else leaves the paper alone", () => {
  const blank = [{ id: "title" }, { id: "north" }, { id: "scale" }, { id: "credits" }], land = { size: "A4", orientation: "landscape" };
  const tall = { worldWidthAtCaptureM: 243.5, naturalW: 545, naturalH: 1000 };
  assert.equal(turnsPortrait(blank, land, [tall]), true);
  assert.equal(turnsPortrait(blank, undefined, [tall]), true); // no format stored: A4 landscape
  assert.equal(turnsPortrait(blank, { ...land, orientation: "portrait" }, [tall]), false);
  assert.equal(turnsPortrait([...blank, { id: "mine", type: "text" }], land, [tall]), false);
  assert.equal(turnsPortrait(blank, land, [{ ...tall, naturalW: 2000 }]), false); // wide
  assert.equal(turnsPortrait(blank, land, [{ ...tall, keyDrawn: true }]), false); // a strip log
  assert.equal(turnsPortrait(blank, land, [{ ...tall, replaceElementId: "a" }]), false);
  assert.equal(turnsPortrait(blank, land, []), false);
});
