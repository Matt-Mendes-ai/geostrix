// TASKS.csv #5808 / #5809 / #5810 (review of the changes since v0.2.44) — the section Report on a map in feet, a sheet's result boxes placed by hand in
// v0.2.44, boxes on a small sheet, and boxes placed by hand on a section with more than eight holes. Made-up data; `was` holds v0.2.44's own figures.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { FIGURES } from "./helpers/figures5714.mjs";
import { fourHoles } from "./helpers/porphyry5701.mjs";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";
import { sectionFigure } from "../src/lib/layoutSheets.js";

let dir, draw, fig;
before(async () => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  dir = mkTemp(path.join(cache, "gs-review5808-"));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx"; export { default as Figure } from "./SectionFigure.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport, Figure } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  draw = (data, more) => renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, contacts: [], labels: {}, ...more }));
  fig = (el) => renderToStaticMarkup(React.createElement(Figure, { el }));
});
after(() => rmSync(dir, { recursive: true, force: true }));

const texts = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]);
// "hole|from" -> the box's corner and its result's point on the hole
const boxes = (svg) => new Map(svg.split('data-result-box=""').slice(1).map((g) => {
  const own = g.split("</g>")[0], t = texts(own), num = (re) => own.match(re).slice(1).map(Number);
  return [`${t[0]}|${+t.slice(1).join(" / ").match(/from ([\d.]+)/)[1]}`, { box: num(/<rect x="([-\d.]+)" y="([-\d.]+)"/), at: num(/<circle cx="([-\d.]+)" cy="([-\d.]+)"/) }];
}));
const figure = (name) => { const f = name === "four" ? fourHoles() : FIGURES[name](); f.data.section.corridor ??= 25; return f; };
const sheet = ({ data, contacts }, w, h) => sectionFigure({ id: "s", type: "image", label: "S", sheetData: sectionSheetData(data, { contacts }), naturalW: 1600, naturalH: 800, worldWidthAtCaptureM: 300, src: "" }, w, h, [500, 1000, 1500, 2000, 2500, 5000, 7500, 10000]);
const moved = (keys) => Object.fromEntries(keys.map((k) => [`box:${k}`, [20, 10]]));
const round = (p) => p.map(Math.round);

test("#5808 on a map in feet, depths, elevations and distances stay in metres; only the coordinates are in feet", () => {
  const trace = Array.from({ length: 21 }, (_, i) => ({ md: i * 10, x: 1000 + i * 5, y: 0, z: 500 - i * 8.66 }));
  const data = (unitM) => ({ holes: [{ hole_id: "F-1", trace }], points: Array.from({ length: 100 }, (_, i) => ({ hole_id: "F-1", md: 2 * i + 1, assay: { sym: "Au", from: 2 * i, to: 2 * i + 2, value: i > 40 && i < 50 ? 3 : 0.01, u: "ppm" } })),
    section: { ax: 1000, ay: -40, bx: 1400, by: -40, azimuth: 90, lengthM: 400, corridor: 80, unitM }, bestRule: { sym: "Au", cutoff: 1 }, project: { epsg: 2225, name: "F" } });
  const m = texts(draw(data(1))), ft = texts(draw(data(0.3048)));
  const depths = (t) => t.filter((s) => /^\d+ m$/.test(s));
  assert.ok(m.includes("200 m") && m.includes("500 m") && ft.includes("200 m") && ft.includes("500 m"), ft.join(" | "));
  assert.deepEqual(depths(ft).filter((s) => Number.parseInt(s, 10) >= 200), depths(m).filter((s) => Number.parseInt(s, 10) >= 200)); // the end of the hole and the elevations
  assert.ok(m.some((s) => /^1 \d00 mE$/.test(s)), m.join(" | "));
  assert.deepEqual(ft.filter((s) => /ft/.test(s)), m.filter((s) => /mE$/.test(s)).map((s) => s.replace("mE", "ftE")));
  assert.ok(ft.some((s) => s.startsWith("≤ 2 m dilution")), ft.join(" | "));
});

test("#5809 a sheet's boxes placed by hand in v0.2.44 are drawn where they were", () => {
  const was = { five: { "PX-103|64": [452, 144], "PX-102|78": [146, 438], "PX-104|88": [524, 438], "PX-101|96": [62, 300], "PX-103|262": [224, 492] }, twelve: { "MU-103|102": [236, 162], "MU-109|108": [404, 456] } };
  for (const [name, at] of Object.entries(was)) {
    const el = sheet(figure(name), 800, 620);
    el.figureOpts = { ...el.figureOpts, offsets: moved(Object.keys(at)) };
    const now = boxes(fig(el));
    for (const [k, p] of Object.entries(at)) assert.deepEqual(now.has(k) && round(now.get(k).box), p, `${name} ${k}`);
  }
});

test("#5809 a small sheet boxes as many results as v0.2.44 did", () => {
  const was = [["four", 800, 620, 8], ["four", 640, 480, 7], ["four", 560, 800, 6], ["twelve", 700, 1000, 7], ["five", 640, 480, 3]];
  for (const trueWidth of [null, { dipDir: 270, dip: 60 }]) for (const [name, w, h, n] of was) {
    const f = figure(name);
    f.data.bestRule = { ...f.data.bestRule, trueWidth };
    const svg = fig(sheet(f, w, h));
    assert.ok(boxes(svg).size >= n, `${name} ${w} x ${h}: ${boxes(svg).size} of ${n}`);
    assert.match(svg, /(behind|in front of|on) the section</); // the best of them still say how far they are
  }
});

test("#5810 more than eight holes: a box placed by hand stays where it was beside its hole", () => {
  const was = { "MU-103|102": [-10, -293], "MU-110|49": [-148, -147], "MU-105|74": [-146, -170], "MU-112|111": [-109, -204], "MU-107|46": [-113, -144], "MU-109|108": [-76, -299] }; // from the result to the corner of its box
  for (const trueWidth of [null, { dipDir: 270, dip: 60 }]) {
    const { data, contacts } = figure("twelve");
    data.bestRule = { ...data.bestRule, trueWidth };
    const now = boxes(draw(data, { contacts, labels: { offsets: moved(Object.keys(was)) } }));
    // #5848: with a plane the block has one line more, so the drawing under it may be a hair smaller: 1 px
    const slack = trueWidth ? 1 : 0;
    for (const [k, [dx, dy]] of Object.entries(was)) { const b = now.get(k), got = round([b.box[0] - b.at[0], b.box[1] - b.at[1]]); assert.ok(Math.abs(got[0] - dx) <= slack && Math.abs(got[1] - dy) <= slack, `${k}: ${got}`); }
  }
});
