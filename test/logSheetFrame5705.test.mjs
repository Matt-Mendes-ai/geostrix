// TASKS.csv #5705 — the Hole log sheet in the sheets' shared frame: the strip log window's picture without its heading and keys, which stand in the box, all of
// them; a deep hole goes on over more pages with its track headings again; an older picture keeps its heading. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { logSheet, refitSheet, sheetSources } from "../src/lib/layoutSheets.js";
import { flowFit, flowLines } from "../src/lib/layoutFramedSheets.js";
import { stripLogFacts } from "../src/lib/figureFurniture.js";
import { sheetFrameRects } from "../src/lib/sheetFrame.js";
import { sliceLabelPt, PAD_TOP, PAD_BOTTOM } from "../src/lib/stripLogPages.js";

const A4 = { size: "A4", orientation: "portrait" }, A4L = { size: "A4", orientation: "landscape" }, A3 = { size: "A3", orientation: "portrait" }, A3L = { size: "A3", orientation: "landscape" };
const PAGE = { "A4 landscape": [1123, 794], "A4 portrait": [794, 1123], "A3 landscape": [1587, 1123], "A3 portrait": [1123, 1587] }, pageOf = (f) => PAGE[`${f.size} ${f.orientation}`];
const measure = (s, px, bold) => String(s).length * px * (bold ? 0.56 : 0.52);
const H = (t) => [t, null, { heading: true }], TICKS = "Each a tick at its alpha to the core axis (horizontal = 90°), a short mark at the edge without one";
const codes = (n, tag) => Array.from({ length: n }, (_, i) => [`${tag}${i} — made-up rock ${i}`, "#8899aa", ...(i % 3 ? [] : [{ pattern: `p${i}` }])]);
const KEY = [H("Litho"), ...codes(8, "L"), H("Structure picks"), [TICKS, null, { note: true }], ["VN", "#336699"]];
function logEl({ depth = 240, ppm = 3, band = 120, width = 620, from = 0, key = KEY, sheet = true } = {}) {
  const h = band + PAD_TOP + depth * ppm + PAD_BOTTOM, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-band} ${width} ${h}" width="${width}" height="${h}"><rect width="10" height="10"/></svg>`;
  return { id: "log1", type: "image", label: `Strip log — SYN-1${from ? `, ${from}-${from + depth} m` : ""}`, src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, naturalW: width, naturalH: h, depthHeightAtCaptureM: h / ppm, x: 60, y: 60, w: 300, h: (300 * h) / width, aspect: width / h, keyDrawn: true,
    ...(sheet ? { logSheet: { holeId: "SYN-1", facts: { at: "E 1000.0, N 5000.0, RL 310.0", eoh: 240 }, key } } : {}) };
}
const holes = [{ hole_id: "SYN-1", x: 1000, y: 5000, azimuth: 270.26, dip: 60.3 }];
const make = (source, o = {}) => logSheet({ framed: 2, format: A4, credit: "© Made up", source, stamp: 5, projectName: "Made up", holes, measure, ...o }).pages;
const of = (p, id) => p.elements.find((e) => e.id.startsWith(id));

test("one page: the picture without its band as large as the frame, the facts and every key in the box", () => {
  for (const f of [A4, A4L, A3, A3L]) {
    const pages = make(logEl(), { format: f }), [p] = pages, pic = of(p, "image_"), { drawing: d } = sheetFrameRects(f, { credit: "© Made up", project: "Made up", minStrip: 260 }), [w, h] = pageOf(f);
    assert.equal(pages.length, 1);
    assert.deepEqual(pic.slice.parts, [[120, logEl().naturalH]], "the heading band is not drawn"); assert.equal([pic.slice.from, pic.slice.to].join(), "0,240");
    assert.ok(Math.abs(pic.w - (d.w - 12)) < 1.5 || Math.abs(pic.h - (d.h - 12)) < 1.5, "as large as it can be"); assert.ok(pic.x >= d.x && pic.x + pic.w <= d.x + d.w + 1 && pic.y + pic.h <= d.y + d.h + 1);
    assert.ok(Math.abs(pic.w / pic.h - 620 / (logEl().naturalH - 120)) < 1e-6, "not stretched");
    assert.equal(of(p, "sheetlog_").text, "Collar E 1000.0, N 5000.0, RL 310.0\nAzimuth 270.3°, dip -60.3°, EOH 240.0 m\nDepth 0–240.0 m along the hole\nPage 1 of 1 · GeoStrix");
    assert.deepEqual(of(p, "legend_").items, KEY, "colours, patterns, meanings and the line on the ticks");
    assert.equal(of(p, "sheetname_").text, "Hole log SYN-1");
    const k = of(p, "legend_"), fit = flowFit(k.items, { w: k.w, h: k.h, measure }); assert.equal(fit.left, 0); assert.ok(fit.px >= 8);
    for (const e of p.elements) assert.ok(e.x >= 0 && e.y >= 0 && (!(e.w > 0) || e.x + e.w <= w) && (!(e.h > 0) || e.y + e.h <= h), e.id);
  }
});

test("a deep hole goes on over more pages: no depth twice, none missed, readable, the track headings on each", () => {
  const el = logEl({ depth: 1400 }), cuts = [], pages = make(el, { crop: (src, parts) => { cuts.push(parts); return parts.map((_, i) => `data:cut${i}`); } });
  assert.ok(pages.length > 2);
  let at = 0;
  pages.forEach((p, i) => {
    const pic = of(p, "image_"), g = pic.slice;
    assert.ok(Math.abs(g.from - at) < 1e-6); at = g.to;
    assert.ok(sliceLabelPt(pic.w / pic.naturalW) >= 6); assert.ok(g.parts[0][0] >= 120, "the band stays off"); if (i) assert.ok(g.parts.length > 1, "the headings again");
    if (i < pages.length - 1) assert.deepEqual(g.parts.at(-1), [el.naturalH - PAD_BOTTOM + 4, el.naturalH], "the captions under the log, without the hole's last depth");
    assert.ok(of(p, "sheetlog_").text.includes(`Page ${i + 1} of ${pages.length}`)); assert.equal(pic.src, `data:cut${i}`); assert.equal(p.stamp, `5_${i + 1}`);
    assert.deepEqual(of(p, "legend_").items, KEY);
  });
  assert.ok(Math.abs(at - 1400) < 1e-6); assert.equal(cuts.length, 1);
  const src = sheetSources(pages.map((p) => ({ elements: p.elements }))).log;
  assert.equal(src.slice.page, 1, "the sheet's first page is the source when the log itself is gone");
  assert.equal(make(src, { crop: (s, parts) => parts.map((_, i) => `data:cut${i}`) }).length, pages.length);
});

test("many codes: smaller, then over the pages' boxes or a page of their own; none is lost", () => {
  const key = [H("Litho"), ...codes(150, "L"), H("Alt."), ...codes(30, "A")];
  for (const o of [{}, { format: A4L }, { depth: 1400 }]) {
    const pages = make(logEl({ key, depth: o.depth || 240 }), o.format ? { format: o.format } : {}), seen = new Set();
    for (const p of pages) { const k = of(p, "legend_"); const fit = flowFit(k.items, { w: k.w, h: k.h, measure }); assert.equal(fit.left, 0, p.stamp); assert.ok(fit.px >= 8, `${fit.px}`); k.items.forEach((it) => seen.add(it[0])); }
    for (const [name] of key) assert.ok(seen.has(name), name);
  }
});

test("the key's rows: nothing wider than the box, a long meaning wraps, a box too small says how many it leaves out", () => {
  const items = [H("Litho"), ["QZ — a very long meaning that a geologist wrote out in full for the last person who will ever read it", "#111111"], ...codes(12, "L")];
  for (const l of flowLines(items, 200, 11, measure)) { if (l.cells) assert.ok(l.cells.reduce((n, c) => n + 14 + measure(c.text, 11) + 10, -10) <= 201); else assert.ok(measure(l.head ?? l.note, 11, true) <= 200); }
  const all = flowLines(items, 200, 11, measure).flatMap((l) => l.cells?.map((c) => c.text) ?? [l.head ?? l.note]).join(" ");
  for (const [n] of items) assert.ok(all.includes(n), n);
  const small = flowFit(items, { w: 120, h: 40, measure }), shown = new Set(small.lines.flatMap((l) => (l.cells || []).map((c) => c.item)));
  assert.ok(small.left > 0 && small.left + shown.size >= 13);
});

test("no structures, no assays, no direction, no collar: the sheet says what is there", () => {
  const el = logEl({ key: [] }); el.logSheet.facts = { at: null, eoh: null };
  const [p] = make(el, { holes: [] });
  assert.equal(of(p, "legend_"), undefined); assert.equal(of(p, "sheetlog_").text, "Collar position not loaded\nDepth 0–240.0 m along the hole\nPage 1 of 1 · GeoStrix");
  assert.ok(of(make(logEl(), { holes: [{ hole_id: "SYN-1", dip: 90, azimuth: 0 }] })[0], "sheetlog_").text.includes("Azimuth —, dip -90.0°"));
  assert.ok(of(make(logEl({ from: 100, depth: 80 }))[0], "sheetlog_").text.includes("Depth 100.0–180.0 m"));
  assert.deepEqual(stripLogFacts({ collar: null }), { at: "", eoh: null });
});

test("a log sent by an older version keeps its own heading and keys in the picture", () => {
  const [p] = make(logEl({ sheet: false })), pic = of(p, "image_");
  assert.equal(pic.slice, undefined); assert.equal(of(p, "sheetlog_"), undefined); assert.equal(of(p, "legend_"), undefined); assert.equal(of(p, "sheetname_").text, "Hole log SYN-1");
});

test("other paper, both ways: the picture, the box and the key move, and come back", () => {
  const [p] = make(logEl()), sheet = { kind: "log", stamp: p.stamp, frame: 2 }, ctx = { credit: "© Made up", projectName: "Made up" };
  for (const f of [A4L, A3, A3L]) {
    const r = refitSheet(p.elements, sheet, A4, f, ctx), want = make(logEl(), { format: f })[0];
    for (const id of ["image_", "sheetlog_", "legend_", "sheetbox_", "sheetframe_"]) { const a = r.elements.find((e) => e.id.startsWith(id)), b = of(want, id); for (const k of ["x", "y", "w", "h"]) assert.ok(Math.abs((a[k] || 0) - (b[k] || 0)) < 1, `${id} ${k}`); }
    const back = refitSheet(r.elements, sheet, f, A4, ctx).elements; assert.ok(Math.abs(back.find((e) => e.id.startsWith("image_")).w - of(p, "image_").w) < 0.01);
  }
  const plain = logSheet({ format: A4, source: logEl({ sheet: false }), stamp: 3 }), old = { kind: "log", stamp: 3 };
  assert.ok(!plain.pages && plain.elements.length && !plain.elements.some((e) => /^sheetbox_/.test(e.id)), "a sheet saved before keeps its own layout");
  assert.ok(refitSheet(plain.elements, old, A4, A4L, ctx).refitted > 0);
});

test("the strip log window hands over its heading and every key, the ticks' line with them", () => {
  const s = readFileSync(new URL("../src/components/StripLog.jsx", import.meta.url), "utf8"), l = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(s, /logSheet: forSheet\(\)/); assert.match(s, /stripLogFurniture\(\{[^\n]*tracks: keyTracks\(\) \}\)/, "the same codes, colours and patterns as the picture's own key");
  assert.match(l, /if \(el\.flow && !el\.legendCols\) return \{ cols: 1, shown: [^\n]*left: flowFit\(/, "the export warns of the rows this key leaves out, not of those a plain legend would");
  assert.equal(l.match(/\.\.\.\(img\.logSheet \? \{ logSheet: img\.logSheet \} : \{\}\)/g).length, 2);
});
