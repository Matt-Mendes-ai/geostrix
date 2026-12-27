// TASKS.csv #5597, changed on purpose by #5613 (Matt: yes) — no grade shell limits an estimate unless asked: the tick box does, on the mounted dialog, and the limit is read from the
// model a run makes. A shell with much artificial wall, or one holding under half of its composites, says why it is a poor limit (#5521). Made-up bodies.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build, stop } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-limit5597-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/GradeEstimationModal.jsx")}; export { StoreProvider } from ${js("lib/store.jsx")}; export { lastEstimateSettings } from ${js("lib/estimateMemory.js")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom", "react-test-renderer"], loader: { ".js": "jsx" }, logLevel: "silent",
  // only the step shell (a portal) is replaced: every step is shown, and the last one's button runs, then adds the model
  plugins: [{ name: "shell", setup(b) { b.onLoad({ filter: /[\\/]PromptModal\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ defaultValue, onConfirm }) => React.createElement("button", { "data-name": defaultValue, onClick: () => onConfirm(defaultValue) }, "OK");' })); // the name question needs a page
    b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: `export default function StepDialog({ steps }) { const p = steps.at(-1).primary; return React.createElement("div", null, steps.map((s) => React.createElement("div", { key: s.key }, s.render())), React.createElement("button", { "data-run": "", disabled: !!p.disabled, onClick: p.onClick })); }` })); } }] })).outputFiles[0].text);
await stop(); // its helper process holds the test runner's pipes open
const B = await import(pathToFileURL(out).href);

// 25 holes 50 m apart, 2 m samples, a level body between -122 and -138 m; the shell is a box round it that ends inside the drilling
const assays = [], collars = [];
for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
  const hole_id = `DH-${i}-${j}`; collars.push({ hole_id, x: i * 50, y: j * 50, z: 0, azimuth: 0, dip: 90, length: 200 });
  for (let d = 0; d < 200; d += 2) assays.push({ hole_id, from: d, to: d + 2, values: { Zn: d >= 122 && d < 138 ? 4 : 0.05 } });
}
const BOX = { x0: 20, x1: 180, z0: -140, z1: -120 };
const shell = (params) => { const p = []; for (const z of [BOX.z0, BOX.z1]) for (const [x, y] of [[BOX.x0, BOX.x0], [BOX.x1, BOX.x0], [BOX.x1, BOX.x1], [BOX.x0, BOX.x1]]) p.push(x, y, z);
  return { id: "s1", name: "Zn shell", positions: Float32Array.from(p), indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]), params: { tool: "numeric grade shell", element: "Zn", cutoff: 1, compositesInShell: { above: 100, inside: 90 }, ...params } }; };

async function open(sh, saved) {
  B.lastEstimateSettings.clear(); delete B.lastEstimateSettings.get; if (saved) B.lastEstimateSettings.get = () => saved;
  const added = [], wait = (ms) => TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, ms)); });
  const props = { assays, assayElements: [{ symbol: "Zn", unit: "%" }], layers: {}, collars, survey: [], volumeShells: [sh], trend: null, onAddModel(m) { added.push(m); }, onClose() {} };
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(B.Modal, props))); }); await wait(300);
  const all = (f) => r.root.findAll(f), txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join(""));
  const seen = (n) => (typeof n === "string" ? n : n?.props?.["data-advanced-fold"] != null ? "" : (n?.children || []).map(seen).join("")); // #5618: what shows with the Advanced folds closed
  const press = async (b) => { await TestRenderer.act(async () => { b.props.onClick(); }); await wait(200); };
  const nameIt = async () => { const ok = all((n) => n.type === "button" && txt(n) === "OK")[0]; assert.ok(ok, "the name is asked"); await press(ok); }; // #5779: asked when the result is added
  const runButton = () => all((n) => n.props["data-run"] != null)[0];
  return {
    text: () => txt(r.root), open: () => seen(r.root), limitedTo: () => all((n) => n.type === "select" && n.props["aria-label"] === "Restrict to a modelled volume")[0].props.value,
    tick: async () => { await TestRenderer.act(async () => { all((n) => n.type === "select" && n.props["aria-label"] === "Restrict to a modelled volume")[0].props.onChange({ target: { value: "s1" } }); }); await wait(200); },
    model: async () => {
      assert.equal(runButton().props.disabled, false); await press(runButton());
      for (let i = 0; i < 300 && !all((n) => n.props["data-mcp"] === "estimate-result").length; i++) await wait(100);
      await press(runButton()); await nameIt(); return added.at(-1);
    },
    close: () => TestRenderer.act(() => r.unmount()),
  };
}
const inBox = (c) => c.x >= BOX.x0 && c.x <= BOX.x1 && c.y >= BOX.x0 && c.y <= BOX.x1 && c.z >= BOX.z0 && c.z <= BOX.z1;

test("a sound shell, with or without a little artificial wall, is offered, not chosen, and limits only when chosen", async () => {
  for (const params of [{}, { wallShare: 0.13, wallAreaShare: 0.08 }]) {
    let d = await open(shell(params)); assert.equal(d.limitedTo(), ""); assert.match(d.open(), /Grade shell does not limit it/); assert.doesNotMatch(d.text(), /search radius, not on|under half of its|Restricted to/);
    let m = await d.model(); assert.equal(m.params.restrictedToVolumeName, undefined); assert.ok(m.cells.some((c) => !inBox(c))); d.close();
    d = await open(shell(params)); await d.tick(); assert.equal(d.limitedTo(), "s1");
    m = await d.model(); assert.equal(m.params.restrictedToVolumeName, "Zn shell"); assert.equal(m.params.restrictedByDefault, undefined); assert.ok(m.cells.length > 0 && m.cells.every(inBox)); d.close();
  }
});

test("over 20 % of artificial wall, or under half of its composites: the reason said under the list of volumes, and choosing it limits the estimate", async () => {
  for (const [params, why] of [[{ wallShare: 0.1, wallAreaShare: 0.31 }, /Not limited to the grade shell "Zn shell"\. 31% of it lies on its search or reach limit, not on a grade boundary\./], [{ compositesInShell: { above: 100, inside: 30 } }, /Not limited to the grade shell "Zn shell"\. /]]) {
    const d = await open(shell(params)); assert.equal(d.limitedTo(), ""); assert.match(d.open(), /Grade shell does not limit it/); assert.match(d.text(), why);
    await d.tick(); assert.equal(d.limitedTo(), "s1"); assert.doesNotMatch(d.text(), why);
    const m = await d.model(); assert.equal(m.params.restrictedToVolumeName, "Zn shell"); assert.ok(m.cells.length > 0 && m.cells.every(inBox)); d.close();
  }
});

test("#5618: with heights from a surface the choice limits there too", async () => {
  const d = await open(shell({}), { heightsFrom: "ground" }); assert.equal(d.limitedTo(), ""); await d.tick(); assert.equal(d.limitedTo(), "s1"); d.close();
});
