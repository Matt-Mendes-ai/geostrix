// TASKS.csv #5896, #5905 to #5911 — the 3D DC / IP findings of the 2026-12-27 review. The real store and panes; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { memoryRefusal, startError } from "../src/lib/memoryRefusal.js";
import { blockModelCsvTextSync, blockModelParamLines, blockModelRows } from "../src/lib/blockModelExport.js";
import { isBlockField } from "../src/lib/blockFields.js";
import { volumeElementFromModel } from "../src/lib/omfWriter.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";
import { buildModelExportZip } from "../src/lib/modelExport.js";
import { readZipEntries } from "../src/lib/shapefile.js";
import { compareBlockModels } from "../src/lib/dcipArray.js";
import { sampleModelOnHoles } from "../src/lib/voxelSample.js";
import { reciprocalModel } from "../src/lib/reciprocalModel.js";
import { greyAfter } from "../src/lib/unmeasuredText.js";
import { writtenModel } from "../src/lib/viewer/geomath.js";
import { geophysicsSource } from "./helpers/geophysicsSource.mjs"; // TASKS.csv #5944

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
const B = await buildStore(`export { default as Lines } from "./src/components/Dcip3dPanel.jsx"; export { default as Choice } from "./src/components/UnmeasuredChoice.jsx";`, { plugins: [fake] });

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

// a block of 4 x 4 x 3 cells of 20 m, the lowest level not measured
const block = (unmeasured = "grey") => ({ name: "rho", property: "Resistivity (ohm·m)", source: "simpeg", method: "dc-3d", unmeasured, colorMode: "continuous", min: 100, max: 200, params: {},
  cells: Array.from({ length: 48 }, (_, i) => { const a = Math.floor(i / 12), b = Math.floor((i % 12) / 3), k = i % 3; return { x: 500010 + 20 * a, y: 6000010 + 20 * b, z: 90 - 20 * k, dx: 20, dy: 20, dz: 20, value: 100 + 50 * k + a, support: 0.9 - 0.3 * k, ...(k === 2 ? { unmeasured: true } : {}) }; }) });

test("#5906 every export says which blocks are inside the sensitivity limit", async () => {
  const csv = blockModelCsvTextSync(writtenModel(block())).split("\r\n").map((l) => l.split(",")), at = csv[0].indexOf("INSIDE_LIMIT");
  assert.ok(at > 0, csv[0].join());
  for (const r of csv.slice(1)) assert.equal(r[at], Number(r[2]) === 50 ? "0" : "1");
  const m = block(), rows = blockModelRows(m); assert.deepEqual(Object.keys(rows[0]), csv[0]); assert.deepEqual(rows.map((r) => String(r.INSIDE_LIMIT)), csv.slice(1).map((r) => r[at]));
  assert.ok(blockModelParamLines(m).some((l) => /^INSIDE_LIMIT: 1 = inside the sensitivity limit, 0 = /.test(l)));
  const { element } = volumeElementFromModel(m), flag = element.data.find((d) => d.name === "inside_limit").values; // w (z, from the bottom) fastest
  assert.deepEqual([...flag.slice(0, 3)], [0, 1, 1]); assert.match(element.description, /inside_limit: 1 = inside/);
  assert.match(Buffer.from(blockModelToVtk(m).bytes).toString("latin1"), /SCALARS INSIDE_LIMIT float 1/);
  assert.ok(isBlockField("inside_limit")); // a file read back does not open on the flag
  // none where every block in the file is measured, and none in any other model
  for (const other of [writtenModel(block("hide")), { ...block(), cells: block().cells.map(({ unmeasured, ...c }) => c) }]) { assert.ok(!blockModelCsvTextSync(other).includes("INSIDE_LIMIT")); assert.ok(!volumeElementFromModel(other).element.data.some((d) => d.name === "inside_limit")); }
});

test("#5906 the export package: a file of the limit beside the values, and no value in the depth slices where a block is grey", async () => {
  const slices = async (mode) => { const r = await buildModelExportZip(writtenModel(block(mode)), 32609); return { files: r.files, z: await readZipEntries(r.zip, /./) }; };
  const { files, z } = await slices("grey"), txt = (n) => new TextDecoder().decode(z[n]);
  assert.deepEqual(txt("rho_inside_limit.mod").trim().split("\n").slice(0, 3), ["1", "1", "0"]); // z from the top down
  assert.match(txt("provenance.txt"), /Sensitivity limit \(_inside_limit\.mod/); assert.match(txt("provenance.txt"), /but the extrapolated blocks are no-data/);
  assert.deepEqual(files.filter((f) => /\.tif$/.test(f)).length, 2); // the lowest level holds none
  const colour = await slices("colour"); assert.equal(colour.files.filter((f) => /\.tif$/.test(f)).length, 3); // shown in colour, counted as everywhere else
  assert.ok(colour.files.includes("rho_inside_limit.mod")); assert.ok(!(await slices("hide")).files.includes("rho_inside_limit.mod"));
});

test("#5907 two models made here are compared over the blocks measured in both", () => {
  const cells = (off, to) => Array.from({ length: 200 }, (_, i) => { const k = i % 5, x = 20 * Math.floor(i / 5); return { x, y: 0, z: -20 * k, dx: 20, dy: 20, dz: 20, value: k > to ? 9999 : 100 + x + k + off, ...(k > to ? { unmeasured: true } : {}) }; });
  const r = compareBlockModels(cells(0, 3), cells(1, 2));
  assert.equal(r.n, 120); // three of the five levels are measured in both
  assert.ok(r.rank > 0.999, `${r.rank}`); assert.equal(r.medianB - r.medianA, 1); assert.ok(r.topB.value !== 9999);
});

test("#5908 what is left out along the holes is counted in blocks: two holes through one block leave out one", () => {
  const cells = [0, 1, 2].map((k) => ({ x: 0, y: 0, z: -10 - 20 * k, dx: 20, dy: 20, dz: 20, value: k, ...(k ? { unmeasured: true } : {}) })), hole = (id, x) => ({ hole_id: id, x, y: 0, z: 0, azimuth: 0, dip: 90, max_depth: 60 });
  const r = sampleModelOnHoles({ model: { cells }, collars: [hole("A", -5), hole("B", 5)], survey: [], desurveyMethod: "tangential" });
  assert.deepEqual([r.rows.filter((q) => q.unmeasured).length, r.unmeasured], [4, 2]);
  assert.match(geophysicsSource(), /unmeasured: beyond \} = sampleModelOnHoles\([\s\S]*groundLeftOut\(beyond\)/);
});

test("#5909 the 1 / x copy takes its colours from the measured blocks, and keeps every block", () => {
  const m = { ...block(), cells: block().cells.map((c) => (c.unmeasured ? { ...c, value: 90000 } : c)) }, r = reciprocalModel(m);
  const seen = m.cells.filter((c) => !c.unmeasured).map((c) => 1 / c.value), near = (a, b) => assert.ok(Math.abs(a / b - 1) < 1e-9, `${a} ${b}`);
  near(r.model.min, Math.min(...seen)); near(r.model.max, Math.max(...seen)); near(r.model.stops[0].value, r.model.min); near(r.model.stops.at(-1).value, r.model.max);
  near(r.min, 1 / 90000); // what is said of every value is still of every value
  assert.equal(r.model.cells.length, m.cells.length); assert.equal(r.model.unmeasured, "grey"); assert.ok(!("threshold" in r.model));
  const plain = { name: "c", property: "Conductivity (S/m)", cells: [{ value: 0.01 }, { value: 0.1 }, { value: 0 }] }, p = reciprocalModel(plain); // any other model as before
  assert.deepEqual([p.prop, p.dropped, p.model.min, p.model.max, p.model.logScale], ["Resistivity (ohm·m)", 1, 10, 100, true]);
  assert.equal(reciprocalModel({ cells: [{ value: -1 }] }).model, null);
});

test("#5911 with a grey palette, pressing the lit Hidden keeps it when the colours change; an untouched one still comes back in grey", async () => {
  const v = await mount(B), wrote = [], grey = { stops: [{ value: 0, color: "#a8a8a8" }, { value: 1, color: "#000000" }] }, bright = { stops: [{ value: 0, color: "#ff0000" }, { value: 1, color: "#0000ff" }] };
  globalThis.document ??= { activeElement: null, body: {} };
  let m = { ...block(), id: "m", ...bright }; m = { ...m, ...greyAfter(m, grey) };
  assert.deepEqual([m.unmeasured, m.greyOff], ["hide", true]);
  assert.equal({ ...m, ...greyAfter(m, bright) }.unmeasured, "grey"); // nobody pressed
  const show = async () => { v.put(() => React.createElement(B.Choice, { model: m, onUpdate: (id, p) => { wrote.push(p); m = { ...m, ...p }; } })); await wait(); };
  const press = async () => { await show(); v.root.findAll((n) => n.type === "button" && text(n) === "Hidden")[0].props.onClick(); await show(); };
  await press();
  assert.equal(wrote.length, 1); assert.ok(!m.greyOff);
  assert.equal({ ...m, ...greyAfter(m, bright) }.unmeasured, "hide");
  await press(); assert.equal(wrote.length, 1); // chosen: a further press writes nothing (#5883)
});
