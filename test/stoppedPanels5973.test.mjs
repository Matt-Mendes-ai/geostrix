// TASKS.csv #5973 — the other electrical and EM runs say why they did not start, or failed, right over their button, as the 2D line does since #5962: 3D of several lines, a 3D
// array, FDEM, TEM and Merge lines. Each reason leads to its box; an answered one stays, ticked. Made-up readings; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { CSV } from "./helpers/temText.mjs";

const runs = [], hear = new Set();
let answer = { ok: true, id: "j1" }, job = null;
Object.assign(globalThis, {
  __engine: { start: async (request, meta, o) => { runs.push({ request, meta, o }); return answer; }, hear: (fn) => { hear.add(fn); fn(job); return () => hear.delete(fn); }, run: async () => { runs.push({}); return answer; } },
});
const tell = (j) => { job = j; hear.forEach((fn) => fn(j)); };
const jobsSource = fs.readFileSync(new URL("../src/lib/desktopJobs.js", import.meta.url), "utf8");
const jobNames = [...jobsSource.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onResolve({ filter: /desktopJobs\.js$/ }, () => ({ path: "desktop", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => globalThis.__engine.hear(fn); export const startInversionJob = (r, m, o) => globalThis.__engine.start(r, m, o);
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
  b.onLoad({ filter: /^desktop$/, namespace: "fake" }, () => ({ loader: "js", contents: jobNames.map((n) => `export const ${n} = async () => globalThis.__engine.run();`).join("\n") }));
} };
const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
const B = await buildStore([
  `export { default as Dcip } from "./src/components/DcipPanel.jsx"; export { default as Lines } from "./src/components/Dcip3dPanel.jsx"; export { default as Array3d } from "./src/components/Dcip3dArrayPanel.jsx";`,
  `export { default as Fdem } from "./src/components/FdemPane.jsx"; export { default as Tem } from "./src/components/TemPane.jsx"; export { default as Merge } from "./src/components/DcipMergePanel.jsx";`,
  `export { keptIn, scopeOf } from "./src/lib/keptState.js";`].join("\n"), { plugins: [fake] });
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

async function pane(Part, { props = {}, kept = {}, before } = {}) {
  runs.length = 0; tell(null); answer = { ok: true, id: "j1" };
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  await before?.(v);
  const own = B.keptIn(B.scopeOf(v.s.getProjectToken()));
  for (const [k, x] of Object.entries(kept)) own.set(k, x);
  v.put(() => React.createElement(B[Part], props)); await wait();
  const card = (id) => v.root.find((n) => n.props?.id === id && n.props.steps).props;
  const list = () => v.root.findAll((n) => n.type === "div" && n.props["data-stopped"] === "")[0];
  return { v, own, card, list,
    lines: (done = false) => (list() ? list().findAll((n) => (n.type === "button" || n.type === "div") && n !== list() && "data-done" in n.props && !!n.props["data-done"] === done).map(words) : []),
    lead: async (i) => { list().findAll((n) => n.type === "button")[i].props.onClick(); await wait(30); },
    needs: () => v.root.findAll((n) => typeof n.type === "string" && n.props["data-need"]).map((n) => n.props["data-need"]),
    top: (id) => { const m = card(id).message; return m ? words(m.text ?? "") || "?" : ""; },
    type: async (label, value) => { v.root.find((n) => n.type?.name === "NumberInput" && n.props["aria-label"] === label).props.onChange(value); await wait(20); } };
}
// right over the button: after everything else of the pane, before the action
const overButton = (p, id, label) => { const html = words(p.v.root.findAll((n) => n.props?.["data-step-pane"] === id && typeof n.type === "string")[0]), says = words(p.list()); assert.equal(html.indexOf(says) + says.length, html.lastIndexOf(label), html); };

const READINGS = Array.from({ length: 6 }, (_, i) => [i * 25, i * 25 + 25, i * 25 + 50, i * 25 + 75]);
const line = (name, y, opts = {}) => ({ name, readings: READINGS, rho: READINGS.map(() => 100), line: { x0: "1000", y0: String(y), x1: "1200", y1: String(y), ground: "750", scale: "", stations: null }, opts, savedAt: "2026-12-28" });
const withLines = (...lines) => async (v) => { for (const l of lines) v.s.saveDcipLine(l); await until(() => v.s.dcipLines.length === lines.length, "the lines"); };

test("3D of several lines: both boxes named over Estimate, ticked as they are filled", async () => {
  const p = await pane("Lines", { before: withLines(line("L1", 5100), line("L2", 5150)) });
  await p.type("3D cell size (m)", 2);
  p.card("dcip3d").action.onClick(); await until(() => p.lines().length, "the reasons");
  assert.match(p.lines()[0], /resistivity uncertainty/); assert.match(p.lines()[1], /at least 5 m/);
  assert.equal(p.top("dcip3d"), "", "not over the cards as well"); overButton(p, "dcip3d", "Estimate");
  assert.ok(["rho", "mesh", "lines"].every((k) => p.needs().includes(k)), p.needs().join());
  await p.type("Resistivity uncertainty (%)", 5); assert.deepEqual([p.lines().length, p.lines(true).length], [1, 1]);
  await p.type("3D cell size (m)", 25); assert.deepEqual([p.lines().length, p.lines(true).length], [0, 2]);
  assert.equal(runs.length, 0);
  // the engine's own refusal of the estimate
  answer = { ok: false, error: "The engine is not installed." };
  p.card("dcip3d").action.onClick(); await until(() => /not installed/.test(words(p.list())), "the refusal");
  assert.equal(p.top("dcip3d"), "");
});

test("a run that fails after it started: over the button of the tool it was started from, and no longer 'Inverting…'", async () => {
  const p = await pane("Lines", { before: withLines(line("L1", 5100), line("L2", 5150)) });
  tell({ id: "j7", meta: { dcip3d: "array" }, status: { state: "failed" }, error: "Out of memory." }); await wait();
  assert.equal(p.list(), undefined, "another tool's run");
  tell({ id: "j8", meta: { dcip3d: "lines" }, status: { state: "running" }, error: null }); await wait();
  tell({ id: "j8", meta: { dcip3d: "lines" }, status: { state: "failed" }, error: "Out of memory." }); await wait();
  assert.match(words(p.list()), /Out of memory\./); overButton(p, "dcip3d", "Estimate");
  // the next press takes it away
  p.card("dcip3d").action.onClick(); await wait(); assert.doesNotMatch(words(p.list()), /Out of memory/);
});

test("the 2D line: a run that failed after it started is over Invert, not over the cards", async () => {
  const N = 12, file = { name: "syn.csv", headers: ["A", "B", "M", "N", "Rho"], rows: Array.from({ length: N }, (_, i) => ({ A: String(i * 25), B: String(i * 25 + 25), M: String(i * 25 + 50), N: String(i * 25 + 75), Rho: "100" })) };
  const p = await pane("Dcip", { props: { numInput: {} }, kept: { "dcip.file": file, "dcip.mapping": { a: "A", b: "B", m: "M", n: "N", rho: "Rho" },
    "dcip.line": { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null }, "dcip.opts": { cell: "10", depth: "60", pct: "5", floor: "", ipPct: "", ipFloor: "", maxIter: 20 } } });
  p.card("dcip").action.onClick(); await until(() => runs.length === 1, "the run"); await wait();
  const { meta } = runs[0];
  tell({ id: "j1", meta, status: { state: "running" }, error: null }); await wait(); assert.ok(p.card("dcip").message, "Inverting…"); assert.equal(p.list(), undefined);
  tell({ id: "j1", meta, status: { state: "failed" }, error: "SimPEG stopped." }); await wait();
  assert.match(words(p.list()), /SimPEG stopped\./); overButton(p, "dcip", "Invert");
  assert.equal(p.card("dcip").message, null, "neither 'Inverting…' nor the failure over the cards");
  p.card("dcip").action.onClick(); await until(() => runs.length === 2, "again"); await wait(); assert.equal(p.list(), undefined);
});

const choose = async (p, name, text) => { p.v.root.findAll((n) => n.type === "input" && n.props.type === "file")[0].props.onChange({ target: { files: [{ name, text: async () => text }], value: name } }); await wait(150); };
const change = async (p, label, value) => { p.v.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0].props.onChange({ target: { value, checked: value } }); await wait(30); };

test("a 3D array: its missing uncertainties, each with its unit's box; another file takes the list away", async () => {
  const p = await pane("Array3d"), rows = ["C1_X,C1_Y,C1_Z,P1_X,P1_Y,P1_Z,Ra,Mx,Mx_deleted", "0,1,20,20,1,20,100,5,0", "10,1,20,30,1,20,100,6,0", "20,1,20,40,1,20,100,7,0"].join("\n");
  await choose(p, "a.csv", rows);
  p.card("dcip3d-array").action.onClick(); await until(() => p.lines().length, "the reasons");
  assert.match(p.lines()[0], /resistivity uncertainty/); assert.match(p.lines()[1], /chargeability uncertainty/);
  assert.equal(p.top("dcip3d-array"), ""); overButton(p, "dcip3d-array", "Estimate");
  assert.ok(["rho", "ip", "mesh", "deleted", "ip-unit"].every((k) => p.needs().includes(k)), p.needs().join());
  await p.type("Resistivity uncertainty (%)", 5); assert.equal(p.lines().length, 1);
  await choose(p, "b.csv", rows); assert.equal(p.list(), undefined);
});

test("FDEM: the height and the coil pairs, both at once, and a failed run with its raw words behind More", async () => {
  const p = await pane("Fdem", { props: { layers: { geophys_pts: [] }, geophysSurveys: {}, project: { epsg: 28351 }, projectIsEmpty: false, setEpsg() {}, resultSlot: null, setLayers() {}, updateGeophysSurvey() {}, onClose() {} } });
  await choose(p, "d.csv", fs.readFileSync(new URL("fixtures/geophys4070/fdem_dualem_SYNTHETIC.csv", import.meta.url), "utf8")); await wait(300);
  const coils = () => p.v.root.findAll((n) => n.type === "div" && n.props["data-need"] === "coils")[0].findAll((n) => n.type === "input");
  for (let i = 0; i < coils().length; i++) { coils()[i].props.onChange({ target: { checked: false } }); await wait(20); }
  p.card("fdem").action.onClick(); await until(() => p.lines().length === 2, "the reasons");
  assert.match(p.lines()[0], /height/); assert.match(p.lines()[1], /coil pair/);
  assert.equal(p.top("fdem"), ""); overButton(p, "fdem", "Invert"); assert.ok(p.needs().includes("height") && p.needs().includes("coils"));
  await p.type("Sensor height (m)", 0.3); assert.deepEqual([p.lines().length, p.lines(true).length], [1, 1]);
  coils()[0].props.onChange({ target: { checked: true } }); await wait(20);
  assert.equal(p.lines().length, 0); assert.equal(runs.length, 0);
  answer = { ok: false, error: "matrix is singular" };
  p.card("fdem").action.onClick(); await until(() => runs.length === 1 && /The inversion failed\./.test(words(p.list())), "the failure"); assert.equal(p.top("fdem"), ""); overButton(p, "fdem", "Invert");
});

test("TEM: Invert can always be pressed; without gate times it leads to their box on the File card, beside this one", async () => {
  const p = await pane("Tem", { props: { setLayers() {}, updateGeophysSurvey() {}, addRaster() {}, addBoundary() {}, rasters: [], project: {}, setEpsg() {}, projectIsEmpty: false, onClose() {} } });
  await choose(p, "line.csv", CSV);
  p.v.root.findAll((n) => n.type === "button" && words(n) === "1D inversion")[0].props.onClick(); await wait();
  const shut = (k) => p.v.root.findAll((n) => n.props?.["data-step-body"] === k)[0].findAll((n) => n.props?.className === "cp-body")[0].props.hidden;
  assert.deepEqual([shut("data"), shut("decays")], [true, false]);
  const { action } = p.card("tem1d"); assert.ok(!action.disabled && !action.title, "greyed, with its reason only on hover");
  await change(p, "Receiver low-pass filters (kHz)", "abc");
  action.onClick(); await until(() => p.lines().length, "the reasons");
  assert.deepEqual(p.lines().map((l) => l.slice(0, 19)), ["Type the gate times", "Filters: up to thre"]); overButton(p, "tem1d", "Invert");
  await p.lead(0); assert.deepEqual([shut("data"), shut("decays")], [false, false], "the inversion stays open beside it");
  assert.ok(["times", "filters", "prior", "geometry", "pulse-0", "widths-0"].every((k) => p.needs().includes(k)), p.needs().join());
  await change(p, "Gate times in milliseconds", "0.1 0.5 2 10"); assert.deepEqual([p.lines().length, p.lines(true).length], [1, 1]);
  await change(p, "Receiver low-pass filters (kHz)", ""); assert.equal(p.lines().length, 0);
  await change(p, "Gate widths of ch (µs)", "1, 2");
  p.card("tem1d").action.onClick(); await until(() => p.lines().length, "the widths"); assert.match(p.lines()[0], /4 gate widths needed/); assert.equal(runs.length, 0);
  await change(p, "Gate widths of ch (µs)", ""); answer = { ok: false, error: "matrix is singular" };
  p.card("tem1d").action.onClick(); await until(() => runs.length === 1 && /failed/.test(words(p.list())), "the failure"); assert.equal(p.top("tem1d"), "");
});

const model = (name, y, value) => ({ name: `Chargeability (mV/V) — IP line ${name}`, property: "Chargeability (mV/V)", method: "ip", source: "simpeg", params: { line: name }, colorMode: "continuous", stops: [], visible: true,
  cells: Array.from({ length: 8 }, (_, i) => ({ x: 1000 + i * 25, y, z: 500, dx: 25, dy: 25, dz: 10, value })) });
test("Merge lines: nothing between the lines leads to the search radius", async () => {
  const p = await pane("Merge", { before: async (v) => { v.s.addVoxelModel(model("L1", 5000, 5)); v.s.addVoxelModel(model("L2", 5400, 9)); await until(() => v.s.voxelModels.length === 2, "the models"); } });
  await p.type("Merge search radius", 20);
  p.card("dcip-merge").action.onClick(); await until(p.list, "why nothing came", 8000);
  assert.match(p.lines()[0], /No blocks/); assert.equal(p.top("dcip-merge"), ""); assert.ok(p.needs().includes("radius")); assert.equal(p.list().findAll((n) => n.type === "button").length, 1);
});
