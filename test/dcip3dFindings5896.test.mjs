// TASKS.csv #5896, #5905 to #5911 — the 3D DC / IP findings of the 2026-12-27 review. The real store and panes; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { memoryRefusal, startError } from "../src/lib/memoryRefusal.js";

const jobNames = [...fs.readFileSync(new URL("../src/lib/desktopJobs.js", import.meta.url), "utf8").matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
const engine = { runs: [], start: { ok: true, id: "j1" }, plan: null };
globalThis.__engine3 = engine;
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onResolve({ filter: /desktopJobs\.js$/ }, () => ({ path: "desktop", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine3.runs.push({ request, ...o }); return globalThis.__engine3.start; };
    export const cancelInversionJob = async () => {};
    export const currentInversionJob = () => null;` }));
  b.onLoad({ filter: /^desktop$/, namespace: "fake" }, () => ({ loader: "js", contents: jobNames.map((n) => (n === "sidecarPlanDcip3d"
    ? `export const ${n} = async () => ({ ok: true, data: globalThis.__engine3.plan });` : `export const ${n} = async () => ({ ok: false });`)).join("\n") }));
} };
const B = await buildStore(`export { default as Lines } from "./src/components/Dcip3dPanel.jsx";`, { plugins: [fake] });

const PLAN = { ok: true, reasons: [], limit: null, readings: 6, electrodes: 12, cells: 100, active: 80, peakRamBytes: 1e9, seconds: 60 };
const entry = (name, y) => ({ name, readings: [[0, 25, 50, 75], [25, 50, 75, 100], [50, 75, 100, 125]], rho: [100, 110, 120], line: { x0: "1000", y0: String(y), x1: "1200", y1: String(y), ground: "750", scale: "", stations: null }, opts: { pct: "5", floor: "" } });
const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join(""));

// the 3D pane over two saved lines, its estimate made
async function lines3d() {
  Object.assign(engine, { runs: [], start: { ok: true, id: "j1" }, plan: PLAN });
  const v = await mount(B);
  globalThis.document ??= { activeElement: null, body: {} };
  for (const l of [entry("L1", 5100), entry("L2", 5200)]) v.s.saveDcipLine(l);
  await until(() => v.s.dcipLines.length === 2, "the lines");
  v.put(() => React.createElement(B.Lines)); await wait();
  const pane = () => v.root.find((n) => n.props?.action?.onClick && n.props.steps).props;
  return { v, pane, said: () => text(v.root).replace(/\s+/g, " "), press: async () => { pane().action.onClick(); await wait(); } };
}

// what an engine returns: 25 m cells to 100 m, seen well at the top and worse downward
const result = (support, more = {}) => {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], support: [] };
  for (let x = 962.5; x < 1250; x += 25) for (let y = 5062.5; y < 5250; y += 25) support.forEach((s, k) => { c.x.push(x); c.y.push(y); c.z.push(737.5 - 25 * k); c.dx.push(25); c.dy.push(25); c.dz.push(25); c.resistivity.push(100 + 50 * k); c.support.push(s); });
  return { cells: c, mesh: { core: 25, depth: 100 }, phi_d: 6, target: 6, reachedTarget: true, iterations: 3, history: [], solver: "x", versions: {}, seconds: 4, ...more };
};
const OLD = [0.4, 0.06, 0.021, 0.004], NEW = [0.9, 0.7, 0.5, 0.2]; // the same ground: over the best-seen cell; against the depth the readings sense

test("#5896 an engine older than the app: the model is cut where that engine's own measure ends, not left almost all unmeasured", async () => {
  const share = async (r) => {
    const p = await lines3d();
    await p.press(); await until(() => /Invert in 3D/.test(p.pane().action.label), "the estimate");
    await p.press(); await until(() => engine.runs.length === 1, p.said());
    engine.runs[0].onDone(r); await until(() => p.v.s.voxelModels.length === 1, "the model");
    const m = p.v.s.voxelModels[0];
    return { seen: m.cells.filter((c) => !c.unmeasured).length / m.cells.length, cut: m.params.supportCutoff, measure: !!m.params.supportMeasure };
  };
  const now = await share(result(NEW, { supportReference: { depthM: 60 } })), older = await share(result(OLD));
  assert.deepEqual([now.cut, now.measure, older.cut, older.measure], [0.5, true, 0.02, false]);
  assert.ok(now.seen > 0.6 && now.seen < 1, `${now.seen}`);
  assert.ok(Math.abs(older.seen - now.seen) < 0.1, `${older.seen} against ${now.seen}`);
});

const GB = 2 ** 30, LIMIT = { what: "run", need: 4.6e9, allowed: 3.2e9, by: "free", total: 16 * GB, free: 5.4e9, fits: { step: 2 } };
const refused = { ...PLAN, ok: false, reasons: ["x"], limit: LIMIT };

test("#5905 a refusal names the next choice of the box, never the one already set", async () => {
  const estimate = async (step, plan) => {
    const p = await lines3d(); engine.plan = plan;
    if (step > 1) { p.v.root.findAll((n) => n.type === "select" && n.findAll((o) => o.props?.value === "2" && /2nd/.test(text(o))).length)[0].props.onChange({ target: { value: String(step) } }); await wait(); }
    await p.press(); await until(() => /This needs 4\.6 GB/.test(p.said()), "the refusal");
    return p.said();
  };
  assert.match(await estimate(1, refused), /Every 2nd current position would fit\./);
  const on = await estimate(2, refused);
  assert.doesNotMatch(on, /current position would fit/); assert.match(on, /Use fewer lines or a shallower depth\./);
  assert.doesNotMatch(await estimate(2, { ...refused, limit: { ...LIMIT, fits: { step: 2, core: 9 } } }), /current position would fit|shallower/);
  // an array's box goes on: after every 2nd, every 4th is half the readings again; after every 3rd or 4th there is none
  assert.match(memoryRefusal(LIMIT, { fewer: 4 }), /Every 4th current position would fit\./);
  assert.match(fs.readFileSync(new URL("../src/components/Dcip3dArrayPanel.jsx", import.meta.url), "utf8"), /fewer = \{ 1: 2, 2: 4 \}\[o\.step\] \|\| 0;/);
});

test("#5905 refused at the start, with every 2nd on: the same", async () => {
  const p = await lines3d();
  p.v.root.findAll((n) => n.type === "select" && n.findAll((o) => o.props?.value === "2" && /2nd/.test(text(o))).length)[0].props.onChange({ target: { value: "2" } }); await wait();
  await p.press(); await until(() => /Invert in 3D/.test(p.pane().action.label), "the estimate");
  engine.start = { ok: false, error: "x", data: { detail: "x", limit: LIMIT } };
  await p.press(); await until(() => /This needs 4\.6 GB/.test(p.said()), "the refusal");
  assert.doesNotMatch(p.said(), /current position would fit/);
});

test("#5910 a start refused for two reasons says both; an older engine, which sends the memory limit alone, reads as before", () => {
  const off = "2 station(s) lie outside the terrain surface.", data = { detail: "x", limit: LIMIT, reasons: [off, "engine English"] };
  const s = startError({ error: "x", data }, null, { stationsRun: true });
  assert.ok(s.startsWith(`${off} This needs 4.6 GB`), s); assert.doesNotMatch(s, /engine English/);
  assert.match(startError({ error: "x", data: { limit: LIMIT } }, null), /^This needs 4\.6 GB/);
  assert.match(startError({ error: "x", data }, { ok: true, memory: { free: 9e9 } }), /surface\. Free memory fell from 9\.0 to 5\.4 GB/);
});
