// TASKS.csv #6055 — Grade-tonnage's one-hole check (lib/oneHole.js): the hole whose samples give the most metal at each cut-off, and the metal left when the
// estimate is made again without it. Against a plain recount by hand; then through the Estimation window and the saved model. Made-up holes.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build, stop } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { estimateBlockModel } from "../src/lib/estimation.js";
import { checkColumns } from "../src/lib/estimationCells.js";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";
import { oneHoleRows, oneHoleRecord, oneHoleRow, oneHoleLine } from "../src/lib/oneHole.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-oneHole6055-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/GradeEstimationModal.jsx")}; export { default as Tonnage } from ${js("components/GradeTonnageModal.jsx")}; export { StoreProvider, useStore } from ${js("lib/store.jsx")}; export { lastEstimateSettings } from ${js("lib/estimateMemory.js")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom", "react-test-renderer"], loader: { ".js": "jsx" }, logLevel: "silent",
  plugins: [{ name: "shell", setup(b) { b.onLoad({ filter: /[\\/]PromptModal\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ defaultValue, onConfirm }) => React.createElement("button", { "data-name": defaultValue, onClick: () => onConfirm(defaultValue) }, "OK");' }));
    b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: `export default function StepDialog({ steps }) { return React.createElement("div", null, steps.map((s) => React.createElement("div", { key: s.key, "data-step": s.key }, s.render())), React.createElement("button", { "data-run": "", disabled: !!steps.at(-1).primary?.disabled, onClick: steps.at(-1).primary?.onClick })); }` })); } }] })).outputFiles[0].text);
await stop();
const B = await import(pathToFileURL(out).href);

// a 4 x 4 pattern of 30 m; H11 runs high, H22 less so, and H33 (a twin of H22, 1 m away) shares its ground
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const points = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const twin = i === 3 && j === 3, x = twin ? 61 : 30 * i, y = twin ? 60 : 30 * j; for (let z = -1; z > -40; z -= 2) points.push({ hole_id: `H${i}${j}`, x, y, z, length: 2, value: +((i === 1 && j === 1 ? 6 : i >= 2 && j === i ? 2.5 : 0.4) * (0.5 + rnd())).toFixed(3) }); }
const bounds = { xmin: -10, xmax: 100, ymin: -10, ymax: 100, zmin: -40, zmax: 0 }, cellSize = { dx: 5, dy: 5, dz: 5 };
const base = { bounds, cellSize, method: "idw2", searchRadius: 45, minSamples: 2, maxSamples: 12, minHoles: 1, maxPerHole: 4, support: true }, vg = { model: "spherical", nugget: 0.2, sill: 1.4, range: 40 };
const KINDS = { idw2: {}, nn: { method: "nn" }, "ok, with a drift": { method: "ok", variogram: vg, drift: "linear" }, "a trend": { trend: { basis: { major: { x: 0.8, y: 0.6, z: 0 }, semiMajor: { x: -0.6, y: 0.8, z: 0 }, minor: { x: 0, y: 0, z: 1 } }, scales: { major: 1, semiMajor: 1.5, minor: 2 } } }, "a high-grade limit": { highGrade: { min: 5, factor: 0.5, radiusM: 20 } } };

for (const [name, more] of Object.entries(KINDS)) test(`each hole's part of every block (${name}): they add up, and to the metal the samples are credited with; asking for some blocks changes none of them`, () => {
  const r = estimateBlockModel(points, { ...base, ...more, byHole: true, columns: true });
  const plain = estimateBlockModel(points, { ...base, ...more, carry: true, columns: true }), b = r.byHole, n = r.columns.n, of = new Map();
  assert.equal(r.carry, undefined); assert.deepEqual(r.columns.value, plain.columns.value); assert.equal(b.start.length, n + 1); assert.ok(n > 1000);
  for (let i = 0; i < n; i++) { let t = 0; for (let k = b.start[i]; k < b.start[i + 1]; k++) { t += b.part[k]; const h = b.holes[b.hole[k]]; of.set(h, (of.get(h) || 0) + b.part[k] * r.columns.value[i]); } assert.ok(Math.abs(t - 1) < 1e-9); }
  const want = new Map(); points.forEach((p, i) => want.set(p.hole_id, (want.get(p.hole_id) || 0) + plain.carry[i]));
  for (const [h, v] of want) assert.ok(Math.abs(v - (of.get(h) || 0)) < 1e-6 * (1 + v), h);
  const { nx, ny } = r.grid, num = (i) => Math.round((r.columns.x[i] - bounds.xmin) / 5 - 0.5) + nx * (Math.round((r.columns.y[i] - bounds.ymin) / 5 - 0.5) + ny * Math.round((r.columns.z[i] - bounds.zmin) / 5 - 0.5));
  const some = Array.from({ length: n }, (_, i) => i).filter((i) => i % 7 === 3), few = estimateBlockModel(points, { ...base, ...more, byHole: true, columns: true, only: Uint32Array.from(some, num) });
  assert.equal(few.columns.n, some.length); assert.deepEqual([...few.columns.value], some.map((i) => r.columns.value[i]));
});

const CUTS = [0, 0.5, 1, 2, 4, 50];
function setup(more = {}, trim = (c) => c) {
  const opts = { ...base, ...more }, est = estimateBlockModel(points, opts), cells = trim(est.cells), calls = [];
  const estimate = async (kind, pts, o, { checkOnly } = {}) => { calls.push({ holes: new Set(pts.map((p) => p.hole_id)), only: !!o.only }); const r = estimateBlockModel(pts, { ...o, columns: !!checkOnly }); return checkOnly ? { ...r, checkColumns: checkColumns(r.columns) } : r; };
  const metal = (list, o = {}) => gradeTonnageTable(list, { cutoffs: CUTS, density: 2.7, unit: "g/t", ...o }).map((r) => r.metal);
  return { run: { points, opts, grid: est.grid, trim: async (c) => trim(c) }, cells, calls, estimate, metal, view: (o = {}) => ({ cells, cutoffs: o.cutoffs || CUTS, whole: gradeTonnageTable(cells, { cutoffs: CUTS, density: 2.7, unit: "g/t", ...o }).map((r) => r.metal), metal: (l) => metal(l, o), ...o }) };
}

for (const [name, more, trim, o] of [["idw2", {}, undefined, {}], ["kriging", { method: "ok", variogram: vg }, undefined, {}], ["cut at the ground, between holes only, density by block", {}, (c) => c.filter((q) => q.z < -8), { interpolatedOnly: true, densityOf: (c) => (c.x > 60 ? 3.4 : 2.6) }]]) test(`the hole and the metal without it are those of a recount by hand: ${name}`, async () => {
  const s = setup(more, trim), rows = await oneHoleRows(s.run, s.cells, s.view(o), { estimate: s.estimate }), rho = o.densityOf || (() => 2.7);
  const r = estimateBlockModel(points, { ...s.run.opts, byHole: true, columns: true }), at = new Map(); for (let i = 0; i < r.columns.n; i++) at.set(`${r.columns.x[i]},${r.columns.y[i]},${r.columns.z[i]}`, i);
  const whole = s.metal(s.cells, o);
  CUTS.forEach((cut, c) => {
    const sum = {}; let all = 0;
    for (const q of s.cells) if (q.value >= cut && (!o.interpolatedOnly || (q.support === "interpolated" && !q.oneSided))) { const i = at.get(`${q.x},${q.y},${q.z}`), m = q.value * 125 * rho(q); all += m; for (let k = r.byHole.start[i]; k < r.byHole.start[i + 1]; k++) { const h = r.byHole.holes[r.byHole.hole[k]]; sum[h] = (sum[h] || 0) + m * r.byHole.part[k]; } }
    const top = Object.entries(sum).sort((a, b) => b[1] - a[1])[0], row = rows[c]; assert.equal(row.cutoff, cut);
    if (!top) { assert.deepEqual(row, { cutoff: cut, hole: null, sharePct: null, changePct: null }); return; }
    assert.equal(row.hole, top[0]); assert.ok(Math.abs(row.sharePct - (100 * top[1]) / all) < 0.051);
    const left = s.metal((trim || ((x) => x))(estimateBlockModel(points.filter((p) => p.hole_id !== top[0]), s.run.opts).cells), o)[c];
    assert.ok(Math.abs(row.changePct - 100 * (left / whole[c] - 1)) < 0.051, `${row.changePct}`);
  });
  assert.equal(rows[5].hole, null, "nothing at 50 g/t"); assert.equal(rows[4].hole, "H11"); assert.ok(rows[4].changePct < -90);
});

test("one short run for the parts and one per hole named; another density or higher cut-offs ask for none, a lower cut-off for the parts again; a stopped run says so", async () => {
  const s = setup(), v = s.view(), first = await oneHoleRows(s.run, s.cells, v, { estimate: s.estimate }), names = [...new Set(first.map((r) => r.hole).filter(Boolean))];
  assert.equal(s.calls.length, 1 + names.length); assert.equal(s.calls[0].only, true); assert.equal(s.calls[0].holes.size, 16); s.calls.slice(1).forEach((c, i) => { assert.equal(c.holes.size, 15); assert.ok(!c.holes.has(names[i])); });
  assert.deepEqual(await oneHoleRows(s.run, s.cells, s.view({ densityOf: () => 3.1 }), { estimate: s.estimate }), first); assert.equal(s.calls.length, 1 + names.length);
  const t = setup(), high = { ...t.view(), cutoffs: [2, 4], whole: t.metal(t.cells).slice(3, 5), metal: (l) => t.metal(l).slice(3, 5) }; assert.deepEqual(await oneHoleRows(t.run, t.cells, high, { estimate: t.estimate }), first.slice(3, 5));
  const had = t.calls.length; await oneHoleRows(t.run, t.cells, t.view(), { estimate: t.estimate }); assert.equal(t.calls.filter((c) => c.only).length, 2); assert.equal(t.calls.length - had, 1 + names.filter((h) => !first.slice(3, 5).some((r) => r.hole === h)).length);
  const stopped = Object.assign(new Error("Cancelled."), { cancelled: true }); await assert.rejects(oneHoleRows(setup().run, s.cells, v, { estimate: async () => { throw stopped; } }), stopped);
});

test("the record answers only for what it was made on, and the exports say it", () => {
  const k = oneHoleRecord([{ cutoff: 1, hole: "H11", sharePct: 41.2, changePct: -38.4 }, { cutoff: 50, hole: null, sharePct: null, changePct: null }], { element: "Au", unit: "g/t", basis: "the whole model; every block; one density" });
  assert.equal(oneHoleRow(k, k.basis, 1).hole, "H11"); assert.equal(oneHoleRow(k, k.basis, 2), null); assert.equal(oneHoleRow(k, "another", 1), null); assert.equal(oneHoleRow(null, k.basis, 1), null);
  assert.match(oneHoleLine(k), /^One-hole check \(Au\): the whole model; every block; one density \| at 1 g\/t, H11 gives 41\.2 % of the metal; estimated again without it, -38\.4 % \| only the holes named/); assert.doesNotMatch(oneHoleLine(k), /at 50/);
  const lines = blockModelParamLines({ name: "Au", source: "estimate-idw2", cells: [], params: { element: "Au", oneHoleCheck: k } }); assert.equal(lines.filter((l) => l.includes("H11 gives 41.2 %")).length, 1); assert.ok(!lines.some((l) => l.includes("[object")));
});

// ---- in the windows
const mounted = new Set();
test.afterEach(() => { for (const r of mounted) TestRenderer.act(() => r.unmount()); mounted.clear(); });
const wait = (ms) => TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, ms)); }), txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join(""));
const tools = (r) => {
  const all = (f) => r.root.findAll(f), one = (f) => all(f)[0], until = async (f, what) => { for (let i = 0; i < 300; i++) { const x = f(); if (x) return x; await wait(100); } throw new Error(`no ${what}`); };
  const table = () => one((n) => n.type === "table" && n.props["data-grade-tonnage"] != null), tick = () => one((n) => n.type === "input" && n.props["data-one-hole"] != null);
  const heads = () => table().findAll((n) => n.type === "th").map(txt), col = (name) => { const i = heads().indexOf(name); return i < 0 ? null : table().findAll((n) => n.type === "tr").slice(1).map((q) => q.findAll((n) => n.type === "td")[i]); };
  return { all, one, until, table, tick, heads, col, set: (on) => TestRenderer.act(async () => tick().props.onChange({ target: { checked: on } })), press: async (b) => { await TestRenderer.act(async () => b.props.onClick()); await wait(150); },
    density: (v) => TestRenderer.act(async () => one((n) => n.type?.name === "NumberInput" && n.props.step === 0.01).props.onChange(v)) };
};
const HOLE = "Hole with most metal", LEFT = "Without it (troy oz)";
async function open() {
  B.lastEstimateSettings.clear(); let st, r;
  const collars = [...new Set(points.map((p) => p.hole_id))].map((h) => { const p = points.find((q) => q.hole_id === h); return { hole_id: h, x: p.x, y: p.y, z: 0, azimuth: 0, dip: 90, length: 40 }; });
  const assays = points.map((p) => ({ hole_id: p.hole_id, from: -p.z - 1, to: -p.z + 1, values: { Au: p.value } }));
  const Gate = () => { st = B.useStore(); return React.createElement(B.Modal, { assays, assayElements: [{ symbol: "Au", unit: "g/t" }], layers: {}, collars, survey: [], volumeShells: [], trend: null, onAddModel: (m) => st.addVoxelModel(m), onClose() {} }); };
  await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(Gate))); }); mounted.add(r); await wait(300);
  const d = tools(r), main = () => d.one((n) => n.props["data-run"] != null), button = (t) => d.one((n) => n.type === "button" && txt(n) === t);
  return { ...d, models: () => st.voxelModels, run: async () => { await d.press(main()); await d.until(() => d.one((n) => n.props["data-mcp"] === "estimate-result"), "result"); }, add: async () => { await d.press(main()); await d.press(button("OK")); }, tonnage: async () => { await d.press(button("Grade-tonnage…")); await d.until(d.table, "table"); } };
}

test("from an Estimation result: off until ticked, then a hole and what is left at each cut-off; the figures stay with the model, before or after it is added", async () => {
  const d = await open(); await d.run(); await d.tonnage();
  assert.equal(d.tick().props.checked, false); assert.equal(d.tick().props.disabled, true, "no tonnes, no metal"); await d.density(2.7); assert.equal(d.tick().props.disabled, false); assert.ok(!d.heads().includes(HOLE));
  await d.set(true); assert.ok(d.heads().includes(HOLE) && d.heads().includes(LEFT)); assert.equal(txt(d.col(HOLE)[0]), "…");
  await d.until(() => txt(d.col(HOLE)[0]) !== "…", "figures"); const holes = d.col(HOLE).map(txt), left = d.col(LEFT);
  assert.ok(holes.some((h) => /^H11, \d+ %$/.test(h)), holes.join(" | ")); assert.ok(left.some((c) => /^[\d,.]+ \(−\d+ %\)$/.test(txt(c))), left.map(txt).join(" | "));
  for (const c of left) { const m = /\(−(\d+) %\)/.exec(txt(c)); if (m && Number(m[1]) !== 20) assert.equal(c.props.style.color === "var(--color-warn-text)", Number(m[1]) > 20, txt(c)); }
  const hover = d.table().findAll((n) => n.type === "th" && txt(n) === HOLE)[0].props.title; assert.match(hover, /brown when 20 % lower or more\. Only listed holes were tested\.$/);
  await d.add(); await d.until(() => d.models().at(-1)?.params.oneHoleCheck, "record on the model"); const k = d.models().at(-1).params.oneHoleCheck; assert.equal(k.basis, "the whole model; every block; one density"); assert.equal(k.rows.length, holes.length);
  await d.set(false); assert.ok(!d.heads().includes(HOLE));
});

test("a saved model shows what it kept, for the same count only; one with nothing kept says where to run it; an imported model has no tick", async () => {
  const cells = [1, 2, 3, 4].map((v, i) => ({ x: 10 * i, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: v, support: i < 3 ? "interpolated" : "extrapolated" })), rec = oneHoleRecord([{ cutoff: 0, hole: "H11", sharePct: 40, changePct: -30 }, { cutoff: 1, hole: "H22", sharePct: 30, changePct: -19.6 }], { element: "Au", unit: "g/t", basis: "the whole model; every block; one density" });
  const show = async (params, source = "estimate-idw2") => { let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(B.Tonnage, { model: { id: "m", name: "Au", source, cells, tonnageDensity: 2.7, params }, epsg: 26909, onClose() {} }))); }); mounted.add(r); await wait(50); return tools(r); };
  const own = { tool: "Grade estimation", element: "Au", unit: "g/t" }, d = await show({ ...own, oneHoleCheck: rec });
  assert.equal(d.tick().props.checked, true); const cut = d.heads().indexOf("Cut-off (g/t)"), at = (n) => d.table().findAll((q) => q.type === "tr").slice(1).findIndex((q) => txt(q.findAll((c) => c.type === "td")[cut]) === n);
  assert.equal(txt(d.col(HOLE)[at("0")]), "H11, 40 %"); assert.match(txt(d.col(LEFT)[at("0")]), /^[\d,.]+ \(−30 %\)$/); assert.equal(d.col(LEFT)[at("0")].props.style.color, "var(--color-warn-text)"); assert.notEqual(d.col(LEFT)[at("1")].props.style.color, "var(--color-warn-text)", "19.6 % is not 20");
  assert.equal(txt(d.col(HOLE)[at("2")]), "—", "a cut-off it was not made at");
  await TestRenderer.act(async () => d.one((n) => n.type === "label" && txt(n) === "Only interpolated blocks").findByType("input").props.onChange({ target: { checked: true } })); assert.equal(txt(d.col(HOLE)[0]), "—", "another count");
  const e = await show(own); assert.equal(e.tick().props.disabled, true); assert.match(e.one((n) => n.type === "label" && txt(n) === "One-hole check").props.title, /from an Estimation result/); assert.ok(!e.heads().includes(HOLE));
  // #5990 — a surface that still knew the hole left out: said under the table, for the count it was made on
  const said = (g) => txt(g.table().parent.parent).includes("The surface used every hole."), knew = (surface) => ({ ...own, oneHoleCheck: { ...rec, rows: rec.rows.map((r) => ({ ...r, surface })) } }), g = await show(knew("whole")); assert.equal(said(g), true); assert.equal(said(d), false); assert.equal(said(await show(knew("again"))), false);
  await TestRenderer.act(async () => g.one((n) => n.type === "label" && txt(n) === "Only interpolated blocks").findByType("input").props.onChange({ target: { checked: true } })); assert.equal(said(g), false, "another count");
  const f = await show({ element: "Au", unit: "g/t" }, "csv"); assert.equal(f.tick(), undefined);
});

test("a kept check on a model whose unit gives no metal opens without it", async () => {
  let r; const rec = oneHoleRecord([{ cutoff: 0, hole: "H11", sharePct: 40, changePct: -30 }], { element: "Au", unit: "g/t", basis: "the whole model; every block; one density" });
  await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(B.Tonnage, { model: { id: "m", name: "X", source: "estimate-idw2", tonnageDensity: 2.7, cells: [{ x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 1 }], params: { tool: "Grade estimation", unit: "SI", oneHoleCheck: rec } }, epsg: 26909, onClose() {} }))); }); mounted.add(r);
  const d = tools(r); assert.equal(d.tick(), undefined); assert.ok(!d.heads().includes(HOLE)); assert.ok(d.heads().includes("Tonnes"));
});
