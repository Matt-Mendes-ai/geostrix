// TASKS.csv #5802 — on a portrait sheet the box along the foot had one height, and a credit of five or more lines ran up out of its column into the
// figure's name and the title (the Wallaby, Century and Rouyn-Noranda samples). The box is now as tall as its words need.
import test from "node:test";
import assert from "node:assert/strict";
import { planSheet, refitSheet } from "../src/lib/layoutSheets.js";
import { sheetFrameRects, sheetBoxElements, FRAME_STRIP } from "../src/lib/sheetFrame.js";
import { creditLines } from "../src/lib/creditLine.js";
import { SAMPLE_CREDITS } from "../src/lib/sampleCreditLines.js";

const collars = Array.from({ length: 12 }, (_, i) => ({ hole_id: `DH-${i + 1}`, x: 500000 + (i % 4) * 120, y: 6000000 + Math.floor(i / 4) * 90, z: 100, length: 80, azimuth: 90, dip: -60 }));
const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000];
const PORTRAIT = { size: "a4", orientation: "portrait" }, LANDSCAPE = { size: "a4", orientation: "landscape" };
const LONG = "Underground gold project (sample)"; // two lines of the title
const column = (format) => Math.floor((sheetFrameRects(format).box.w - 4 * 14) / 3);
const at = (els, id) => els.find((e) => e.id === id);

test("#5802 the longest credits stand under the facts, the facts under the figure's name", () => {
  for (const key of ["wa_wallaby", "qld_century", "qc_rouyn_noranda"]) {
    const credit = SAMPLE_CREDITS[key], els = sheetBoxElements({ format: PORTRAIT, credit, stamp: 7, figure: "Drill plan 1 : 5,000", project: LONG });
    const name = at(els, "sheetname_7"), facts = at(els, "sheetfacts_7"), cr = at(els, "credits"), box = at(els, "sheetbox_7");
    assert.ok(creditLines(credit, column(PORTRAIT)) >= 5, `${key}: a long credit`);
    assert.ok(facts.y >= name.y + 18, `${key}: facts at ${facts.y}, the name at ${name.y}`);
    assert.ok(facts.y + 3 * 15 <= cr.y, `${key}: facts into the credit`);
    assert.ok(cr.y + creditLines(credit, cr.w) * 15 <= box.y + box.h, `${key}: the credit out of the box`);
  }
});

test("#5802 the drawing gives the room; a short credit and a landscape sheet are as they were", () => {
  const words = { credit: SAMPLE_CREDITS.qc_rouyn_noranda, project: LONG }, tall = sheetFrameRects(PORTRAIT, words), plain = sheetFrameRects(PORTRAIT);
  assert.ok(tall.box.h > FRAME_STRIP && tall.drawing.h + tall.box.h === plain.drawing.h + plain.box.h && tall.box.y + tall.box.h === plain.box.y + plain.box.h);
  const made = planSheet({ format: PORTRAIT, ...words, projectName: LONG, collars, presets, stamp: 7, framed: 2, legendItems: [] }).elements;
  assert.equal(at(made, "drillplan_7").h, Math.round(tall.drawing.h));
  assert.deepEqual(sheetFrameRects(PORTRAIT, { credit: "Data © Example", project: LONG }), plain);
  assert.deepEqual(sheetFrameRects(LANDSCAPE, words), sheetFrameRects(LANDSCAPE));
});

test("#5802 a sheet saved with the fixed strip still follows a change of paper, and a new one too", () => {
  const credit = SAMPLE_CREDITS.wa_wallaby, ctx = { credit, projectName: LONG, collars, presets }, sheet = { kind: "plan", stamp: 7, frame: 2 };
  const args = (format) => ({ format, ...ctx, stamp: 7, framed: 2, legendItems: [] });
  const fresh = planSheet(args(LANDSCAPE)).elements;
  for (const format of [{ ...PORTRAIT, fixedStrip: true /* as v0.2.44 laid it */ }, PORTRAIT]) {
    const moved = refitSheet(planSheet(args(format)).elements, sheet, PORTRAIT, LANDSCAPE, ctx).elements;
    for (const e of fresh) {
      const m = at(moved, e.id);
      assert.ok(m && Math.abs(m.x - e.x) <= 1 && Math.abs(m.y - e.y) <= 1, `${e.id}: at ${m?.x}, ${m?.y}, a new sheet puts it at ${e.x}, ${e.y}`);
    }
  }
});
