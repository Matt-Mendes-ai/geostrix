// TASKS.csv #5571 — Grade estimation gives a thin body that lies level a cell height from its thickness (at the grade shell's cut-off); dipping bodies, thick
// ones, a project with no grade shell and anything the user typed keep the cells they had. Made-up bodies; the dialog itself is mounted.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build, stop } from "esbuild";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { levelCellHeight, followLevelHeight } from "../src/lib/viewer/thinBodyCells.js";
import { estimatePlane } from "../src/lib/estimatePlane.js";
import { estimateBlockModel } from "../src/lib/estimation.js";
import { trendBasis, trendSearchScales } from "../src/lib/trend.js";

// the dialog, mounted on the real store: only the step shell (a portal) is replaced, by one that shows the Blocks step
globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-level5571-")), out = path.join(dir, "b.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
writeFileSync(out, (await build({ stdin: { contents: `export { default as Modal } from ${js("components/GradeEstimationModal.jsx")}; export { StoreProvider, useStore } from ${js("lib/store.jsx")}; export { lastEstimateSettings } from ${js("lib/estimateMemory.js")};`, resolveDir: src, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom", "react-test-renderer"], loader: { ".js": "jsx" }, logLevel: "silent",
  plugins: [{ name: "shell", setup(b) { b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: `export default function StepDialog({ steps }) { const s = steps.find((x) => x.key === "blocks"); return React.createElement("div", null, s.render()); }` })); } }] })).outputFiles[0].text);
await stop(); // its helper process holds the test runner's pipes open
const B = await import(pathToFileURL(out).href);

const rad = Math.PI / 180;
// 36 holes 50 m apart, 2 m samples, a body `t` m thick at `dip` round 130 m deep; tilt: the holes' dip; noise: lognormal grades in the body
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function drill({ t, dip = 0, tilt = -90, noise = 0, depth = 260 }) {
  const inside = (x, y, z) => Math.abs((z + 130 + Math.tan(dip * rad) * (x - 125)) * Math.cos(dip * rad)) <= t / 2, points = [], collars = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const hole_id = `DH-${i}-${j}`; collars.push({ hole_id, x: i * 50, y: j * 50, z: 0, azimuth: 90, dip: -tilt, length: depth });
    for (let d = 0; d < depth; d += 2) {
      let v = 0; for (let k = 0; k < 8; k++) { const q = d + 0.125 + k / 4; v += (inside(i * 50 + q * Math.cos(tilt * rad), j * 50, q * Math.sin(tilt * rad)) ? 2 : 0.02) / 8; }
      if (noise) v *= Math.exp(noise * Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd()) - noise * noise / 2);
      points.push({ hole_id, x: i * 50 + (d + 1) * Math.cos(tilt * rad), y: j * 50, z: (d + 1) * Math.sin(tilt * rad), from: d, to: d + 2, length: 2, value: v });
    }
  }
  return { points, collars, inside };
}
const plane = (B) => estimatePlane(B.points, { cutoff: 1 })?.trend;
const height = (B, p = plane(B), cut = 1) => levelCellHeight(B.points, cut, p);

test("a level body's height: a third of its thickness, no finer than a third of the cell unless half of it is", () => {
  assert.deepEqual(height(drill({ t: 8 })), { cellHeight: 3.5, thickM: 8 });
  assert.equal(height(drill({ t: 14, dip: 2 })).cellHeight, 4.5);
  assert.equal(height(drill({ t: 14, tilt: -60 })).cellHeight, 4.5); // inclined holes: across the body, not along the hole
  assert.equal(height(drill({ t: 4 })).cellHeight, 2);
});

test("a dipping body, a thick one (noisy grades too) and no cut-off keep the cells", () => {
  for (const dip of [10, 35]) { const B = drill({ t: 8, dip }); assert.ok(plane(B), `${dip}`); assert.equal(height(B), null, `dip ${dip}`); }
  assert.ok(height(drill({ t: 8, dip: 4 })));
  for (const noise of [0, 0.8]) { const B = drill({ t: 60, noise }); assert.equal(height(B, { dip: 0, dipAzimuth: 0, pitch: 0, ratios: { max: 3, int: 3, min: 1 } }), null, `noise ${noise}`); }
  const B = drill({ t: 8 });
  assert.equal(levelCellHeight(B.points, undefined, plane(B)), null);
  assert.equal(height(B, null), null);
});

test("the volume of a level body no longer turns on where the grid falls", () => {
  for (const [t, dip, tilt] of [[8, 0, -90], [8, 2, -60], [14, 2, -90]]) {
    const B = drill({ t, dip, tilt }), p = plane(B), x0 = tilt === -90 ? 60 : 140, spread = (dz) => {
      const v = []; let blocks = 0;
      for (let o = 0; o < 4; o++) {
        const r = estimateBlockModel(B.points.filter((q) => Math.abs(q.z + 130) < 40), { bounds: { xmin: x0, xmax: x0 + 100, ymin: 60, ymax: 160, zmin: -180 + (o / 4) * dz, zmax: -180 + (o / 4) * dz + Math.ceil(100 / dz) * dz }, cellSize: { dx: 10, dy: 10, dz }, maxBlocks: 1e6, method: "idw2", searchRadius: 236, minSamples: 1, maxSamples: 16, minHoles: 2, trend: { basis: trendBasis(p), scales: trendSearchScales(p) } });
        v.push(r.cells.filter((c) => c.value >= 1).reduce((s, c) => s + c.dx * c.dy * c.dz, 0) / ((1e4 * t) / Math.cos(dip * rad))); blocks += r.cells.length;
      }
      return { range: Math.max(...v) - Math.min(...v), mean: v.reduce((a, b) => a + b, 0) / 4, blocks };
    };
    const before = spread(10), after = spread(height(B).cellHeight), what = JSON.stringify([t, dip, tilt, before, after]);
    assert.ok(before.range > 0.35 && after.range < 0.5 * before.range, what);
    assert.ok(Math.abs(after.mean - 1) < 0.15 && after.blocks < 3.2 * before.blocks, what);
  }
});

test("the dialog's own height follows the body; a typed or cleared one stays", () => {
  assert.deepEqual(followLevelHeight(3.5, { cellHeight: "" }), { cellHeight: 3.5, auto: 3.5 });
  assert.deepEqual(followLevelHeight(4.5, { cellHeight: 3.5, auto: 3.5 }), { cellHeight: 4.5, auto: 4.5 });
  assert.deepEqual(followLevelHeight(null, { cellHeight: 3.5, auto: 3.5 }), { cellHeight: "", auto: null });
  for (const s of [{ cellHeight: 6 }, { cellHeight: "", typed: true }, { cellHeight: 3.5, auto: 3.5, typed: true }, { cellHeight: 3.5, auto: 3.5 }]) assert.equal(followLevelHeight(3.5, s), null, JSON.stringify(s));
  assert.equal(followLevelHeight(null, { cellHeight: "" }), null);
});

const box = (z0, z1) => { const p = []; for (const z of [z0, z1]) for (const [x, y] of [[0, 0], [250, 0], [250, 250], [0, 250]]) p.push(x, y, z); return { positions: Float32Array.from(p), indices: Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]) }; };
const shellOf = (t) => ({ id: "s1", name: "Zn shell", ...box(-130 - t / 2, -130 + t / 2), params: { tool: "numeric grade shell", element: "Zn", cutoff: 1 } });
async function open(body, { shell = shellOf(body.t), trend = null, saved = null } = {}) {
  const D = drill(body), props = { assays: D.points.map((p) => ({ hole_id: p.hole_id, from: p.from, to: p.to, values: { Zn: p.value } })), assayElements: [{ symbol: "Zn", unit: "%" }], layers: {}, collars: D.collars, survey: [], volumeShells: shell ? [shell] : [], trend, onAddModel() {}, onClose() {} };
  // saved: what the dialog kept when it was closed earlier in this project
  const Gate = () => { const key = String(B.useStore().getProjectToken().key ?? ""); React.useState(() => { if (saved) B.lastEstimateSettings.set(key, saved); }); return React.createElement(B.Modal, props); };
  let r; await TestRenderer.act(async () => { r = TestRenderer.create(React.createElement(B.StoreProvider, null, React.createElement(Gate))); });
  await TestRenderer.act(async () => { await new Promise((q) => setTimeout(q, 300)); });
  const line = () => r.root.findAll((n) => n.type === "div" && n.props["data-level-height"] != null).map((n) => n.children.join(""));
  return { r, line, close: () => { TestRenderer.act(() => r.unmount()); return [...B.lastEstimateSettings.values()].at(-1); } };
}

test("the dialog: a level 8 m body starts on 10 x 10 x 3.5 m cells and the Blocks step says why; reopened, it is still the dialog's own", async () => {
  B.lastEstimateSettings.clear();
  const d = await open({ t: 8, tilt: -60 });
  assert.deepEqual(d.line(), ["Cell height 3.5 m: level body, about 6.9 m thick."]);
  const s = d.close();
  assert.deepEqual([s.cellSize, s.cellHeight, s.heightAuto, s.heightTyped], [10, 3.5, true, false]);
  const again = await open({ t: 8, tilt: -60 }, { saved: s }); assert.equal(again.line().length, 1);
  const s2 = again.close(); assert.deepEqual([s2.cellHeight, s2.heightAuto], [3.5, true]);
});

test("the dialog: a dipping body, a thick one and one with no grade shell start as they did, on 10 m cubes", async () => {
  for (const [body, o] of [[{ t: 8, dip: 35 }], [{ t: 60 }], [{ t: 8, tilt: -60 }, { shell: null }]]) {
    B.lastEstimateSettings.clear();
    const d = await open(body, o); assert.deepEqual(d.line(), [], JSON.stringify(body));
    const s = d.close(); assert.deepEqual([s.cellSize, s.cellHeight, s.heightAuto], [10, "", false], JSON.stringify(body));
  }
});

test("the dialog: a chosen level trend counts, a steep one does not; a cell the user typed before keeps its cube", async () => {
  const tr = (dip) => ({ id: "t1", name: "T", dip, dipAzimuth: 90, pitch: 0, ratios: { max: 5, int: 5, min: 1 } });
  B.lastEstimateSettings.clear();
  let d = await open({ t: 8, tilt: -60 }, { trend: tr(3) }); assert.equal(d.line().length, 1); assert.equal(d.close().cellHeight, 3.5);
  B.lastEstimateSettings.clear();
  d = await open({ t: 8, tilt: -60 }, { trend: tr(40) }); assert.deepEqual(d.line(), []); assert.equal(d.close().cellHeight, "");
  for (const kept of [{ cellTyped: true }, { heightTyped: true }, { cellHeight: 6, heightTyped: true }]) {
    d = await open({ t: 8, tilt: -60 }, { saved: { symbol: "Zn", cellSize: 10, cellHeight: "", ...kept } });
    assert.deepEqual(d.line(), []); assert.equal(d.close().cellHeight, kept.cellHeight ?? "");
  }
});
