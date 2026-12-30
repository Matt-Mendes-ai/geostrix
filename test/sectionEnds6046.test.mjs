// TASKS.csv #6046 (2) — a cross-section sheet names its ends as the plan map does: the same line, the same end, the same letter, with the direction
// beside it. Made-up lines and holes.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { sectionSheet, planSheet, redrawnFigure, refitSheet } from "../src/lib/layoutSheets.js";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";
import { planSectionSource, planSectionLines, sectionEndNames, letterBox } from "../src/lib/planSections.js";

const PRESETS = [500, 1000, 2000, 2500, 5000, 10000, 25000];
const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-ends6046-")), file = path.join(dir, "figure.mjs");
writeFileSync(file, buildSync({ entryPoints: [path.join(here, "..", "src", "components", "SectionFigure.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "js", ".jsx": "jsx" }, logLevel: "silent", banner: { js: 'import React from "react";' } }).outputFiles[0].text.replace(/^import React from "react";\n/, ""));
const Figure = (await import(pathToFileURL(file).href)).default, React = (await import("react")).default;
const { renderToStaticMarkup } = await import("react-dom/server");
test.after(() => rmSync(dir, { recursive: true, force: true }));

const line = (id, ax, ay, bx, by, more = {}) => ({ id, name: `Section ${id}`, ax, ay, bx, by, ...more });
const LINES = [line("s1", 1000, 5000, 1400, 5000), line("s2", 1400, 5300, 1000, 5300) /* drawn from the east */, line("s3", 1000, 4900, 1300, 5200), line("s4", 1100, 5400, 1100, 4900, { name: "D-D'" })];
const LETTERS = { s1: "A", s2: "B", s3: "C", s4: "D" };
const hole = (hole_id, x, y) => ({ hole_id, trace: [0, 1, 2].map((i) => ({ x, y, z: 500 - 80 * i, md: 80 * i })) });
const mid = (s) => hole("Z-1", (s.ax + s.bx) / 2, (s.ay + s.by) / 2);
const sheetOf = (s) => {
  const data = sectionSheetData({ section: { ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, corridor: 25 }, title: s.name, holes: [mid(s)], points: [], intervals: [], project: {} });
  return sectionSheet({ format: { size: "a4", orientation: "landscape" }, source: { id: "a", type: "image", label: s.name, src: "data:image/svg+xml;base64,AA", naturalW: 900, naturalH: 500, worldWidthAtCaptureM: 500, sectionAzimuth: 90, verticalExaggeration: 1, legendItems: [], sectionTabId: s.id, sheetData: data }, presets: PRESETS, stamp: 1, framed: 2 }).elements;
};
const picOf = (els) => els.find((e) => e.type === "image");
const draw = (el, source) => renderToStaticMarkup(React.createElement(Figure, { el, sectionSource: source }));
const endsOf = (svg) => ["start", "end"].map((a) => new RegExp(`<text x="[^"]*" y="[^"]*" text-anchor="${a}" font-size="[^"]*" font-weight="700"[^>]*>([^<]*)</text>`).exec(svg)?.[1]);

test("#6046 (2) the letters of the plan at the ends, each at its own end, with the direction", () => {
  const source = planSectionSource(LINES, []);
  assert.deepEqual(LINES.map((s) => endsOf(draw(picOf(sheetOf(s)), source))), [["A (W)", "A′ (E)"], ["B (W)", "B′ (E)"], ["C (SW)", "C′ (NE)"], ["D (S)", "D′ (N)"]]);
});

// Matt, 2026-12-29: "yes" to A on the left of every new sheet, whichever end the line was drawn from; the plan's A stands at that same end
test("#6046 a new plan puts the first letter at the end a new section sheet has on its left; a sheet made before keeps its ends", () => {
  const source = planSectionSource(LINES, []), firstAt = (plan) => planSectionLines(source, plan).map((s) => { const [a, b] = s.letters; return Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? (a.x < b.x ? "west" : "east") : a.y > b.y ? "south" : "north"; });
  const plan = planOf(), { leftFirst, ...before } = plan;
  assert.ok(leftFirst); assert.deepEqual(firstAt(plan), ["west", "west", "west", "south"]); assert.deepEqual(firstAt(before), ["west", "east", "west", "north"]);
  const old = sheetOf(LINES[1]).map(({ leftFirst: _, ...e }) => e);
  assert.deepEqual(endsOf(draw(picOf(old), source)), ["B′ (W)", "B (E)"]);
  const other = (els) => refitSheet(els, { kind: "section", stamp: 1, frame: 2 }, { size: "a4", orientation: "landscape" }, { size: "a3", orientation: "landscape" }, { presets: PRESETS }).elements;
  assert.deepEqual([old, sheetOf(LINES[1])].map((els) => endsOf(draw(picOf(other(els)), source))), [["B′ (W)", "B (E)"], ["B (W)", "B′ (E)"]], "each keeps its way on another paper");
});

test("#6046 whichever end a line starts from, its new sheet reads A ... A′ from the left, and the plan has that A at the same end: east-west, north-south, diagonal, named, fence", () => {
  const at = [["W", 1000, 5000, 1400, 5000], ["S", 1200, 4900, 1200, 5300], ["SW", 1000, 4900, 1300, 5150], ["NW", 1000, 5200, 1350, 4950], ["SSW", 1050, 4900, 1250, 5290], ["SSE", 1300, 4900, 1100, 5290]];
  for (const [more, letter] of [[{}, "A"], [{ name: "Section F-F'" }, "F"], [{ groupId: "g" }, "A"]]) for (const [wind, ax, ay, bx, by] of at) for (const back of [false, true]) {
    const s = back ? line("x", bx, by, ax, ay, more) : line("x", ax, ay, bx, by, more), source = planSectionSource([s], []), what = `${wind} ${JSON.stringify(more)} ${back ? "from the far end" : ""}`;
    const el = picOf(sheetOf(s)), ends = endsOf(draw(el, source));
    assert.equal(ends[0], `${letter} (${wind})`, what); assert.ok(ends[1].startsWith(`${letter}′ (`), what);
    const [a, b] = planSectionLines(source, planOf())[0].letters;
    assert.deepEqual([a.text, b.text], [letter, `${letter}′`]);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 20 && Math.sign(b.x - a.x) === Math.sign(bx - ax) && Math.sign(a.y - b.y) === Math.sign(by - ay), `${what}: the plan's A is at the sheet's left end`);
  }
});

test("#6046 two lines on one plan, started from opposite ends: each sheet and the plan agree", () => {
  const two = [line("e", 1400, 5000, 1000, 5000), line("w", 1000, 5200, 1400, 5200)], source = planSectionSource(two, []);
  assert.deepEqual(two.map((s) => endsOf(draw(picOf(sheetOf(s)), source))), [["A (W)", "A′ (E)"], ["B (W)", "B′ (E)"]]);
  assert.deepEqual(planSectionLines(source, planOf()).map((s) => [s.letter, s.letters[0].x < s.letters[1].x]), [["A", true], ["B", true]]);
});

test("#6046 (2) turned round, the letters stay at their ends of the line", () => {
  const els = sheetOf(LINES[0]), turned = redrawnFigure(els, picOf(els).id, { flip: true }, PRESETS);
  assert.deepEqual(endsOf(draw(picOf(turned), planSectionSource(LINES, []))), ["A′ (E)", "A (W)"]);
});

const collars = [[900, 4800], [1500, 5500]].map(([x, y], i) => ({ hole_id: `P${i}`, x, y, z: 0, length: 10, azimuth: 0, dip: -90 }));
const planOf = (at = collars) => planSheet({ format: { size: "a4", orientation: "landscape" }, collars: at, presets: PRESETS, stamp: 2, framed: 2 }).elements.find((e) => e.type === "drillplan");

test("#6046 (2) the plan and the section sheet give a line the same letter, also where the plan shows only some of the lines", () => {
  const source = planSectionSource(LINES, []), plan = planOf();
  assert.deepEqual(planSectionLines(source, plan).map((s) => s.letter), Object.values(LETTERS));
  const close = { ...plan, scale: 1000, centre: { x: 1180, y: 5330 } }, seen = planSectionLines(source, close).map((s) => s.letter);
  assert.deepEqual(seen, ["B", "D"], "the first line is out of sight and keeps its A");
});

test("#6046 (2) a fence: the eight lines a plan shows have the first letters, and every other line its own", () => {
  const fence = Array.from({ length: 60 }, (_, i) => line(`f${i}`, 1000, 4800 + 10 * i, 1400, 4800 + 10 * i, { groupId: "g" })), source = planSectionSource(fence, []);
  assert.deepEqual(planSectionLines(source, planOf()).map((s) => s.letter), ["A", "B", "C", "D", "E", "F", "G", "H"]);
  const all = fence.map((s) => sectionEndNames(source, { ax: s.ax, ay: s.ay }, s.id)[0]);
  assert.equal(new Set(all).size, 60);
  const wide = letterBox({ x: 0, y: 0, text: "AB′" });
  assert.ok(wide.x1 - wide.x0 >= 24, "two letters and their mark have room");
});

test("#6046 (2) the line is found by its place when the picture has no section of that name, and a line that is gone has directions only", () => {
  const source = planSectionSource(LINES, []);
  assert.deepEqual(sectionEndNames(source, { ax: 1000, ay: 5300, bx: 1400, by: 5300 }, "other"), ["B′", "B"]);
  assert.deepEqual(sectionEndNames(source, { ax: 1000, ay: 5300, bx: 1400, by: 5300 }, "other", true), ["B", "B′"]);
  assert.equal(sectionEndNames(source, { ax: 0, ay: 0, bx: 9, by: 9 }, "other"), null);
  assert.deepEqual(endsOf(draw(picOf(sheetOf(LINES[2])), [])), ["SW", "NE"]);
});

test("#6046 (2) sheets saved before keep their ends and letters, on another paper too", () => {
  const source = planSectionSource(LINES, []), bare = ({ letters, ...el }) => el;
  const els = sheetOf(LINES[2]).map((e) => (e.type === "image" ? bare(e) : e));
  assert.deepEqual(endsOf(draw(picOf(els), source)), ["A  SW", "NE  B"]);
  const other = refitSheet(els, { kind: "section", stamp: 1, frame: 2 }, { size: "a4", orientation: "landscape" }, { size: "a3", orientation: "landscape" }, { presets: PRESETS });
  assert.ok(other.refitted > 0);
  assert.deepEqual(endsOf(draw(picOf(other.elements), source)), ["A  SW", "NE  B"]);
  const close = { ...bare(planOf()), scale: 1000, centre: { x: 1180, y: 5330 } };
  assert.deepEqual(planSectionLines(source, close).map((s) => s.letter), ["A", "D"]);
});
