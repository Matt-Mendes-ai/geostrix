// TASKS.csv #5340 — in a project that is not in metres the holes are in the wrong place, so no model is built from them: every run refuses with the
// reason. A metre project, a local grid with no CRS and a mine grid run as before. The real run code, with the stand-in context of #4107.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, buildSync } from "esbuild";
import { desurveyHole } from "../src/lib/desurvey.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // #5947

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-feet5340-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
// one bundle for the runs and the unit state they read
const entry = ["viewer/modellingRuns", "viewer/faultRun", "viewer/mcpFaultRun", "viewer/veinLine", "viewer/intrusionRun", "viewer/mcpModelAction"].map((m) => `export * from "./src/modules/${m}.js";`).join("")
  + 'export { default as SculptPanel } from "./src/components/SculptPanel.jsx";'
  + 'export * from "./src/components/useMcpEstimate.js"; export { default as StepPane } from "./src/components/StepPane.jsx";'
  + 'export { makeOffsetSurface } from "./src/modules/viewer/importSolid.js";'
  + 'export { startInversionJob } from "./src/lib/inversionJobs.js";'
  + 'export { faultSpec } from "./src/lib/faultEvidence.js"; export { tracedEvidence } from "./src/lib/traceFit.js";'
  + 'export { setUnitsProject, acrossLabel } from "./src/lib/metreUnits.js"; export { installEpsgRegistry } from "./src/lib/crsDefs.js";';
fs.writeFileSync(out, buildSync({ stdin: { contents: entry, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);
const { createModellingRuns, setUnitsProject, installEpsgRegistry } = L;
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
installEpsgRegistry(JSON.parse(fs.readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));

// 16 vertical holes 50 m apart, 120 m deep, 2 m samples. Cu: 2 % from 40 to 80 m in the four holes of a 50 m square, 0.05 % elsewhere;
// alteration SER over 30-90 m in the same four holes, CHL elsewhere; a 1.5 m vein QV deepening 0.1 m per metre east (dip atan 0.1 = 5.71 degrees)
const BOX = (x, y) => x >= 1050 && x <= 1100 && y >= 2050 && y <= 2100, TOP = 500;
const collars = [], survey = [], assays = [], alt = [], vein = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
  const id = `DH-${i}${j}`, x = 1000 + i * 50, y = 2000 + j * 50;
  collars.push({ hole_id: id, x, y, z: TOP, azimuth: 0, dip: 90, length: 120 });
  survey.push({ hole_id: id, depth: 0, azimuth: 0, dip: 90 }, { hole_id: id, depth: 120, azimuth: 0, dip: 90 });
  for (let d = 0; d < 120; d += 2) assays.push({ hole_id: id, from: d, to: d + 2, values: { Cu: BOX(x, y) && d >= 40 && d < 80 ? 2 : 0.05 } });
  alt.push({ hole_id: id, from: 0, to: 30, value: "CHL" }, { hole_id: id, from: 30, to: 90, value: BOX(x, y) ? "SER" : "CHL" }, { hole_id: id, from: 90, to: 120, value: "CHL" });
  const top = 60 + 0.1 * (x - 1000); vein.push({ hole_id: id, from: top, to: top + 1.5, value: "QV" });
}
// the traces the 3D view builds (drillholeScene.js): scene frame x east, y up, z = -north (origin at 0), and the world coordinates beside them
const traces = collars.map((c) => {
  const raw = desurveyHole(c, survey.filter((s) => s.hole_id === c.hole_id), "minimumCurvature");
  return { hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) };
});

// the viewer's context: the data and the settings these runs read (the app's own defaults), recorders for what they add; any other setter is a no-op
function harness() {
  const got = { notices: [], surfaces: [], meshes: [], voxels: [] };
  const base = {
    collars, survey, assays, assayElements: [{ symbol: "Cu", unit: "%" }], layers: { litho: [], alt, vein }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null,
    tracesRef: { current: traces }, excludedIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature",
    setNotices: (f) => { got.notices = typeof f === "function" ? f(got.notices) : f; },
    setImplicitSurfaces: (f) => { got.surfaces = typeof f === "function" ? f(got.surfaces) : f; },
    addVoxelModel: (m) => { got.voxels.push(m); return `v${got.voxels.length}`; },
    implicitGroupRef: { current: { add: (m) => { got.meshes.push(m); }, remove: () => {}, children: [] } }, implicitMeshesRef: { current: [] },
    apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), originRef: { current: { x: 0, y: 0, z: 0 } },
    trendWarp: () => ({ enabled: false }), isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])),
    numericSymbol: "Cu", numericCutoff: 1, numericCellSize: 10, numericSearchRadius: 80, numericFlatReach: "", numericCellHeight: "", numericMethod: "idw2", numericCloseShell: false,
    numericMinHoles: 2, numericIncludeQAQC: false, numericPadding: 25, numericUseComposites: true, numericCompositeLength: 2, numericMinCoverage: 0.5, numericMaxBlocks: 200000,
    alterationCellSize: 10, alterationSearchRadius: 60, veinDip: "", veinDipDir: "", veinCellSize: 0, veinSearchRadius: 0,
  };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  return { got, runs: createModellingRuns(ctx, { current: {} }) };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const REASON = "Needs a CRS in metres.";
const textOf = (n) => String(n?.text ?? n?.message ?? n);
const CALLS = {
  runImplicitModel: ["SER"], runStackModel: [["SER", "CHL"]], runMapModel: [{ order: ["SER", "CHL"] }], runStructuralModel: ["Fault"],
  runFittedModel: [{ surfaces: [{ name: "a" }] }], runAlterationModel: ["SER", {}, null], runVeinModel: ["QV"], runNumericModel: [{}],
};
const call = async (name, project) => {
  setUnitsProject(project);
  const h = harness();
  try { await h.runs[name](...CALLS[name]); } catch { /* a solver run with no engine fails further on: only the refusal is asked about */ }
  for (let i = 0; i < 100 && !h.got.surfaces.length && !h.got.notices.length; i++) await wait(100);
  await wait(200);
  return h.got;
};

test("in a feet project no run builds anything, and each says why", async () => {
  for (const name of Object.keys(CALLS)) {
    const got = await call(name, { epsg: 2285, crsSet: true });
    assert.deepEqual(got.notices.map(textOf), [REASON], name);
    assert.equal(got.surfaces.length + got.meshes.length + got.voxels.length, 0, name);
  }
});

test("a metre project, a local grid with no CRS and a mine grid are not refused, and build what they built", async () => {
  const projects = { metre: { epsg: 26910, crsSet: true }, local: { epsg: 26910, crsSet: false }, mine: { epsg: 26910, crsSet: true, mineGrid: { name: "Mine", tie: {} } } };
  for (const [kind, project] of Object.entries(projects)) {
    for (const name of Object.keys(CALLS)) assert.ok(!(await call(name, project)).notices.map(textOf).includes(REASON), `${kind} ${name}`);
    for (const name of ["runNumericModel", "runAlterationModel", "runVeinModel"]) assert.ok((await call(name, project)).surfaces.length > 0, `${kind} ${name} adds its surfaces`);
  }
});

const FEET = { epsg: 2285, crsSet: true };
const OTHERS = { metre: { epsg: 26910, crsSet: true }, local: { epsg: 26910, crsSet: false }, mine: { epsg: 26910, crsSet: true, mineGrid: { name: "Mine", tie: {} } } };
// four made-up holes off one line, one oriented fault pick each, on a plane dipping 30 towards 090
const spots = [["SYN-F1", 0, 0], ["SYN-F2", 20, 60], ["SYN-F3", 40, 10], ["SYN-F4", 60, 70]];
const picks = spots.map(([h, x]) => ({ hole_id: h, depth: 100 - (70 - x * Math.tan(Math.PI / 6)), value: "FLT", dip: 30, azimuth: 90 }));
const faultCtx = () => {
  const added = [], hole = (h, x, y) => ({ hole_id: h, pts: [{ md: 0 }, { md: 100 }], wx: [x, x], wy: [y, y], wz: [100, 0] });
  return { added, store: { layers: { structure: picks }, terrain: null, sections: [] }, removeSurfaces: () => {},
    faults: { traces: () => spots.map(([h, x, y]) => hole(h, x, y)), surfaceStructures: [], mapLayers: [], addSurface: (m) => { added.push(m); return `impl_${added.length}`; } } };
};
// a traced line on a made-up slope
const ground = (x, y) => 300 + 0.25 * Math.abs(y - 2000);
const part = Array.from({ length: 41 }, (_, i) => { const y = 1500 + i * 25; return [500 + (300 - ground(0, y) + (y - 2000) * 0.5) / 1.4, y]; });
const line = { id: "trace:1:0:0", name: "Vein A", part, feature: { attributes: {}, parts: [part] }, lengthM: 1000, vertices: part.length, hasZ: false };

test("the fault planes, the line vein and the intrusion bodies refuse in feet and build as before elsewhere", () => {
  const made = (project) => {
    setUnitsProject(project);
    const c = faultCtx(), fault = L.faultAction(c, {});
    let veins = 0; const res = L.tracedEvidence(line, { ground, mapDip: false });
    const vein = L.buildVeinFromLine({ res, line, addSurface: () => `v${++veins}`, now: 1 });
    const said = []; L.buildIntrusionBodies({ units: [] }, { setNotices: (f) => said.push(...f([])), originRef: { current: null }, terrain: null });
    return { fault, faults: c.added.length, vein, veins, said: said.map(textOf) };
  };
  const feet = made(FEET);
  assert.deepEqual([feet.fault.ok, feet.fault.error, feet.faults, feet.vein.ok, feet.vein.why, feet.veins, feet.said], [false, REASON, 0, false, REASON, 0, [REASON]]);
  const msgs = []; setUnitsProject(FEET);
  assert.deepEqual([L.buildFaultPlanes({ faults: [], extent: "box", msgs }).made, msgs], [[], [REASON]]);
  setUnitsProject(null);
  const plain = made(null);
  assert.ok(plain.fault.ok && plain.faults > 0 && plain.vein.ok && plain.veins > 0, `${plain.fault.error} ${plain.vein.why}`);
  for (const [kind, project] of Object.entries(OTHERS)) {
    const got = made(project);
    assert.deepEqual([got.fault.built, got.vein.ok, got.vein.dip, got.said], [plain.fault.built, true, plain.vein.dip, plain.said], kind);
  }
});

test("an AI app gets the same reason for every build, and nothing is started", async () => {
  setUnitsProject(FEET);
  let loaded = 0, ran = 0;
  const load = async () => { loaded++; throw new Error("not to be loaded"); };
  for (const op of ["surface", "grade_shell", "vein", "alteration", "fault", "map_model"]) assert.deepEqual(await L.modelAction(() => ({}), { op }, load), { ok: false, error: REASON }, op);
  assert.deepEqual(await L.estimateAction(() => ({ symbols: ["Cu"], run: () => ran++ }), { element: "Cu" }), { ok: false, error: REASON });
  assert.equal(loaded + ran, 0);
  for (const [kind, project] of Object.entries(OTHERS)) {
    setUnitsProject(project);
    assert.match((await L.modelAction(() => ({ lastLithBlock: null }), { op: "block_model" }, async () => ({}))).error, /^No lithology blocks yet/, kind);
    assert.match((await L.estimateAction(() => ({ running: true }), { element: "Cu" })).error, /already running/, kind);
  }
});

test("a pane whose build needs metres keeps its steps, shows the reason and has the button off", () => {
  const pane = (project) => { setUnitsProject(project); return renderToStaticMarkup(React.createElement(L.StepPane, { id: "t", needsMetres: true, steps: [{ key: "a", label: "A", body: "body-a" }], action: { label: "Build", onClick: () => {} } })); };
  const feet = pane(FEET);
  assert.ok(feet.includes(REASON) && /disabled=""[^>]*>Build</.test(feet) && feet.includes("body-a"), feet);
  for (const [kind, project] of Object.entries(OTHERS)) { const html = pane(project); assert.ok(!html.includes(REASON) && !html.includes("disabled"), `${kind}: ${html}`); }
});

test("every place with a build button asks for metres", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  for (const f of ["modules/viewer/panes/AlterationPane.jsx", "modules/viewer/panes/GradeShellPane.jsx", "modules/viewer/panes/ImplicitPane.jsx", "modules/viewer/panes/StackPane.jsx", "modules/viewer/panes/StructuralPane.jsx",
    "modules/viewer/panes/VeinPane.jsx", "modules/viewer/panes/EstimationPane.jsx", "modules/viewer/FaultBuilder.jsx", "components/MapModelPanel.jsx"])
    assert.match(read(f), /needsMetres action=\{/, f); // on the pane's own build button
  assert.match(read("components/ModellingCodesPane.jsx"), /needsMetres=\{job === "body"\}/); // #5779: only the body is built in metres
  for (const f of ["components/GradeEstimationModal.jsx", "components/ExplicitSurfacePanel.jsx", "components/StructFitPanel.jsx", "modules/viewer/guided/GuidedTool.jsx", "modules/viewer/panes/ImplicitPane.jsx", "components/MapModelPanel.jsx", "components/ModellingCodesPane.jsx"])
    assert.match(read(f), /metresBlock\(/, f);
});

// the other tools that work with one number across the ground and up or down it
test("an inversion is not started in feet; elsewhere the engine is asked as before", async () => {
  setUnitsProject(FEET);
  for (const kind of ["potential", "dcip2d", "dcip3d"]) assert.deepEqual(await L.startInversionJob({}, {}, { kind }), { ok: false, error: REASON }, kind);
  for (const [name, project] of Object.entries(OTHERS)) {
    setUnitsProject(project);
    const got = await L.startInversionJob({}, {}, {}).catch(() => ({ ok: false, error: "engine" })); // no engine here
    assert.notEqual(got.error, REASON, name);
  }
});

test("the variogram, geoML, surface solids, structure fit and domain update ask for metres too", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  for (const f of ["components/PredictivePanel.jsx", "components/InversionPanel.jsx", "components/DcipPanel.jsx", "components/Dcip3dPanel.jsx", "components/Dcip3dArrayPanel.jsx"]) assert.match(read(f), /needsMetres action=\{/, f);
  for (const f of ["components/PredictivePanel.jsx", "components/SurfaceSolidsPanel.jsx", "components/StructFitPanel.jsx", "modules/viewer/DomainUpdateSection.jsx", "components/CardPane.jsx", "components/StepPane.jsx", "components/VariogramModal.jsx", "modules/GeophysicsModule.jsx"])
    assert.match(read(f), /metresBlock\(\)/, f);
});

// TASKS.csv #5340 — a distance typed only across the ground is used in the project's unit, so its label says that unit (one helper, every language)
const ACROSS = {
  "components/SampleGridPanel.jsx": ["Cell (m)", "Blank beyond (m)", "Samples about {s} m apart: {c} m cells, blank beyond {b} m."],
  "components/HoleValueGridPanel.jsx": ["Cell (m)", "Blank beyond (m)"],
  "components/EvidenceOverlayPane.jsx": ["Cell (m)", "Grid cell size (m)", "Reach (m)"],
  "components/CatchmentsPanel.jsx": ["Snap sites within (m)"],
  "components/LevellingPanel.jsx": ["Same site (m)"],
  "components/SurveyPlannerPanel.jsx": ["Line spacing (m)", "Station spacing (m)"],
  "components/SurfaceAnomalyControls.jsx": ["Neighbours within (m)"],
  "components/AreaChooser.jsx": ["Margin (m)"],
  "components/SectionEditModal.jsx": ["Width across the line ± (m)"],
  "modules/viewer/ViewerParts.jsx": ["Grid size (m)", "Buffer (m)"],
  "modules/viewer/SectionTools.jsx": ["Width (m)"],
  "modules/LayoutModule.jsx": ["Grid spacing (m)"],
  "modules/geophysics/SurveyPane.jsx": ["Blank > (m)", "Cell size (m)"], "components/OmfPane.jsx": ["Crop buffer around the drillholes (m)"], // #5947, #5944
  "modules/viewer/FenceOptions.jsx": ["Margin (m)"],
  "components/FdemPane.jsx": ["One sounding per (m of path)", "Sounding spacing (m)"],
  "components/GeoreferencerModal.jsx": ["Error (m)"],
};

test("across-ground labels read ft in a feet project, in every language, and are untouched elsewhere", () => {
  const locales = Object.fromEntries(["es", "fr", "pt", "ar"].map((l) => [l, JSON.parse(fs.readFileSync(path.join(root, `src/locales/${l}.json`), "utf8"))]));
  for (const key of new Set(Object.values(ACROSS).flat())) {
    for (const [lang, text] of [["en", key], ...Object.entries(locales).map(([l, d]) => [l, d[key]])]) {
      setUnitsProject(FEET);
      const feet = L.acrossLabel(text);
      assert.ok(feet.includes("ft") && !/(?<![\p{L}\p{N}{])[m\u0645](?![\p{L}\p{N}}])/u.test(feet), `${lang} ${feet}`);
      for (const project of [null, ...Object.values(OTHERS)]) { setUnitsProject(project); assert.equal(L.acrossLabel(text), text, `${lang} ${key}`); }
    }
  }
});

test("every across-ground field uses the shared label", () => {
  for (const [f, keys] of Object.entries(ACROSS)) {
    const src = fs.readFileSync(path.join(root, "src", f), "utf8");
    for (const k of keys) {
      const bare = (src.split(`tr("${k}"`).length - 1), wrapped = (src.split(`acrossLabel(tr("${k}"`).length - 1);
      assert.ok(wrapped > 0 && wrapped === bare, `${f} ${k}: ${wrapped} of ${bare}`);
    }
  }
});

test("the equivalent-source grid and the terrain correction, which mix across and up, ask for metres", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  assert.match(read("components/EqsGridBox.jsx"), /metresBlock\(\)/);
  assert.match(read("components/GravityReductionBox.jsx"), /correction === "topo" && metresBlock\(\)/);
});

test("an offset copy along the normal waits for metres; a vertical one is in metres already", async () => {
  const tried = async (project, mode) => {
    setUnitsProject(project);
    const notices = []; let read = 0;
    await L.makeOffsetSurface({ offsetIn: { s1: { d: "5", mode } }, surfaceWorldMesh: () => { read++; return null; }, setNotices: (f) => notices.push(...f([])) }, { id: "s1" });
    return { read, said: notices.map(textOf) };
  };
  assert.deepEqual(await tried(FEET, "normal"), { read: 0, said: [REASON] });
  assert.deepEqual(await tried(FEET, "vertical"), { read: 1, said: [] });
  for (const [name, project] of Object.entries(OTHERS)) assert.deepEqual(await tried(project, "normal"), { read: 1, said: [] }, name);
});

test("the sculpt brush, a 3D distance, waits for metres", () => {
  const panel = (project) => { setUnitsProject(project); return renderToStaticMarkup(React.createElement(L.SculptPanel, { surface: { id: "s1" }, sculpt: { targetId: null, historyDepth: 0 } })); };
  assert.match(panel(FEET), /<button[^>]*disabled=""/);
  assert.ok(panel(FEET).includes(REASON));
  for (const [name, project] of Object.entries(OTHERS)) {
    assert.ok(!/disabled=""/.test(panel(project)), name);
    assert.ok(!panel(project).includes(REASON), name);
  }
  assert.match(fs.readFileSync(path.join(root, "src/lib/sculptActions.js"), "utf8"), /export function begin\(c, id\) \{[^\n]*\s*const \{[^}]*\} = c;\s*if \(metresBlock\(\)\)/);
});

test("the surface query reads along the hole's path, so it waits for metres; model values along holes too", async () => {
  const stubStore = { name: "stub-store", setup(b) {
    b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => ({});", loader: "js" }));
  } };
  const q = path.join(dir, "query.mjs");
  fs.writeFileSync(q, (await build({ stdin: { contents: 'export { default as SurfaceQueryModal } from "./src/components/SurfaceQueryModal.jsx"; export { setUnitsProject } from "./src/lib/metreUnits.js"; export { installEpsgRegistry } from "./src/lib/crsDefs.js";', resolveDir: root, loader: "js" },
    bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore], external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" })).outputFiles[0].text);
  const Q = await import(pathToFileURL(q).href);
  Q.installEpsgRegistry(JSON.parse(fs.readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));
  const shell = { id: "s1", name: "Shell", positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
  const open = (project) => { Q.setUnitsProject(project); return renderToStaticMarkup(React.createElement(Q.SurfaceQueryModal, { surfaces: [shell], onClose() {} })); };
  assert.ok(open(FEET).includes(REASON));
  assert.ok(!open(FEET).includes("Sweep"));
  for (const [name, project] of Object.entries(OTHERS)) { assert.ok(!open(project).includes(REASON), name); assert.ok(open(project).includes("Sweep"), name); }
  const geo = geophysicsSource();
  assert.match(geo, /const evaluateOnHoles = async \(model\) => \{\n\s*if \(evaluatingRef\.current\) return;\n\s*if \(metresBlock\(\)\)/);
});
