// TASKS.csv #5705 — a new plan map stands in the shared sheet frame: the plan fills the page, one box holds the rest, the credit is printed in full.
// Pages saved before keep their layout. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { planSheet, refitSheet } from "../src/lib/layoutSheets.js";
import { sheetFrameRects } from "../src/lib/sheetFrame.js";
import { creditLines } from "../src/lib/creditLine.js";
import { pagePx } from "../src/lib/pageFormats.js";

const collars = Array.from({ length: 12 }, (_, i) => ({ hole_id: `DH-${i + 1}`, x: 500000 + (i % 4) * 120, y: 6000000 + Math.floor(i / 4) * 90, z: 100, length: 80, azimuth: 90, dip: -60 }));
const presets = [500, 1000, 2000, 2500, 5000, 10000, 20000];
const credit = "Drilling data courtesy of Example Metals Corp., Example Project (example.com). Used with permission; see the data disclaimer for the terms of use.";
const FORMATS = ["a4", "a3", "letter", "tabloid"].flatMap((size) => ["landscape", "portrait"].map((orientation) => ({ size, orientation })));
const args = (format, over = {}) => ({ format, credit, collars, presets, stamp: 7, framed: 2, legendItems: [["Au (g/t)", "#000"], ["≤ 1", "#999"], ["> 1", "#900"]], ...over });
const inside = (a, b) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

test("#5705 the framed plan: the plan fills its room, everything else stands in the box and inside the page, the credit whole", () => {
  for (const format of FORMATS) {
    const at = `${format.size} ${format.orientation}`, page = pagePx(format), { drawing, box, strip } = sheetFrameRects(format), els = planSheet(args(format)).elements;
    const by = (type) => els.find((e) => e.type === type);
    assert.equal(strip, format.orientation === "portrait", at);
    const plan = by("drillplan");
    assert.ok(inside(plan, drawing) && plan.w * plan.h > 0.55 * page.w * page.h, `${at}: the plan has ${((plan.w * plan.h) / (page.w * page.h) * 100).toFixed(0)} % of the page`);
    assert.ok(box.x >= drawing.x + drawing.w || box.y >= drawing.y + drawing.h, `${at}: the box stands clear of the plan`);
    for (const e of els) if (e !== plan) assert.ok(e.x >= box.x - 8 && e.y >= box.y && e.x < box.x + box.w && e.y < box.y + box.h, `${at}: ${e.id} is outside the box`);
    const legend = by("legend");
    assert.ok(inside(legend, { ...box, x: box.x - 8, w: box.w + 16 }), `${at}: the key runs out of the box`);
    const cr = els.find((e) => e.id === "credits"), crH = creditLines(credit, cr.w) * 15;
    assert.ok(cr.y + crH <= box.y + box.h, `${at}: the credit runs out of the box`);
    const facts = els.find((e) => e.id === "sheetfacts_7");
    assert.ok(facts.y + 3 * 15 <= cr.y, `${at}: the coordinate system and date run into the credit`);
    if (!strip) assert.ok(legend.y + legend.h <= facts.y, `${at}: the key runs into the facts`);
    const bar = by("scale");
    assert.equal(bar.boundTo, plan.id, `${at}: the bar is tied to the plan`);
    assert.equal(by("north").rotation, undefined, `${at}: a drill plan is north up, so the arrow is not turned`);
    assert.ok(bar.x + bar.meters * bar.pxPerMeter <= box.x + box.w - 20 || strip, `${at}: a ${bar.meters} m bar is wider than the box`);
  }
});

test("#5705 a new paper size moves every piece of a framed plan, and leaves an older page's furniture alone", () => {
  const a4 = { size: "a4", orientation: "landscape" }, a3 = { size: "a3", orientation: "portrait" };
  const ctx = { credit, collars, presets };
  const made = planSheet(args(a4)).elements;
  const moved = refitSheet(made, { kind: "plan", stamp: 7, frame: 2 }, a4, a3, ctx).elements, fresh = planSheet(args(a3)).elements;
  for (const id of ["drillplan_7", "sheetbox_7", "title", "sheetname_7", "sheetfacts_7", "credits", "scale", "north", "legend_7"]) {
    const m = moved.find((e) => e.id === id), f = fresh.find((e) => e.id === id);
    assert.ok(Math.abs(m.x - f.x) <= 1 && Math.abs(m.y - f.y) <= 1, `${id}: at ${m.x}, ${m.y}, a new sheet puts it at ${f.x}, ${f.y}`);
  }
  // a page saved before the frame has no `frame`: laid out as it was, its arrow left to the starter page's rule
  const old = planSheet(args(a4, { framed: 0 })).elements;
  assert.ok(!old.some((e) => e.type === "rect"));
  const refit = refitSheet(old, { kind: "plan", stamp: 7 }, a4, a3, ctx).elements;
  assert.deepEqual(refit.find((e) => e.id === "north"), old.find((e) => e.id === "north"));
  assert.ok(!refit.some((e) => e.type === "rect"));
});
