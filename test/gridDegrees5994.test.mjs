// TASKS.csv #5994 — on a local mine grid, longitude and latitude under X / Y (or in the column picker) were taken as grid coordinates: a survey lay
// at 122.56, -31.06 on the grid without a word. Asked now, as in a project with a CRS; with no tie it says so. Made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { degreesState } from "../src/lib/degreeCoords.js";
import { rowsOntoGrid, untiedPlace } from "../src/lib/gridImport.js";
import { tieFromOrigin, localToWorld } from "../src/lib/localGridTie.js";
import { reprojectXY } from "../src/lib/reproject.js";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-griddeg5994-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(path.join(dir, "line.mjs"), buildSync({ entryPoints: [path.join(root, "src/components/DegreesLine.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"], loader: { ".js": "jsx" } }).outputFiles[0].contents);
const { default: DegreesLine, degreesText } = await import(pathToFileURL(path.join(dir, "line.mjs")));

const tie = tieFromOrigin({ lx: 5000, ly: 10000, wx: 458000, wy: 6563800, rotationDeg: 20, scale: 1, epsg: 28351 });
const tied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine", tie } }, untied = { epsg: 3156, crsSet: false, localGrid: { name: "Mine" } };
const grid = [[5000, 10000], [5100, 10000], [5100, 10100]];
const deg = grid.map(([x, y]) => { const w = localToWorld(tie, x, y), d = reprojectXY(w.x, w.y, 28351, 4326); return { x: d.x, y: d.y }; });
const mapping = { x: "x", y: "y" }, state = (project, o = {}) => degreesState({ project, rows: deg, mapping, ...o });

test("a tied grid: asked, then read as degrees; the answer 'metres' and another CRS settle it", () => {
  assert.equal(state(tied), "ask");
  assert.equal(state(tied, { sourceEpsg: "4326" }), "set");
  assert.equal(state(tied, { metres: true }), null);
  assert.equal(state(tied, { sourceEpsg: "28351" }), null);
  assert.equal(state(tied, { sourceEpsg: "mine" }), null, "'Local mine grid' as the Source CRS is an answer");
});

test("a grid with no tie: degrees cannot be placed, whether stated or not; 'metres' is still one answer away", () => {
  assert.equal(state(untied), "untied");
  assert.equal(state(untied, { sourceEpsg: "4326" }), "untied");
  assert.equal(state({ ...untied, localGrid: { tie: { ...tie, a: 0, b: 0, scale: 0 } } }), "untied", "a tie with no inverse is none");
  assert.equal(state(untied, { metres: true }), null);
  assert.equal(state(untied, { sourceEpsg: "mine" }), null);
  assert.equal(state(untied, { sourceEpsg: "28351" }), null);
});

test("grid coordinates are never asked about, nor whole metres near the origin; a project whose CRS was never chosen is as before", () => {
  for (const project of [tied, untied]) {
    assert.equal(state(project, { rows: grid.map(([x, y]) => ({ x: x + 0.5, y })) }), null);
    assert.equal(state(project, { rows: [{ x: 0, y: 0 }, { x: 50, y: 25 }] }), null);
  }
  assert.equal(state({ epsg: 3156, crsSet: false }), null);
});

test("read as WGS 84, the stations are on the grid where they were measured", async () => {
  const { rows } = await rowsOntoGrid(tied, deg, 4326);
  rows.forEach((r, i) => assert.ok(Math.hypot(r.x - grid[i][0], r.y - grid[i][1]) < 0.01, `${r.x} ${r.y}`));
});

test("the line under the columns: one sentence, and with no tie only 'Metres' to press", () => {
  const html = (s) => renderToStaticMarkup(createElement(DegreesLine, { state: s, epsg: 4326 }));
  assert.equal((html("ask").match(/<button/g) || []).length, 2);
  const u = html("untied");
  assert.equal((u.match(/<button/g) || []).length, 1); assert.match(u, />Metres</); assert.doesNotMatch(u, /WGS 84/);
  assert.equal(degreesText("untied"), `x / y look like degrees, not metres. ${untiedPlace()}`);
  assert.equal(degreesText("set"), ""); assert.equal(degreesText(null), "");
});

test("every import waits for it", () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const g = src("modules/GeophysicsModule.jsx");
  assert.match(g, /degreesState\(\{ project, rows: res\.data, mapping: cols, sourceEpsg: geophysSourceEpsg \|\| \(cols\.geographic \? 4326 : ""\) \|\| geosoftHeaderEpsg\(head\) \}\);\r?\n\s*if \(degreesText\(degrees\)\) \{ openPicker/);
  assert.equal((g.match(/const degrees = pickerDegreesState\(\), unread = degreesText\(degrees\);\r?\n\s*if \(unread\) \{ setXyzError/g) || []).length, 2, "one file, and several at once");
  assert.match(g, /gemHeaderEpsg\(text\) \|\| \(degrees === "set" \? 4326 : null\)/);
  assert.match(src("components/ImportMappingModal.jsx"), /if \(degreesText\(degrees\)\) importPrimary\.disabled = true;/);
  assert.match(src("components/SurfaceImportModal.jsx"), /disabled: [^\n]*!!askDegrees/);
  assert.match(src("components/SurfaceMappingPanel.jsx"), /if \(degreesText\(degrees\)\) return setStructMsg/);
  assert.match(src("modules/viewer/importPipelineImpl.js"), /const degreesUnasked = target === "collars" && \["ask", "untied"\]\.includes\(degreesState\(/);
});
