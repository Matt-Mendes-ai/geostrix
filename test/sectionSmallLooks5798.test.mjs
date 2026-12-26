// TASKS.csv #5798 — two small looks. In Arabic a result box's "from" line read "4.16 [from] m": the drawing is written left to right, so the number
// after the Arabic word took its direction. And on a portrait sheet a two-line project title put the lower rule of the box above the upper one.
// Made-up figures.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { FIGURES } from "./helpers/figures5714.mjs";
import { sheetBoxElements } from "../src/lib/sheetFrame.js";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";
import { sectionSheet, refitSheet, sheetLayout } from "../src/lib/layoutSheets.js";

const here = path.dirname(fileURLToPath(import.meta.url));

async function bundle(t) {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(path.join(cache, "gs-br5798-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx"; export { useDictionary } from "../lib/i18n.js";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport, useDictionary } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const draw = (more) => {
    const { data, contacts } = FIGURES.five();
    return renderToStaticMarkup(React.createElement(SectionReport, { data, contacts, svgRef: null, geomRef: { current: null }, ...more }));
  };
  return { draw, useDictionary };
}

const texts = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const widths = (svg) => [...svg.matchAll(/data-result-box="".*?<rect[^>]*width="([\d.]+)"/g)].map((m) => +m[1]);

test("an Arabic from line keeps each value left to right and the phrase right to left, and the boxes keep their widths", async (t) => {
  const { draw, useDictionary } = await bundle(t);
  const ar = JSON.parse(readFileSync(path.join(here, "..", "src", "locales", "ar.json"), "utf8"));
  const english = draw({});
  assert.doesNotMatch(english, /[\u2066-\u2069]/, "English text has no marks in it");
  // only the "from" phrases in Arabic, so that nothing else changes the figure
  useDictionary("ar", { "from {m}": ar["from {m}"], "{v} from {m}": ar["{v} from {m}"] });
  const arabic = draw({});
  const from = texts(arabic).filter((l) => l.includes(ar["from {m}"].split(" ")[0]));
  assert.ok(from.length > 0, "from lines are drawn");
  for (const line of from) assert.match(line, /\u2067.*\u2066[\d.]+ m\u2069\u2069/, "the depth and its m stay together, inside a right to left phrase");
  assert.deepEqual(widths(arabic).length, widths(english).length);
  const plain = arabic.replace(/[\u2066-\u2069]/g, "");
  assert.deepEqual(widths(draw({})), widths(arabic));
  useDictionary("es", { "from {m}": ar["from {m}"], "{v} from {m}": ar["{v} from {m}"] }); // the same words, written left to right
  assert.deepEqual(widths(draw({})), widths(arabic), "the marks take no width");
  assert.equal(draw({}), plain, "and are the only difference");
});

const PORTRAIT = { size: "A4", orientation: "portrait" }, LANDSCAPE = { size: "A4", orientation: "landscape" };
const CREDIT = "Drilling data courtesy of a made-up company, Example Project, Yukon (example.com). Used with permission; see the company's data disclaimer.";
const rules = (els) => [1, 2].map((n) => els.find((e) => e.id.startsWith(`sheetrule${n}_`)));
const box = (project, format = PORTRAIT) => sheetBoxElements({ format, credit: CREDIT, stamp: 7, figure: "Cross-section at AA001", project });

test("the lower rule of a sheet's box is never over the upper one: with no room between them they are one", () => {
  for (const format of [PORTRAIT, LANDSCAPE]) for (const name of ["Short", "Example zinc-lead-silver project (sample)"]) {
    const [upper, lower] = rules(box(name, format));
    assert.ok(lower.y === upper.y || lower.y - upper.y >= 15, `${format.orientation}, ${name}: ${upper.y} and ${lower.y}`);
  }
  const [upper, lower] = rules(box("Example zinc-lead-silver project (sample)"));
  assert.equal(lower.y, upper.y, "two title lines on a portrait sheet: one rule");
  assert.ok(upper.y > box("Example zinc-lead-silver project (sample)").find((e) => e.id === "sheetname_7").y + 13, "under the sheet name");
  const wide = rules(box("Short", LANDSCAPE));
  assert.ok(wide[1].y - wide[0].y > 300, "a column keeps both, far apart");
});

test("a sheet saved with the rules crossed still moves its lower rule to the new paper", () => {
  const presets = [500, 1000, 2000, 5000, 10000], projectName = "Example zinc-lead-silver project (sample)";
  const hole = (hole_id, x) => ({ hole_id, trace: [0, 1, 2, 3, 4].map((i) => ({ x: x + 10 * i, y: 5000, z: 500 - 50 * i, md: 50 * i })) });
  const sheetData = sectionSheetData({
    section: { ax: 1000, ay: 5000, bx: 1400, by: 5000, azimuth: 90, lengthM: 400, corridor: 25 }, title: "Section through AA001 (az 90°)",
    holes: [hole("AA001", 1080), hole("AA002", 1220)], points: [], intervals: [], assayLegend: [], project: { name: projectName },
  });
  const source = { id: "s1", type: "image", label: "Section through AA001", worldWidthAtCaptureM: 300, naturalW: 1600, naturalH: 800, sectionTabId: "tab1", src: "data:", sheetData };
  const sheet = { kind: "section", stamp: 7, frame: 2 }, ctx = { credit: CREDIT, projectName, presets };
  const now = sectionSheet({ format: PORTRAIT, source, stamp: 7, framed: 2, ...ctx }).elements;
  const facts = now.find((e) => e.id === "sheetfacts_7");
  const saved = now.map((e) => (e.id === "sheetrule2_7" ? { ...e, y: facts.y - 8 } : e)); // as v0.2.44 laid it
  assert.ok(rules(saved)[1].y < rules(saved)[0].y, "the saved page has them crossed");
  const after = refitSheet(saved, sheet, PORTRAIT, LANDSCAPE, ctx).elements;
  const want = sheetLayout(sheet, { ...ctx, format: LANDSCAPE, elements: saved });
  assert.equal(rules(after)[1].y, rules(want)[1].y);
  assert.equal(rules(after)[1].x, rules(want)[1].x);
});
