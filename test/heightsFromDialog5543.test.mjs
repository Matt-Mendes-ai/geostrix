// TASKS.csv #5543 — Grade estimation's 'Heights from', on the mounted dialog and the real store: sea level leaves everything as it was; a surface brings a flat search and thin cells,
// follows a folded body, says what has no height, refuses what cannot be combined, and is kept with the model. Made-up bodies.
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
const dir = mkTemp(path.join(cache, "gs-heights5543-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/GradeEstimationModal.jsx")}; export { StoreProvider, useStore } from ${js("lib/store.jsx")}; export { lastEstimateSettings } from ${js("lib/estimateMemory.js")}; export { default as HeightsRecord } from ${js("components/GradeEstimationHeightsRecord.jsx")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom", "react-test-renderer"], loader: { ".js": "jsx" }, logLevel: "silent",
  // only the step shell (a portal) is replaced: every step is shown, and the last one's button runs it
  plugins: [{ name: "shell", setup(b) { b.onLoad({ filter: /[\\/]PromptModal\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ defaultValue, onConfirm }) => React.createElement("button", { "data-name": defaultValue, onClick: () => onConfirm(defaultValue) }, "OK");' })); // the name question needs a page
    b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: `export default function StepDialog({ steps }) { return React.createElement("div", null, steps.map((s) => React.createElement("div", { key: s.key, "data-step": s.key }, s.render())), React.createElement("button", { "data-run": "", disabled: !!steps.at(-1).primary?.disabled, onClick: steps.at(-1).primary?.onClick })); }` })); } }] })).outputFiles[0].text);
await stop();
const B = await import(pathToFileURL(out).href);

const top = (x) => -60 + 25 * Math.sin((2 * Math.PI * x) / 200); // the folded sheet's top; it is 8 m thick
function drill(topAt = top) {
  const assays = [], collars = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
    const hole_id = `DH-${i}-${j}`, x = i * 50, y = j * 50; collars.push({ hole_id, x, y, z: 0, azimuth: 0, dip: 90, length: 130 });
    for (let d = 0; d < 130; d += 2) { const z = -(d + 1), t = topAt(x); assays.push({ hole_id, from: d, to: d + 2, values: { Zn: z <= t && z >= t - 8 ? 4 : 0.05 } }); }
  }
  return { assays, collars };
}
function sheet(id, name, zAt, { x0 = -60, x1 = 360, y0 = -60, y1 = 260, step = 10 } = {}) {
  const nx = Math.round((x1 - x0) / step) + 1, ny = Math.round((y1 - y0) / step) + 1, vertices = [], indices = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vertices.push(x0 + i * step, y0 + j * step, zAt(x0 + i * step, y0 + j * step));
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const a = i + nx * j; indices.push(a, a + 1, a + nx, a + 1, a + nx + 1, a + nx); }
  return { id, name, vertices, indices, params: {} };
}
const TOP = sheet("t1", "Top", top), HALF = sheet("h1", "Half", top, { x1: 180 });

const mounted = new Set();
test.afterEach(() => { for (const r of mounted) TestRenderer.act(() => r.unmount()); mounted.clear(); }); // a dialog left open keeps its timers, and the process
async function open(surfaces, { saved = null, props = {}, body = drill() } = {}) {
  B.lastEstimateSettings.clear();
  const all = { assays: body.assays, assayElements: [{ symbol: "Zn", unit: "%" }], layers: {}, collars: body.collars, survey: [], volumeShells: [], trend: null, onAddModel(m) { added.push(m); }, onClose() {}, ...props }, added = [];
  let st;
  const Gate = () => { st = B.useStore(); const key = String(st.getProjectToken().key ?? ""); const [on, setOn] = React.useState(false);
    React.useEffect(() => { if (saved) B.lastEstimateSettings.set(key, saved); st.setGeneratedSurfaces(surfaces); setOn(true); }, []);
    return on ? React.createElement(B.Modal, all) : null; };
  const wait = (ms) => TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, ms)); });
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(Gate))); }); mounted.add(r);
  await wait(300);
  const one = (f) => r.root.findAll(f)[0], txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join(""));
  const select = () => one((n) => n.type === "select" && n.props["data-heights-from"] != null), notes = () => one((n) => n.type?.name === "HeightsNotes"); // #5779: the notes stand under the list
  const press = async (b) => { await TestRenderer.act(async () => b.props.onClick()); await wait(100); };
  return {
    st: () => st, added, wait, row: () => txt(select()) + txt(notes()), options: () => select().findAllByType("option").map((o) => [o.props.value, txt(o), ...(o.props.disabled ? ["off"] : [])]),
    choose: async (v) => { await TestRenderer.act(async () => select().props.onChange({ target: { value: v } })); await wait(200); },
    run: async () => { const b = one((n) => n.props["data-run"] != null); assert.equal(b.props.disabled, false); await TestRenderer.act(async () => b.props.onClick());
      for (let i = 0; i < 300; i++) { await wait(100); const err = one((n) => n.type?.name === "ErrorDetails"), res = one((n) => n.props["data-mcp"] === "estimate-result"); if (err || res) return { error: err ? txt(err) : null, text: res ? txt(res) : "", record: res ? txt(r.root.findAll((n) => n.type === "li" && /^Heights from "/.test(txt(n)))[0]) : "" }; } throw new Error("no answer"); },
    add: async () => { await press(one((n) => n.props["data-run"] != null)); await press(one((n) => n.type === "button" && txt(n) === "OK")); return added.at(-1); }, settings: () => { TestRenderer.act(() => r.unmount()); mounted.delete(r); return [...B.lastEstimateSettings.values()].at(-1); },
  };
}

test("sea level is the default and changes nothing; closed solids are not offered", async () => {
  const box = { id: "b", name: "Box", vertices: [0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10], indices: [0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2] };
  const d = await open([TOP, box]);
  assert.deepEqual(d.options(), [["", "Sea level"], ["ground", "Ground (load a terrain)", "off"], ["surface:t1", "Top"]]); assert.equal(d.row(), "Sea levelGround (load a terrain)Top");
  const s = d.settings(); assert.deepEqual([s.heightsFrom, s.flatReach, s.cellTyped], ["", "", false]);
});

test("a surface brings a flat search and thin cells, sea level brings back what was there, and what the user typed stays", async () => {
  let d = await open([TOP]); const was = await open([TOP]).then((x) => x.settings());
  await d.choose("surface:t1"); assert.match(d.row(), /thin body that bends/); await d.choose(""); let s = d.settings();
  assert.deepEqual([s.flatReach, s.cellSize, s.cellHeight], [was.flatReach, was.cellSize, was.cellHeight]);
  d = await open([TOP]); await d.choose("surface:t1"); s = d.settings();
  assert.deepEqual([s.heightsFrom, s.flatReach, s.cellSize, s.cellHeight, s.searchRadius], ["surface:t1", 3, 13, 2, 130]);
  d = await open([TOP], { saved: { symbol: "Zn", cellSize: 20, cellHeight: "", cellTyped: true, flatReach: 7 } }); await d.choose("surface:t1"); s = d.settings();
  assert.deepEqual([s.flatReach, s.cellSize, s.cellHeight], [7, 20, ""]);
});

test("the run follows the fold, and the model keeps what its heights came from", async () => {
  const d = await open([TOP]); await d.choose("surface:t1"); const r = await d.run();
  assert.equal(r.error, null); assert.equal(r.record, 'Heights from "Top".');
  const m = await d.add(), h = m.params.heightsFrom, inside = (q) => q.x > 0 && q.x < 300 && q.y > 0 && q.y < 200 && q.value >= 2, vol = (cells) => cells.filter(inside).reduce((s, q) => s + q.dx * q.dy * q.dz, 0) / (300 * 200 * 8);
  assert.deepEqual([h.from, h.name, h.samples, h.samplesLeftOut, h.blocksWithoutHeight], ["surface:t1", "Top", 2275, 0, 0]); assert.ok(h.print);
  assert.ok(Math.abs(vol(m.cells) - 1) < 0.15, `${vol(m.cells)}`);
  const right = m.cells.filter(inside).filter((q) => q.z < top(q.x) + 2 && q.z > top(q.x) - 10).length / m.cells.filter(inside).length; assert.ok(right > 0.95, `${right}`);
  const level = await open([TOP]); await level.run(); const m0 = await level.add(); assert.equal(m0.params.heightsFrom, undefined);
  assert.ok(Math.abs(vol(m0.cells) - 1) > Math.abs(vol(m.cells) - 1), `at sea level ${vol(m0.cells)}`);
});

test("a surface over half the holes: the samples left out are said before the run, the blocks lost beside the result", async () => {
  const d = await open([HALF]); await d.choose("surface:h1");
  assert.match(d.row(), /No height for 975 of 2,275 samples: left out\./);
  const r = await d.run(); assert.equal(r.error, null);
  assert.match(r.record, /^Heights from "Half"\. No height for \d+% of the blocks: volume too small\. No height for 975 of 2,275 samples: left out\.$/);
});

test("refused: a surface over few of the samples, a steep one, a structural trend, a variogram made elsewhere, a surface that is gone", async () => {
  const say = async (surfaces, from, o, re) => { const d = await open(surfaces, { ...o, saved: { symbol: "Zn", heightsFrom: from, flatReach: 3, ...o?.saved } }); const r = await d.run(); assert.match(r.error || r.text, re); d.settings(); };
  await say([sheet("s", "Small", top, { x1: 40 })], "surface:s", {}, /Over half the samples have no height there/);
  await say([sheet("s", "Steep", (x) => 2 * x)], "surface:s", {}, /Over half of "Steep" is steeper than 45°/);
  await say([TOP], "surface:t1", { props: { trend: { id: "x", name: "T", dip: 30, dipAzimuth: 90, pitch: 0, ratios: { max: 5, int: 5, min: 1 } } } }, /need no structural trend/);
  await say([TOP], "surface:t1", { saved: { method: "ok", vgModel: "spherical", vgNugget: "0.1", vgSill: "1", vgRange: "80", vgFrom: "All pairs" } }, /variogram was not made below "Top"/);
  await say([TOP], "surface:zz", {}, /That surface is gone/);
});

test("heights from the ground need a loaded terrain: a ground between the collars is not offered (docs/ideas/estimation-heights-proof-3.md)", async () => {
  for (const props of [{ groundAt: () => 0, groundSource: "collars" }, {}]) {
    const d = await open([], { props }); assert.deepEqual(d.options(), [["", "Sea level"], ["ground", "Ground (load a terrain)", "off"]]); d.settings();
  }
  const t = await open([], { props: { groundAt: () => 0, groundSource: "terrain" } }); assert.deepEqual(t.options()[1], ["ground", "Ground"]);
  await t.choose("ground"); assert.match(t.row(), /Only for a thin body that follows the ground/); t.settings();
  const g = await open([], { saved: { heightsFrom: "ground" }, props: { groundAt: () => 0, groundSource: "collars" } }); assert.match(g.row(), /That surface is gone/); // chosen before, and the terrain was removed since
});
