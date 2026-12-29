// The real store over react-test-renderer, for tests that switch project tabs (TASKS.csv #5487). `v.s` is the latest store value.
import { mkTemp } from "./mkTemp.mjs"; // #5782
import { afterEach } from "node:test";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";

globalThis.IS_REACT_ACT_ENVIRONMENT = false; // React's own scheduler, as in the app
globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
export const asked = []; // every question put to the person
globalThis.__geostrixConfirm = { host: (r) => { asked.push(r.message); r.resolve(r.kind === "confirm" ? true : "discard"); }, waiting: [], started: false, expired: false };
export const autosaved = []; // the text of each recovery copy written
export const session = {};
globalThis.desktop = {
  autosaveWrite: async (...a) => { autosaved.push(JSON.stringify(a)); return { ok: true }; },
  autosaveRead: async () => ({ ok: false }), autosaveClear: async () => ({ ok: true }), autosaveExists: async () => ({ ok: false }),
  onSessionEnding: (fn) => { session.ending = fn; return () => {}; },
};

export const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
export const until = async (get, what) => { for (const end = Date.now() + 15000; ; await wait(10)) { const x = get(); if (x) return x; if (Date.now() > end) throw new Error(`waited too long for ${what}`); } };

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-tabs5487-"));
let builds = 0;
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const stubs = { name: "assets", setup(b) {
  b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg|svg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
} };
export async function buildStore(extra = "", { external = [], plugins = [] } = {}) {
  const { build } = await import("esbuild"), out = path.join(dir, `b${builds++}.mjs`); // each build its own module state
  await build({ stdin: { contents: `export { StoreProvider, useStore } from "./src/lib/store.jsx";\n${extra}`, resolveDir: root, loader: "jsx" }, bundle: true, outfile: out, format: "esm",
    platform: "node", jsx: "transform", external: ["react", "react-dom", ...external], loader: { ".js": "jsx" }, logLevel: "error", plugins: [...plugins, stubs],
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' },
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
  return import(pathToFileURL(out).href);
}

const mounted = new Set();
afterEach(async () => { for (const unmount of [...mounted]) await unmount(); autosaved.length = 0; asked.length = 0; });

export async function mount(B) {
  const v = { s: null };
  // v.put((s) => element): a component under the same store, re-rendered with it
  const View = () => { const s = B.useStore(), [extra, setExtra] = React.useState(null); v.s = s; v.put = (make) => setExtra(() => make); return extra ? extra(s) : null; };
  // up: from the commit that puts the tree there until its effects are cleaned up. React does that in a later task than the removal, all effects in one go, and a
  // panel hears its events until then: an unmount is over when it is done, not after so many ms (20 were too few on GitHub's Windows runner)
  let up = false;
  const Life = () => { React.useLayoutEffect(() => { up = true; }, []); React.useEffect(() => () => { up = false; }, []); return null; };
  const r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(View), React.createElement(Life)), { unstable_isConcurrent: true });
  const unmount = async () => { mounted.delete(unmount); r.unmount(); await until(() => !up, "the effects' clean-up"); };
  mounted.add(unmount); v.unmount = unmount;
  Object.defineProperty(v, "root", { get: () => r.root });
  await until(() => v.s, "the store");
  await wait(120); // the parts loaded just after startup
  v.tab = () => v.s.activeTabId;
  v.newTab = async () => { await v.s.newWorkspaceTab(); await wait(); return v.tab(); };
  v.show = async (id) => { await v.s.switchToTab(id); await until(() => v.tab() === id && !v.s.projectLoading, "the tab"); await wait(); };
  v.payload = (id) => v.s.workspaceTabs.find((t) => t.id === id);
  v.notes = () => v.s.jobNotes.map((n) => n.text);
  return v;
}
