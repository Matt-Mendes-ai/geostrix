// TASKS.csv #5705 — the cross-section sheet in the shared frame: the picture fills the drawing's room at a round scale, one box holds the title,
// the scale bar, the way the section is seen, the vertical exaggeration, the rock key and the data credit. Saved sheets stay as they were.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionSheet, planSheet, sheetLayout, refitSheet, sectionFactsText } from "../src/lib/layoutSheets.js";
import { sheetFrameRects } from "../src/lib/sheetFrame.js";
import { followResize } from "../src/lib/layoutPlace.js";
import { legendBoxFit, legendRowH, legendLabelW } from "../src/lib/legendFit.js";

const PRESETS = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const KEY = [["SST", "#e8c14a"], ["SAN", "#d99a3c"], ["CLS", "#7fa0b8"], ["LIG", "#333333"]];
const source = { id: "s1", type: "image", label: "Section through H-1 (az 121\u00b0) \u00b7 Looking N31\u00b0E", worldWidthAtCaptureM: 300, naturalW: 1600, naturalH: 800, legendItems: KEY, sectionAzimuth: 121, verticalExaggeration: 3, sectionTabId: "tab1", src: "data:" };
const A4 = { size: "a4", orientation: "landscape" }, A3P = { size: "a3", orientation: "portrait" };
const inside = (e, r, slack = 1) => e.x >= r.x - slack && e.y >= r.y - slack && e.x + (e.w || 0) <= r.x + r.w + slack && e.y + (e.h || 0) <= r.y + r.h + slack;

for (const format of [A4, A3P]) test(`#5705 the section fills the drawing and its furniture stands in the box (${format.size} ${format.orientation})`, () => {
  const { elements, widen } = sectionSheet({ format, credit: "Data: example", source, presets: PRESETS, stamp: 7, framed: 2 });
  const { drawing, box } = sheetFrameRects(format), by = (id) => elements.find((e) => e.id === id);
  const pic = by("image_7");
  assert.ok(inside(pic, drawing), JSON.stringify(pic));
  assert.ok(widen || pic.w > drawing.w * 0.9, "it fills the width, or a wider strip is asked for that will");
  assert.ok(inside(by("sheetframe_7"), drawing) && by("sheetframe_7").w === drawing.w, "a ruled frame round the drawing");
  for (const id of ["sheetbox_7", "title", "sheetname_7", "scale", "sheetlook_7", "legend_7", "sheetfacts_7", "credits"]) assert.ok(by(id) && inside({ ...by(id), w: by(id).w || 0, h: by(id).h || 0 }, box), `${id} in the box`);
  assert.equal(by("north"), undefined, "no north arrow on a section");
  assert.equal(by("title").text, "{project}");
  assert.equal(by("sheetname_7").text, "Cross-section at H-1");
  assert.equal(by("sheetlook_7").text, "{sectionlook}");
  assert.equal(by("sheetmore_7").text, "{sectionnotes}");
  assert.equal(by("scale").boundTo, "image_7", "the bar follows the picture's scale");
  assert.deepEqual(by("legend_7").items, KEY, "the rock key is in the box");
  assert.ok(by("sheetlook_7").y >= by("scale").y + 40, "the look under the bar");
  assert.ok(box.w > box.h ? by("legend_7").x >= by("sheetlook_7").x + 100 : by("legend_7").y >= by("sheetlook_7").y + 26 /* one line of look, or two */, "the key in its own column of a strip, else under");
});

test("#5705 the box says which way the section is seen and how much it is stretched, from the picture itself", () => {
  const { elements } = sectionSheet({ format: A4, source, presets: PRESETS, stamp: 7, framed: 2 });
  assert.equal(sectionFactsText(elements), "Looking N31\u00b0E\n3x vertical exaggeration");
  const flat = elements.map((e) => (e.id === "image_7" ? { ...e, verticalExaggeration: 1 } : e));
  assert.equal(sectionFactsText(flat), "Looking N31\u00b0E\nno vertical exaggeration");
  assert.equal(sectionFactsText([source]), "", "a page without a sheet's section says nothing");
  const m = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(m, /const PLACEHOLDER = [^\n]*\|sectionfacts/);
  assert.match(m, /sectionfacts: sectionFactsText\(els\)/);
  assert.match(m, /res = sectionSheet\(\{ format: fmt, credit: credits, source: sheetSrc\.section, presets: SCALE_PRESETS, stamp, framed: 2, logo, projectName: projectTitleOf\(project\) \}\)/);
});

test("#5705 a wide picture drawn again to fill the frame leaves the box's items where they are", () => {
  // tall and narrow at its scale: the sheet asks the section window for a wider strip
  const tall = { ...source, naturalW: 500, naturalH: 900, worldWidthAtCaptureM: 100 };
  const { elements, widen } = sectionSheet({ format: A4, source: tall, presets: PRESETS, stamp: 7, framed: 2 });
  const pic = elements.find((e) => e.id === "image_7"), { drawing } = sheetFrameRects(A4);
  assert.ok(widen && widen.w <= drawing.w && widen.w > pic.w, JSON.stringify(widen));
  assert.ok(pic.x - drawing.x <= 8, "starts at the frame's left, so the wider strip fits");
  const after = followResize(elements, "image_7", { ...pic, w: widen.w });
  for (const id of ["scale", "sheetlook_7", "legend_7"]) assert.deepEqual(after.find((e) => e.id === id), elements.find((e) => e.id === id), id);
});

test("#5705 a paper change lays a framed section and a plan with a logo out again; a sheet saved before keeps its layout", () => {
  for (const [kind, made] of [["section", sectionSheet({ format: A4, source, presets: PRESETS, stamp: 7, framed: 2, logo: "data:x" })],
    ["plan", planSheet({ format: A4, collars: [{ hole_id: "A", x: 0, y: 0 }, { hole_id: "B", x: 800, y: 500 }], presets: PRESETS, stamp: 7, framed: 2, logo: "data:x" })]]) {
    const { elements, refitted } = refitSheet(made.elements, { kind, stamp: 7, frame: 2 }, A4, A3P, { collars: [{ hole_id: "A", x: 0, y: 0 }, { hole_id: "B", x: 800, y: 500 }], presets: PRESETS });
    const { box } = sheetFrameRects(A3P);
    assert.ok(refitted > 3, `${kind}: ${refitted}`);
    for (const id of ["sheetbox_7", "title", "sheetname_7", "scale", "sheetlogo_7", "legend_7"]) { const e = elements.find((x) => x.id === id); assert.ok(inside({ ...e, w: e.w || 0, h: e.h || 0 }, box), `${kind}: ${id} moved into the new box ${JSON.stringify([e.x, e.y])}`); }
  }
  const old = sectionSheet({ format: A4, source, presets: PRESETS, stamp: 7 });
  assert.equal(old.elements.find((e) => e.id === "sheetbox_7"), undefined);
  assert.equal(old.elements.find((e) => e.id === "image_7").framed, undefined);
  assert.ok(sheetLayout({ kind: "section", stamp: 7 }, { format: A3P, elements: old.elements, presets: PRESETS }).every((e) => !String(e.id).startsWith("sheet")));
});

test("#5705 a long rock key takes two columns rather than leave rows out, and a section strip gives it the room", () => {
  const many = Array.from({ length: 15 }, (_, i) => [`RK${i}`, "#888888"]);
  for (const format of [{ size: "a4", orientation: "portrait" }, A4]) {
    const { elements } = sectionSheet({ format, source: { ...source, legendItems: many }, presets: PRESETS, stamp: 7, framed: 2 });
    const key = elements.find((e) => e.id === "legend_7"), layout = legendBoxFit(key.items, { boxW: key.w, boxH: key.h, cols: key.legendCols ?? null, rowH: legendRowH, labelW: legendLabelW });
    assert.equal(layout.left, 0, `${format.orientation}: ${layout.left} rows left out (${key.w} x ${key.h})`);
    assert.ok(inside(key, sheetFrameRects(format).box));
    assert.equal(key.snug, true); // drawn no wider than w: the app otherwise gives two columns 300 px
  }
  const few = sectionSheet({ format: A4, source, presets: PRESETS, stamp: 7, framed: 2 }).elements.find((e) => e.id === "legend_7");
  assert.equal(few.legendCols, undefined);
  assert.match(readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8"), /minWidth: el\.snug \? undefined : 150 \* legendCols/);
});

test("#5705 with no window to draw it wider the picture stands in the middle", () => {
  const tall = { ...source, sectionTabId: null, naturalW: 500, naturalH: 900, worldWidthAtCaptureM: 100 };
  const { elements, widen } = sectionSheet({ format: A4, source: tall, presets: PRESETS, stamp: 7, framed: 2 }), { drawing } = sheetFrameRects(A4);
  const pic = elements.find((e) => e.id === "image_7");
  assert.equal(widen, null);
  assert.ok(Math.abs(pic.x + pic.w / 2 - (drawing.x + drawing.w / 2)) <= 1, JSON.stringify([pic.x, pic.w]));
});

test("#5705 a paper change gives the key the new paper's columns, unless the user chose them", () => {
  const many = Array.from({ length: 15 }, (_, i) => [`RK${i}`, "#888888"]), P = { size: "a4", orientation: "portrait" };
  const { elements } = sectionSheet({ format: P, source: { ...source, legendItems: many }, presets: PRESETS, stamp: 7, framed: 2 });
  const key = (els) => els.find((e) => e.id === "legend_7");
  assert.equal(key(elements).legendCols, 2);
  const turned = refitSheet(elements, { kind: "section", stamp: 7, frame: 2 }, P, A4, { presets: PRESETS }).elements;
  assert.equal(key(turned).legendCols, undefined, "one column in the landscape box");
  assert.equal(key(refitSheet(turned, { kind: "section", stamp: 7, frame: 2 }, A4, P, { presets: PRESETS }).elements).legendCols, 2);
  const chosen = elements.map((e) => (e.id === "legend_7" ? { ...e, legendCols: 3 } : e));
  assert.equal(key(refitSheet(chosen, { kind: "section", stamp: 7, frame: 2 }, P, A4, { presets: PRESETS }).elements).legendCols, 3);
});
