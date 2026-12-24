// TASKS.csv #5614 — Grade-tonnage took the element's largest shell as the zone it reports inside, also one with much artificial wall or one holding under
// half of its composites, which the estimate itself no longer takes by default (#5521, #5597). Both now ask the same rule. The mounted window; made-up bodies.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { build, stop } from "esbuild";
import React from "react";
import TestRenderer from "react-test-renderer";
import { shellComparison } from "../src/lib/shellCompare.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkdtempSync(path.join(cache, "gs-tonnage5614-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/GradeTonnageModal.jsx")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom"],
  loader: { ".js": "jsx", ".css": "empty", ".svg": "dataurl", ".png": "dataurl", ".wasm": "file" }, outdir: dir, define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' },
  plugins: [{ name: "stand-ins", setup(b) { // every step shown; the store is this test's
    b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ steps }) => React.createElement("div", null, steps.map((s, i) => React.createElement("section", { key: i }, s.body ?? s.content ?? s.render?.())));' }));
    b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ loader: "js", contents: "export const useStore = () => globalThis.__store;" }));
  } }] })).outputFiles.find((f) => f.path.endsWith(".js") || f.path.endsWith("stdout")).text);
await stop();
const { Modal } = await import(pathToFileURL(out).href);

const shell = (id, w, params) => ({ id, name: `shell ${id}`, closure: params.wallShare ? "artificial" : "closed", vertices: Float64Array.from([0, 0, 0, w, 0, 0, w, w, 0, 0, w, 0, 0, 0, w, w, 0, w, w, w, w, 0, w, w]),
  indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]), params: { tool: "numeric grade shell", element: "Zn", cutoff: 2, ...params } });
const cells = []; for (let x = 5; x < 100; x += 10) for (let y = 5; y < 100; y += 10) for (let z = 5; z < 100; z += 10) cells.push({ x, y, z, dx: 10, dy: 10, dz: 10, value: 3, support: "interpolated" });
const model = { id: "m", name: "Zn blocks", cells, params: { element: "Zn", unit: "%" } };
const walled = shell("walled", 80, { wallShare: 0.1, wallAreaShare: 0.31 }), missing = shell("missing", 80, { compositesInShell: { above: 100, inside: 30 } }), sound = shell("sound", 40, { wallShare: 0.13 });

test("the comparison takes the estimate's rule: a sound shell before a larger one with much wall, and says why the only one is no default", () => {
  assert.equal(shellComparison(model, [walled, sound]).id, "sound");
  assert.equal(shellComparison(model, [sound]).notByDefault, undefined, "13 % of wall is under the line");
  const w = shellComparison(model, [walled]); assert.deepEqual([w.id, w.notByDefault, w.wallShare], ["walled", "wall", 0.31]);
  assert.equal(shellComparison(model, [missing]).notByDefault, "misses");
});

async function open(...solids) {
  globalThis.__store = { layers: {}, generatedSurfaces: solids, voxelModels: [model], project: {}, updateVoxelModel() {} };
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(Modal, { model, epsg: 26909, onClose() {} })); });
  const all = (f) => r.root.findAll(f), txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join(""));
  return { text: () => txt(r.root), inside: () => all((n) => n.type === "select" && n.findAll((o) => o.type === "option" && o.props.value === solids[0].id).length)[0].props.value,
    press: async (label) => { await TestRenderer.act(async () => { all((n) => n.type === "button" && txt(n) === label)[0].props.onClick(); }); }, close: () => TestRenderer.act(() => r.unmount()) };
}

test("the window reports inside a sound shell by default, and only offers the others with the reason", async () => {
  let d = await open(sound); assert.equal(d.inside(), "sound"); assert.match(d.text(), /Reported inside the grade shell "shell sound" by default/); d.close();
  for (const [s, why] of [[walled, /Not limited to the grade shell "shell walled"\. 31% of it lies on the search radius, not on a grade boundary\./], [missing, /Not limited to the grade shell "shell missing"\. It holds under half of its composites\./]]) {
    d = await open(s); assert.equal(d.inside(), ""); assert.match(d.text(), why); assert.doesNotMatch(d.text(), /Reported inside/);
    await d.press("Report inside it"); assert.equal(d.inside(), s.id); assert.doesNotMatch(d.text(), why); d.close();
  }
});
