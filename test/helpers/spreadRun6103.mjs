// TASKS.csv #6103 — "Build with spread" through the real run (modellingRuns.js) with a stand-in for the engine that labels its block as the engine does: [null, unit], the unit's
// name on everything UNDER its one surface (python-sidecar/app/main.py). A flat contact `depth` m below flat ground on made-up holes, so every volume can be worked out by hand.
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./mkTemp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
export async function spreadRuns(root0 = root) {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  const cache = path.join(root, "node_modules/.cache"); mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-spread6103-")), out = path.join(dir, "m.mjs");
  const stand = { name: "engine", setup(b) { b.onLoad({ filter: /desktopJobs\.js$/ }, (a) => ({ contents: readFileSync(a.path, "utf8").replace("export async function pythonImplicitModel(extent, surfaces, opts = {}) {", (s) => `${s} if (globalThis.__engine6103) return globalThis.__engine6103(extent, surfaces, opts);`), loader: "jsx" })); } };
  writeFileSync(out, (await build({ entryPoints: [path.join(root0, "src/modules/viewer/modellingRuns.js")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stand], external: ["react", "react-dom", "react/jsx-runtime", "three"],
    loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' }, banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })).outputFiles[0].contents);
  const { createModellingRuns } = await import(pathToFileURL(out));
  return { run: (o) => run(createModellingRuns, o), done: () => rmSync(dir, { recursive: true, force: true }) };
}

globalThis.__engine6103 = async (extent, surfaces, { resolution: [nx, ny, nz] }) => {
  const s = surfaces[0], z = s.points.reduce((t, p) => t + p.z, 0) / s.points.length, [x0, x1, y0, y1, z0, z1] = extent, ids = new Array(nx * ny * nz);
  for (let i = 0; i < ids.length; i++) ids[i] = z0 + ((i % nz) + 0.5) * ((z1 - z0) / nz) < z ? 2 : 1;
  return { ok: true, surfaces: [{ name: s.name, vertices: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], faces: [[0, 1, 2], [0, 2, 3]] }], block: { extent, resolution: [nx, ny, nz], ids, labels: [null, s.name] } };
};

// unit: the unit modelled; above / below: what is logged either side of the contact at `depth`; length: the holes' (a longer one makes a deeper box); terrain: its flat level, or null
export async function run(createModellingRuns, { unit, above, below, depth = 12, length = 100, terrain = null, clip = true, underground = false, trend = { enabled: false }, sigma = 12, ground = 500 }) {
  const collars = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => ({ hole_id: `DH-${i}${j}`, x: i * 100, y: j * 100, z: underground ? ground - (i * 4 + j) * 8 : ground, length })));
  const litho = collars.flatMap((c) => [{ hole_id: c.hole_id, from: 0, to: depth, value: above }, { hole_id: c.hole_id, from: depth, to: length, value: below }]);
  const traces = collars.map((c) => ({ hole_id: c.hole_id, pts: [0, length].map((md) => ({ md, x: c.x, y: c.z - md, z: -c.y })), wx: [c.x, c.x], wy: [c.y, c.y], wz: [c.z, c.z - length] }));
  const got = { said: [], surfaces: [], voxels: [] };
  const base = { collars, survey: [], assays: [], assayElements: [], layers: { litho }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null, sections: [], tracesRef: { current: traces }, excludedIntercepts: [], softIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature",
    setNotices: (f) => { got.said = typeof f === "function" ? f(got.said) : f; }, setImplicitSurfaces: (f) => { got.surfaces = typeof f === "function" ? f(got.surfaces) : f; }, addVoxelModel: (m) => { got.voxels.push(m); return `v${got.voxels.length}`; }, setLastLithBlock: (b) => { got.block = b; },
    implicitGroupRef: { current: { add() {}, remove() {}, children: [] } }, implicitMeshesRef: { current: {} }, importStateRef: { current: { layers: { litho } } }, originRef: { current: { x: 0, y: 0, z: 0 } }, terrainForClipRef: { current: terrain == null ? null : { gridW: 2, gridH: 2, bbox: [-3000, -3000, 5000, 5000], elevations: [terrain, terrain, terrain, terrain] } }, clipToTopo: clip,
    apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), trendWarp: () => trend, isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", modelResolution: 50, visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])), resolveLithoTarget: (v) => v,
    filterBySearchSupport: (p) => p, searchEllipsoid: { enabled: false }, anisotropy: { enabled: false }, filterRowsByDomain: (r) => r, filterRowsBySearchEllipsoid: (r) => r, structureRowsToOrientations: () => [], structureTypesForContacts: [], surfaceOrientationsNear: () => [], mapLayers: [], epsg: 28355 };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  await createModellingRuns(ctx, { current: {} }).runImplicitModel(unit, { ensemble: { n: 6, sigmaPos: sigma, sigmaDeg: 0, budgetS: 300, seed: 7 } });
  const said = got.said.map((n) => String(n?.text ?? n?.message ?? n)), by = (re) => got.voxels.find((m) => re.test(m.name));
  return { said, surfaces: got.surfaces, block: got.block, p: by(/^P\(/), entropy: by(/^Entropy/), models: got.voxels.map((m) => m.name), uncertain: said.find((s) => /of the model box changes unit/.test(s)) || "", check: said.find((s) => /^Model check/.test(s)) || "" };
}
