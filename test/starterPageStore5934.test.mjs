// TASKS.csv #5934 — through the store itself: a sheet takes the untouched starter's place, one Undo brings the starter back, and a page with something on it stays.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { addPagesOnPaper } from "../src/lib/pageFormats.js";
import { untouchedStarter } from "../src/lib/starterPage.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window.confirm = () => true;
globalThis.window.desktop = {
  saveFile: async () => ({ ok: true }), openFile: async () => ({ ok: false }),
  autosaveWrite: async () => ({ ok: true }), autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveQuarantine: async () => ({ ok: false }), setDirtyState: () => {},
};
const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-starter5934-"));
const out = path.join(dir, "store.bundle.mjs");
writeFileSync(out, buildSync({ entryPoints: [path.join(here, "..", "src", "lib", "store.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform",
  external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
test.after(() => rmSync(dir, { recursive: true, force: true }));

function mount() {
  const ref = { current: null };
  const Probe = () => { ref.current = useStore(); return null; };
  let r;
  act(() => { r = TestRenderer.create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  return { s: () => ref.current, unmount: () => act(() => r.unmount()) };
}

const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); });
const sheet = (m, over) => { let ids; act(() => { ids = addPagesOnPaper(m.s().addLayoutPages, m.s().setLayoutPageFormat, [{ name: "Plan map", elements: [{ id: "drillplan_1", type: "drillplan" }], sheet: { kind: "plan", stamp: 1 } }], null, over); }); return ids; };

test("the sheet stands alone in place of the starter; one Undo brings the starter back, one Redo the sheet", async () => {
  const m = mount(); try { await wait();
    const start = m.s().layoutPages[0]; assert.equal(untouchedStarter(start), true);
    const [id] = sheet(m, start.id); await wait();
    assert.deepEqual(m.s().layoutPages.map((p) => p.name), ["Plan map"]); assert.equal(m.s().activeLayoutPageId, id);
    act(() => m.s().undo()); await wait();
    assert.deepEqual(m.s().layoutPages.map((p) => [p.id, p.name]), [[start.id, "Page 1"]]); assert.equal(m.s().activeLayoutPageId, start.id); assert.equal(untouchedStarter(m.s().layoutPages[0]), true);
    act(() => m.s().redo()); await wait();
    assert.deepEqual(m.s().layoutPages.map((p) => p.id), [id]);
    // the last page deleted gives the app's starter again, and that one gives way too
    act(() => m.s().deleteLayoutPage(id)); await wait(); assert.equal(untouchedStarter(m.s().layoutPages[0]), true);
    act(() => { m.s().addLayoutPage(); }); await wait(); assert.equal(untouchedStarter(m.s().layoutPages[1]), false, "a page added with +");
  } finally { m.unmount(); } });

test("with something on the page the sheet goes beside it, and a 3D view with no room on the starter takes its place", async () => {
  const m = mount(); try { await wait();
    act(() => m.s().setLayoutElements((els) => [...els, { id: "t1", type: "text", x: 300, y: 300, w: 100, text: "mine" }])); await wait();
    assert.equal(untouchedStarter(m.s().layoutPages[0]), false); sheet(m, null); await wait();
    assert.deepEqual(m.s().layoutPages.map((p) => p.name), ["Page 1", "Plan map"]);
  } finally { m.unmount(); }
  const v = mount(); try { await wait();
    const view = async (naturalW, naturalH) => { act(() => v.s().requestViewportRender(null, "new")); await wait(); act(() => v.s().resolveViewportRender({ requestId: v.s().viewportRenderRequest.requestId, src: "data:image/png;base64,AAAA", naturalW, naturalH, worldHeightAtTarget: 100 })); await wait(); await wait(); };
    await view(600, 900); // narrow: 476 x 714 px, no room under the starter's title
    assert.deepEqual(v.s().layoutPages.map((p) => p.name), ["Page 1"]); assert.deepEqual(v.s().layoutPages[0].elements.map((e) => e.type).slice(0, 1), ["viewport"]);
    await view(900, 900); assert.deepEqual(v.s().layoutPages.map((p) => p.name), ["Page 1", "Page 2"], "a page holding a view stays");
  } finally { v.unmount(); } });
