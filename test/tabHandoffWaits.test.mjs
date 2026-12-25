// A file that belongs to another tab (.xyz, lidar, a .inv or UBC mesh and model) dropped with a collar table switched tabs at once: the collar
// import window was left on the hidden 3D View, behind New Project, with nothing saying it waited. The hand-off now waits until the drop's last
// import window is closed.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// the pipeline imports .jsx (the store), so it is bundled for Node
const here = path.dirname(fileURLToPath(import.meta.url));
const dir = mkTemp(path.join(os.tmpdir(), "gs-xyzwait-"));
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

const said = (seen, re) => seen.notices.some((n) => re.test(n.text || String(n)));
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
  assert.ok(said(seen, /line\.xyz: waiting until this import is done/), "said, not silent");
  assert.ok(!said(seen, /unrecognized/), "the .xyz is not counted as skipped");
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
  h.importQueueRef.current = Object.assign([], { later: [{ module: "geophysics", action: "geophysics-drop", payload: {}, files: [xyz()], where: "Geophysics" }] });
  h.assayHandoffRef.current.push(new File(["hole_id,from,to,au\n"], "assays.csv"));
  pipeline.processImportQueue();
  assert.deepEqual(seen.tabs, ["geochem"]);
  assert.deepEqual(sent, ["import-assay-file"]);
  assert.ok(said(seen, /line\.xyz: drop again in Geophysics/));
});

test("Cancel on the last file does not go back to the tab the drop came from over the .xyz", () => {
  const u = fs.readFileSync(path.join(here, "..", "src", "modules", "viewer", "useImportPipeline.js"), "utf8");
  assert.match(u, /if \(importQueueRef\.current\.later\) dropOriginRef\.current = null;[^\n]*\n\s*const back = /);
});

const lidar = (name = "cloud.laz") => new File([new Uint8Array([76, 65, 83, 70, 0, 0])], name);
const inversion = () => new File(["Block inversion\n2\n3\nUniform grid\n10 10 1\n"], "line.inv");
const ubc = () => [new File(["2 2 2\n0 0 0\n10 10\n10 10\n10 10\n"], "mesh.msh"), new File(["1\n2\n3\n4\n5\n6\n7\n8\n"], "model.den")];

for (const [what, files, tab, action, named] of [
  ["a lidar file", () => [lidar()], "maps", "maps-lidar", /cloud\.laz: waiting until this import is done/],
  ["a Res3DInv .inv", () => [inversion()], "geophysics", "geophysics-ubc", /line\.inv: waiting until this import is done/],
  ["a UBC mesh and its model", ubc, "geophysics", "geophysics-ubc", /mesh\.msh, model\.den: waiting until this import is done/],
]) {
  test(`${what} waits while the table's window is open`, async () => {
    const { seen, pipeline } = viewer();
    sent.length = 0;
    await pipeline.handleDrop(drop([table(), ...files()]));
    await until(() => seen.window);
    assert.deepEqual(seen.tabs, [], "the tab stays with the window");
    assert.deepEqual(sent, []);
    assert.ok(said(seen, named), seen.notices.map((n) => n.text || n).join(" | "));
    assert.ok(!said(seen, /opened in|unrecognized/), "nothing says it is open already, or skipped");
    pipeline.processImportQueue();
    assert.deepEqual(seen.tabs, [tab]);
    assert.deepEqual(sent, [action]);
  });
  test(`${what} without a table still goes at once`, async () => {
    const { seen, pipeline } = viewer();
    sent.length = 0;
    await pipeline.handleDrop(drop(files()));
    assert.deepEqual(seen.tabs, [tab]);
    assert.deepEqual(sent, [action]);
  });
}

test("two kinds waiting: one takes the screen, the other is asked for again", async () => {
  const { seen, pipeline } = viewer();
  sent.length = 0;
  await pipeline.handleDrop(drop([table(), lidar(), lidar("second.laz"), xyz()]));
  await until(() => seen.window);
  assert.deepEqual(seen.tabs, []);
  pipeline.processImportQueue();
  assert.deepEqual(seen.tabs, ["geophysics"]);
  assert.deepEqual(sent, ["geophysics-drop"]);
  assert.ok(said(seen, /cloud\.laz: drop again in Maps > Terrain/));
  assert.ok(said(seen, /second\.laz: drop again in Maps > Terrain/), "only the first cloud is handed over");
});

// TASKS.csv #5700 — with no table, two kinds each switched tabs at once: only the last reached its tab, the other's notice said it was opened
test("two kinds and no table: one takes the screen, the other is asked for again, not called opened", async () => {
  const { seen, pipeline } = viewer();
  sent.length = 0;
  await pipeline.handleDrop(drop([inversion(), lidar(), lidar("second.laz"), xyz()]));
  assert.deepEqual(seen.tabs, ["geophysics"]);
  assert.deepEqual(sent, ["geophysics-drop"]);
  assert.ok(said(seen, /line\.inv: drop again in Geophysics > Block models/), seen.notices.map((n) => n.text || n).join(" | "));
  assert.ok(said(seen, /cloud\.laz, second\.laz: drop again in Maps > Terrain/));
  assert.ok(said(seen, /line\.xyz: XYZ point files are read on the Geophysics tab/), "the one that opened says so");
  assert.ok(!said(seen, /inversion, opened|point clouds?, |unrecognized/), "nothing else says it is open, or skipped");
});
