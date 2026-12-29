// TASKS.csv #5749 — the import pipeline bundled for Node, and several files dropped at once run through its queue. drop(files, start) -> what went in, what was asked and what was said
import { mkTemp } from "./mkTemp.mjs"; // #5782
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "modules", "viewer", "importPipelineImpl.js");
const assets = { name: "assets", setup(b) {
  b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
} };
let made = null;
export const pipeline = () => (made ||= (async () => {
  const { build } = await import("esbuild"), dir = mkTemp(path.join(os.tmpdir(), "gsimport-")), out = path.join(dir, "pipeline.mjs");
  process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
  await build({ entryPoints: [src], bundle: true, outfile: out, format: "esm", platform: "node", jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", plugins: [assets],
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
  return import(pathToFileURL(out).href);
})());

const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => {}) });
export async function runImport(start, act) {
  const { makeImportPipeline } = await pipeline();
  const S = { collars: [], survey: [], layers: {}, customLayers: [], notices: [], asked: [], project: { name: "Synthetic", epsg: 26909, crsSet: true }, queue: [], modal: null, ...start };
  const up = (k) => (f) => { S[k] = typeof f === "function" ? f(S[k]) : f; };
  const ref = { get current() { return S; }, set current(v) { Object.assign(S, v); } };
  const base = { startBatch: () => () => false, importModal: S.modal, project: S.project, collars: S.collars, survey: S.survey, layers: S.layers, customLayers: S.customLayers, importStateRef: ref, layerGroupsRef: { current: {} },
    sceneRef: { current: { getObjectByName: () => ({ add() {} }) } }, setCollars: up("collars"), setSurvey: up("survey"), setLayers: up("layers"), setCustomLayers: up("customLayers"), setNotices: up("notices"),
    setImportModal: (m) => { if (m && typeof m === "object") S.asked.push(m); } };
  const h = any({ commitBusyRef: { current: false }, importQueueRef: { current: S.queue }, importQueueTotalRef: { current: S.queue.length }, importActiveRef: { current: S.queue.length > 0 },
    assayHandoffRef: { current: [] }, surfaceHandoffRef: { current: new Set() }, queueLogRef: { current: [] }, batchRowsRef: { current: null }, viewerUiState: {} });
  Object.assign(base, start.base); Object.assign(h, start.base); // what a test stands in for: addBoundary, addRaster … (#6051)
  await act(makeImportPipeline(any(base), h), S, (modal) => makeImportPipeline(any({ ...base, importModal: modal }), h)); // the third: the pipeline while that dialog is open
  return S;
}
export const said = (S) => S.notices.map((n) => (typeof n === "string" ? n : `${n.message ?? n.text ?? ""} ${n.more ?? ""}`)).join("\n");
// files: { "litho.csv": "text" }. The queue runs on timers: wait until `done` says so (what it looks for is then asserted by the test), 8 s at most
// answer: what the person changes in each dialog before Import (TASKS.csv #5771)
export const drop = (files, start, done, answer = null) => runImport({ queue: Object.entries(files).map(([name, text]) => new File([text], name)), ...start }, async (P, S, withDialog) => {
  P.processImportQueue();
  for (let i = 0, answered = 0; i < 160 && !done(S); i++) {
    if (answer && S.asked.length > answered) { const modal = S.asked[answered++]; await withDialog({ ...modal, ...answer(modal) }).commitImport(); }
    await new Promise((r) => setTimeout(r, 50));
  }
  await new Promise((r) => setTimeout(r, 150));
});
