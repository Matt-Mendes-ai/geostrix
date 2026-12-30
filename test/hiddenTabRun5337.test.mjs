// TASKS.csv #5337 — a model run that finished while its project tab was hidden was lost: the store woke the held job before the 3D view had
// read that project, and the view's own restore then wrote over what the job had just added (or, while hidden behind another module, the job added
// it to the other project's list). The real store over react-test-renderer on React's own scheduler, with a stand-in for the 3D view.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import { effectsLife } from "./helpers/effectsLife.mjs"; // #5944
import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { scopeOf } from "../src/lib/keptState.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = false; // act() would flush the view's effects before the job resumes and hide the fault
globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.desktop = { autosaveWrite: async () => ({ ok: true }), autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveQuarantine: async () => ({ ok: false }), setDirtyState: () => {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-hidden5337-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ stdin: { contents: `export * from ${JSON.stringify(path.join(here, "..", "src", "lib", "store.jsx").replace(/\\/g, "/"))};`, resolveDir: path.join(here, ".."), loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
const B = await import(pathToFileURL(out).href);

// view: the 3D view's way with a project, reduced: a list of its own, read back from the store when another project is loaded, and written to it
function mount() {
  const v = { s: null, list: [], shown: true };
  let setShown = () => {};
  function View() {
    const s = B.useStore(), [list, setList] = React.useState([]), [readFor, setReadFor] = React.useState(-1);
    Object.assign(v, { view: s, list, setList });
    // a moment after the commit, as the app's view does (its effects ran after the woken job's microtask, live 2026-12-21)
    React.useEffect(() => { const t = setTimeout(() => { setReadFor(s.viewerUiStateSeq); setList(s.generatedSurfaces.map((x) => x.id)); }, 30); return () => clearTimeout(t); }, [s.viewerUiStateSeq]);
    (B.useViewSynced || (() => {}))(s.viewSynced, readFor, s.viewerUiStateSeq);
    return null;
  }
  function App() {
    const s = v.s = B.useStore(), [shown, set] = React.useState(true);
    setShown = set;
    return React.createElement(B.FreezeStore, { frozen: !shown }, React.createElement(View));
  }
  const { Life, gone } = effectsLife(), r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(App), React.createElement(Life)), { unstable_isConcurrent: true });
  return Object.assign(v, { show: (on) => { setShown(on); }, unmount: async () => { r.unmount(); await gone(); } });
}

const surface = (id) => ({ id, name: id, vertices: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], visible: true });

async function twoTabs(v) {
  await wait(80);
  v.s.setGeneratedSurfaces([surface("a0")]); await wait(80);
  const a = v.s.activeTabId;
  await v.s.newWorkspaceTab(); await wait(150);
  v.s.setGeneratedSurfaces([surface("b0")]); await wait(80);
  const b = v.s.activeTabId;
  await v.s.switchToTab(a); await wait(200);
  return { a, b };
}
// a job of the shown project that delivers into the view's list, as a surface build does
function run(v) {
  const job = v.s.startProjectJob({ label: "Top of Basalt" });
  const { setList } = v;
  let finish;
  const solved = new Promise((r) => { finish = r; });
  const done = (async () => { await solved; await job.landing(); setList((p) => [...p, "new"]); job.end(); })();
  return { finish, done };
}

test("finished while its tab is hidden: the result is there when the tab is shown, after what the project already had", async (t) => {
  const v = mount(); t.after(v.unmount); // a failed assertion left the store mounted and the file never ended
  const { a, b } = await twoTabs(v);
  const r = run(v);
  await v.s.switchToTab(b); await wait(200);
  r.finish(); await wait(100);
  assert.deepEqual(v.list, ["b0"], "nothing into the other project");
  await v.s.switchToTab(a); await wait(500);
  assert.deepEqual(v.list, ["a0", "new"]);
  await v.unmount();
});

test("the 3D view hidden behind another module while the tab is shown again: the result goes into that project's list, not the other's", async (t) => {
  const v = mount(); t.after(v.unmount); // a failed assertion left the store mounted and the file never ended
  const { a, b } = await twoTabs(v);
  const r = run(v);
  await v.s.switchToTab(b); await wait(200);
  r.finish(); await wait(100);
  v.show(false); await wait(100);
  await v.s.switchToTab(a); await wait(500);
  assert.deepEqual(v.list, ["a0", "new"]);
  await v.unmount();
});

test("no message says a result was added before it was", async (t) => {
  const v = mount(); t.after(v.unmount); // a failed assertion left the store mounted and the file never ended
  const { a, b } = await twoTabs(v);
  const r = run(v);
  await v.s.switchToTab(b); await wait(200);
  r.finish(); await wait(100);
  const held = v.s.jobNotes.map((n) => n.text);
  assert.equal(held.length, 1, "the result is waiting, said once");
  await v.s.switchToTab(a); await wait(500);
  for (const text of [...held, ...v.s.jobNotes.map((n) => n.text)]) assert.doesNotMatch(text, /added/i, text);
  assert.deepEqual(v.s.jobNotes, [], "nothing is left saying it is still waiting");
  await v.unmount();
});

// an inversion's result block and a forward model are kept under the panel's scope: it has to be the same when the tab is shown again
test("a panel's kept results are under the same scope when its tab is shown again, and another for another project", async (t) => {
  const v = mount(); t.after(v.unmount); // a failed assertion left the store mounted and the file never ended
  const { a, b } = await twoTabs(v);
  const mine = scopeOf(v.s.getProjectToken());
  await v.s.switchToTab(b); await wait(200);
  assert.notEqual(scopeOf(v.s.getProjectToken()), mine);
  await v.s.switchToTab(a); await wait(200);
  assert.equal(scopeOf(v.s.getProjectToken()), mine);
  v.s.newProject(); await wait(200);
  assert.notEqual(scopeOf(v.s.getProjectToken()), mine, "a new project in the tab starts clean");
  await v.unmount();
});
