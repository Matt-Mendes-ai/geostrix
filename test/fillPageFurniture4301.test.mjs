// TASKS.csv #4301 (Kendal review, #4292 item 7; design note docs/ideas/layout-sheet-fitting.md 1.4) — 'Fill the page' fills the room the page's title, scale bar and credit leave, not the 10 mm margins:
// the title no longer runs along the frame's top line and the north arrow leaves the easting labels. Synthetic page.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fillFrame, northInBand, NORTH_W, NORTH_H, EASTING_BAND } from "../src/lib/layoutSheets.js";
import { starterLayout } from "../src/lib/layoutCredits.js";
import { pagePx } from "../src/lib/pageFormats.js";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const { w: W, h: H } = pagePx(null);
const title = { id: "title", type: "title", x: 40, y: 30, w: 600, text: "{project}: drill plan" };
const north = { id: "north", type: "north", x: W - 123, y: 40 };
const box = (e, w, h) => ({ x: e.x, y: e.y, w: w ?? e.w, h: h ?? e.h });
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;

test("a page with no title keeps the 10 mm rule (null)", () => {
  assert.equal(fillFrame({ elements: [north] }), null);
});

test("the frame starts under the title and ends above the scale bar, and the arrow moves under the easting labels", () => {
  const credit = "Data: a provider";
  const fit = fillFrame({ elements: [title, north, { id: "plan", type: "drillplan", x: 0, y: 0, w: 10, h: 10 }], credit, selectedId: "plan" });
  const s = starterLayout(null, credit);
  assert.equal(fit.frame.x, 40);
  assert.ok(fit.frame.y >= 90, `top ${fit.frame.y}`); // under the 26 px title (y 30) with its gap
  assert.equal(fit.frame.w, W - 80);
  assert.ok(fit.frame.y + fit.frame.h <= s.scale.y - 12 + 1, "above the scale bar");
  assert.ok(!overlaps(box(title, 600, 34), fit.frame), "the title is outside the frame");
  // the starter's arrow sat on the top band; it is now inside the frame, below the band, at its right edge
  assert.equal(northInBand(north, fit.frame), true);
  assert.deepEqual(fit.north, { x: fit.frame.x + fit.frame.w - NORTH_W - 8, y: fit.frame.y + EASTING_BAND + 2 });
  assert.equal(northInBand({ ...north, ...fit.north }, fit.frame), false, "moved once is moved for good");
});

test("a long title pushes the frame down one more line; a legend at the right narrows it", () => {
  const one = fillFrame({ elements: [title] });
  const long = fillFrame({ elements: [{ ...title, text: "x".repeat(150) }] });
  assert.ok(long.frame.y > one.frame.y, `${long.frame.y} > ${one.frame.y}`);
  const withKey = fillFrame({ elements: [title, { id: "legend_1", type: "legend", x: W - 40 - 200, y: 120, w: 200, h: 300 }] });
  assert.equal(withKey.frame.w, one.frame.w - 200 - 16);
  // the plan's own box is not taken for a legend, and a legend on the left is left alone
  assert.equal(fillFrame({ elements: [title, { id: "legend_2", type: "legend", x: 40, y: 120, w: 200, h: 300 }] }).frame.w, one.frame.w);
});

test("only an arrow in the top band is moved", () => {
  const frame = { x: 40, y: 90, w: 1043, h: 560 };
  assert.equal(northInBand({ type: "north", x: 600, y: 300 }, frame), false); // placed inside by the user
  assert.equal(northInBand({ type: "north", x: 1000, y: 100 }, frame), true);
  assert.equal(northInBand({ type: "scale", x: 1000, y: 100 }, frame), false);
  assert.equal(NORTH_H, 70);
});

test("the button uses it: the frame, the arrow, then back; the tip names the room", () => {
  const l = read("src/modules/LayoutModule.jsx");
  assert.match(l, /const fit = fillFrame\(\{ format: pageFormat, credit: creditsRef\.current, elements, selectedId: sel\.id \}\);/);
  assert.match(l, /if \(fit\) setElements\(\(els\) => els\.map\(\(e\) => \(northInBand\(e, fit\.frame\) \? \{ \.\.\.e, \.\.\.fit\.north \} : e\)\)\);/);
  assert.equal(l.includes("inside 10 mm margins, behind"), false);
  assert.match(read("src/help/pages/layout.js"), /The frame takes the room the title, scale bar and credit leave\./);
});
