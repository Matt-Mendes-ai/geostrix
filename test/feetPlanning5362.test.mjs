// TASKS.csv #5362 — a planned hole in a feet project: eastings in feet against elevations in metres, so a solved dip is wrong and could be drilled.
// Aiming, the planner and everything read off a planned path wait for metres; typing, listing and exporting what was typed stay.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-feet5362-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => globalThis.__store5362 || {};", loader: "js" }));
} };
const entry = ["holePlanning", "rigExport", "metreUnits", "crsDefs", "drillPlanner/drillPlannerClient", "drillPlanner/mcpPlanner", "drillPlanner/programExport", "drillProgram"].map((m) => `export * from "./src/lib/${m}.js";`).join("")
  + 'export { PlannedHoleAddForm, PlannedHoleChecks, PlannedHoleRow } from "./src/components/PlannedHoleParts.jsx";';
const out = path.join(dir, "plan.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: entry, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore],
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), TestRenderer = (await import("react-test-renderer")).default;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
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
    let r; TestRenderer.act(() => { r = TestRenderer.create(React.createElement(L.PlannedHoleChecks, { plannedHoles: [hole], collars: [], survey: [], voxelModels: [], surfaces: [] })); });
    TestRenderer.act(() => { r.root.findAll((n) => n.type === "button" && n.props["aria-expanded"] === false && n.props.className === "sp-row-name")[0].props.onClick(); }); // #5946: a hole's checks are in its own card
    const card = JSON.stringify(r.toJSON()); TestRenderer.act(() => r.unmount());
    return { form, checks, card };
  };
  const feet = show(FEET);
  assert.ok(feet.checks.includes(REASON));
  assert.match(feet.checks, /<input[^>]*disabled=""[^>]*>/); // Min. spacing
  assert.ok(!feet.card.includes("No existing drilled holes"));
  for (const [name, project] of Object.entries(OTHERS)) {
    const s = show(project);
    assert.ok(!s.checks.includes(REASON) && !s.form.includes(REASON), name);
    assert.ok(s.card.includes("No existing drilled holes"), name);
    assert.ok(!/<input[^>]*disabled=""/.test(s.checks), name);
  }
});

test("every other route to a planned hole is shut too", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  for (const f of ["components/PlannedHoleParts.jsx", "components/PlannedHoleTargeting.jsx", "components/DesignLinesPane.jsx",
    "components/TargetRows.jsx", "components/DrillProgramSection.jsx"]) assert.match(read(f), /metresBlock\(\)/, f);
  // #5779: the rows of Evidence overlay and Undrilled zones share one button, shut by the same rule, and have no other way to a planned hole
  assert.match(read("components/TargetRows.jsx"), /const no = metresBlock\(\);[^\n]*\n\s+return \{ type: "button", title: no \|\| title, "aria-disabled": no \? true : undefined, onClick: no \? undefined : onClick \};/);
  for (const f of ["components/EvidenceOverlayPane.jsx", "components/UndrilledZonesPane.jsx"]) { const calls = read(f).match(/[^\n]*onPlanTo\([^\n]*/g) || []; assert.ok(calls.length > 0 && calls.every((l) => l.includes("<PlanButton")), f); }
  assert.match(read("modules/ViewerModule.jsx").replace(/\r\n/g, "\n"), /const exportPiercePoints = useCallback\(async \(\) => \{\n\s*if \(metresBlock\(\)\)/);
});

// The window has no project of its own, so the reason is followed from the 3D View's opener, through the packing and the main process's own
// section handlers, to what each kind of window holds. A pin on each side's source missed that the 3D View copies named fields and dropped it.
const sentToMain = [];
async function opener() {
  const file = path.join(dir, "open.mjs");
  const src = ["desktop", "sectionPack", "metresBlock", "metreUnits", "crsDefs"].map((m) => `export * from "./src/lib/${m}.js";`).join("");
  fs.writeFileSync(file, (await build({ stdin: { contents: src, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node",
    external: ["proj4", "papaparse", "xlsx", "three"], logLevel: "error" })).outputFiles[0].text);
  globalThis.window = { desktop: { openSectionWindow: async (p) => { sentToMain.push(p); return {}; } } };
  const S = await import(pathToFileURL(file).href);
  delete globalThis.window;
  S.installEpsgRegistry(JSON.parse(fs.readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));
  return S;
}
function mainProcess() { // electron/main.js's section handlers as written, over a window that keeps what it is sent
  const main = fs.readFileSync(path.join(root, "electron/main.js"), "utf8");
  const code = main.slice(main.indexOf("const sectionPayloads = new Map();"), main.indexOf("// push updated section data"));
  const on = {}, windows = [];
  class Win {
    constructor() { this.got = []; this.webContents = { send: (channel, d) => { if (channel === "section-data") this.got.push(d); }, isLoading: () => false }; windows.push(this); }
    on() {} loadURL() {} focus() {} close() {} isDestroyed() { return false; } isMinimized() { return false; }
    static fromWebContents(wc) { return windows.find((w) => w.webContents === wc); }
  }
  const ipcMain = { handle: (name, f) => { on[name] = f; }, on: (name, f) => { on[name] = f; } };
  new Function("BrowserWindow", "ipcMain", "path", "__dirname", "resolveUrl", "maxSectionTabs", "maxSectionWindows", "require", code)(
    Win, ipcMain, path, root, (u) => u, () => 16, () => 8, () => ({ totalmem: () => 16e9 }));
  return { on, windows };
}

test("the reason reaches every kind of section window: opened, redrawn, reloaded, popped out; metres aim as before", async () => {
  const S = await opener();
  for (const [name, project, want] of [["feet", FEET, REASON], ...Object.entries(OTHERS).map(([n, p]) => [n, p, null])]) {
    S.setUnitsProject(project);
    const { on, windows } = mainProcess();
    const open = async (extra) => { sentToMain.length = 0; await S.openSectionWindow({ id: "s1", title: "A", section: {}, holes: [], intervals: [], ...extra }); await on["open-section-window"]({}, sentToMain[0]); };
    const says = (d, how) => { assert.ok(d, `${name}: ${how}`); assert.equal(S.sectionNoAim(S.unpackSectionPayload(d)), want, `${name}: ${how}`); };
    await open({}); says(windows[0].got.at(-1), "opened");
    await open({ refreshOnly: true, noAim: want ? null : REASON }); says(windows[0].got.at(-1), "redrawn, with a stale value from the caller");
    await open({}); says(windows[0].got.at(-1), "reopened while open");
    says(on["get-section-data"]({ sender: windows[0].webContents })[0], "reloaded");
    await on["section-tab-popout"]({}, { ...S.unpackSectionPayload(windows[0].got.at(-1)), contacts: [], savedContactsKey: "" });
    says(on["get-section-data"]({ sender: windows[1].webContents })[0], "popped out");
  }
  S.setUnitsProject(OTHERS.metre);
  assert.equal(S.sectionNoAim({ id: "s1" }), REASON, "a section that does not say cannot be told, so nothing is solved");
  assert.equal(S.sectionNoAim(null), null, "no section yet");
});

test("one way to a window; the window reads it from there, and an open one is sent again when the project moves to or from metres", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8").replace(/\r\n/g, "\n");
  const files = fs.readdirSync(path.join(root, "src"), { recursive: true }).map((f) => String(f).replace(/\\/g, "/")).filter((f) => /\.jsx?$/.test(f));
  assert.deepEqual(files.filter((f) => read(f).includes(".openSectionWindow(")), ["lib/desktop.js"]);
  const viewer = read("modules/ViewerModule.jsx");
  assert.equal(viewer.match(/openSectionWindow\(/g).length, 1);
  assert.match(viewer, /const aimOff = !!metresBlock\(project\);[\s\S]{0,400}reopenSection\(s, \{ quiet: true, history: true \}\)/);
  const win = (read("components/SectionWindow.jsx") + read("components/SectionControls.jsx"));
  assert.match(win, /const noAim = sectionNoAim\(data\);/);
  assert.match(win, /useEffect\(\(\) => \{ setPlanning\(false\); setPlanPts\(\[\]\); \}, \[noAim\]\);/);
  assert.match(win, /const planSolution = !noAim && planPts\.length === 2 \?/);
  assert.match(win, /onClick=\{startPlanning\} disabled=\{!!noAim \|\| report\}/);
  assert.match(win, /\{noAim && !planning && <div role="note"/);
});

test("pads and collar distances are across the ground: counted in metres in a feet project", () => {
  const at = (m, unit) => ({ x: 500000 + m / unit, y: 5500000 });
  for (const [project, unit] of [[FEET, FT], [OTHERS.metre, 1]]) {
    L.setUnitsProject(project);
    const pads = (m) => L.fixedCosts([at(0, unit), at(m, unit)], [], { [L.FIXED_KEYS.perPad]: 100 }).newPads;
    assert.deepEqual([pads(9.9), pads(10), pads(10.5)], [1, 1, 2], `unit ${unit}`);
    const hole = { id: "h1", name: "P1", ...at(0, unit), z: 0, azimuth: 90, dip: -60, length: 100 };
    const near = L.explain_hole({ plannedHoles: [hole], collars: [{ hole_id: "A", ...at(100, unit), z: 0 }], project }, { hole: "P1" }).nearest_drilled_collar;
    assert.equal(near.distance_m, 100, `unit ${unit}`);
  }
});

test("a prediction made before stays, with the reason beside it, on screen, to an AI tool and in the export", () => {
  const prediction = { element: "Cu", unit: "ppm", rules: { cutoff: 100 }, pHit: 0.4, hitLength: [1, 2, 3], hitGrade: [100, 200, 300], gt: [1, 2, 3], step: 2, date: "2026-01-01" };
  const hole = { id: "h1", name: "P1", x: 0, y: 0, z: 0, azimuth: 90, dip: -60, length: 100, visible: true, prediction };
  const row = { h: { order: 1, pad: null, x: 0, y: 0, z: 0, azimuth: 90, dip: -60, length: 100, cost: 1, cumCost: 1, cumMetres: 100, score: 1 }, pred: null };
  const csv = () => L.programCsvText({ rows: [row], names: ["P1"], above: 1, money: false, cur: "$", unit: "ppm", type: "DD", why: () => "", padName: () => "", rule: "hit", ruleName: "Hit", kappa: 0,
    source: { element: "Cu" }, model: { n: 1, holes: 1, fit: { rSquared: 1 }, vg: { model: "spherical", range: 1, nugget: 0, sill: 1 } }, rules: { cutoff: 1, minLength: 1, maxInternalDilution: 0 }, step: 1, target: null, version: "1", epsg: 2285 });
  const shown = (project) => {
    L.setUnitsProject(project);
    globalThis.__store5362 = { project, plannedHoles: [hole], voxelModels: [] };
    return { line: renderToStaticMarkup(React.createElement(L.PlannedHoleRow, { hole, onUpdate() {}, onRemove() {}, collars: [], survey: [] })), tool: L.explain_hole({ plannedHoles: [hole], collars: [], project }, { hole: "P1" }), csv: csv() };
  };
  const feet = shown(FEET);
  assert.ok(feet.line.includes("data-prediction") && feet.line.includes(REASON));
  assert.equal(feet.tool.crs_warning, REASON); assert.ok(feet.tool.prediction);
  assert.ok(feet.csv.includes(REASON));
  for (const [name, project] of Object.entries(OTHERS)) {
    const s = shown(project);
    assert.ok(s.line.includes("data-prediction") && !s.line.includes(REASON), name);
    assert.ok(!("crs_warning" in s.tool), name); assert.ok(!s.csv.includes(REASON), name);
  }
});
