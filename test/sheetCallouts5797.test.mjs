// TASKS.csv #5797 — the Cross-section sheet forgot the call-outs dragged on it when the paper size changed, also when going back. Places in page px do
// not fit another size, so each size keeps its own. Made-up numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";
import { sectionSheet, refitSheet, redrawnFigure } from "../src/lib/layoutSheets.js";

const PRESETS = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 25000, 50000];
const A4 = { size: "a4", orientation: "landscape" }, A3 = { size: "a3", orientation: "landscape" }, A3P = { size: "a3", orientation: "portrait" };
const hole = (hole_id, x) => ({ hole_id, trace: [0, 1, 2, 3, 4].map((i) => ({ x: x + 10 * i, y: 5000, z: 500 - 50 * i, md: 50 * i })) });
const sheetData = sectionSheetData({
  section: { ax: 1000, ay: 5000, bx: 1400, by: 5000, azimuth: 90, lengthM: 400, corridor: 25 }, title: "Section through Z-1 (az 90°)",
  holes: [hole("Z-1", 1080), hole("Z-2", 1220)], points: [], intervals: [], assayLegend: [], project: { name: "Made up" },
});
const source = { id: "s1", type: "image", label: "Section through Z-1", worldWidthAtCaptureM: 300, naturalW: 1600, naturalH: 800, sectionTabId: "tab1", src: "data:", sheetData };
const SHEET = { kind: "section", stamp: 7, frame: 2 };
const made = () => sectionSheet({ format: A4, source, presets: PRESETS, stamp: 7, framed: 2 }).elements;
const pic = (els) => els.find((e) => e.id === "image_7");
const drag = (els, offsets) => els.map((e) => (e.id === "image_7" ? { ...e, figureOpts: { ...e.figureOpts, offsets } } : e));
const to = (els, from, into) => refitSheet(els, SHEET, from, into, { presets: PRESETS }).elements;
const offsets = (els) => pic(els).figureOpts.offsets || {};

test("#5797 dragged call-outs come back with their paper size, and each size keeps its own", () => {
  const onA4 = { "box:Z-1|40": [12, -7] }, onA3 = { "box:Z-2|100": [-30, 4] };
  const a4 = drag(made(), onA4);
  const a3 = to(a4, A4, A3);
  assert.deepEqual(offsets(a3), {}); // another size: the boxes are placed again
  assert.deepEqual(offsets(to(a3, A3, A4)), onA4);
  const a3p = to(drag(a3, onA3), A3, A3P);
  assert.deepEqual(offsets(a3p), {});
  assert.deepEqual(offsets(to(a3p, A3P, A3)), onA3);
  assert.deepEqual(offsets(to(to(a3p, A3P, A3), A3, A4)), onA4);
});

test("#5797 a box dragged, then taken back to nothing, stays gone on that size", () => {
  const a3 = to(drag(made(), { "box:Z-1|40": [1, 2] }), A4, A3);
  const cleared = drag(to(a3, A3, A4), {});
  assert.deepEqual(offsets(to(to(cleared, A4, A3), A3, A4)), {});
});

test("#5797 looking the other way still sends the boxes back, on every size", () => {
  const a3 = to(drag(made(), { "box:Z-1|40": [12, -7] }), A4, A3);
  const a4 = to(a3, A3, A4);
  const turned = redrawnFigure(a4, "image_7", { flip: !pic(a4).figureOpts.flip }, PRESETS);
  assert.deepEqual(offsets(turned), {});
  assert.deepEqual(offsets(to(to(turned, A4, A3), A3, A4)), {}); // the mirrored drawing has no dragged box yet
});
