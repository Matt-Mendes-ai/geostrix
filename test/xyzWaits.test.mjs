// An .xyz dropped with a collar table switched to Geophysics at once: the collar import window was left on the hidden 3D View, behind New Project,
// with nothing saying it waited. The .xyz hand-off now waits until the drop's last import window is closed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// the pipeline imports .jsx (the store), so it is bundled for Node
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-xyzwait-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const stubs = { name: "assets", setup(b) {
  b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
} };
const { build } = await import("esbuild");
const out = path.join(dir, "pipeline.mjs");
await build({ entryPoints: [path.join(here, "..", "src", "modules", "viewer", "importPipelineImpl.js")], bundle: true, outfile: out, format: "esm", platform: "node",
  jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubs], banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
const { makeImportPipeline } = await import(pathToFileURL(out).href);

const sent = [];
globalThis.window = new EventTarget();
window.addEventListener("geostrix-module-action", (e) => sent.push(e.detail.action));

const until = async (ok) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(ok(), "timed out"); };
function viewer() {
  const noop = () => {};
  const any = (base) => new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop) });
  const seen = { tabs: [], window: null, notices: [] };
  const project = { name: "Synthetic", epsg: 26909, crsSet: true };
  const ctx = any({ startBatch: () => { const gone = () => false; return gone; }, project, collars: [], importStateRef: { current: { collars: [], layers: {}, project } }, layerGroupsRef: { current: {} },
    goToModule: (m) => seen.tabs.push(m), setImportModal: (m) => { seen.window = m; }, setNotices: (f) => { seen.notices = typeof f === "function" ? f(seen.notices) : f; } });
  const h = any({ commitBusyRef: { current: false }, importQueueRef: { current: [] }, importQueueTotalRef: { current: 0 }, importActiveRef: { current: false },
    assayHandoffRef: { current: [] }, surfaceHandoffRef: { current: new Set() }, queueLogRef: { current: null }, batchRowsRef: { current: null }, viewerUiState: {} });
  return { seen, h, pipeline: makeImportPipeline(ctx, h) };
}
const drop = (files) => ({ preventDefault() {}, dataTransfer: { files } });
// no column a collar table needs: the window asks
const table = () => new File(["name,note\nH1,a\n"], "collars.csv");
const xyz = () => new File(["x y v\n1 2 3\n"], "line.xyz");

test("the .xyz waits while the table's window is open, and goes to Geophysics when it closes", async () => {
  const { seen, h, pipeline } = viewer();
  sent.length = 0;
  await pipeline.handleDrop(drop([table(), xyz()]));
  await until(() => seen.window);
  assert.deepEqual(seen.tabs, [], "the tab stays with the window");
  assert.deepEqual(sent, []);
  assert.ok(seen.notices.some((n) => /after this import/.test(n.text || String(n))), "said, not silent");
  assert.ok(!seen.notices.some((n) => /unrecognized/.test(n.text || String(n))), "the .xyz is not counted as skipped");
  pipeline.processImportQueue(); // what Import and Cancel do
  assert.deepEqual(seen.tabs, ["geophysics"]);
  assert.deepEqual(sent, ["geophysics-drop"]);
  assert.equal(h.importActiveRef.current, false);
});

test("an .xyz alone still goes at once", async () => {
  const { seen, pipeline } = viewer();
  sent.length = 0;
  await pipeline.handleDrop(drop([xyz()]));
  assert.deepEqual(seen.tabs, ["geophysics"]);
  assert.deepEqual(sent, ["geophysics-drop"]);
});

test("with an assay table, Geochem keeps the screen and the .xyz is asked for again", async () => {
  const { seen, h, pipeline } = viewer();
  sent.length = 0;
  h.importQueueRef.current = Object.assign([], { xyz: [xyz()] });
  h.assayHandoffRef.current.push(new File(["hole_id,from,to,au\n"], "assays.csv"));
  pipeline.processImportQueue();
  assert.deepEqual(seen.tabs, ["geochem"]);
  assert.deepEqual(sent, ["import-assay-file"]);
  assert.ok(seen.notices.some((n) => /Drop them there/.test(n.text || String(n))));
});

test("Cancel on the last file does not go back to the tab the drop came from over the .xyz", () => {
  const u = fs.readFileSync(path.join(here, "..", "src", "modules", "viewer", "useImportPipeline.js"), "utf8");
  assert.match(u, /if \(importQueueRef\.current\.xyz\) dropOriginRef\.current = null;[^\n]*\n\s*const back = /);
});
