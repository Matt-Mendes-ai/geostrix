// TASKS.csv #5731 — a CSV layer import was dropped without a word when the project tab was switched at once after Import: the commit's own
// check kept quiet for a file from the queue (Add data, a drop), and the queue says nothing for a single file. The commit is run here on the
// pipeline itself with another project shown.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { importBatch } from "../src/lib/importBatch.js";

// the pipeline imports .jsx (the store), so it is bundled for Node
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = mkTemp(path.join(os.tmpdir(), "gs5731-"));
const stubs = { name: "assets", setup(b) {
  b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
} };
async function pipeline() {
  const { build } = await import("esbuild");
  const out = path.join(dir, "pipeline.mjs");
  await build({ entryPoints: [path.join(here, "..", "src", "modules", "viewer", "importPipelineImpl.js")], bundle: true, outfile: out, format: "esm", platform: "node",
    jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubs], banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
  return import(pathToFileURL(out).href);
}
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const LEFT = "Another project was opened: what was still waiting to be imported was left out.";

// Import pressed on an open mapping window, and another project shown before the file was written
async function pressImport(makeImportPipeline, { queued, files }) {
  let layers = [];
  const said = [], noop = () => {};
  const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
  const project = { name: "Synthetic", epsg: 26909, crsSet: true };
  const rows = [{ hole_id: "SYN-1", depth: "5", value: "A" }];
  const importModal = { target: "custom", headers: ["hole_id", "depth", "value"], mapping: { hole_id: "hole_id", depth: "depth", value: "value" }, allRows: rows,
    file: new File(["x"], "syn.csv"), fileName: "syn.csv" };
  const ctx = any({ startBatch: () => importBatch(() => false, (text) => said.push(text)), importModal, project, collars: [], importStateRef: { current: { collars: [], layers: {}, project } },
    setCustomLayers: (f) => { layers = f(layers); }, setNotices: noop });
  const h = any({ commitBusyRef: { current: false }, importQueueRef: { current: [] }, importQueueTotalRef: { current: files }, importActiveRef: { current: queued },
    assayHandoffRef: { current: [] }, surfaceHandoffRef: { current: new Set() }, queueLogRef: { current: [] }, batchRowsRef: { current: null }, viewerUiState: {} });
  await makeImportPipeline(ctx, h).commitImport();
  return { layers, said };
}

test("#5731 a single file from Add data or a drop, another project shown at once after Import: not added, and said", async () => {
  const { makeImportPipeline } = await pipeline();
  const one = await pressImport(makeImportPipeline, { queued: true, files: 1 });
  assert.equal(one.layers.length, 0, "nothing goes into the project now shown");
  assert.deepEqual(one.said, [LEFT]);
  const chosen = await pressImport(makeImportPipeline, { queued: false, files: 0 }); // + Add CSV layer: not from the queue
  assert.deepEqual(chosen.said, [LEFT]);
  const several = await pressImport(makeImportPipeline, { queued: true, files: 3 });
  assert.deepEqual(several.said, [], "several files: the queue says it, with its counts, as the switch is made");
});

test("#5731 the window was already taken down when the commit ran: still said", async () => {
  const { makeImportPipeline } = await pipeline();
  const said = [], noop = () => {};
  const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
  const gone = importBatch(() => false, (text) => said.push(text));
  await makeImportPipeline(any({ importModal: null, project: {}, importStateRef: { current: {} } }), any({ commitBusyRef: { current: false }, importQueueRef: { current: [] }, viewerUiState: {} })).commitImport({ gone, several: false });
  assert.deepEqual(said, [LEFT]);
});
