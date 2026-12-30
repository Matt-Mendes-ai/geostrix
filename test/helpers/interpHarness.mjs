// The real store, the Strat. stack pane's interpretation row, the 3D view's sync and the surfaces' Undo hook, in one esbuild bundle over react-test-renderer
// (TASKS.csv #5321, #5322; after the data loss review's harness). `view` stands in for ViewerModule: the surfaces' state, their meshes and the last model.
import { mkTemp } from "./mkTemp.mjs"; // #5782
import { effectsLife } from "./effectsLife.mjs"; // #5944
import { buildSync } from "esbuild";
import { afterEach } from "node:test";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";

globalThis.IS_REACT_ACT_ENVIRONMENT = false; // React's own scheduler, as in the app: act() holds renders back and changes their order
globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
export const asked = [];
globalThis.__geostrixConfirm = { host: (r) => { asked.push(r.message); r.resolve(r.kind === "confirm" ? true : null); }, waiting: [], started: false, expired: false };
globalThis.desktop = { autosaveWrite: async () => ({ ok: true }), autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveQuarantine: async () => ({ ok: false }), setDirtyState: () => {} };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// TASKS.csv #5410 — on a busy computer a render can come after any fixed wait: wait for the thing itself, with a limit
const until = async (get, what) => { for (const end = Date.now() + 15000; ; await wait(10)) { const x = get(); if (x) return x; if (Date.now() > end) throw new Error(`not there after 15 s: ${what}`); } };
// a test that fails part way leaves its store running (its autosave timer), and the file would never end: whatever is still mounted goes here
const mounted = new Set();
afterEach(async () => { for (const unmount of [...mounted]) await unmount(); });

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-interp5322-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const q = (f) => JSON.stringify(path.join(root, "src", f).replace(/\\/g, "/"));
writeFileSync(out, buildSync({ stdin: { contents: `export { StoreProvider, useStore } from ${q("lib/store.jsx")}; export { default as Bar } from ${q("modules/viewer/InterpretationBar.jsx")};
export { default as Sync } from ${q("modules/viewer/InterpretationSync.jsx")}; export * as undo from ${q("modules/viewer/surfaceUndo.js")}; export * as interp from ${q("lib/interpretations.js")}; export * as release from ${q("lib/mapLayerRelease.js")};`,
  resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx", ".css": "empty", ".svg": "dataurl", ".png": "dataurl" }, logLevel: "error" }).outputFiles[0].text);
export const B = await import(pathToFileURL(out).href);

export async function mount() {
  const v = { s: null, surfaces: [], last: null, said: [], meshes: { current: {} } };
  const group = { current: { add() {}, remove() {} } }, grave = { current: new Map() }, hyd = { current: {} };
  function View() {
    const s = v.s = B.useStore(), [surfaces, setSurfaces] = React.useState([]), [last, setLast] = React.useState(null);
    Object.assign(v, { surfaces, setSurfaces, last, setLast, grave: grave.current });
    hyd.current = { seq: s.viewerUiStateSeq, pending: false };
    const say = React.useRef((u) => { v.said = typeof u === "function" ? u(v.said) : u; }).current;
    v.remove = (id) => { B.undo.stashSurface({ grave: grave.current, meshes: v.meshes.current, group: group.current, surfaces: v.surfaces }, id); setSurfaces((p) => p.filter((x) => x.id !== id)); };
    B.undo.useSurfaceUndo({ implicitSurfaces: surfaces, setImplicitSurfaces: setSurfaces, implicitMeshesRef: v.meshes, implicitGroupRef: group, grave, hydrationRef: hyd, viewerUiStateSeq: s.viewerUiStateSeq,
      surfaceIds: s.surfaceIds, setSurfaceIds: s.setSurfaceIds, undoCheckpoint: s.undoCheckpoint, setNotices: say });
    const run = React.useRef([36, () => {}, 4, () => {}, 0, () => {}, true, () => {}, { enabled: false }, () => {}, "all", () => {}]).current;
    const show = (ids, on) => { const k = new Set(ids); setSurfaces((p) => p.map((x) => (k.has(x.id) ? { ...x, visible: on } : x))); };
    return React.createElement(React.Fragment, null, React.createElement(B.Bar, { surfaces, removeSurface: v.remove, unitField: null }),
      s.interpretations && React.createElement(B.Sync, { run, show, surfaces, last, setLast, setNotices: say }));
  }
  const { Life, gone } = effectsLife(), r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(View), React.createElement(Life)), { unstable_isConcurrent: true });
  const run = async (fn, ms = 60) => { const x = fn?.(); await wait(ms); return x; };
  const unmount = async () => { mounted.delete(unmount); r.unmount(); await gone(); };
  mounted.add(unmount);
  await until(() => v.s, "the store");
  await wait(80);
  const settle = () => run(null, 700); // the undo history's quiet time
  const find = (test, what) => until(() => r.root.findAll(test)[0], what);
  const press = async (label) => { const b = await find((n) => n.type === "button" && n.children.join("") === label, label); return run(() => b.props.onClick(), 300); };
  return Object.assign(v, {
    run, settle, press,
    addSurfaces: (list) => run(() => { for (const x of list) v.meshes.current[x.id] ??= mesh(1000); v.setSurfaces((p) => [...p, ...list.map((x) => ({ name: x.id, visible: true, type: "stratigraphic_contact", ...x }))]); }),
    switchTo: async (id) => { const pick = await find((n) => n.type === "select" && n.props["aria-label"] === "Interpretation", "the Interpretation list"); return run(() => pick.props.onChange({ target: { value: id } }), 200); },
    rec: (id) => v.s.interpretations?.list.find((x) => x.id === id), shown: () => v.surfaces.filter((x) => x.visible !== false).map((x) => x.id),
    unmount,
  });
}
// a mesh whose vertices take `bytes`
export const mesh = (bytes) => ({ visible: true, geometry: { attributes: { position: { array: new Uint8Array(bytes) } }, index: null, dispose() {} }, material: { dispose() {} } });
// a solved model of nx * ny * nz cells, all of unit `u`
export const model = (u = 1, extra = {}) => ({ block: { extent: [0, 20, 0, 20, 0, 20], resolution: [2, 2, 2], ids: new Array(8).fill(u), labels: ["TUF", "AND"] }, units: [], origin: { x: 500000, y: 6200000, z: 900 }, title: `m${u}`, when: "now", lithoStamp: "s1", ...extra });
