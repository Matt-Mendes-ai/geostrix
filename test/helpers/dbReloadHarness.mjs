// The import pipeline bundled for Node over a mocked database: the project is held in a plain object, the in-app question answered by the test.
// Used by test/dbReload5406.test.mjs and test/dbReloadLayers5409.test.mjs.
import { mkTemp } from "./mkTemp.mjs"; // #5782
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { importBatch } from "../../src/lib/importBatch.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = mkTemp(path.join(os.tmpdir(), "gs5406-"));
export const tables = {}; // name -> rows: what the mocked database holds
let cursor = []; // a table past one chunk is read through a cursor
const tableIn = (sql) => tables[Object.keys(tables).find((t) => sql.includes(`"${t}"`))] || [];
globalThis.window = { desktop: { dbLiveQuery: async (id, sql) => {
  if (/^(BEGIN|ROLLBACK|CLOSE)/i.test(sql)) return { ok: true, rows: [], fields: [] };
  if (/^DECLARE/i.test(sql)) { cursor = tableIn(sql).slice(); return { ok: true, rows: [], fields: [] }; }
  const fetch = /^FETCH FORWARD (\d+)/i.exec(sql), rows = fetch ? cursor.splice(0, Number(fetch[1])) : tableIn(sql);
  if (/COUNT/i.test(sql)) return { ok: true, rows: [{ n: rows.length }], fields: ["n"] };
  return { ok: true, rows: rows.map((r) => ({ ...r })), fields: Object.keys(rows[0] || {}) };
} } };

export const asks = { said: [], answer: false }; // the in-app question, answered by the test
globalThis.__asks5406 = asks;
const stubs = { name: "assets", setup(b) {
  // the test reads which layers the pipeline asked to start hidden: one copy of the module, shared with the test
  b.onResolve({ filter: /sampleLithOnly\.js$/ }, () => ({ path: pathToFileURL(path.join(here, "..", "..", "src", "lib", "sampleLithOnly.js")).href, external: true }));
  b.onResolve({ filter: /confirmDialog\.js$/ }, () => ({ path: "confirm", namespace: "ask" }));
  b.onLoad({ filter: /.*/, namespace: "ask" }, () => ({ loader: "js", contents: 'export const askConfirm = async (m) => { globalThis.__asks5406.said.push(m); return globalThis.__asks5406.answer; }; export const askChoice = async () => null; export const takeDownQuestions = () => {}; export const onTakeDown = () => () => {}; export const hostMayAppear = () => {}; export const askText = async () => null; export const askAlert = async () => {};' }));
  b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
} };
const out = path.join(dir, "pipeline.mjs");
await build({ entryPoints: [path.join(here, "..", "..", "src", "modules", "viewer", "importPipelineImpl.js")], bundle: true, outfile: out, format: "esm", platform: "node",
  jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubs], banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
let launches = 0;
const launch = () => import(`${pathToFileURL(out).href}?${launches++}`); // a new copy, as after a restart: nothing loaded on demand yet
export const cleanUp = () => fs.rmSync(dir, { recursive: true, force: true });

// a project held the way the store holds it, and the pipeline over it. state.moved: another project is shown (#5436); state.said: what a batch said
export async function app(start = {}) {
  const { makeImportPipeline } = await launch();
  const state = { collars: [], survey: [], layers: {}, customLayers: [], customVisible: {}, project: { name: "Synthetic", epsg: 26909, crsSet: true }, dbImports: [], notices: [], mapLayers: [], voxelModels: [], said: [], ...start };
  const noop = () => {};
  const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
  const set = (key) => (f) => { state[key] = typeof f === "function" ? f(state[key]) : f; };
  const importStateRef = { get current() { return { collars: state.collars, survey: state.survey, layers: state.layers, customLayers: state.viewLayers ?? state.customLayers /* #5729: what the view shows may not be the list written */, project: state.project, mapLayers: state.mapLayers, addMapLayer: (l) => state.mapLayers.push(l) }; }, set current(v) { state.project = v.project; } };
  const run = (importModal) => {
    const ctx = any({ startBatch: () => { const at = state.moved || 0; return importBatch(() => (state.moved || 0) === at, (t) => state.said.push(t)); }, addMapLayer: (l) => state.mapLayers.push(l), importModal, project: state.project, collars: state.collars, dbImports: state.dbImports, importStateRef, layerGroupsRef: { current: {} },
      sceneRef: { current: { getObjectByName: () => ({ add: noop }) } }, setCollars: set("collars"), setSurvey: set("survey"), setLayers: set("layers"), setDbImports: set("dbImports"), setCustomLayers: set("customLayers"), setCustomVisible: set("customVisible"), setNotices: set("notices"),
      connectDb: async () => ({ ok: true, id: "live" }), dbConnections: [{ name: "syn", engine: "postgres" }] });
    const h = any({ commitBusyRef: { current: false }, importQueueRef: { current: [] }, importQueueTotalRef: { current: 0 }, importActiveRef: { current: false },
      assayHandoffRef: { current: [] }, surfaceHandoffRef: { current: new Set() }, queueLogRef: { current: [] }, batchRowsRef: { current: null }, viewerUiState: {}, addVoxelModel: (m) => state.voxelModels.push(m) });
    return makeImportPipeline(ctx, h);
  };
  return { state, dialogImport: (modal) => run(modal).commitImport(), reload: () => run(null).reloadDbImports(), drop: (files) => run(null).handleDrop({ preventDefault() {}, dataTransfer: { files } }) };
}
export const asked = (table, target, mapping, choices) => ({ target, mapping, headers: Object.keys(tables[table][0]), allRows: tables[table].map((r) => ({ ...r })), fileName: `db:${table}`,
  dbSource: { profile: "syn", schema: "public", table }, ...choices });
