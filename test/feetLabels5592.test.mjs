// TASKS.csv #5592 — in a project in feet, distances across the ground that are typed or printed in feet were labelled metres ('Spacing m' with 300 typed
// laid collars 300 ft apart, the plan sheet's 'Grid 1,000 m'). Each now says ft; a metric project reads as before. SYNTHETIC data only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-feet5592-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => globalThis.__store5592 || {};", loader: "js" }));
} };
const entry = ["metreUnits", "crsDefs", "collarFill"].map((m) => `export * from "./src/lib/${m}.js";`).join("")
  + 'export { PlannedHoleChecks } from "./src/components/PlannedHoleParts.jsx";'
  + 'export { default as PlannedHolePattern } from "./src/components/PlannedHolePattern.jsx";'
  + 'export { default as DrillProgramSection } from "./src/components/DrillProgramSection.jsx";'
  + 'export { default as DrillPlanElement } from "./src/components/DrillPlanElement.jsx";';
const out = path.join(dir, "labels.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: entry, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore],
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error",
  define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' } })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), TestRenderer = (await import("react-test-renderer")).default;
L.installEpsgRegistry(JSON.parse(fs.readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FEET = { epsg: 3421, crsSet: true }, METRE = { epsg: 26911, crsSet: true };
const collars = [[0, 0], [400, 0], [0, 400], [400, 400]].map(([x, y], i) => ({ hole_id: `SYN-${i + 1}`, x, y, z: 1000, max_depth: 100 }));
const open = (project) => { L.setUnitsProject(project); globalThis.__store5592 = { project, plannedHoles: [], collars, voxelModels: [], assays: [] }; };

test("the two projects are what they say", () => {
  assert.ok(L.isFootCrs(FEET.epsg)); assert.equal(L.mapUnitMetres(METRE), 1);
});

test("line / grid of holes: the spacings are typed in the project's unit", async () => {
  for (const [project, u] of [[FEET, "ft"], [METRE, "m"]]) {
    open(project);
    let r;
    await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(L.PlannedHolePattern, { start: { x: "0", y: "0", z: "1000" }, orient: null, ground: null, onAdd() {}, btn: {} })); });
    await TestRenderer.act(async () => { r.root.findByType("button").props.onClick(); });
    const text = JSON.stringify(r.toJSON());
    assert.ok(text.includes(`Spacing ${u}`), u); assert.ok(text.includes(`Line spacing ${u}`), u);
    assert.ok(!text.includes(`Spacing ${u === "ft" ? "m" : "ft"}"`), u);
    await TestRenderer.act(async () => { r.unmount(); });
  }
});

test("planned-hole checks: the minimum's label, and no spacing sentence in feet, where no check runs", () => {
  const show = (project) => { open(project); return renderToStaticMarkup(React.createElement(L.PlannedHoleChecks, { plannedHoles: [], collars, survey: [], voxelModels: [], surfaces: [] })); };
  const feet = show(FEET), metre = show(METRE);
  assert.ok(feet.includes("Min. spacing (ft)")); assert.ok(!feet.includes("site spacing"), "a disabled check explains no default"); assert.ok(!/\(\d[\d,]* m\)/.test(feet));
  assert.ok(metre.includes("Min. spacing (m)")); assert.ok(metre.includes("site spacing (400 m)"));
});

test("drill program: the minimum spacing's label", () => {
  const props = { collars, survey: [], plannedHoles: [], surfaces: [], sources: [], prepare: async () => null, rulesOf: () => ({}), onCutoff() {}, source: { element: "Au" }, unit: "g/t", step: 2 };
  for (const [project, u] of [[FEET, "ft"], [METRE, "m"]]) {
    open(project);
    const html = renderToStaticMarkup(React.createElement(L.DrillProgramSection, props));
    assert.ok(html.includes(`Min. spacing (${u})`), u);
    assert.ok(html.includes("Max. length (m)"), "a hole's length stays in metres");
  }
});

test("the plan sheet's grid caption", () => {
  const el = { id: "p", w: 600, h: 400, scale: 25000, gridM: 1000, centre: { x: 0, y: 0 } };
  for (const [project, want] of [[FEET, "Grid 1,000 ft"], [METRE, "Grid 1,000 m"]]) {
    open(project);
    const html = renderToStaticMarkup(React.createElement(L.DrillPlanElement, { el, collars, gridCaption: "SYN grid" }));
    assert.ok(html.includes(`${want}, SYN grid`), want);
  }
});

test("a collar's Elev from the other collars: the limits are ground distances, and the distance reads in the project's unit", () => {
  const ground = Object.assign(() => 1000, { near: (x) => ({ nearestM: x, zMin: 990, zMax: 1010 }) }); // nearestM: in map units
  open(METRE);
  assert.equal(L.collarFillAt(ground, 400, 90, 0).z, 1000); assert.equal(L.collarFillAt(ground, 400, 90, 0).coarse, false);
  assert.equal(L.collarFillAt(ground, 400, 150, 0).coarse, true); assert.equal(L.collarFillAt(ground, 400, 250, 0).z, null);
  assert.equal(L.collarFillAt(ground, 400, 250, 0).farLimM, 200);
  assert.equal(L.distanceText(250), "250 m"); assert.equal(L.distanceText(1500), "1.5 km");
  open(FEET); // 100 m is 328 ft, 200 m is 656 ft
  assert.equal(L.collarFillAt(ground, 1300, 300, 0).coarse, false); assert.equal(L.collarFillAt(ground, 1300, 500, 0).coarse, true);
  assert.equal(L.collarFillAt(ground, 1300, 500, 0).z, 1000); assert.equal(L.collarFillAt(ground, 1300, 700, 0).z, null);
  assert.ok(Math.abs(L.collarFillAt(ground, 1300, 700, 0).farLimM - 656.17) < 0.01);
  assert.equal(L.collarFillAt(ground, 100, 250, 0).coarse, true, "a spacing is in the project's unit already");
  assert.equal(L.distanceText(250), "250 ft"); assert.equal(L.distanceText(1500), "1,500 ft");
  assert.ok(L.collarFillSource(L.collarFillAt(ground, 1300, 500, 0)).includes("nearest collar 500 ft away, collars used 990 to 1010 m"), "the elevations stay metres");
});

// The two large panes are not mounted here: each sentence that prints or names a distance across the ground is pinned to the helper that says its unit.
test("Layout and the evidence overlay: every map distance goes through the project's unit", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  const layout = read("modules/LayoutModule.jsx");
  for (const s of ["Grid spacing is {gridMeters} m on the ground, following that viewport.", "Grid: {crs}, {step} m", "Grid: {step} m", "{w} × {h} m", "{typed} m is too close to read at this scale: drawn every {step} m."])
    assert.ok(layout.includes(`acrossFilled(tr("${s}")`), s);
  assert.ok(/<NumBox unit=\{mapUnit\(\)\} min=\{1\} aria-label=\{tr\("Spacing"\)\} value=\{gridMeters\}/.test(layout), "the unit beside the grid box");
  const overlay = read("components/EvidenceOverlayPane.jsx");
  for (const s of ["Grid: {nx} × {ny} cells of {dx} × {dy} m{src}.", "The {c} m cell exceeds the grid's cell limit here: coarsened to {d} m. A smaller area keeps it.",
    "Starts at twice the smaller typical spacing: {s} m between the drill sites, {h} m between the holes where they are (the nearest other hole, in 3D).",
    "The score exists only within {reach} m of the holes the cards read: it ranks drilled ground, not untested targets. Add a surface evidence to score beyond them.",
    "Highest posterior (at least {d} m apart):", "Highest fuzzy scores (at least {d} m apart):"])
    assert.ok(overlay.includes(`acrossFilled(tr("${s}")`), s);
  assert.ok(overlay.includes('acrossFilled(tr("Each 25 m bin maps its lowest value'), "the 25 bin is in map units");
  assert.ok(overlay.includes("${across(Math.round(grid.dx))}"), "the score map's name");
});
