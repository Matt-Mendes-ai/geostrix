// TASKS.csv #5400 — a downhole log big enough to be read into typed columns (a CSV of 20 MB or more, lib/logOnRead.js), imported with Units =
// Feet, went in unconverted: released from v0.1.114. The dialog's Import is run here on such a log, through the pipeline itself.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseTableText } from "../src/lib/tabular.js";
import { logReadSpec } from "../src/lib/logOnRead.js";

// the pipeline imports .jsx (the store), so it is bundled for Node
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = mkTemp(path.join(os.tmpdir(), "gs5400-"));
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

const N = 2000, FOOT = 0.3048;
// A log is read into typed columns only under a plain depth name ("Depth", "DEPT"; never "depth_ft"), so its feet come from the person's
// choice or from a row of units under the header
const text = ["hole_id,depth,gamma_api", ...Array.from({ length: N }, (_, i) => `SYN-U-01,${((i + 1) * 656 / N).toFixed(3)},${40 + (i % 90)}.5`)].join("\n");

test("#5400 a feet log read into typed columns is converted when it is imported", async () => {
  const { makeImportPipeline } = await pipeline();
  const sample = parseTableText(text);
  const mapping = { hole_id: "hole_id", depth: "depth" };
  const spec = logReadSpec(sample.headers, sample.rows, mapping);
  assert.ok(spec, "the file is read as a log");
  const typed = parseTableText(text, { logRead: spec });
  assert.ok(typed.logTable, "typed columns, as for a file of 20 MB");
  for (const [units, rowUnits] of [["ft"], [undefined, { depth: "ft" }]]) { // chosen by hand (the released fault), and read from the units row
    let layers = [];
    const noop = () => {};
    const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
    const project = { name: "Synthetic", epsg: 26909, crsSet: true };
    const importModal = { target: "custom", headers: sample.headers, mapping, allRows: typed.rows.slice(0, 50), logTable: typed.logTable, file: new File([text], "log.csv"), fileName: "log.csv", units, rowUnits };
    const ctx = any({ startBatch: () => () => false /* #5436 */, importModal, project, collars: [], importStateRef: { current: { collars: [], layers: {}, project } }, layerGroupsRef: { current: {} },
      sceneRef: { current: { getObjectByName: () => ({ add: noop }) } }, setCustomLayers: (f) => { layers = f(layers); }, setNotices: noop });
    const h = any({ commitBusyRef: { current: false }, importQueueRef: { current: [] }, importQueueTotalRef: { current: 0 }, importActiveRef: { current: false },
      assayHandoffRef: { current: [] }, surfaceHandoffRef: { current: new Set() }, queueLogRef: { current: [] }, batchRowsRef: { current: null }, viewerUiState: {} });
    await makeImportPipeline(ctx, h).commitImport();
    assert.equal(layers.length, 1, `one layer (${units})`);
    const deepest = Math.max(...Array.from(layers[0].rows, (r) => r.depth));
    assert.ok(Math.abs(deepest - 656 * FOOT) < 0.01, `deepest ${deepest} m (${units})`);
  }
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
