// TASKS.csv #5856 — a hole that meets the structure at less than 10 degrees over a result has no true width written on the section Report or the
// Cross-section sheet: the width would hang on a degree or two of the typed dip. Grade x thickness leaves the same holes out. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { resultPlace } from "../src/lib/resultPlace.js";
import { NEAR_PARALLEL_DEG } from "../src/lib/accumulation.js";
import { trueWidthForIntercept } from "../src/lib/trueWidth.js";
import { sectionSheetData, sheetSectionFit } from "../src/lib/sectionSheetData.js";

const here = path.dirname(fileURLToPath(import.meta.url)), RAD = Math.PI / 180;
const SAID = "nearly along the plane: no true width", plane = { dipDir: 90, dip: 60 };
const section = { id: "p", ax: 1000, ay: 5000, bx: 1350, by: 5000, azimuth: 90, corridor: 14, lengthM: 350 };
// a straight hole in the section's own plane, dipping east at `deg` less than the structure: it meets it at `deg`
const straight = (deg, id = "DH-1", x = 1050) => ({ hole_id: id, trace: [0, 100, 200].map((md) => ({ md, x: x + md * Math.cos((60 - deg) * RAD), y: 5000, z: 300 - md * Math.sin((60 - deg) * RAD) })) });
// a hole turning through 2 x half degrees on an even arc of 100 m, whose chord meets the structure at `deg`
const arc = (deg, half) => {
  const r = 100 / (2 * half * RAD), at = (md) => { const a = (60 - deg - half + (md / 100) * 2 * half) * RAD; return { md, x: 1050 + r * Math.sin(a), y: 5000, z: 300 + r * Math.cos(a) }; };
  return { hole_id: "ARC", trace: Array.from({ length: 101 }, (_, i) => at(i)) };
};
const row = { from: 30, to: 40 };

test("#5856: just under, at and just over 10 degrees", () => {
  assert.equal(NEAR_PARALLEL_DEG, 10);
  for (const deg of [0, 5, 9.9]) { const at = resultPlace(row, straight(deg), section, { plane }); assert.deepEqual([at.width, at.along], [null, true], `${deg}`); }
  for (const deg of [10, 10.1, 45, -10, -10.1]) { const at = resultPlace(row, straight(deg), section, { plane }); assert.ok(!at.along && Math.abs(at.width - 10 * Math.abs(Math.sin(deg * RAD))) < 1e-6, `${deg}: ${at.width}`); }
  assert.equal(resultPlace(row, straight(-9.9), section, { plane }).along, true, "from the other side of the plane");
});

test("#5856: a curved hole is judged by its direction over the result, not by how much shorter its chord is", () => {
  const all = { from: 0, to: 100 }, bent = arc(11, 60), factor = trueWidthForIntercept(bent.trace, 0, 100, 90, 60).factor;
  assert.ok(factor < Math.sin(10 * RAD), `the width factor alone, ${factor}, would call it parallel`);
  assert.ok(resultPlace(all, bent, section, { plane }).width > 0, "it meets the plane at 11 degrees");
  assert.equal(resultPlace(all, arc(9, 60), section, { plane }).along, true, "at 9 degrees");
  // the same hole: along the plane where it is straight along it, across it further down
  const turns = arc(0, 30);
  assert.equal(resultPlace({ from: 45, to: 55 }, turns, section, { plane }).along, true);
  assert.ok(resultPlace({ from: 85, to: 95 }, turns, section, { plane }).width > 0);
});

test("#5856: nothing is said with no plane, no direction, or past the hole's end", () => {
  assert.ok(!resultPlace(row, straight(3), section).along);
  assert.ok(!resultPlace(row, { ...straight(3), noDirection: true }, section, { plane }).along);
  assert.ok(!resultPlace({ from: 195, to: 215 }, straight(3), section, { plane }).along);
});

const points = (id) => [0, 2, 4, 6, 8].map((d) => ({ hole_id: id, md: 31 + d, assay: { sym: "Au", from: 30 + d, to: 32 + d, value: 4, u: "g/t" } }));
const data = (...degs) => ({ holes: degs.map((d, i) => straight(d, `DH-${i + 1}`, 1050 + 110 * i)), points: degs.flatMap((_, i) => points(`DH-${i + 1}`)), intervals: [], contacts: [], labels: {}, title: "Made up", project: { name: "Made up" },
  section, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0, trueWidth: plane } });
async function renderer() {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-np5856-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", define: { "import.meta.env.DEV": "false" } }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return (props) => renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props }));
}
const boxes = (svg) => Object.fromEntries(svg.split('data-result-box=""').slice(1).map((g) => { const t = [...g.split("</g>")[0].matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]); return [t[0], t.slice(1).join(" | ")]; }));
const onSheet = (d) => { const sd = sectionSheetData(d); return { data: sd, sheet: { w: 760, h: 620, fit: sheetSectionFit(sd, 760, 620, [500, 1000, 2000, 2500, 5000]), colour: "none", marks: sd.marks, rocks: sd.rocks, results: sd.results } }; };

test("#5856: the box of such a result says so, and keeps its downhole length and grade", async () => {
  const render = await renderer();
  for (const [where, props] of [["Report", (d) => ({ data: d })], ["sheet", onSheet]]) {
    const svg = render(props(data(3, 40))), b = boxes(svg);
    assert.match(b["DH-1"], /10\.00 m.* @ 4\.00 g\/t Au/, where);
    assert.ok(b["DH-1"].includes(SAID) && !b["DH-1"].includes("≈"), `${where}: ${b["DH-1"]}`);
    assert.ok(b["DH-2"].includes("true width ≈ 6.4 m") && !b["DH-2"].includes(SAID), `${where}: ${b["DH-2"]}`);
    // every width under the rule: the plane it was judged by is still written
    const only = render(props(data(3)));
    assert.ok(!only.includes("≈") && only.includes(SAID) && only.includes("true width: dip 60°, dip direction 090°"), where);
  }
});

test("#5856: the text is in every language", () => {
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(JSON.parse(readFileSync(path.join(here, "..", "src", "locales", `${l}.json`), "utf8"))[SAID], l);
});
