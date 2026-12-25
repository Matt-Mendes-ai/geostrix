// TASKS.csv #5349 — the 3D Modelling sidebar loads on use: fetched at idle and as soon as the pointer or focus reaches the tab; a failed load says so and can be tried again
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the wiring: lazy with retry, preloaded when idle and from the tab", () => {
  const v = read("src/modules/ViewerModule.jsx");
  assert.match(v, /const ModellingSidebar = lazyRetry\(loadModellingSidebar\);/);
  assert.match(v, /preloadWhenIdle\(\[[^\]]*loadModellingSidebar/);
  assert.match(read("src/App.jsx"), /m\.id === "modelling" \? loadModellingSidebar : undefined/);
});

async function harness(dir) {
  const out = path.join(dir, "m.mjs"), require = createRequire(import.meta.url);
  fs.writeFileSync(out, buildSync({ entryPoints: [fileURLToPath(new URL("../src/lib/lazyRetry.js", import.meta.url))], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
    external: ["react", "react/jsx-runtime"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text
    .replace(/from "(react|react\/jsx-runtime)"/g, (_m, n) => `from ${JSON.stringify(pathToFileURL(require.resolve(n)).href)}`));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { lazyRetry } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;
  return { lazyRetry, React, create, act };
}

test("a failed load shows the error and Try again loads it", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5349-"));
  const { lazyRetry, React, create, act } = await harness(dir);
  let calls = 0;
  const Part = lazyRetry(async () => { if (++calls === 1) throw new Error("no file"); return { default: ({ name }) => React.createElement("p", null, name) }; });
  let tree;
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  try {
    await act(async () => { tree = create(React.createElement(Part, { name: "loaded" })); });
    await settle();
    assert.match(JSON.stringify(tree.toJSON()), /no file/);
    await act(async () => { tree.root.findByType("button").props.onClick(); });
    await settle();
    assert.match(JSON.stringify(tree.toJSON()), /loaded/);
    assert.equal(calls, 2);
  } finally { await act(async () => tree.unmount()); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a browser keeps a failed import, so Try again asks for the file under a new address", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5349q-")), part = path.join(dir, "part.mjs");
  fs.writeFileSync(part, "export default function P() { return 'second try'; }\n");
  const url = pathToFileURL(part).href;
  let calls = 0;
  const { lazyRetry, React, create, act } = await harness(dir);
  const Part = lazyRetry(async () => { calls += 1; throw new Error(`Failed to fetch dynamically imported module: ${url}`); });
  let tree;
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); });
  try {
    await act(async () => { tree = create(React.createElement(Part)); });
    await settle();
    await act(async () => { tree.root.findByType("button").props.onClick(); });
    await settle();
    assert.match(JSON.stringify(tree.toJSON()), /second try/);
    assert.equal(calls, 1);
  } finally { await act(async () => tree.unmount()); fs.rmSync(dir, { recursive: true, force: true }); }
});
