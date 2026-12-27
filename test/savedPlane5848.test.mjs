// TASKS.csv #5848 — a reopened project's section Report and Cross-section sheet take the saved true width plane at once, not only after Best
// intercepts was opened, and the drawing says which plane its true widths come from. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { savedRule } from "../src/lib/interceptSaved.js";
import { sectionSheetData, sheetSectionFit } from "../src/lib/sectionSheetData.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const project = (trueWidth) => ({ name: "Made up", intercepts: { trueWidth } });
const PLANE = { on: true, dipDir: "90", dip: "20" }; // as typed, and saved; the holes below meet it at more than 10 degrees (#5856)
const NOTE = "true width: dip 20°, dip direction 090°";

test("#5848: the saved plane is in the rule before Best intercepts is opened, as the panel would read it", () => {
  assert.deepEqual(savedRule(project(PLANE))?.trueWidth, { dipDir: 90, dip: 20 });
  assert.deepEqual(savedRule(project({ on: true, dipDir: "-90", dip: "0" }))?.trueWidth, { dipDir: 270, dip: 0 });
  for (const off of [{ ...PLANE, on: false }, { ...PLANE, dip: "" }, { ...PLANE, dipDir: " " }, { ...PLANE, dip: "95" }, undefined])
    assert.equal(savedRule(project(off)), undefined, JSON.stringify(off));
  const both = savedRule({ intercepts: { trueWidth: PLANE, cutoffs: { Au: { v: 2, unit: "g/t" } } } }, [{ symbol: "Au", unit: "g/t" }]);
  assert.deepEqual(both, { cutoffs: { Au: 2 }, trueWidth: { dipDir: 90, dip: 20 } });
});

const hole = (id, dx) => ({ hole_id: id, trace: [{ md: 0, x: 1050 + dx, y: 5000, z: 300 }, { md: 100, x: 1090 + dx, y: 5000, z: 208 }, { md: 200, x: 1130 + dx, y: 5004, z: 119 }] });
const points = (id) => [30, 90].flatMap((top) => [0, 2].map((d) => ({ hole_id: id, md: top + d + 1, assay: { sym: "Au", from: top + d, to: top + d + 2, value: 4, u: "g/t" } })));
const data = (plane) => ({ holes: [hole("DH-1", 0), hole("DH-2", 110)], points: [...points("DH-1"), ...points("DH-2")], intervals: [], contacts: [], labels: {}, title: "Made up", project: project(plane),
  section: { id: "p", ax: 1000, ay: 5000, bx: 1350, by: 5000, azimuth: 90, corridor: 14, lengthM: 350 }, bestRule: savedRule(project(plane)) });

async function renderer() {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-sp5848-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return (props) => renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props }));
}
const words = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]).join(" ").replace(/\s+/g, " ");
const count = (svg, said) => words(svg).split(said).length - 1;
const onSheet = (plane, table) => { const sd = sectionSheetData(data(plane), { asTable: table }); return { data: sd, sheet: { w: 760, h: 620, fit: sheetSectionFit(sd, 760, 620, [500, 1000, 2000, 2500, 5000]), colour: "none", marks: sd.marks, rocks: sd.rocks, results: sd.results, ...(table ? { table: { max: 8 } } : {}) } }; };

for (const [where, props] of [["the Report", (plane) => ({ data: data(plane) })], ["a Cross-section sheet", (plane) => onSheet(plane)]]) {
  test(`#5848 in ${where}: the true widths show at once, with their plane written once`, async () => {
    const render = await renderer();
    for (const block of where === "the Report" ? ["section", "below", "left"] : [undefined]) {
      const svg = render({ ...props(PLANE), labels: block ? { block } : {} });
      assert.ok(count(svg, "true width ≈") >= 2, `${block}: true widths on the boxes`);
      assert.equal(count(svg, NOTE), 1, `${block}: the plane`);
    }
  });
  test(`#5848 in ${where}: nothing is written with no saved plane, or with no true width shown`, async () => {
    const render = await renderer();
    for (const off of [undefined, { ...PLANE, on: false }, { ...PLANE, dip: "" }]) assert.equal(count(render(props(off)), "true width"), 0, JSON.stringify(off));
    assert.equal(count(render({ ...props(PLANE), labels: { boxes: 0 } }), "true width"), 0, "no box, no plane");
  });
}
test("#5848: a result table shows no true width, so no plane", async () => {
  const render = await renderer();
  assert.equal(count(render({ data: data(PLANE), labels: { results: "table" } }), "true width"), 0);
  assert.equal(count(render(onSheet(PLANE, true)), "true width"), 0);
});
