// TASKS.csv #5987 — the grade estimate's hole-out check was lost when its window closed. Its figures (not its pairs) stay with the block model made from
// the run they checked, whichever of the two came first, and never with another run's; the card, Grade-tonnage and the exports say them. Made-up holes.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build, stop } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { crossValidate } from "../src/lib/estimation.js";
import * as rows from "../src/lib/crossValRows.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";
import { provenanceText } from "../src/lib/modelExport.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-holeOut5987-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/GradeEstimationModal.jsx")}; export { StoreProvider, useStore } from ${js("lib/store.jsx")}; export { lastEstimateSettings } from ${js("lib/estimateMemory.js")}; export { default as Record } from ${js("components/GradeEstimationCheckRecord.jsx")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom", "react-test-renderer"], loader: { ".js": "jsx" }, logLevel: "silent",
  plugins: [{ name: "shell", setup(b) { b.onLoad({ filter: /[\\/]PromptModal\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ defaultValue, onConfirm }) => React.createElement("button", { "data-name": defaultValue, onClick: () => onConfirm(defaultValue) }, "OK");' }));
    b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: `export default function StepDialog({ steps }) { return React.createElement("div", null, steps.map((s) => React.createElement("div", { key: s.key, "data-step": s.key }, s.render())), React.createElement("button", { "data-run": "", disabled: !!steps.at(-1).primary?.disabled, onClick: steps.at(-1).primary?.onClick })); }` })); } }] })).outputFiles[0].text);
await stop();
const B = await import(pathToFileURL(out).href);

function drill() {
  const assays = [], collars = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const hole_id = `DH-${i}-${j}`; collars.push({ hole_id, x: i * 40, y: j * 40, z: 0, azimuth: 0, dip: 90, length: 60 });
    for (let d = 0; d < 60; d += 2) assays.push({ hole_id, from: d, to: d + 2, values: { Zn: 1 + 0.5 * i + 0.2 * j + (d % 7) / 10 } });
  }
  return { assays, collars };
}
const mounted = new Set();
test.afterEach(() => { for (const r of mounted) TestRenderer.act(() => r.unmount()); mounted.clear(); });
async function open(saved = null) {
  B.lastEstimateSettings.clear();
  const body = drill(); let st, r;
  const Gate = () => { st = B.useStore(); const [on, setOn] = React.useState(false);
    React.useEffect(() => { if (saved) B.lastEstimateSettings.set(String(st.getProjectToken().key ?? ""), saved); setOn(true); }, []);
    return on ? React.createElement(B.Modal, { assays: body.assays, assayElements: [{ symbol: "Zn", unit: "%" }], layers: {}, collars: body.collars, survey: [], volumeShells: [], trend: null, onAddModel: (m) => st.addVoxelModel(m), onClose() {} }) : null; };
  const wait = (ms) => TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, ms)); });
  await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(Gate))); }); mounted.add(r);
  await wait(300);
  const all = (f) => r.root.findAll(f), one = (f) => all(f)[0], txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join(""));
  const until = async (f, what) => { for (let i = 0; i < 300; i++) { const x = f(); if (x) return x; await wait(100); } throw new Error(`no ${what}`); };
  const press = async (b) => { await TestRenderer.act(async () => b.props.onClick()); await wait(150); };
  const main = () => one((n) => n.props["data-run"] != null), button = (t) => one((n) => n.type === "button" && txt(n) === t);
  return {
    models: () => st.voxelModels, press, button, wait,
    run: async () => { await press(main()); await until(() => one((n) => n.props["data-mcp"] === "estimate-result"), "result"); },
    add: async () => { await press(main()); await press(button("OK")); return st.voxelModels.at(-1); },
    check: async () => { await press(button("Hole-out check")); return until(() => one((n) => n.type === "div" && n.props["data-hole-out-line"] != null), "check"); },
    figure: (name) => { const tile = all((n) => n.type?.name === "Figures" && n.props["data-hole-out-line"] != null)[0].props.tiles.filter(Boolean).find((t) => t[0] === name); return txt({ children: [TestRenderer.create(React.createElement("i", null, tile[1])).root] }); },
    root: r.root, txt,
  };
}
const KEYS = ["averageRmse", "composites", "compositesScored", "correlation", "element", "holes", "holesScored", "method", "rmse", "unit"];

test("#5987 the check run before the model is added goes with it: figures only, those of the window", async () => {
  const d = await open(); await d.run(); await d.check();
  const m = await d.add(), k = m.params.holeOutCheck;
  assert.ok(k, "the model has the check");
  assert.deepEqual(Object.keys(k).filter((x) => k[x] != null && !/^(variogram|holesKeptFullFit)$/.test(x)).sort(), KEYS);
  assert.deepEqual([k.element, k.unit, k.holesScored, k.holes, k.method], ["Zn", "%", 20, 20, m.params.method]);
  assert.ok(k.rmse > 0 && k.averageRmse > 0 && k.compositesScored > 20);
  assert.equal(d.figure("Typical error (RMSE)"), `${rows.sigText(k.rmse)} %`);
  assert.ok(JSON.stringify(k).length < 500, "no pairs");
});

test("#5987 the check run after the model is added reaches that model, and only it", async () => {
  const d = await open(); await d.run();
  const m = await d.add(); assert.equal(m.params.holeOutCheck, undefined);
  await d.check(); await d.wait(200);
  assert.equal(d.models().length, 1); assert.equal(d.models()[0].id, m.id);
  assert.ok(d.models()[0].params.holeOutCheck?.rmse > 0);
  assert.equal(d.models()[0].cells, m.cells, "the blocks are untouched");
});

test("#5987 a new run starts without a check: the last one stays with its own model", async () => {
  const d = await open(); await d.run(); await d.check(); const first = await d.add(), kept = first.params.holeOutCheck;
  assert.ok(kept);
  await d.press(d.button("Swath plot"));
  const el = d.root.findAll((n) => n.type === "select" && n.findAllByType("option").some((o) => o.props.value === "idw3"))[0]; assert.ok(el, "the method's list");
  await TestRenderer.act(async () => el.props.onChange({ target: { value: el.props.value === "idw3" ? "idw2" : "idw3" } })); await d.wait(300);
  await d.run(); const second = await d.add();
  assert.equal(d.models().length, 2); assert.equal(second.params.holeOutCheck, undefined);
  assert.equal(d.models()[0].params.holeOutCheck, kept);
  await d.check(); await d.wait(200);
  assert.notEqual(d.models()[1].params.holeOutCheck.method, kept.method); assert.equal(d.models()[0].params.holeOutCheck, kept);
});

const at = (hole, x, z, value) => ({ hole_id: `DH-23-0${hole}`, x, y: 0, z, value, length: 2 });
const pts = []; for (let h = 10; h < 22; h++) for (let i = 0; i < 6; i++) pts.push(at(h, (h - 10) * 25, -2 * i, 1 + (h % 4) + i / 3));
const opts = { method: "ok", searchRadius: 200, minSamples: 1, maxSamples: 16, minHoles: 1, cellSize: { dx: 10, dy: 10, dz: 5 }, variogram: { model: "spherical", nugget: 0.1, sill: 2, range: 80, fitted: true } };
const recordOf = (o = {}, more = {}) => { const opt = { ...opts, ...o }, r = crossValidate(pts, opt); return rows.holeOutRecord({ opts: opt }, { ...r, ...rows.crossValStats(r.actual, r.estimate), averageRmse: rows.crossValStats(r.actual, r.average).rmse, ...more }, { element: "Au", unit: "g/t" }); };

test("#5987 the record says what the variogram was fitted on, and how many holes kept the full fit", () => {
  assert.equal(recordOf().variogram, "fitted once on every hole");
  const each = recordOf({ refitVariogram: true }, { keptFit: 3 });
  assert.deepEqual([each.variogram, each.holesKeptFullFit], ["fitted again without each left-out hole", 3]);
  assert.equal(recordOf({ variogram: { ...opts.variogram, fitted: false } }).variogram, "entered");
  assert.equal(recordOf({ method: "idw2" }).variogram, undefined);
  assert.equal(recordOf({ searchRadius: 0.001, method: "nn", minSamples: 1 }), null, "nothing scored: nothing kept");
});

test("#5987 the exports say it in one line, and nothing when no check was run", () => {
  const rec = { ...recordOf({ refitVariogram: true }, { keptFit: 3 }), rmse: 2.5, averageRmse: 2.4, correlation: -0.019 };
  const model = (k) => ({ name: "Au estimate", source: "estimate-ok", cells: [{ x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 5, value: 1 }], params: { tool: "Grade estimation", element: "Au", unit: "g/t", method: "ok", ...(k ? { holeOutCheck: k } : {}) } });
  const line = blockModelParamLines(model(rec)).filter((l) => /hole-out/i.test(l));
  assert.deepEqual(line, ["Hole-out check (Au, ok): 12 of 12 holes and 72 of 72 composites scored, each hole from the others | RMSE 2.5 g/t (the plain average of the other holes: 2.4; the estimate is no better than it) | correlation -0.019 | variogram fitted again without each left-out hole; 3 hole(s) kept the full fit"]);
  assert.match(blockModelParamLines(model({ ...rec, rmse: 1 })).join("\n"), /\(the plain average of the other holes: 2\.4\)/);
  assert.match(rows.holeOutLine({ ...rec, rmse: 0.00034712, averageRmse: 0.0003, correlation: null }), /RMSE 0\.0003471 g\/t .*others? holes: 0\.0003; .*correlation not known/);
  assert.doesNotMatch(blockModelParamLines(model(null)).join("\n"), /hole-out/i);
  const t = { nx: 1, ny: 1, nz: 1, ...Object.fromEntries(["x", "y", "z"].map((a) => [a, { min: 0, max: 10 }])) };
  assert.match(provenanceText(model(rec), t, [], 3156, []), /"holeOutCheck": \{[^}]*"rmse": 2\.5/);
  const gt = readFileSync(path.join(src, "components/GradeTonnageModal.jsx"), "utf8");
  assert.match(gt, /model\.params\?\.holeOutCheck \? \[holeOutLine\(model\.params\.holeOutCheck\)\] : \[\]/); assert.match(gt, /<CheckRecord params=\{model\.params\} \/>/);
  assert.match(readFileSync(path.join(src, "components/BlockModelCard.jsx"), "utf8"), /<CheckRecord params=\{model\.params\} \/>/);
  assert.doesNotMatch(line[0], /resource|measured|indicated|inferred|confidence/i);
});

test("#5987 one line on the model, marked as in the window when no better than the plain average", () => {
  const show = (k) => { let r; TestRenderer.act(() => { r = TestRenderer.create(React.createElement(B.Record, { params: k ? { holeOutCheck: k } : {} })); }); return r; };
  const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join(""));
  const rec = { ...recordOf(), rmse: 2.1, averageRmse: 2.4, correlation: 0.42 };
  const good = show(rec), bad = show({ ...rec, rmse: 2.4 }), marked = (r) => r.root.findAll((n) => typeof n.type === "string" && /warn/.test(n.props.style?.color || "")).length;
  assert.equal(text(good.toJSON()), "Hole-out check: 12 holes · Typical error (RMSE) 2.1 g/t · plain average: 2.4 g/t · r 0.42 · Per-hole refit: no");
  assert.deepEqual([marked(good), marked(bad)], [0, 1]);
  assert.equal(show(null).toJSON(), null);
  assert.match(text(show({ ...rec, variogram: "fitted again without each left-out hole", holesKeptFullFit: 3 }).toJSON()), /Per-hole refit: yes · Full fit kept: 3 holes$/);
  assert.doesNotMatch(text(show({ ...rec, variogram: "entered" }).toJSON()), /refit/);
});

test("#5987 it is saved with the project, and an older model opens as before", () => {
  const cells = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: i / 7 })), k = recordOf();
  const round = (params) => expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([{ id: "a", name: "m", source: "estimate-ok", cells, params }]))))[0];
  assert.deepEqual(round({ element: "Au", holeOutCheck: k }).params.holeOutCheck, JSON.parse(JSON.stringify(k)));
  assert.deepEqual(round({ element: "Au" }).params, { element: "Au" });
});
