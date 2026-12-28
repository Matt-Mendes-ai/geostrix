// TASKS.csv #5790 — the Report section's results as a table in place of the call-outs, in the section window and on a Layout sheet. Made-up numbers only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { resultLines, tableHalves, tableForm, sheetTable } from "../src/lib/sectionResultTable.js";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";
import { sectionFigure } from "../src/lib/layoutSheets.js";

async function bundle(t, file) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-table5790-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "b.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: `export { default } from "./${file}";`, resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: Part } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (props) => renderToStaticMarkup(React.createElement(Part, props));
}

// a fan of holes from one pad at x 40, each with a low interval and a rich part in it
function fan(n) {
  const holes = [], points = [];
  for (let i = 0; i < n; i++) {
    const a = ((30 + (i * 45) / n) * Math.PI) / 180, id = `MU-${i + 1}`;
    holes.push({ hole_id: id, trace: Array.from({ length: 31 }, (_, k) => ({ x: 40 + k * 10 * Math.cos(a), y: 0, z: 400 - k * 10 * Math.sin(a), md: k * 10 })) });
    for (let m = 0; m < 300; m += 5) points.push({ hole_id: id, md: m + 2.5, assay: { sym: "Au", from: m, to: m + 5, value: m === 205 ? 9 + i : m === 200 || m === 210 ? 1.5 : 0.01, u: "g/t" } });
  }
  return { holes, points, section: { ax: 0, ay: 0, bx: 400, by: 0, azimuth: 90, lengthM: 400, corridor: 25 }, bestRule: { sym: "Au", cutoff: 0.5, includeCutoff: "5", dilution: 2, minLength: 0 }, project: { name: "Made up", epsg: 32719 } };
}
const count = (svg, mark) => svg.split(mark).length - 1;
const row = (hole_id, from, more = {}) => ({ hole_id, from, to: from + 10, length: 10, sampledM: 10, grade: 2, text: "10.00 m @ 2.0 g/t Au", including: [], ...more });

test("#5790 the lines: hole by hole and down each, richer parts under theirs, qualifiers and sampled metres kept", () => {
  const { lines, left, outside } = resultLines([row("H-10", 5), row("H-2", 90, { including: [row("H-2", 92, { text: "2.00 m @ ≥9.0 g/t Au" })] }), row("H-2", 20, { sampledM: 7, outside: true })]);
  assert.deepEqual(lines.map((l) => [l.hole, l.cells[0], l.incl]), [["H-2 *", "20.00", false], ["H-2", "90.00", false], ["incl.", "92.00", true], ["H-10", "5.00", false]]);
  assert.equal(lines[2].cells[3], "≥9.0");
  assert.equal(lines[0].cells[2], "10.00 (7.00 sampled)");
  assert.deepEqual([left, outside], [0, true]);
});

test("#5790 too many results: the best are written and the rest counted; a result stays with its richer parts across the halves", () => {
  const many = resultLines(Array.from({ length: 60 }, (_, i) => row(`H-${i}`, i)));
  assert.deepEqual([many.lines.length, many.left], [48, 12]);
  assert.ok(!many.lines.some((l) => l.hole === "H-48"));
  const { lines } = resultLines(Array.from({ length: 7 }, (_, i) => row(`H-${i}`, i, { including: [row(`H-${i}`, i + 1)] })));
  const halves = tableHalves(lines, true);
  assert.equal(halves.length, 2);
  assert.ok(!halves[1][0].incl);
  assert.equal(tableHalves(lines, false).length, 1);
});

test("#5790 the section: every result of a fan of ten in the table, no call-out, none listed twice; call-outs stay the default", async (t) => {
  const draw = await bundle(t, "SectionReport.jsx"), data = fan(10);
  const table = draw({ data, labels: { results: "table" } }), boxes = draw({ data, labels: {} });
  assert.deepEqual([count(table, "data-result-box"), count(table, "data-result-table"), count(table, "data-result-line")], [0, 1, 20]);
  for (const h of data.holes) assert.match(table, new RegExp(`>${h.hole_id}</text>`));
  assert.doesNotMatch(table, />MU-\d+: [^<]*<\/text>/); // the list in the title block; the holes keep their tooltips
  assert.equal(count(boxes, "data-result-table"), 0);
  assert.ok(count(boxes, "data-result-box") > 0);
  // the table is inside the figure, under the frame, wherever the title block is
  for (const block of ["section", "below", "above", "left", "right"]) {
    const svg = draw({ data, labels: { results: "table", block } }), H = Number(svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)[1]), y = Number(svg.match(/data-result-table="" transform="translate\([\d.-]+ ([\d.]+)\)/)[1]);
    const h = tableForm(Array.from({ length: 10 }, (_, i) => row(`H-${i}`, i, { including: [row(`H-${i}`, i + 1)] })), { width: 852, fs: (n) => n * 1.12 }).h;
    assert.ok(y + h <= H, `${block}: ${y} + ${h} in ${H}`);
  }
});

test("#5790 no result: no table, and the figure is as it was", async (t) => {
  const draw = await bundle(t, "SectionReport.jsx"), data = { ...fan(3), points: [] };
  assert.equal(count(draw({ data, labels: { results: "table" } }), "data-result-table"), 0);
});

test("#5790 a Layout sheet: the table takes the foot of it, the section keeps a round scale over it, and the window's choice comes along", async (t) => {
  const draw = await bundle(t, "SectionFigure.jsx"), presets = [500, 1000, 1500, 2000, 2500, 5000, 10000];
  const sd = sectionSheetData(fan(6), { asTable: true }), source = { type: "image", sheetData: sd, verticalExaggeration: 1 };
  const on = sectionFigure(source, 700, 560, presets), off = sectionFigure(source, 700, 560, presets, { results: "boxes" });
  assert.equal(on.figureOpts.results, "table");
  assert.ok(on.figTable.h > 0 && on.figTable.h <= 560 * 0.4);
  assert.ok(presets.includes(on.figFit.n));
  assert.equal(off.figTable, undefined);
  const svg = draw({ el: on });
  assert.deepEqual([count(svg, "data-result-table"), count(svg, "data-result-box")], [1, 0]);
  assert.doesNotMatch(svg, /not boxed/);
  // every line stands inside the drawing, under the section's frame (it was cut off at the foot: room was left for a title block)
  for (const [w, h, n] of [[700, 560, 6], [700, 560, 14], [480, 700, 10], [1000, 700, 14]]) {
    const el = sectionFigure({ ...source, sheetData: sectionSheetData(fan(n), { asTable: true }) }, w, h, presets), drawn = draw({ el }), y = Number(drawn.match(/data-result-table="" transform="translate\([\d.-]+ ([\d.]+)\)/)[1]);
    const foot = Math.max(...[...drawn.slice(drawn.indexOf("data-result-table")).matchAll(/ (?:y|y1|y2)="([\d.]+)"/g)].map((m) => Number(m[1])));
    assert.ok(y + foot <= h, `${w} x ${h}, ${n} holes: ${y} + ${foot}`);
    assert.ok(y > h - el.figTable.h - 20, "right under the section");
  }
  assert.equal(count(draw({ el: off }), "data-result-table"), 0);
  assert.equal(sectionFigure({ ...source, sheetData: sectionSheetData(fan(6)) }, 700, 560, presets).figureOpts.results, "boxes");
  assert.equal(sheetTable([], { width: 600, height: 500, fs: (n) => n }), null);
});

test("#5790 on a sheet the names of the holes of one pad stand clear of its marker", async (t) => {
  const draw = await bundle(t, "SectionFigure.jsx"), el = sectionFigure({ type: "image", sheetData: sectionSheetData(fan(3)), verticalExaggeration: 1 }, 800, 740, [500, 1000, 2000, 2500, 5000]), svg = draw({ el });
  const [, y, k] = svg.match(/data-collar="" d="M[\d.]+ ([\d.]+)l-(\d+)/).map(Number), names = [...svg.matchAll(/<text transform="[^"]*" x="[\d.]+" y="([\d.]+)"[^>]*data-hole-name/g)].map((m) => Number(m[1]));
  assert.equal(names.length, 3);
  assert.ok(Math.max(...names) <= y - k * 1.5, `lowest name at ${Math.max(...names)}, marker from ${y - k * 1.5}`);
});

test("#5790 both places offer the choice", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  assert.match((read("components/SectionWindow.jsx") + read("components/SectionControls.jsx")), /\[\["boxes", tr\("Call-outs"\)\], \["table", tr\("Table"\)\]\]/);
  assert.match(read("modules/LayoutModule.jsx"), /\[\["boxes", tr\("Call-outs"\)\], \["table", tr\("Table"\)\]\]/); // #5779 — two buttons
});
