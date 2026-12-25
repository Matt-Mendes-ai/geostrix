// TASKS.csv #4612 — the one-click Cross-section sheet left the right half of the page empty: a tall section at the largest round scale its height
// allows (1 : 5,000 because 1 : 2,500 was too tall) is half the frame's width. sectionSheet now says how wide a strip of section fills the frame at
// that same round scale (widen), the section window draws that strip (the same depth and VE, more of the line), and Layout keeps the scale.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sectionSheet, SHEET_WIDEN_MIN } from "../src/lib/layoutSheets.js";
import { sectionWidthForScale, sectionScaleDenom } from "../src/lib/layoutGeometry.js";
import { M_PER_PAGE_PX } from "../src/lib/captureScale.js";
import { groundPastEnds } from "../src/lib/viewer/geomath.js";

const PRESETS = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000];
const KEY = [["Basalt", "#4a6"], ["Shale", "#999"], ["Vein", "#c33"]];
// a made-up section through one deep hole: 1100 x 1427 px spanning 260 m (portrait), and a long flat one: 1100 x 420 px over 2,400 m
const tall = { id: "t", type: "image", label: "Section through DH-23-001", worldWidthAtCaptureM: 260, naturalW: 1100, naturalH: 1427, legendItems: KEY, sectionTabId: "tab1", src: "data:" };
const flat = { id: "f", type: "image", label: "Section A", worldWidthAtCaptureM: 2400, naturalW: 1100, naturalH: 420, legendItems: KEY, sectionTabId: "tab2", src: "data:" };

// the picture the section window sends back for the wider strip: the same depth drawn at the same metres per px vertically, so at the same plot scale its
// height on the page is unchanged and its width is the strip's (the title band and margins grow a little with it; Layout's retake loop resizes the text)
const redrawn = (pic, worldWidthM) => { const k = worldWidthM / pic.worldWidthAtCaptureM; return { ...pic, worldWidthAtCaptureM: worldWidthM, naturalW: pic.naturalW, naturalH: pic.naturalH / k, aspect: (pic.naturalW / pic.naturalH) * k }; };

test("#4612 a tall section: the strip that fills the frame at the same round scale; the picture then spans the frame and keeps its height", () => {
  for (const format of [null, { size: "A3", orientation: "landscape" }, { size: "A1", orientation: "landscape" }, { size: "Letter", orientation: "landscape" }]) {
    const res = sectionSheet({ format, source: tall, presets: PRESETS, stamp: 1 });
    const pic = res.elements.find((e) => e.type === "image"), n = Math.round(sectionScaleDenom(pic));
    assert.ok(PRESETS.includes(n), `${JSON.stringify(format)}: laid out at a round scale (1 : ${n})`);
    assert.ok(res.widen, `${JSON.stringify(format)}: ${Math.round(pic.w)} px of the frame's width is used: asks for a wider strip`);
    assert.equal(res.widen.n, n, "the same round scale");
    assert.ok(res.widen.worldWidthM > tall.worldWidthAtCaptureM, "a wider strip, never a narrower one");
    // the wider picture at that scale: the frame's width within 1 %, its height as before (so it still fits under the title, over the scale bar)
    const back = redrawn(pic, res.widen.worldWidthM);
    const w = sectionWidthForScale(back, n), h = w / back.aspect;
    assert.ok(Math.abs(w - res.widen.w) / res.widen.w < 0.01, `${JSON.stringify(format)}: ${w.toFixed(1)} px for a ${res.widen.w.toFixed(1)} px frame`);
    assert.ok(Math.abs(h - pic.h) / pic.h < 0.01, `${JSON.stringify(format)}: height ${h.toFixed(1)} against ${pic.h.toFixed(1)}`);
    assert.ok(w / pic.w > 1.3, "the empty part was large");
  }
});

test("#4612 a section that already fills the frame's width at a round scale asks for nothing; one a round scale leaves short is widened too", () => {
  const first = sectionSheet({ source: flat, presets: PRESETS, stamp: 2 });
  assert.ok(first.widen, "1 : n rounded up leaves the frame's width short: the ends are drawn as section too");
  // the same frame, with a section that spans 98 % of it at that round scale
  const fits = { ...flat, worldWidthAtCaptureM: first.widen.w * 0.98 * first.widen.n * M_PER_PAGE_PX };
  const res = sectionSheet({ source: fits, presets: PRESETS, stamp: 3 });
  const pic = res.elements.find((e) => e.type === "image");
  assert.equal(Math.round(sectionScaleDenom(pic)), first.widen.n);
  assert.ok(res.widen == null, `fit ${Math.round(pic.w)} of ${Math.round(first.widen.w)} px: no wider strip`);
  assert.ok(SHEET_WIDEN_MIN > 0 && SHEET_WIDEN_MIN <= 0.1);
});

test("#4612 the page module asks the section window for the strip, and a retake keeps it", () => {
  const m = readFileSync(new URL("../src/modules/LayoutModule.jsx", import.meta.url), "utf8");
  assert.match(m, /if \(pic\?\.sectionTabId && res\.widen\) sendSectionResnap\(\{ tabId: pic\.sectionTabId, elementId: pic\.id, textFactor: sectionTextFactor\(\{ w: res\.widen\.w \}\), stripWorldWidthM: res\.widen\.worldWidthM \}\);/);
  assert.match(m, /textFactor: sectionTextRequest\(sel\), stripWorldWidthM: sel\.stripWorldWidthM/); // #5710: asked once; the pane's button keeps the strip
  assert.match(m, /stripWorldWidthM: img\.stripWorldWidthM \?\? el\.stripWorldWidthM/);
  const s = readFileSync(new URL("../src/components/SectionWindow.jsx", import.meta.url), "utf8");
  assert.match(s, /worldWidthM: m\.stripWorldWidthM \|\| null/);
  assert.match(s, /stripWorldWidthM: wantW,/);
  assert.match(s, /const spanWide = printing && Number\(printSpanM\) > maxL - minL;/, "only the print render is widened; the window's own drawing stays");
  const p = readFileSync(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url), "utf8");
  assert.match(p, /elevationProfileWide = groundPastEnds\(terrain, a, b\);/, "the payload sends the ground past the ends");
});

test("#4612 the ground past the ends: a synthetic grid sloping east, a 200 m line across its middle", () => {
  // 2 km x 2 km, 10 m cells, z = 500 + 0.1 * (x - 0): a 10 % slope up to the east
  const gridW = 201, gridH = 201, elevations = new Float32Array(gridW * gridH);
  for (let r = 0; r < gridH; r++) for (let c = 0; c < gridW; c++) elevations[r * gridW + c] = 500 + 0.1 * c * 10;
  const terrain = { bbox: [0, 0, 2000, 2000], gridW, gridH, elevations };
  const a = { x: 900, y: 1000 }, b = { x: 1100, y: 1000 };
  const g = groundPastEnds(terrain, a, b);
  assert.ok(g.length > 50 && g.length <= 800, `${g.length} points, bounded`);
  assert.ok(g[0].d < -390 && g[g.length - 1].d > 590, "twice the line past each end");
  for (const p of g) assert.ok(Math.abs(p.z - (500 + 0.1 * (900 + p.d))) < 1e-3, `z at d ${p.d}`);
  // a line near the grid's west edge: the part off the grid is a gap, never the edge value
  const edge = groundPastEnds(terrain, { x: 100, y: 1000 }, { x: 300, y: 1000 });
  assert.ok(edge.every((p) => 100 + p.d >= 0) && edge[0].d > -101, "nothing west of the grid");
  // a 1 m grid on a 3 km line: never more than 800 points
  const fine = { bbox: [0, 0, 20000, 20000], gridW: 2001, gridH: 2001, elevations: new Float32Array(2001 * 2001) };
  assert.ok(groundPastEnds(fine, { x: 8000, y: 10000 }, { x: 11000, y: 10000 }).length <= 800);
  assert.deepEqual(groundPastEnds(terrain, a, a), [], "a zero-length line has no direction");
});
