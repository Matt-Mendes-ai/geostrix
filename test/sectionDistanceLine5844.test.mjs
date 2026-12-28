// TASKS.csv #5844 — the result boxes' line "12 m behind the section" can be turned off (Labels, in the Report look): no line, no amber mark, smaller
// boxes; saved with the section and carried to its Cross-section sheet. Absent, as in every older project, it is on. Made-up hole.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { sectionSheetData, flipSectionSheet, sheetSectionFit } from "../src/lib/sectionSheetData.js";

const here = path.dirname(fileURLToPath(import.meta.url)), read = (f) => readFileSync(path.join(here, "..", "src", f), "utf8");
// heading east, 12 m north of the line at the result: behind the section, and in the outer quarter of a 14 m corridor
const hole = { hole_id: "BENDS", trace: [{ md: 0, x: 1050, y: 5000, z: 300 }, { md: 100, x: 1090, y: 5000, z: 208 }, { md: 200, x: 1130, y: 5020, z: 119 }] };
const points = [...Array(10)].map((_, i) => ({ hole_id: "BENDS", md: 151 + 2 * i, assay: { sym: "Au", from: 150 + 2 * i, to: 152 + 2 * i, value: 2, u: "g/t" } }));
const data = (rule) => ({ holes: [hole], points, intervals: [], section: { id: "p", ax: 1000, ay: 5000, bx: 1300, by: 5000, azimuth: 90, corridor: 14, lengthM: 300 }, title: "Made up", project: { name: "Made up" }, contacts: [], labels: {}, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0, ...rule } });

async function renderer() {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-dl5844-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return (props) => renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props }));
}
const boxOf = (svg) => svg.split('data-result-box=""')[1].split("</g>")[0];
const said = (b) => [...b.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]);
const size = (b) => [Number(b.match(/<rect[^>]* width="([\d.]+)"/)[1]), Number(b.match(/<rect[^>]* height="([\d.]+)"/)[1])];

test("off: no distance line, no amber mark, a smaller box; the true width stays", async () => {
  const render = await renderer(), plane = { trueWidth: { dipDir: 270, dip: 60 } };
  for (const rule of [{}, plane]) {
    const on = boxOf(render({ data: data(rule) })), off = boxOf(render({ data: data(rule), labels: { distance: false } }));
    assert.match(on, /fill="#a35a00" font-weight="600">12 m behind the section/);
    assert.deepEqual(said(off), said(on).filter((l) => !/the section/.test(l)));
    assert.doesNotMatch(off, /#a35a00/);
    assert.ok(size(off)[1] < size(on)[1] && size(off)[0] <= size(on)[0], `${size(off)} against ${size(on)}`);
  }
  assert.match(said(boxOf(render({ data: data(plane), labels: { distance: false } })))[2], /^true width ≈/);
  // on unless said otherwise: a section saved before has no such setting
  assert.equal(boxOf(render({ data: data(), labels: { distance: true } })), boxOf(render({ data: data() })));
});

test("a Cross-section sheet keeps the choice, both ways round", async () => {
  const render = await renderer();
  const off = sectionSheetData(data(), { noDistance: true }), on = sectionSheetData(data());
  assert.equal("noDistance" in on, false);
  assert.equal(flipSectionSheet(off).noDistance, true);
  const sheet = (sd) => render({ data: sd, labels: { offsets: {} }, sheet: { w: 900, h: 600, fit: sheetSectionFit(sd, 900, 600, [500, 1000, 2000, 5000]), colour: "none", marks: sd.marks, rocks: sd.rocks, results: sd.results } });
  assert.match(boxOf(sheet(on)), /m behind the section/);
  assert.doesNotMatch(boxOf(sheet(off)), /the section/);
});

test("one tick, the offset's: in the Report look it sets the boxes' line, and the sheet takes it", () => {
  const win = (read("components/SectionWindow.jsx") + read("components/SectionControls.jsx"));
  assert.match(win, /checked=\{inBoxes\(k\) \? labels\.distance !== false : !!labelsShown\[k\]\}[^\n]*inBoxes\(k\) \? \{ distance: e\.target\.checked \}/);
  assert.match(win, /const inBoxes = \(k\) => report && k === "offsets";/);
  assert.equal(win.split("data-section-distance").length, 2);
  assert.ok(win.includes("const all = (on) => changeLabels({ ...labelsPatchAll(labels, on), ...(report ? { distance: on } : {}) });"));
  for (const on of ["true", "false"]) assert.ok(win.includes(`onClick={() => all(${on})}`), `All / None: ${on}`);
  assert.match(win, /sectionSheetData\(data, \{[^}]*noDistance: labels\.distance === false/);
});
