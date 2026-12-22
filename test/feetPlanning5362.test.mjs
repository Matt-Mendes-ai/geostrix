// TASKS.csv #5362 — a planned hole in a feet project: eastings in feet against elevations in metres, so a solved dip is wrong and could be drilled.
// Aiming, the planner and everything read off a planned path wait for metres; typing, listing and exporting what was typed stay.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = fs.mkdtempSync(path.join(root, "node_modules", ".cache", "gs-feet5362-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => globalThis.__store5362 || {};", loader: "js" }));
} };
const entry = ["holePlanning", "rigExport", "metreUnits", "crsDefs", "drillPlanner/drillPlannerClient", "drillPlanner/mcpPlanner"].map((m) => `export * from "./src/lib/${m}.js";`).join("")
  + 'export { PlannedHoleAddForm, PlannedHoleChecks } from "./src/components/PlannedHoleParts.jsx";';
const out = path.join(dir, "plan.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: entry, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore],
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
L.installEpsgRegistry(JSON.parse(fs.readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));

const REASON = "Needs a CRS in metres.";
const FEET = { epsg: 2285, crsSet: true };
const OTHERS = { metre: { epsg: 26910, crsSet: true }, local: { epsg: 26910, crsSet: false }, mine: { epsg: 26910, crsSet: true, mineGrid: { name: "Mine", tie: {} } } };
const FT = 1200 / 3937; // a US survey foot in metres
const collar = { x: 0, y: 0, z: 0 };
const metreTarget = { x: 200, y: 0, z: -200 }, feetTarget = { x: 200 / FT, y: 0, z: -200 };
const trace = () => [{ md: 0, x: 0, y: 0, z: 0 }, { md: 100, x: 0, y: 0, z: -100 }];

test("the fault's numbers: right in metres; in feet there is no solve at all", () => {
  for (const [name, project] of Object.entries(OTHERS)) {
    L.setUnitsProject(project);
    const s = L.solveOrientationToTarget(collar, metreTarget);
    assert.equal(s.dip.toFixed(2), "-45.00", name); assert.equal(s.length.toFixed(1), "282.8", name);
    assert.ok(L.solveCollarForTarget(metreTarget, 90, -45, { surfaceZ: 0 }), name);
    assert.ok(L.solveWithDeviation(collar, metreTarget, { lift: 1 }), name);
    assert.equal(L.nearestCollarsToTarget([{ hole_id: "A", ...collar }], metreTarget).length, 1, name);
    assert.ok(L.missDistanceToTarget(trace(), metreTarget), name);
    assert.ok(L.comparePlannedToActual(trace(), trace()), name);
  }
  L.setUnitsProject(FEET); // unguarded this gave dip -16.95 and 686.0 m
  assert.equal(L.solveOrientationToTarget(collar, feetTarget), null);
  assert.equal(L.solveCollarForTarget(feetTarget, 90, -45, { surfaceZ: 0 }), null);
  assert.equal(L.solveWithDeviation(collar, feetTarget, { lift: 1 }), null);
  assert.deepEqual(L.nearestCollarsToTarget([{ hole_id: "A", ...collar }], feetTarget), []);
  assert.equal(L.missDistanceToTarget(trace(), feetTarget), null);
  assert.equal(L.comparePlannedToActual(trace(), trace()), null);
});

test("the export keeps what was typed and leaves blank what comes from the path", () => {
  const hole = { name: "P1", x: 500000, y: 5500000, z: 100, azimuth: 90, dip: -60, length: 100, target: { x: 500050, y: 5500000, z: 13 } };
  const rows = (project) => { L.setUnitsProject(project); return L.rigRows([hole], project.epsg, "2026-01-01", () => [{ md: 0, x: hole.x, y: hole.y, z: 100 }, { md: 100, x: hole.x + 50, y: hole.y, z: 13.4 }])[0]; };
  const feet = rows(FEET);
  for (const k of ["toe_x", "toe_y", "toe_z", "toe_lat", "toe_lon", "target_depth_m", "past_target_m", "target_miss_m"]) assert.equal(feet[k], "", k);
  assert.deepEqual([feet.x, feet.y, feet.z, feet.azimuth_grid, feet.dip, feet.length, feet.target_x], [500000, 5500000, 100, 90, -60, 100, 500050]);
  assert.deepEqual(feet.traceLonLat, []);
  const metre = rows(OTHERS.metre);
  assert.equal(metre.toe_x, 500050); assert.notEqual(metre.target_miss_m, ""); assert.equal(metre.traceLonLat.length, 2);
});

test("the drill planner does not run, from the app or an AI tool", async () => {
  L.setUnitsProject(FEET);
  await assert.rejects(() => L.runPlanner({ kind: "fit", points: [] }), { message: REASON });
  await assert.rejects(() => L.runProgram({ candidates: [] }), { message: REASON });
  assert.deepEqual(await L.run_drill_planner({}, {}), { ok: false, error: REASON });
  assert.deepEqual(L.add_program_holes({ program_id: "p1" }, {}), { ok: false, error: REASON });
  await assert.rejects(() => L.predict_hole({}, { hole: "P1" }), { message: REASON });
  L.setUnitsProject(OTHERS.metre);
  assert.match(L.add_program_holes({ program_id: "p1" }, {}).error, /No program/);
});

test("the planned-hole pane says why; typing a hole stays, solving and the checks do not", () => {
  const hole = { id: "h1", name: "P1", x: 0, y: 0, z: 0, azimuth: 90, dip: -60, length: 100, visible: true };
  const show = (project) => {
    L.setUnitsProject(project);
    globalThis.__store5362 = { project, plannedHoles: [hole], voxelModels: [] };
    const form = renderToStaticMarkup(React.createElement(L.PlannedHoleAddForm, { onAdd() {}, onStartPick() {}, collars: [] }));
    const checks = renderToStaticMarkup(React.createElement(L.PlannedHoleChecks, { plannedHoles: [hole], collars: [], survey: [], voxelModels: [], surfaces: [] }));
    return { form, checks };
  };
  const feet = show(FEET);
  assert.ok(feet.checks.includes(REASON));
  assert.match(feet.checks, /<input[^>]*disabled=""[^>]*>/); // Min. spacing
  assert.ok(!feet.checks.includes("No existing drilled holes"));
  for (const [name, project] of Object.entries(OTHERS)) {
    const s = show(project);
    assert.ok(!s.checks.includes(REASON) && !s.form.includes(REASON), name);
    assert.ok(s.checks.includes("No existing drilled holes"), name);
    assert.ok(!/<input[^>]*disabled=""/.test(s.checks), name);
  }
});

test("every other route to a planned hole is shut too", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  for (const f of ["components/PlannedHoleParts.jsx", "components/PlannedHoleTargeting.jsx", "components/SectionWindow.jsx", "components/DesignLinesPane.jsx", "components/EvidenceOverlayPane.jsx",
    "components/UndrilledZonesPane.jsx", "components/DrillProgramSection.jsx"]) assert.match(read(f), /metresBlock\(\)/, f);
  assert.match(read("modules/ViewerModule.jsx").replace(/\r\n/g, "\n"), /const exportPiercePoints = useCallback\(async \(\) => \{\n\s*if \(metresBlock\(\)\)/);
});

test("a popped-out section has no project of its own: the block travels with the section", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  assert.match(read("modules/viewer/sectionPayload.js"), /return \{ noAim: metresBlock\(\), compare/);
  const win = read("components/SectionWindow.jsx");
  assert.match(win, /const noAim = data\?\.noAim \|\| metresBlock\(\);/);
  assert.match(win, /const planSolution = !noAim && planPts\.length === 2 \?/);
  assert.match(win, /<button onClick=\{startPlanning\} disabled=\{!!noAim\}/);
  assert.match(win, /\{noAim && <div role="note"/);
});
