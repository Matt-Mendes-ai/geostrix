// TASKS.csv #5731 — the project an import belongs to is taken at the click. The pipeline's body is loaded on first use and runs a tick or more after
// Import: a project shown in between was taken for the file's own, or the file was dropped without a word. And a mapping window taken down by the
// switch said nothing for one file. The hook is run here with React, the store and the pipeline body stood in.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = mkTemp(path.join(os.tmpdir(), "gs5731c-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const fake = {
  react: "export const useState = (v) => [v, () => {}]; export const useRef = (v) => ({ current: v }); export const useCallback = (f) => f; export const useEffect = () => {};",
  "store.jsx": "export const useStore = () => ({});",
  "leaveGuard.js": "export const useProjectDraft = (w, discard) => { globalThis.__discard = discard; };",
  "menuRequests.js": "export const useModuleAction = () => {};",
  "importPipelineImpl.js": "export const makeImportPipeline = (ctx, h) => globalThis.__body(ctx, h);",
};
const stubs = { name: "fakes", setup(b) {
  b.onResolve({ filter: /(^react$|store\.jsx$|leaveGuard\.js$|menuRequests\.js$|importPipelineImpl\.js$)/ }, (a) => ({ path: a.path.split("/").pop(), namespace: "fake" }));
  b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ contents: fake[a.path], loader: "js" }));
} };
async function hook() {
  const { build } = await import("esbuild");
  const out = path.join(dir, "hook.mjs");
  await build({ entryPoints: [path.join(here, "..", "src", "modules", "viewer", "useImportPipeline.js")], bundle: true, outfile: out, format: "esm", platform: "node", logLevel: "silent", plugins: [stubs] });
  return import(pathToFileURL(out).href);
}

const { importBatch } = await import("../src/lib/importBatch.js");
const LEFT = "Another project was opened: what was still waiting to be imported was left out.";
function viewer(useImportPipeline, importModal) {
  const state = { project: "A", said: [], at: null };
  const startBatch = () => { const mine = state.project; return importBatch(() => state.project === mine, (text) => state.said.push(text)); };
  globalThis.__body = () => ({ commitImport: async (at) => { state.at = at; }, processImportQueue: async () => {} });
  const ctx = { importModal, startBatch, setImportModal: () => {}, setNotices: () => {}, importStateRef: { current: {} } };
  const api = useImportPipeline(ctx);
  return { state, api, ctx, discard: globalThis.__discard };
}

test("#5731 Import pressed, another project shown before the body runs: the commit is told which project the click was in", async () => {
  const { useImportPipeline } = await hook();
  const { state, api } = viewer(useImportPipeline, { fileName: "syn.csv" });
  const done = api.commitImport();
  state.project = "C";
  await done;
  assert.ok(state.at?.gone, "the project is taken at the click");
  assert.equal(state.at.gone(state.at.several), true);
  assert.deepEqual(state.said, [LEFT]);
});

test("#5731 a tab switch takes the window down before the project changes: the commit still has the file", async () => {
  const { useImportPipeline } = await hook();
  const modal = { fileName: "syn.csv" };
  const { state, api, ctx } = viewer(useImportPipeline, modal);
  const done = api.commitImport();
  ctx.importModal = null; // the switch's first step
  await done;
  assert.equal(state.at.modal, modal);
  assert.equal(state.at.gone(), false, "the project has not changed yet: the file goes into it");
});

test("#5731 one file's window taken down by a switch says so; during its own commit it does not", async () => {
  const { useImportPipeline } = await hook();
  const open = viewer(useImportPipeline, { fileName: "syn.csv" });
  open.discard();
  assert.deepEqual(open.state.said, [LEFT]);
  const nothing = viewer(useImportPipeline, null);
  nothing.discard();
  assert.deepEqual(nothing.state.said, []);
  const busy = viewer(useImportPipeline, { fileName: "syn.csv" });
  const done = busy.api.commitImport(); // pressed: the commit says for itself what became of the file
  busy.discard();
  assert.deepEqual(busy.state.said, []);
  await done;
});
