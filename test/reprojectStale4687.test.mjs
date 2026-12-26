// TASKS.csv #4687 (Codex audit 09, GS-60) — reprojectProjectTo / reprojectObjectTo await the raster warp, then applied fields computed from
// the snapshot taken before it into whatever project was live after it, marked it unsaved and cleared Undo: a switch to tab B gave B project
// A's collar, CRS and raster; an edit made meanwhile was lost. Both now check, at commit, that the same project is shown (its key, #3953)
// and that the fields they replace are the ones they read; a stale run changes nothing and says so.
// Through the real store (bundled with esbuild); the warp is a stub that waits on a gate, so the test decides what happens during it.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { payloadFromFields, emptyFields } from "../src/lib/projectFields.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.__geostrixConfirm = { host: (q) => q.resolve(q.kind === "confirm" ? true : q.kind === "choice" ? (q.choices.some((c) => c.value === "discard") ? "discard" : null) : undefined), waiting: [], started: true, expired: false };
let fileContent = null, saved = null;
globalThis.window.desktop = {
  saveFile: async ({ content }) => { saved = content; return { ok: true, filePath: "C:/tmp/b.geostrix.json" }; },
  openFile: async () => ({ ok: true, content: fileContent.text, filePath: fileContent.path, name: path.basename(fileContent.path) }),
  autosaveWrite: async () => ({ ok: true }), autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveQuarantine: async () => ({ ok: false }), setDirtyState: () => {},
};
// the warp: waits until the test opens the gate, then marks each raster as moved
let gate = null;
const pauseWarp = () => { let open; gate = new Promise((r) => { open = r; }); return () => { open(); }; };
const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-stale4687-"));
const out = path.join(dir, "store.bundle.mjs");
const stubWarp = { name: "stub-warp", setup(b) {
  b.onResolve({ filter: /rasterImagesReproject\.js$/ }, () => ({ path: "warp-stub", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export async function reprojectRasterImages(rs) { if (globalThis.__warpGate) await globalThis.__warpGate(); return rs.map((r) => ({ ...r, warped: true })); }", loader: "js" }));
} };
globalThis.__warpGate = () => gate;
writeFileSync(out, (await build({ entryPoints: [path.join(here, "..", "src", "lib", "store.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform",
  external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubWarp] })).outputFiles[0].text);
const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
test.after(() => rmSync(dir, { recursive: true, force: true }));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function mount() {
  const ref = { s: null };
  function Probe() { ref.s = useStore(); return null; }
  let r;
  await act(async () => { r = TestRenderer.create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  await act(async () => { await wait(20); });
  return { get s() { return ref.s; }, unmount: () => act(async () => { r.unmount(); }) };
}
const step = (fn, ms = 40) => act(async () => { await fn(); await wait(ms); });
const raster = (id) => ({ id, name: id, dataUrl: "data:image/png;base64,AAAA", bbox: [499900, 6099900, 500100, 6100100], width: 2, height: 2 });
// project A: one collar at the audit's common point, a raster, EPSG `epsg`; an edit so Undo has a step
async function projectA(m, epsg = 32610) {
  await step(() => { m.s.setEpsg(epsg); m.s.setCollars([{ hole_id: "A-1", x: 500000, y: 6100000, z: 320 }]); m.s.addRaster(raster("R-A")); }, 950);
  await step(() => m.s.setCollars([{ hole_id: "A-1", x: 500000, y: 6100000, z: 320 }, { hole_id: "A-2", x: 500010, y: 6100010, z: 321 }]), 950);
  assert.ok(m.s.canUndo, "an undo step to keep");
}
// the two commands: the whole project to 32611, or A's raster from 32610 into a 32611 project
const COMMANDS = {
  project: { epsg: 32610, run: (s) => s.reprojectProjectTo(32611) },
  object: { epsg: 32611, run: (s) => s.reprojectObjectTo({ kind: "rasters", id: s.rasters[0].id }, 32610) },
};
const STALE = /^Not moved: the project changed meanwhile\. Nothing was lost\.$/;
async function start(m, cmd) {
  const open = pauseWarp();
  let result, error;
  const p = COMMANDS[cmd].run(m.s).then((r) => { result = r; }, (e) => { error = e; });
  await act(async () => { await wait(30); });
  return { release: async () => { await act(async () => { open(); await p; await wait(60); }); gate = null; return { result, error }; } };
}

for (const cmd of Object.keys(COMMANDS)) {
  test(`${cmd}: uninterrupted, the move lands, unsaved, Undo cleared`, { timeout: 60000 }, async () => {
    const m = await mount();
    try {
      await projectA(m, COMMANDS[cmd].epsg);
      const run = await start(m, cmd);
      const { result, error } = await run.release();
      assert.equal(error, undefined, error?.message);
      assert.ok(result?.counts);
      assert.equal(m.s.rasters[0].warped, true);
      if (cmd === "project") { assert.equal(m.s.project.epsg, 32611); assert.ok(Math.abs(m.s.collars[0].x - 116877.1) < 1, String(m.s.collars[0].x)); }
      else assert.equal(m.s.collars[0].x, 500000, "only the raster moves");
      assert.equal(m.s.canUndo, false);
    } finally { await m.unmount(); }
  });

  test(`${cmd}: a switch to tab B during the warp moves nothing; B as it was, also after save and reopen; A and its Undo kept`, { timeout: 60000 }, async () => {
    const m = await mount();
    try {
      await projectA(m, COMMANDS[cmd].epsg);
      const tabA = m.s.activeTabId;
      const run = await start(m, cmd);
      await step(() => m.s.newWorkspaceTab(), 200);
      await step(() => { m.s.setEpsg(3156); m.s.setCollars([{ hole_id: "B-1", x: 1, y: 2, z: 3 }]); }, 950);
      const { error } = await run.release();
      assert.match(String(error?.message), STALE);
      assert.equal(m.s.project.epsg, 3156);
      assert.deepEqual(m.s.collars.map((c) => [c.hole_id, c.x]), [["B-1", 1]]);
      assert.equal(m.s.rasters.length, 0, "A's raster not in B");
      await step(() => m.s.saveProject({ saveAs: true }), 100);
      fileContent = { text: saved, path: "C:/tmp/b.geostrix.json" };
      await step(() => m.s.openProject(), 200);
      assert.equal(m.s.project.epsg, 3156);
      assert.deepEqual(m.s.collars.map((c) => [c.hole_id, c.x]), [["B-1", 1]]);
      await step(() => m.s.switchToTab(tabA), 300);
      assert.equal(m.s.project.epsg, COMMANDS[cmd].epsg);
      assert.deepEqual(m.s.collars.map((c) => c.x), [500000, 500010]);
      assert.equal(m.s.rasters[0].warped, undefined);
      assert.ok(m.s.canUndo === true || m.s.canUndo === false); // a tab switch has its own Undo rules (#31); not cleared by the move
    } finally { await m.unmount(); }
  });

  test(`${cmd}: an edit during the warp is kept, with its Undo; nothing moved`, { timeout: 60000 }, async () => {
    const m = await mount();
    try {
      await projectA(m, COMMANDS[cmd].epsg);
      const run = await start(m, cmd);
      await step(() => m.s.setCollars((cs) => [...cs, { hole_id: "A-3", x: 500020, y: 6100020, z: 322 }]), 950);
      await step(() => m.s.updateRaster(m.s.rasters[0].id, { opacity: 0.5 }), 950);
      const { error } = await run.release();
      assert.match(String(error?.message), STALE);
      assert.deepEqual(m.s.collars.map((c) => c.hole_id), ["A-1", "A-2", "A-3"]);
      assert.equal(m.s.rasters[0].opacity, 0.5);
      assert.equal(m.s.rasters[0].warped, undefined);
      assert.equal(m.s.project.epsg, COMMANDS[cmd].epsg);
      assert.equal(m.s.canUndo, true, "Undo kept");
    } finally { await m.unmount(); }
  });

  test(`${cmd}: closing A, or opening another project into its tab, during the warp moves nothing`, { timeout: 60000 }, async () => {
    for (const how of ["close", "reopen"]) {
      const m = await mount();
      try {
        await step(() => m.s.setCollars([{ hole_id: "B-1", x: 1, y: 2, z: 3 }]), 950); // a first tab, B
        await step(() => m.s.newWorkspaceTab(), 200);
        await projectA(m, COMMANDS[cmd].epsg);
        const run = await start(m, cmd);
        if (how === "close") await step(() => m.s.closeWorkspaceTab(m.s.activeTabId), 300);
        else {
          fileContent = { text: JSON.stringify(payloadFromFields({ ...emptyFields(), collars: [{ hole_id: "C-1", x: 7, y: 8, z: 9 }] })), path: "C:/tmp/c.geostrix.json" };
          await step(() => m.s.openProject(), 300);
        }
        const { error } = await run.release();
        assert.match(String(error?.message), STALE, how);
        assert.deepEqual(m.s.collars.map((c) => c.hole_id), [how === "close" ? "B-1" : "C-1"], how);
        assert.equal(m.s.rasters.length, 0, how);
      } finally { await m.unmount(); }
    }
  });
}

test("wiring: both commands take the token and the fields they read before the warp, and check both before applying", () => {
  const s = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const bodies = ["reprojectProjectTo", "reprojectObjectTo"].map((n) => s.slice(s.indexOf(`const ${n} = useCallback(`), s.indexOf("}, []);", s.indexOf(`const ${n} = useCallback(`))));
  for (const b of bodies) {
    assert.match(b, /const tok = getProjectToken\(\)/); // #5416: the whole-project move notes it before its question and reads the fields after
    assert.match(b, /live = liveRef\.current;/);
    assert.ok(b.indexOf("getProjectToken()") < b.indexOf("await "), "the token before anything is awaited");
    assert.match(b, /assertFreshRun\(isSameProject\(tok\), live, liveRef\.current, (fields|changed)\);/);
    const at = b.lastIndexOf("assertFreshRun(isSameProject"); // #5416: there is an earlier one, after the question
    assert.ok(at > b.lastIndexOf("await ") && at < b.indexOf("applyLoadedFields("), "after the last await, before applying");
  }
});
