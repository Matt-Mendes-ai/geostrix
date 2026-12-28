// TASKS.csv #5947 (Matt, 2026-12-27) — the survey panes (Magnetics, Gravity, Radiometrics, Point survey) as cards, drawn here from the real components: each control of the old pane is still
// reached, the grid's boxes show the numbers that run, and a caution about a grid is never folded away. Synthetic values only.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-sv5947-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const load = async (rel, name, main = true) => { const out = path.join(dir, name); writeFileSync(out, buildSync({ stdin: { contents: `export * from "./${rel}"; ${main ? `export { default } from "./${rel}";` : ""} export { setUnitsProject } from "./src/lib/metreUnits.js"; export { installEpsgRegistry } from "./src/lib/crsDefs.js";`, resolveDir: root }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], logLevel: "silent" }).outputFiles[0].contents); return import(pathToFileURL(out).href); };
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const { default: Pane, setUnitsProject, installEpsgRegistry } = await load("src/modules/geophysics/SurveyPane.jsx", "pane.mjs"), { default: EmList } = await load("src/modules/geophysics/EmList.jsx", "em.mjs"), { runSurveyGrid } = await load("src/modules/geophysics/surveyGridRun.js", "run.mjs", false);
installEpsgRegistry(JSON.parse(readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));

const off = () => {}, ref = () => ({ current: null });
const rows = Array.from({ length: 40 }, (_, i) => ({ x: (i % 8) * 25, y: Math.floor(i / 8) * 25, z: 100, value: 50000 + i, line: `L${Math.floor(i / 8)}`, _src: "mag.csv" }));
const sv = (key, more = {}) => ({ key, count: 40, withZ: 40, withAgl: 0, lines: 5, ties: 0, min: 50000, max: 50039, ...more });
const state = (more = {}) => ({ methodHint: "mag", paneRasters: [], paneSurveys: [sv("mag.csv")], otherSurveys: [], inMethodPane: true, surveyList: [sv("mag.csv")], measuredList: [sv("mag.csv")], rows, project: { epsg: 26909 }, terrain: null, rasters: [], geophysSurveys: { "mag.csv": { method: "mag", units: "nT" } }, apparentMethods: new Set(),
  geophysSourceEpsg: "", addOpen: false, error: null, xyzError: null, fileInput: ref(), xyzInput: ref(), xyzPending: null, xyzRanges: null, surveysOf: () => 1, pickerDegreesState: () => null, batchBaseInput: ref(), gridGpsInput: ref(),
  manySurveys: false, legendKey: "mag.csv", legendRows: rows, legendRange: { min: 50000, max: 50039 }, legendMeta: null, legendDrawn: { min: 50000, max: 50039 }, drawnRange: { min: 50000, max: 50039 }, ownLegend: false, min: 50000, max: 50039, geophysPtsMin: null, geophysPtsMax: null, geophysPtsStops: [], geophysPtsColorMode: "continuous", VoxelLegendEditor: () => null,
  idwKey: "mag.csv", idwMethod: "idw", idwRows: rows, idwShape: null, idwSliceProp: null, idwZ: { lo: "", hi: "" }, idwZAuto: false, idwSlice: rows, idwCellText: "", idwAutoCell: 10, idwCellSize: 10, idwSuggest: { spacing: 25, spacingCell: 10, basis: "line spacing", distance: 37.5, n: 40 }, idwPower: 2, idwTension: 0.25, idwBlank: "", idwAutoBlank: 37.5, idwStretch: "p2-98", idwBusy: null, idwCancel: ref(), levelSet: { step: "", lo: "", hi: "" }, levelStepAuto: null,
  holeOpen: false, holeShape: null, holeOpts: {}, holeSuggest: null, holeBusy: false,
  ...Object.fromEntries("setMethodHint addRaster updateRaster removeRaster replaceLayer goToModule beginJob failNote updateGeophysSurvey setGeophysSurveys setLayers setLegendSurvey setGeophysSourceEpsg setAddOpen setError setXyzError importXYZFiles setXyzPending confirmImportXYZ addBatchBases placeLocalGrid ptsLegendUpdate setIdwSurvey setIdwMethod setIdwZ setIdwCellText setIdwPower setIdwTension setIdwBlank setIdwStretch setIdwBusy setLevelSet setSpatialOpen setHoleOpen setHoleOpts sampleSurveyAlongHoles".split(" ").map((k) => [k, off])), ...more });
const draw = (more) => renderToStaticMarkup(React.createElement(Pane, { g: state(more) })).replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const words = (html) => html.replace(/<option[\s\S]*?<\/option>/g, "").replace(/<[^>]*>/g, " ").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const input = (html, name) => [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`aria-label="${name}"`)) || "";
const has = (html, list) => list.filter((k) => !html.includes(k));

test("a loaded survey: every control the old card and steps had is there", () => {
  const html = draw();
  assert.deepEqual(has(html, ['Hide survey "mag.csv" in the 3D view', 'Rename survey "mag.csv"', 'Export the points of "mag.csv" (CSV)', 'Remove survey "mag.csv"', "Draw interpretation lines…", "Grid with equivalent sources…", "Profile of a line…",
    'Method of "mag.csv"', 'Units of "mag.csv"', 'What z means in "mag.csv"', "Import without a method", "data-add-survey", "Gridding method", "Cell size", "Blanking distance", "Colour stretch", "Generate raster", "Spatial analysis, values along the holes…"]), []);
  assert.doesNotMatch(html, /Gravity reductions…/, "not on a magnetic survey, as before");
  assert.match(draw({ geophysSurveys: { "mag.csv": { method: "grav", units: "mGal" } } }), /Gravity reductions…/);
});

test("the grid boxes show the numbers that run, marked as suggested, and a typed one takes their place", () => {
  const html = draw();
  assert.match(input(html, "Cell size"), /value="10"/); assert.match(input(html, "Blanking distance"), /value="38"/);
  const typed = draw({ idwCellText: "20", idwCellSize: 20, idwBlank: "60" });
  assert.match(input(typed, "Cell size"), /value="20"/); assert.match(input(typed, "Blanking distance"), /value="60"/);
  assert.match(words(html), /Cell size suggested/); assert.doesNotMatch(words(typed), /Cell size suggested/);
});

test("nothing loaded: one gold button, the import; loaded: one gold button, Generate raster; while a file is answered: one, Import", () => {
  const gold = (html) => [...html.matchAll(/<button[^>]*gs-btn--primary[^>]*>([\s\S]*?)<\/button>/g)].map((m) => words(m[1]));
  assert.deepEqual(gold(draw({ paneSurveys: [], surveyList: [], measuredList: [], rows: [], min: null, max: null })), ["Import CSV…"]);
  assert.deepEqual(gold(draw()), ["Generate raster"]);
  const pending = { fileName: "b.xyz", source: "xyz", columns: ["X", "Y", "nT"], rows: [{ X: 1, Y: 2, nT: 3 }], xCol: "X", yCol: "Y", valueCol: "nT", zCol: "", header: {} };
  const picking = draw({ xyzPending: pending });
  assert.match(picking, /data-survey-picker/); assert.equal(gold(picking.slice(0, picking.indexOf('data-step-body="grid"')))[0], "Import");
});

test("the import picker: columns, quality floor, despike and the base station for a magnetic file; positions only is a choice", () => {
  const html = draw({ xyzPending: { fileName: "b.xyz", source: "xyz", columns: ["X", "Y", "nT", "sq", "time"], rows: [{ X: 1, Y: 2, nT: 50000, sq: 99, time: "09:00:00" }], xCol: "X", yCol: "Y", valueCol: "nT", zCol: "", sqCol: "sq", minQuality: 50, header: {} } });
  assert.deepEqual(has(html, ["Signal quality column", "Drop readings with signal quality under", "Despike", "(none: positions only)", "Diurnal correction (base station)", "Cancel"]), []);
  assert.match(html, /1 changed: Signal quality/, "a floor that drops readings is said on the closed fold");
});

test("a grid's caution stands outside More; a refusal is an alert in the Grid card, not at the top", () => {
  const html = draw({ error: { at: "grid", info: true, text: "all", body: 'Gridded "mag.csv" (40 points) at 10 m: 90 of 100 cells have a value. The grid\'s values are kept, so the raster filters work on it.', warn: "Derivatives of an IDW grid show the station pattern." } });
  const at = html.indexOf("Derivatives of an IDW grid"), open = html.lastIndexOf("<details", at), shut = html.lastIndexOf("</details>", at);
  assert.ok(at > html.indexOf('data-step-body="grid"') && shut > open, "in the Grid card, in no fold");
  const bad = draw({ error: { at: "grid", text: "Use a bigger cell size." } });
  assert.equal(bad.split("Use a bigger cell size.").length, 2, "said once"); assert.match(bad.slice(bad.indexOf('data-step-body="grid"')), /role="alert"[^>]*>Use a bigger cell size\./);
});

test("a refused run says why, for its own card", async () => {
  let said = null, raster = null;
  await runSurveyGrid(state({ idwMethod: "mincurv", rows, setError: (e) => { said = e; }, addRaster: (r) => { raster = r; }, idwCellSize: 5000, beginJob: () => ({ end: off, gone: false }), failNote: (_k, e) => ({ text: String(e) }) }));
  assert.equal(raster, null); assert.equal(said.at, "grid"); assert.ok(said.text, "one row of cells: refused under its button");
});

test("the EM list: four kinds, each a card with its Help", () => {
  const html = renderToStaticMarkup(React.createElement(EmList, { open: off, onClose: off }));
  assert.deepEqual([...html.matchAll(/data-em-kind="(\w+)"/g)].map((m) => m[1]), ["tem", "bhem", "fdem", "points"]);
  assert.equal([...html.matchAll(/aria-label="Help: [^"]+…"/g)].length, 4);
});

test("a project in feet: the notes under the boxes say ft, as the boxes do, and the area is a real one", () => {
  setUnitsProject({ epsg: 2285, crsSet: true });
  try {
    const said = words(draw({ project: { epsg: 2285, crsSet: true } }));
    assert.match(said, /Cell 10 ft by default: a quarter to a half of the median spacing \(25\.0 ft\)/); assert.match(said, /Default 38 ft: 1\.5 times the median line spacing, 25\.0 ft/);
    assert.match(words(draw({ project: { epsg: 2285, crsSet: true }, idwSuggest: { spacing: 25, basis: "plan density", distance: 50, n: 40, areaM2: 1e8 } })), /40 points over 9\.3 km²/); // 1e8 square feet
  } finally { setUnitsProject(null); }
});
