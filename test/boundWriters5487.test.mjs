// TASKS.csv #5487 — the store's writers know which project they were taken for (lib/boundWriters.js).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { APP_LEVEL, createWriterBinding } from "../src/lib/boundWriters.js";
import { INTO, LATE } from "../src/lib/lateWriter.js";

test("writers keep their identity while one project is shown; a stale one is reported and handed on", () => {
  const keyRef = { current: "A" }, said = [], wrote = [];
  const handed = [], bind = createWriterBinding(keyRef, (n, visit, fn, args) => handed.push([n, visit.key, args[0]]), (n) => said.push(n));
  let gets = 0;
  const save = () => "saved";
  const value = () => bind({ setCollars: (v) => wrote.push(v), saveProject: save, count: 3, get survey() { gets++; return []; } });
  const a1 = value(), a2 = value();
  assert.equal(a1.setCollars, a2.setCollars, "the same function on every render of one project");
  assert.equal(gets, 0, "a getter is not read");
  a1.setCollars(1);
  assert.deepEqual(said, []);
  keyRef.current = "B";
  const b = value();
  assert.notEqual(b.setCollars, a1.setCollars, "another project: another writer");
  a1.setCollars(2);
  assert.deepEqual(said, ["setCollars"]);
  assert.deepEqual(wrote, [1], "the shown project is not written");
  assert.deepEqual(handed, [["setCollars", "A", 2]], "the write goes to the store's handler, with the project it was for");
  b.setCollars(3);
  assert.equal(b.saveProject, save, "an app-level function is left as it is");
  keyRef.current = "A";
  value();
  a1.setCollars(4);
  assert.deepEqual(said, ["setCollars"], "its own project shown again: not stale");
});

test("a stale writer runs the latest render's function", () => {
  const keyRef = { current: "A" }, bind = createWriterBinding(keyRef, () => {}), ran = [];
  const first = bind({ addThing: () => ran.push("first") });
  bind({ addThing: () => ran.push("latest") });
  first.addThing();
  assert.deepEqual(ran, ["latest"]);
});

// the real store, rendered once: every function it gives out is one of the two kinds, and every writer reports when stale
const here = path.dirname(fileURLToPath(import.meta.url));
async function storeValue() {
  const { build } = await import("esbuild");
  const out = path.join(mkTemp(path.join(os.tmpdir(), "gs5487-")), "store.mjs");
  const stubs = { name: "assets", setup(b) {
    b.onResolve({ filter: /\?(url|raw|worker)$|\.(css|wasm|png|jpg)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: 'export default "";', loader: "js" }));
  } };
  const contents = `import React from "react"; import { renderToString } from "react-dom/server"; import { StoreProvider, useStore } from "./src/lib/store.jsx";
    export function render() { let got; const Probe = () => { got = useStore(); return null; }; renderToString(React.createElement(StoreProvider, null, React.createElement(Probe))); return got; }`;
  await build({ stdin: { contents, resolveDir: path.join(here, ".."), loader: "jsx" }, bundle: true, outfile: out, format: "esm", platform: "node", jsx: "automatic", loader: { ".js": "jsx" }, logLevel: "silent", plugins: [stubs],
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' }, banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
  return (await import(pathToFileURL(out).href)).render();
}

test("the real store: every function is a writer or app-level, and every writer reports once another project is shown", async () => {
  const value = await storeValue();
  const functions = Object.keys(value).filter((k) => typeof Object.getOwnPropertyDescriptor(value, k).value === "function");
  for (const name of APP_LEVEL) assert.ok(functions.includes(name), `APP_LEVEL names a function the store no longer has: ${name}`);
  const writers = functions.filter((k) => !APP_LEVEL.has(k));
  assert.ok(writers.length > 150, `writers: ${writers.length}`);
  for (const must of ["setCollars", "setLayers", "addVoxelModel", "setDrillPrograms", "addBoundary", "reprojectProjectTo", "getProjectToken", "startProjectJob", "startBatch", "setGuideRoute"]) assert.ok(writers.includes(must), must);

  const said = new Set(), warn = console.warn;
  globalThis.__staleWriters = [];
  console.warn = (t) => { const m = /\[stale writer\] (\w+)/.exec(String(t)); if (m) said.add(m[1]); };
  try {
    value.newProject(); // another project: everything taken before is stale
    for (const name of writers) { try { const r = value[name](); r?.catch?.(() => {}); } catch { /* no arguments: only the report matters here */ } }
  } finally { console.warn = warn; }
  assert.deepEqual(writers.filter((n) => !said.has(n)), []);
});

test("the real store: every writer has a declared late behaviour (lib/lateWriter.js), and the table names none that is gone", async () => {
  const value = await storeValue();
  const writers = Object.keys(value).filter((k) => typeof Object.getOwnPropertyDescriptor(value, k).value === "function" && !APP_LEVEL.has(k));
  assert.deepEqual(writers.filter((n) => !LATE[n] && !INTO.has(n)), [], "a new store writer: add it to INTO (runs against its own project's fields) or to LATE");
  assert.deepEqual([...Object.keys(LATE), ...INTO].filter((n) => !writers.includes(n)), [], "named in the table, but not a writer of the store");
  assert.deepEqual(Object.keys(LATE).filter((n) => INTO.has(n)), []);
});
