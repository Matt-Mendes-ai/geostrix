// TASKS.csv #5705 — the Cross-section sheet draws its section in the Report look: direction, ends, round scale filling the frame, key, boxes.
// Made-up numbers.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { sectionSheetData, sheetFlip, gridAligned, flipSectionSheet, sheetSectionFit, sheetSectionKey, sheetColour, SHEET_PAD } from "../src/lib/sectionSheetData.js";
import { sectionSheet, sectionFactsText } from "../src/lib/layoutSheets.js";
import { M_PER_PAGE_PX } from "../src/lib/captureScale.js";

const PRESETS = [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 25000, 50000];
const RED = "#c0392b", BLUE = "#2e86c1";
const assay = (hole_id, from, to, value) => ({ hole_id, md: (from + to) / 2, color: value > 5 ? RED : BLUE, label: `Au: ${value}`, assay: { sym: "Au", from, to, value, u: "g/t" } });
const hole = (hole_id, x, depth = 200) => ({ hole_id, trace: [0, 1, 2, 3, 4].map((i) => ({ x: x + 10 * i, y: 5000, z: 500 - (depth / 4) * i, md: (depth / 4) * i })) });
const DATA = {
  section: { ax: 1000, ay: 5000, bx: 1400, by: 5000, azimuth: 90, lengthM: 400, corridor: 25 }, title: "Section through Z-1 (az 90°)",
  holes: [hole("Z-1", 1080), hole("Z-2", 1220)],
  points: [assay("Z-1", 40, 42, 9), assay("Z-1", 42, 44, 9.5), assay("Z-1", 44, 46, 1), assay("Z-2", 100, 103, 2)],
  intervals: [{ hole_id: "Z-1", from: 0, to: 60, color: "#999999", label: "Lithology: BSLT" }, { hole_id: "Z-2", from: 0, to: 80, color: "#aa8844", label: "Lithology: QTZ" }, { hole_id: "Z-2", from: 0, to: 80, color: "#112233", label: "Alteration: SIL" }],
  assayLegend: [{ key: "assay_Au", label: "Au (g/t)", grade: true, items: [["≤ 5 g/t", BLUE], ["> 5 g/t", RED], ["> 50 g/t", "#000000"]] }],
  bestRule: { sym: "Au", cutoff: 0.5, includeCutoff: "5", dilution: 2, minLength: 0 },
  project: { name: "Made up", epsg: 26909, logo: "data:image/png;base64,AAAA", dataCredit: "x" },
};
const line = (deg, len = 400) => ({ ax: 0, ay: 0, bx: len * Math.sin((deg * Math.PI) / 180), by: len * Math.cos((deg * Math.PI) / 180) });

test("the sheet looks north with west on the left, or west with south on the left, whichever way the line was drawn", () => {
  assert.deepEqual([90, 60, 270, 300].map((d) => sheetFlip(line(d))), [false, false, true, true]);
  assert.deepEqual([0, 30, 180, 150].map((d) => sheetFlip(line(d))), [false, false, true, true]);
});

test("eastings or northings only within about 10° of the grid", () => {
  assert.deepEqual([90, 82, 270, 0, 8].map((d) => gridAligned(line(d))), [true, true, true, true, true]);
  assert.deepEqual([70, 45, 20, 250].map((d) => gridAligned(line(d))), [false, false, false, false]);
});

test("looking the other way turns the line and what is measured along it", () => {
  const sd = sectionSheetData({ ...DATA, elevationProfile: [{ d: 0, z: 500 }, { d: 100, z: 510 }], surfaceTraces: [{ id: "s", name: "S", color: "#111", segs: [[10, 400, 30, 390]] }] });
  const back = flipSectionSheet(sd);
  assert.deepEqual([back.section.ax, back.section.bx, back.section.azimuth], [1400, 1000, 270]);
  assert.deepEqual(back.elevationProfile, [{ d: 300, z: 510 }, { d: 400, z: 500 }]);
  assert.deepEqual(back.surfaceTraces[0].segs, [[390, 400, 370, 390]]);
  assert.deepEqual(flipSectionSheet(back).elevationProfile, sd.elevationProfile);
});

test("what the window sends: the Best intercepts figures, class marks merged by colour, rock intervals, classes present only, no logo", () => {
  const sd = sectionSheetData(DATA);
  assert.deepEqual(sd.results.rows.map((r) => [r.hole_id, r.from, r.to]), [["Z-1", 40, 46], ["Z-2", 100, 103]]);
  assert.deepEqual(sd.marks.filter((m) => m.hole_id === "Z-1").map((m) => [m.from, m.to, m.color]), [[40, 44, RED], [44, 46, BLUE]]);
  assert.deepEqual(sd.classes.map((c) => c[0]), ["≤ 5 g/t Au", "> 5 g/t Au"]);
  assert.deepEqual(sd.rocks.map((r) => r.label), ["BSLT", "QTZ"]);
  assert.equal(sd.project.logo, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(sd)), JSON.parse(JSON.stringify(sd)));
});

test("colour: grade when there are assays, rock types one choice away, and the key lists only what is drawn", () => {
  const sd = sectionSheetData(DATA), bare = sectionSheetData({ ...DATA, points: [], assayLegend: [] });
  assert.deepEqual([sheetColour(sd, null), sheetColour(sd, "rocks"), sheetColour(sd, "grade"), sheetColour(bare, null), sheetColour({ classes: [], rocks: [] }, null)], ["grade", "rocks", "grade", "rocks", "none"]);
  assert.deepEqual(sheetSectionKey(sd, "grade").map((k) => k[0]), ["Drill hole", "≤ 5 g/t Au", "> 5 g/t Au"]);
  assert.deepEqual(sheetSectionKey(sd, "rocks").map((k) => k[0]), ["Drill hole", "BSLT", "QTZ"]);
});

test("the largest round scale fills the frame: the whole line across, the heights down it", () => {
  const sd = sectionSheetData(DATA), w = 800, h = 600, fit = sheetSectionFit(sd, w, h, PRESETS, 1);
  const pxPerM = 1 / (fit.n * M_PER_PAGE_PX), plotW = w - 2 * SHEET_PAD.x, plotH = h - SHEET_PAD.top - SHEET_PAD.bottom;
  assert.equal(fit.n, 2000);
  assert.ok(Math.abs((fit.hi - fit.lo) * pxPerM - plotW) < 1e-6 && Math.abs((fit.z1 - fit.z0) * pxPerM - plotH) < 1e-6);
  assert.ok(fit.lo <= 0 && fit.hi >= 400 && fit.z0 < 300 && fit.z1 > 500);
  assert.ok(400 / (1500 * M_PER_PAGE_PX) > plotW, "the next larger scale does not fit");
  const typed = sheetSectionFit({ ...sd, section: { ...sd.section, zTop: 520 } }, w, h, PRESETS, 1);
  assert.equal(typed.z1, 520);
});

async function load(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-ssf5705-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs");
  writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "SectionReport.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (sd, colour = "grade", w = 800, h = 600) => renderToStaticMarkup(React.createElement(SectionReport, {
    data: sd, svgRef: null, contacts: sd.contacts, textFont: sd.textFont, labels: { offsets: {} }, sheet: { w, h, fit: sheetSectionFit(sd, w, h, PRESETS, 1), colour, marks: sd.marks, rocks: sd.rocks, results: sd.results },
  }));
}

test("the drawing: the frame's size, no title block, holes coloured, boxes inside, eastings only on the grid", async (t) => {
  const draw = await load(t), sd = sectionSheetData(DATA), svg = draw(sd);
  assert.match(svg, /viewBox="0 0 800 600"/);
  assert.doesNotMatch(svg, /data-title-block/);
  assert.equal((svg.match(/data-mark="grade"/g) || []).length, 3);
  assert.equal((svg.match(/data-mark="rocks"/g) || []).length, 0);
  assert.equal((draw(sd, "rocks").match(/data-mark="rocks"/g) || []).length, 2);
  const boxes = [...svg.matchAll(/<g data-result-box=""[\s\S]*?<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
  assert.equal(boxes.length, 2);
  for (const [x, y, w, h] of boxes) assert.ok(x >= 0 && y >= 0 && x + w <= 800 && y + h <= 600);
  assert.match(svg, />1 100 mE<|>1 100 m E</);
  assert.match(svg, />W</); assert.match(svg, />E</);
  const oblique = draw(sectionSheetData({ ...DATA, section: { ax: 1000, ay: 4900, bx: 1346.41, by: 5100, lengthM: 400 } }));
  assert.doesNotMatch(oblique, / m ?[EN]</);
  assert.match(oblique, />A {1,2}WSW</); assert.match(oblique, />ENE {1,2}B</);
  assert.match(oblique, />100 m</);
});

test("intercepts with no room for a box are counted on the drawing", async (t) => {
  const draw = await load(t);
  const holes = [0, 1, 2, 3, 4, 5].map((i) => hole(`Z-${i}`, 1000 + 14 * i, 80));
  const sd = sectionSheetData({ ...DATA, holes, points: holes.map((h) => assay(h.hole_id, 20, 22, 9)), section: { ...DATA.section, bx: 1120, lengthM: 120 } });
  const svg = draw(sd, "grade", 260, 190);
  const shown = (svg.match(/data-result-box/g) || []).length;
  assert.ok(shown < 6);
  assert.match(svg, new RegExp(`${6 - shown} more intercepts? not boxed`));
});

const names = (svg) => [...svg.matchAll(/<text transform="rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)"[^>]*font-weight="700"[^>]*>([^<]+)<\/text>/g)].map((m) => ({ ang: +m[1], x: +m[2], y: +m[3], id: m[4] }));

test("a crowded section: names upright inside the frame and apart; where they do not all fit, the best holes keep theirs and the rest are counted", async (t) => {
  const draw = await load(t);
  const crowd = (n) => {
    const holes = Array.from({ length: n }, (_, i) => hole(`Z-${100 + i}`, 1150 + (80 / n) * i, 80));
    return sectionSheetData({ ...DATA, holes, points: holes.map((h, i) => assay(h.hole_id, 20, 22, i === n - 1 ? 90 : 9)) });
  };
  const few = names(draw(crowd(2)));
  assert.deepEqual(few.map((v) => v.ang), [0, 0], "two names lie flat");
  const many = names(draw(crowd(30)));
  assert.equal(many.length, 30);
  assert.ok(many.every((v) => v.ang === -90 && v.x > 30 && v.x < 800 - 30), "upright, clear of the elevations at the sides");
  const xs = many.map((v) => v.x).sort((a, b) => a - b);
  assert.ok(xs.slice(1).every((x, i) => x - xs[i] > 11), "none runs into the next");
  const svg = draw(crowd(70), "grade", 500, 600), written = names(svg);
  assert.ok(written.length < 70 && written.length > 20);
  assert.ok(written.some((v) => v.id === "Z-169"), "the best intercept's hole keeps its name");
  assert.ok(Number(svg.match(/(\d+) labels? not written/)[1]) >= 70 - written.length);
});

test("colouring by grade when the section shows no assays: the chosen element, its key in the units the boxes use", async () => {
  const { sheetAssayFor } = await import("../src/lib/sectionSheetAssay.js");
  const holes = [{ hole_id: "Z-1", runs: [[0, 50]] }];
  const assays = [1500, 2500, 4000].map((v, i) => ({ hole_id: "Z-1", from: 30 + 10 * i, to: 40 + 10 * i, values: { U: v } }));
  const out = sheetAssayFor({ assays, assayElements: [{ symbol: "Au", unit: "ppm" }, { symbol: "U", unit: "ppm" }], holes, rangeFor: () => ({ min: 0, max: 4000 }) });
  assert.deepEqual([...new Set(out.points.map((p) => p.assay.sym))], ["U"], "the first element with results here");
  assert.deepEqual(out.points.map((p) => [p.assay.from, p.assay.to]), [[30, 40], [40, 50]], "cut to the buffer");
  const labels = out.assayLegend[0].items.map((i) => i[0]);
  assert.ok(labels.length > 1 && labels.every((l) => / ppm( U)?$/.test(l)), labels.join(" / "));
  assert.equal(sheetAssayFor({ assays: [], assayElements: [{ symbol: "Au", unit: "ppm" }], holes }), null);
});

const SNAP = { id: "a", type: "image", label: "Section through Z-1 (az 270°) · Looking N", src: "data:image/svg+xml;base64,AA", naturalW: 900, naturalH: 500, worldWidthAtCaptureM: 500, sectionAzimuth: 270, verticalExaggeration: 1, legendItems: [] };

test("a new sheet draws the section itself: the frame's size, a round scale, turned to look north, its own key, facts and name", () => {
  const sd = sectionSheetData({ ...DATA, section: { ...DATA.section, ax: 1400, bx: 1000, azimuth: 270 }, holes: [DATA.holes[0], { ...DATA.holes[1], assumed: [{ from: 0, to: 10 }] }] });
  const { elements, widen } = sectionSheet({ format: { size: "A4", orientation: "landscape" }, source: { ...SNAP, sheetData: sd }, presets: PRESETS, stamp: 1, framed: 2 });
  const pic = elements.find((e) => e.type === "image"), key = elements.find((e) => e.type === "legend");
  assert.equal(widen, null, "no second picture is asked of the window");
  assert.deepEqual([pic.figure, pic.figureOpts.flip, pic.sectionAzimuth], [true, true, 90]);
  assert.ok(Math.abs(pic.w - pic.figW) < 1e-9 && Math.abs(pic.h - pic.figH) < 1e-9);
  const n = pic.worldWidthAtCaptureM / (pic.w * M_PER_PAGE_PX);
  assert.ok(Math.abs(n - Math.round(n)) < 1e-6 && PRESETS.includes(Math.round(n)));
  assert.deepEqual(key.items.map((k) => k[0]), pic.legendItems.map((k) => k[0]));
  assert.ok(!key.items.some((k) => k[0] === "Assumed path"), "said in words, below");
  assert.equal(sectionFactsText(elements), "Looking N (0°)\nno vertical exaggeration\nholes within ±25 m\n1 hole with an assumed path");
  const texts = elements.filter((e) => e.type === "text").map((e) => e.text).join("\n");
  assert.match(texts, /Cross-section at Z-1/); assert.doesNotMatch(texts, /Section through/);
});

test("the person's own section name is kept, and a picture sent without the data is laid out as before", () => {
  const texts = (source) => sectionSheet({ source, presets: PRESETS, stamp: 1, framed: 2 }).elements.filter((e) => e.type === "text").map((e) => e.text).join("\n");
  assert.match(texts({ ...SNAP, label: "North fence · Looking N" }), /North fence/);
  const old = sectionSheet({ source: SNAP, presets: PRESETS, stamp: 1, framed: 2 }).elements.find((e) => e.type === "image");
  assert.equal(old.figure, undefined);
});

test("both sheets date as 24 Dec 2026 and draw a four-part scale bar", async () => {
  const { sheetBoxElements } = await import("../src/lib/sheetFrame.js"), { sheetDate } = await import("../src/lib/sheetText.js");
  assert.equal(sheetDate(new Date(2026, 11, 24)), "24 Dec 2026");
  const els = sheetBoxElements({ format: null, stamp: 1, figure: "Plan map" });
  assert.equal(els.find((e) => e.type === "scale").parts, 4);
  assert.match(els.map((e) => e.text || "").join("\n"), /\{sheetdate\}/);
  assert.doesNotMatch(els.map((e) => e.text || "").join("\n"), /\{date\}/);
});
