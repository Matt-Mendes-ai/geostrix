// TASKS.csv #5924 (review of 2026-12-27) — a map whose contacts are not searched (extractMapContacts tooLarge, #5886) says so in Model from map, Explicit surface and the trends helper;
// an implicit surface says when the mapped contact chosen for it gave no points, and records it only when it was used. Made-up squares.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { mapContactPairs, mapSearchRefused } from "../src/lib/explicitMapLines.js";
import { suggestPileOrder } from "../src/lib/pileOrder.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.assign(globalThis, { window: globalThis, addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-said5924-")), out = path.join(dir, "m.mjs");
test.after(() => rmSync(dir, { recursive: true, force: true }));
const stand = { name: "stand-ins", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => globalThis.__store; export const useSetTaskProgress = () => () => {};", loader: "js" }));
  b.onLoad({ filter: /desktopJobs\.js$/ }, (a) => ({ contents: readFileSync(a.path, "utf8").replace("export async function pythonImplicitModel(extent, surfaces, opts = {}) {", (s) => `${s} if (globalThis.__engine) return globalThis.__engine(extent, surfaces, opts);`), loader: "jsx" }));
} };
writeFileSync(out, (await build({ stdin: { contents: 'export { default as MapModel } from "./src/components/MapModelPanel.jsx"; export { default as Explicit } from "./src/components/ExplicitSurfacePanel.jsx"; export { default as Trend } from "./src/modules/viewer/TrendHelper.jsx"; export { createModellingRuns } from "./src/modules/viewer/modellingRuns.js";', resolveDir: root, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stand], external: ["react", "react-dom", "react/jsx-runtime", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" },
  logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })).outputFiles[0].contents);
const M = await import(pathToFileURL(out)), h = React.createElement;

const square = (unit, x, y, w, hgt = w) => ({ attributes: { UNIT: unit }, parts: [[[x, y], [x + w, y], [x + w, y + hgt], [x, y + hgt], [x, y]]] });
const layerOf = (features) => ({ id: "map", name: "Map", geomType: "polygon", styleField: "UNIT", fields: ["UNIT"], features, categories: [] });
const good = layerOf([square("A", 0, 0, 200), square("B", 200, 0, 200)]), huge = layerOf([square("A", 0, 0, 1e12), square("B", 1e12, 0, 1e12)]);
const terrain = { gridW: 2, gridH: 2, bbox: [-1000, -1000, 1000, 1000], elevations: [500, 500, 500, 500] };
const TOO = "Map too large: check its coordinates.";
const words = (r) => r.findAll((n) => typeof n.type === "string").flatMap((n) => n.children.filter((c) => typeof c === "string"));
const draw = (node) => { let r; act(() => { r = TestRenderer.create(node); }); return r.root; };

test("#5924 the reason comes back with the empty list: the order of the units, the explicit surface's pairs", () => {
  assert.equal(suggestPileOrder({ layer: huge, field: "UNIT", groundAt: () => 0 }).tooLarge, "map"); assert.equal(suggestPileOrder({ layer: good, field: "UNIT", groundAt: () => 0 }).tooLarge, null);
  assert.deepEqual([mapContactPairs(huge, "UNIT").length, mapSearchRefused(huge, "UNIT"), mapSearchRefused(good, "UNIT"), mapSearchRefused(null, "UNIT")], [0, "map", null, null]);
});

test("#5924 Model from map, Explicit surface and the trends helper say why there is no contact, and only then", () => {
  globalThis.__store = new Proxy({ collars: [], survey: [], layers: {}, project: {}, modellingCodes: null }, { get: (t, k) => (k in t ? t[k] : undefined) });
  const nothing = () => {}, none = [], defs = [{ id: "d", name: "S", picks: [], lines: [], sections: [], mapContacts: [] }];
  const panes = { "Model from map": (l) => h(M.MapModel, { mapLayers: [l], surfaceStructures: [], terrain, onRun: nothing, lithoRows: [] }),
    "Explicit surface": (l) => h(M.Explicit, { surfaces: none, sectionImages: none, loggedUnits: none, defs, setDefs: nothing, sections: none, terrain, mapLayers: l.list, surfaceStructures: none, unitChoices: none, setPickFor: nothing, setSnap: nothing, snap: {}, scene: new Proxy({ litho: [], structure: [], setSurfaces: nothing }, { get: (t, k) => (k in t ? t[k] : (t[k] = { current: null })) }), onRemove: nothing, askPrompt: nothing, pBtn: {}, smallSel: {}, numInput: {} }),
    "Trends helper": (l) => h(M.Trend, { structuralTrends: {}, setStructuralTrends: nothing, sceneRef: { current: null }, camState: { current: null }, mapLayers: [l] }) };
  for (const [name, pane] of Object.entries(panes)) for (const [l, times] of [[huge, 1], [good, 0]]) { l.list = [l]; // the lists keep their identity, as in the app
    const r = draw(pane(l)), look = r.findAllByType("button").find((b) => b.children.includes("Look at my data")); if (look) act(() => look.props.onClick());
    assert.equal(words(r).filter((w) => w === TOO).length, times, `${name}, ${times ? "too large" : "a good map"}`);
  }
});

// ---- the run: four holes with a unit below 20 m, and the mapped contact of A and B
const collars = [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y], i) => ({ hole_id: `DH-${i}`, x, y, z: 500, length: 60 }));
const litho = collars.flatMap((c) => [{ hole_id: c.hole_id, from: 0, to: 20, value: "SHL" }, { hole_id: c.hole_id, from: 20, to: 60, value: "SST" }]);
const traces = collars.map((c) => ({ hole_id: c.hole_id, pts: [0, 60].map((md) => ({ md, x: c.x, y: 500 - md, z: -c.y })), wx: [c.x, c.x], wy: [c.y, c.y], wz: [500, 440] }));
globalThis.__engine = async (extent, surfaces) => ({ ok: true, surfaces: surfaces.map((s) => ({ name: s.name, vertices: [[0, 0, 480], [100, 0, 480], [100, 100, 480], [0, 100, 480]], faces: [[0, 1, 2], [0, 2, 3]] })) });
async function run(points, more = {}) {
  const got = { said: [], surfaces: [] }, mapConstraint = { layerId: "map", contactKey: "A|B", units: ["A", "B"], classes: ["bedding"], radius: 500, tolerance: 2 };
  const base = { collars, survey: [], assays: [], assayElements: [], layers: { litho }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null, sections: [], tracesRef: { current: traces }, excludedIntercepts: [], softIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature",
    setNotices: (f) => { got.said = typeof f === "function" ? f(got.said) : f; }, setImplicitSurfaces: (f) => { got.surfaces = typeof f === "function" ? f(got.surfaces) : f; }, implicitGroupRef: { current: { add() {}, remove() {}, children: [] } }, implicitMeshesRef: { current: {} }, importStateRef: { current: {} }, originRef: { current: { x: 0, y: 0, z: 0 } },
    apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), trendWarp: () => ({ enabled: false }), isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])), resolveLithoTarget: (v) => v,
    filterBySearchSupport: (p) => p, searchEllipsoid: { enabled: false }, anisotropy: { enabled: false }, filterRowsByDomain: (r) => r, filterRowsBySearchEllipsoid: (r) => r, structureRowsToOrientations: () => [], structureTypesForContacts: [], surfaceOrientationsNear: () => [], mapConstraint, mapContactWorldPoints: () => points, mapLayers: [good], epsg: 28355, ...more };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  await M.createModellingRuns(ctx, { current: {} }).runImplicitModel("SST");
  return { said: got.said.map((n) => String(n?.text ?? n?.message ?? n)), surface: got.surfaces[0] };
}
const NOT = "Mapped contact A | B not used: it gives no points.";

test("#5924 an implicit surface records the mapped contact when its points were used", async () => {
  const r = await run([[200, 0, 500], [200, 50, 500], [200, 100, 500]]);
  assert.ok(r.surface, r.said.join(" / ")); assert.deepEqual(r.surface.params.surfaceMapContact, { units: ["A", "B"], classes: ["bedding"], radiusM: 500 }); assert.ok(!r.said.includes(NOT));
});

test("#5924 with no points from it the run says so, with the reason when the map was not searched, and does not record it", async () => {
  for (const [more, why] of [[{}, null], [{ mapLayers: [huge] }, TOO], [{ mapLayers: [] }, null]]) {
    const r = await run([], more);
    assert.ok(r.surface, r.said.join(" / ")); assert.equal(r.surface.params.surfaceMapContact, undefined, "not recorded"); assert.equal(r.said.filter((s) => s === NOT).length, 1); assert.equal(r.said.includes(TOO), why != null);
  }
  const none = await run([], { mapConstraint: null }); assert.ok(!none.said.some((s) => /Mapped contact/.test(s)), "no contact chosen: nothing said");
});
