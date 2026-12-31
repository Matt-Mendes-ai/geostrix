// A Strat. stack run (or an Implicit surface run: more.tool "implicit", units one unit) in Node, up to the request it would send to the engine (TASKS.csv #6109, #6114): the real run code on 55 made-up vertical holes, 900 m of ground,
// a flat unconformity at 650 m over A, B and C, whose tops rise east at 1 in 2. `over` is what lies above it.
import { mkTemp } from "./mkTemp.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { desurveyHole } from "../../src/lib/desurvey.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-stack-run-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: 'export * from "./src/modules/viewer/modellingRuns.js";', resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns } = await import(pathToFileURL(out).href);

export const UNC = 650, COLLAR = 900, BOTTOM = 50, topB = (x) => 350 + 0.5 * x, topC = (x) => 150 + 0.5 * x;
export const collars = [];
for (let i = 0; i < 11; i++) for (let j = 0; j < 5; j++) collars.push({ hole_id: `H${i}_${j}`, x: 50 + 90 * i, y: 100 + 200 * j, z: COLLAR, azimuth: 0, dip: 90, length: COLLAR - BOTTOM });
const traces = collars.map((c) => { const raw = desurveyHole(c, [{ hole_id: c.hole_id, depth: 0, azimuth: 0, dip: 90 }], "minimumCurvature"); return { hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) }; });
// over: [unit, top] pairs above the unconformity, or a function of the collar that gives them; code: renames a unit in the logs
const logs = (over, code = (u) => u) => collars.flatMap((c) => { const at = [...(typeof over === "function" ? over(c) : over)], b = Math.min(UNC, topB(c.x)), k = Math.min(UNC, topC(c.x)); if (b < UNC) at.push(["A", UNC]); if (k < b) at.push(["B", b]); at.push(["C", k]);
  return at.map(([u, z], i) => ({ hole_id: c.hole_id, from: COLLAR - z, to: COLLAR - (at[i + 1]?.[1] ?? BOTTOM), value: code(u) })); });
export const OVB = [["OVERBURDEN", COLLAR]], COVER = [["OVERBURDEN", COLLAR], ["CAP", 850]], CAP = [["CAP", COLLAR]], FULL = [["TUFF", COLLAR], ["CAP", 850]];
export const textOf = (n) => String(n?.text ?? n?.message ?? n);

export async function run(over, units, marks, { tool = "stack", ...more } = {}, code) {
  let request = null, notices = [];
  const layers = { litho: logs(over, code), alt: [], vein: [], structure: [] };
  const base = { collars, survey: [], assays: [], assayElements: [], layers, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null, tracesRef: { current: traces }, excludedIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature",
    setNotices: (f) => { notices = typeof f === "function" ? f(notices) : f; }, setLastImplicitRequest: (r) => { request ??= typeof r === "function" ? r(null) : r; }, apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), originRef: { current: { x: 0, y: 0, z: 0 } }, trendWarp: () => ({ enabled: false }),
    isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])), orientTypes: [], softIntercepts: [], surfaceOrientationsNear: () => [], searchEllipsoid: { enabled: false }, filterRowsByDomain: (rows) => rows, filterRowsBySearchEllipsoid: (rows) => rows,
    resolveLithoTarget: (k) => (k.startsWith("group:") ? null : k), structureRowsToOrientations: () => [], stackFaults: [], stackFaultOffsets: {}, stackBreaks: marks, stackRelation: "erode", askConfirm: async () => false, askChoice: async () => "asis", ...more };
  base.importStateRef = { current: { layers } };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  try { const r = createModellingRuns(ctx, { current: {} }); await (tool === "implicit" ? r.runImplicitModel(units) : r.runStackModel(units, { orderAsked: true })); } catch (e) { if (!request) throw e; /* no engine here: the request was already made */ }
  return { request, said: notices.map(textOf), of: Object.fromEntries((request?.surfaces || []).map((s) => [s.meshName, s])) };
}
