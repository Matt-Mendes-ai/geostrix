// TASKS.csv #5543 — the Variogram tool's 'Ground' plane: pairs below a loaded terrain, on the mounted tool. Made-up data.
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
const dir = mkTemp(path.join(cache, "gs-vgheights5543-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/VariogramModal.jsx")}; export { StoreProvider, useStore } from ${js("lib/store.jsx")}; export { lastEstimateSettings } from ${js("lib/estimateMemory.js")}; export { heightsPrint } from ${js("lib/heightsPrint.js")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom", "react-test-renderer"], loader: { ".js": "jsx" }, logLevel: "silent",
  // only the step shell (a portal) is replaced: every step is shown, and the last one's button runs it
  plugins: [{ name: "shell", setup(b) { b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: `export default function StepDialog({ steps }) { return React.createElement("div", null, steps.map((s) => React.createElement("div", { key: s.key, "data-step": s.key }, s.render())), React.createElement("button", { "data-run": "", disabled: !!steps.at(-1).primary?.disabled, onClick: steps.at(-1).primary?.onClick }), steps.at(-1).secondary && React.createElement("button", { "data-second": "", onClick: steps.at(-1).secondary.onClick }, steps.at(-1).secondary.label)); }` })); } }] })).outputFiles[0].text);
await stop();
const B = await import(pathToFileURL(out).href);

// a grade that follows the depth below a hilly ground, in vertical holes from that ground
const hill = (x, y) => 100 + 20 * Math.sin((2 * Math.PI * x) / 200) + 8 * Math.cos(y / 40);
const terrain = (() => { const n = 45, e = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) e.push(hill(-60 + i * 10, 380 - j * 10)); return { name: "Hills", bbox: [-60, -60, 380, 380], gridW: n, gridH: n, elevations: e }; })();
const assays = [], collars = [];
for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const hole_id = `DH-${i}-${j}`, x = i * 50, y = j * 50; collars.push({ hole_id, x, y, z: hill(x, y), azimuth: 0, dip: 90, length: 60 }); for (let d = 0; d < 60; d += 2) assays.push({ hole_id, from: d, to: d + 2, values: { Zn: 2 + Math.sin((d + 1) / 4 + x / 90) } }); }

const mounted = new Set();
test.afterEach(() => { for (const r of mounted) TestRenderer.act(() => r.unmount()); mounted.clear(); });
async function open(ground) {
  B.lastEstimateSettings.clear(); let st;
  const Gate = () => { st = B.useStore(); const [on, setOn] = React.useState(false); React.useEffect(() => { if (ground) st.addTerrain(ground); setOn(true); }, []); return on ? React.createElement(B.Modal, { assays, assayElements: [{ symbol: "Zn", unit: "%" }], layers: {}, collars, survey: [], onClose() {} }) : null; };
  const wait = (ms) => TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, ms)); });
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(Gate))); }); mounted.add(r); await wait(200);
  const txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join("")), all = (f) => r.root.findAll(f), act = async (f) => { await TestRenderer.act(async () => f()); await wait(50); };
  await act(() => all((n) => n.type === "button" && txt(n) === "In a plane")[0].props.onClick());
  await act(() => all((n) => n.type === "select" && n.findAllByType("option").some((o) => o.props.value === "between"))[0].props.onChange({ target: { value: "between" } })); // vertical holes have no level pairs down the hole
  const plane = () => all((n) => n.type === "select" && n.props["aria-label"] === "Plane of the pairs")[0];
  return { st: () => st, options: () => plane().findAllByType("option").map((o) => [o.props.value, txt(o)]), text: () => txt(r.root), pick: (v) => act(() => plane().props.onChange({ target: { value: v } })),
    run: async () => { await act(() => all((n) => n.props["data-run"] != null)[0].props.onClick()); for (let i = 0; i < 100; i++) { const b = all((n) => n.type === "button" && /Use in Estimation/.test(txt(n)))[0]; if (b) return b; await wait(50); } const t = txt(r.root), k = t.indexOf("Compute variogram"); throw new Error("no result: " + t.slice(t.lastIndexOf("Computes") - 900)); }, act };
}

test("the Variogram tool pairs below a loaded terrain, and the model it sends says so", async () => {
  const none = await open(null); assert.ok(!none.options().some(([v]) => v === "ground"), "no terrain, no ground");
  const d = await open(terrain); assert.deepEqual(d.options().find(([v]) => v === "ground"), ["ground", "Ground"]);
  await d.pick("ground"); const send = await d.run(); assert.match(d.text(), /below "Ground" \(flattened\)/);
  await d.act(() => send.props.onClick());
  const got = [...B.lastEstimateSettings.values()].at(-1); assert.deepEqual(got.vgHeights, { from: "ground", print: B.heightsPrint("ground", { terrain: d.st().terrain }) });
  await d.pick("auto"); await d.act(() => d.run()); // level pairs again: nothing is handed over as flattened
});
