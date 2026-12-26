// TASKS.csv #5461 — the first CRS converts the maps in the store itself: nothing added or changed meanwhile is lost, what stays is named, and one Undo
// takes the CRS and the maps back together. Made-up coordinates.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { reprojectXY } from "../src/lib/reproject.js";
import { applyConverted } from "../src/lib/firstCrsMapImport.js";

const said = [];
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
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-crs5461-"));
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
globalThis.dispatchEvent = (e) => { if (e.detail?.message) said.push(e.detail.message); return true; };
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 700)); });
const P = [-123.0012341, 54.1483129];
const layer = (name, p = P, extra = {}) => ({ name, geomType: "point", sourceEpsg: 4326, crsNote: "in WGS 84 (EPSG:4326), the project's coordinate system", features: [{ parts: [[[...p]]], attributes: {} }], bbox: [...p, ...p], ...extra });
const at = (m, name) => m.s().mapLayers.find((l) => l.name === name)?.features[0].parts[0][0];
const near = (got, epsg) => { const w = reprojectXY(...P, 4326, epsg); assert.ok(got && Math.abs(got[0] - w.x) < 0.01 && Math.abs(got[1] - w.y) < 0.01, `${got} is not ${P} in ${epsg}`); };
const run = (name, body) => test(name, async () => { said.length = 0; const m = mount(); try { await body(m); } finally { m.unmount(); } });
const start = async (m, ...layers) => { act(() => { layers.forEach((l) => m.s().addMapLayer(l)); }); await settle(); };

run("a layer added, and one renamed, while the conversion runs are kept", async (m) => {
  await start(m, layer("old"), layer("named later"));
  act(() => { m.s().setEpsg(32610); m.s().addMapLayer(layer("new", [500000.5, 6000000.5], { sourceEpsg: 32610, crsNote: "" })); });
  act(() => { const l = m.s().mapLayers.find((x) => x.name === "named later"); m.s().updateMapLayer(l.id, { name: "renamed" }); });
  await settle();
  assert.deepEqual(m.s().mapLayers.map((l) => l.name), ["old", "renamed", "new"]);
  near(at(m, "old"), 32610); near(at(m, "renamed"), 32610);
  assert.deepEqual(at(m, "new"), [500000.5, 6000000.5]);
});

run("a second CRS chosen during the wait: the maps go into that one", async (m) => {
  await start(m, layer("a"));
  act(() => { m.s().setEpsg(32610); });
  act(() => { m.s().setEpsg(26910); });
  await settle();
  assert.equal(m.s().project.epsg, 26910);
  near(at(m, "a"), 26910);
});

run("what cannot be converted is named: no definition for its CRS, or numbers its CRS cannot hold", async (m) => {
  await start(m, layer("ok"), layer("no def", P, { sourceEpsg: 999999 }), layer("metres", [500000.5, 6000000.5]));
  act(() => { m.s().setEpsg(32610); });
  await settle();
  assert.deepEqual(said, ["Converted: ok. Not converted: no def, metres."]);
});

run("one Undo takes the CRS and the maps back, apart from the import before and the edit after", async (m) => {
  act(() => { m.s().addMapLayer(layer("a")); });
  act(() => { m.s().setEpsg(32610); }); // at once: inside the import's own undo burst
  await settle();
  act(() => { m.s().addMapLayer(layer("later", [500000.5, 6000000.5], { sourceEpsg: 32610, crsNote: "" })); });
  await settle();
  act(() => { m.s().undo(); });
  assert.deepEqual([m.s().mapLayers.map((l) => l.name), m.s().project.crsSet], [["a"], true]);
  near(at(m, "a"), 32610);
  act(() => { m.s().undo(); });
  assert.deepEqual([m.s().mapLayers.map((l) => l.name), m.s().project.crsSet, at(m, "a")], [["a"], false, P]);
  act(() => { m.s().redo(); });
  assert.equal(m.s().project.crsSet, true);
  near(at(m, "a"), 32610);
  act(() => { m.s().undo(); });
  assert.deepEqual([m.s().project.crsSet, at(m, "a")], [false, P]);
});

run("Undo pressed during the wait: the layer it took away does not come back", async (m) => {
  await start(m, layer("kept"));
  act(() => { m.s().addMapLayer(layer("undone")); });
  act(() => { m.s().setEpsg(32610); });
  act(() => { m.s().undo(); });
  await settle();
  assert.deepEqual(m.s().mapLayers.map((l) => l.name), ["kept"]);
  near(at(m, "kept"), 32610);
});

test("only the converted geometry is written, into the layers as they are by then", () => {
  const was = [{ id: 1, name: "a", features: [1], bbox: 1 }, { id: 2, name: "gone", features: [2] }, { id: 3, name: "replaced", features: [3] }];
  const out = was.map((l) => ({ ...l, features: [...l.features, "moved"], bbox: 2, crsNote: "n" }));
  const added = { id: 4, name: "added", features: [4] }, replaced = { ...was[2], features: [33] };
  const got = applyConverted([{ ...was[0], name: "renamed", opacity: 0.2 }, replaced, added], was, out);
  assert.deepEqual(got[0], { id: 1, name: "renamed", opacity: 0.2, features: [1, "moved"], bbox: 2, crsNote: "n" });
  assert.equal(got[1], replaced);
  assert.equal(got[2], added);
  assert.equal(got.length, 3);
});
