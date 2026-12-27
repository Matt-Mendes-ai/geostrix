// TASKS.csv #5598 — 2D DC / IP: a few bad readings kept the fit out of reach and turned the section into stripes; the panel named them and gave no way to
// leave them out. Offered, never by itself; the choice is kept with the line and its section, and can be taken back. Made-up readings; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { suspectReadings, leaveOutNoFactor, dataFitRows, slimDcipResult } from "../src/lib/dcip.js";
import { lineIn3d, build3dRequest } from "../src/lib/dcip3d.js"; // #5625
import { mergeSavedLine } from "../src/lib/dcipBind.js";
import { fitVerdict } from "../src/lib/inversion.js";

const rowsOf = (rs) => rs.map((r, i) => ({ i, r }));
const calm = Array.from({ length: 96 }, (_, i) => ((i % 9) - 4) / 5); // within 0.8 error
test("which readings are named: more than 3 errors off, and far off for this fit", () => {
  assert.deepEqual(suspectReadings(rowsOf([...calm, 12, -9, 3.4, null])).map((x) => x.i), [96, 97, 98]); // the worst first
  assert.deepEqual(suspectReadings(rowsOf([...calm, 2.9])), []);
  // an uncertainty typed too small: every reading is some errors off, and none stands out
  assert.deepEqual(suspectReadings(rowsOf(calm.map((r) => r * 6))), []);
  assert.deepEqual(suspectReadings(rowsOf([...calm.map((r) => r * 6), 40])).map((x) => x.i), [96]);
  assert.deepEqual(suspectReadings(rowsOf([...calm.slice(0, 30).map((r) => r / 4), ...Array(12).fill(9)])), []); // over a quarter: not a few bad readings
});

test("the readings left out are not inverted, and are not shown as data", () => {
  const line = { readings: [[0, 10, 20, 30], [10, 20, 30, 40], [20, 30, 40, 50], [30, 40, 30, 60]], rho: [1, 2, 3, 4], ip: [5, 6, 7, 8], err: null };
  const cut = leaveOutNoFactor(line, [1]);
  assert.deepEqual([cut.keep, cut.left, cut.dropped, cut.rho, cut.ip, cut.err], [[0, 2], 1, [1], [1, 3], [5, 7], null]);
  assert.deepEqual(leaveOutNoFactor(line).dropped, []);
  const rows = dataFitRows(line.readings, line.rho, [1, null, 3, null], [1, null, 1, null], [1]);
  assert.deepEqual(rows.map((x) => x.obs), [1, null, 3, null]);
});

test("the choice belongs to these readings: new data under the same name take it away", () => {
  const old = { id: "a", name: "L1", readings: [[0, 1, 2, 3]], rho: [5], ip: null, leftOut: [0], section: {} };
  assert.deepEqual(mergeSavedLine(old, { name: "L1", readings: old.readings, rho: [5], ip: null }).leftOut, [0]);
  assert.equal(mergeSavedLine(old, { name: "L1", readings: old.readings, rho: [6], ip: null }).leftOut, undefined);
});

test("a run that missed the target says which model it shows, also after saving", () => {
  const r = { phi_d: 790, target: 100, iterations: 20, fitChoice: { how: "stalled", iteration: 5, lastPhi: 530, lastIteration: 20 }, cells: { s: [], z: [], ds: [], dz: [], resistivity: [], support: [] } };
  assert.match(fitVerdict(r).shown, /Treat it as unfinished\. Shown: iteration 5\. Later ones chased outliers\./);
  assert.match(fitVerdict(slimDcipResult(r)).shown, /iteration 5/);
  assert.doesNotMatch(fitVerdict({ ...r, fitChoice: { how: "last" } }).shown, /Shown:/);
});

const runs = [];
globalThis.__engine = (request, o) => runs.push({ request, done: o.onDone });
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine(request, o); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {}; export const currentInversionJob = () => null;` }));
} };
const B = await buildStore([`export { default as Dcip } from "./src/components/DcipPanel.jsx"; export { default as Dcip3d } from "./src/components/Dcip3dPanel.jsx";`, `export { keptIn, scopeOf } from "./src/lib/keptState.js";`].join("\n"), { plugins: [fake] });
const N = 24, BAD = [4, 17];
const file = { name: "syn.csv", headers: ["A", "B", "M", "N", "Rho"], rows: Array.from({ length: N }, (_, i) => ({ A: String(i * 25), B: String(i * 25 + 25), M: String(i * 25 + 50), N: String(i * 25 + 75), Rho: BAD.includes(i) ? "900" : String(98 + (i % 5)) })) };
// what the engine gives back for n readings: a flat 100 ohm·m, so the two bad ones are 160 errors off
const answer = (n, fit) => ({ cells: { s: [50, 150], z: [90, 90], ds: [50, 50], dz: [10, 10], resistivity: [100, 100], support: [1, 1] }, electrodes: [], phi_d: fit * n, target: n, reachedTarget: fit <= 1.05, iterations: 20, history: [], predicted: Array(n).fill(100), standardDeviation: Array(n).fill(5), mesh: {}, versions: {}, seconds: 4 });
const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));

test("in the pane: named and offered, run again only when pressed, kept with the line, and taken back", async () => {
  const v = await mount(B); globalThis.document ??= { activeElement: null, body: {} };
  const kept = B.keptIn(B.scopeOf(v.s.getProjectToken()));
  kept.set("dcip.file", file); kept.set("dcip.mapping", { a: "A", b: "B", m: "M", n: "N", rho: "Rho" });
  kept.set("dcip.line", { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null });
  kept.set("dcip.opts", { cell: "10", depth: "60", pct: "5", floor: "", ipPct: "", ipFloor: "", maxIter: 20, supportCutoff: 0.02, voxObserved: false, voxExtrapolated: false });
  v.put(() => React.createElement(B.Dcip, { numInput: {} })); await wait();
  const pane = () => v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props, line = () => v.s.dcipLines[0];
  const button = (re) => v.root.findAll((n) => n.type === "button" && re.test(words(n)))[0], shown = () => words(v.root.children), tab = (name) => v.root.findAll((n) => n.type === "button" && "aria-pressed" in n.props && words(n) === name)[0];
  pane().action.onClick(); await until(() => runs.length === 1, "the first run");
  assert.equal(runs[0].request.rho.length, N);
  runs[0].done(answer(N, 5.3)); await until(() => tab("Data fit"), "the result's three views (#5779)");
  assert.match(shown(), /Far from the model: #5, #18\. Some may be good\./); // said on the section too, with the way to the offer
  tab("Data fit").props.onClick(); await until(() => button(/^Leave out 2 readings and invert again$/), "the offer");
  assert.match(shown(), /Far from the model: #5, #18\. Some may be good\./); // the file's row numbers
  await wait(300); assert.equal(runs.length, 1, "nothing is left out by itself"); assert.equal(line().leftOut, undefined);

  button(/^Leave out 2/).props.onClick(); await until(() => runs.length === 2, "the second run");
  assert.equal(runs[1].request.rho.length, N - 2); assert.ok(!runs[1].request.rho.includes(900)); assert.equal(runs[1].request.readings.length, N - 2);
  runs[1].done(answer(N - 2, 0.99)); await until(() => line().section?.leftOut, "its section");
  assert.deepEqual([line().leftOut, line().section.leftOut], [BAD, BAD]); // kept with the line and with the result
  assert.match(shown(), /Left out, 2 of 24: #5, #18\./);
  assert.ok(!button(/^Leave out/), "the target is reached: nothing more is offered");
  assert.equal(line().readings.length, N, "the line keeps every reading");

  tab("Data fit").props.onClick(); await until(() => button(/^Put them back and invert again$/), "the way back");
  button(/^Put them back and invert again$/).props.onClick(); await until(() => runs.length === 3, "the third run");
  assert.equal(runs[2].request.rho.length, N); await wait(200); assert.equal(line().leftOut, undefined);
});

test("the exports say it: the section's CSV and the block models", () => {
  const src = fs.readFileSync(new URL("../src/components/DcipPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /`Left out by the user: \$\{[^`]*`/); assert.match(src, /leftOutByUser:/);
});

test("#5625: a 3D run takes the line without the readings left out in 2D, and says how many", async () => {
  const readings = Array.from({ length: 6 }, (_, i) => [i * 10, i * 10 + 10, i * 10 + 20, i * 10 + 30]);
  const line = (name, y0, more) => ({ id: name, name, readings, rho: [1, 2, 3, 4, 5, 6], ip: [1, 2, 3, 4, 5, 6], line: { x0: 500000, y0, x1: 500080, y1: y0, ground: 100 }, opts: { pct: 5, ipPct: 5 }, ...more });
  const l = lineIn3d(line("L1", 6200000, { leftOut: [1, 4] }), null);
  assert.deepEqual([l.dropped, l.left, l.rho, l.ip, l.readings.length, l.chain.length], [2, 0, [1, 3, 4, 6], [1, 3, 4, 6], 4, 4]);
  assert.equal(l.readings[1][0], 500020, "each reading keeps its own place");
  const all = lineIn3d(line("L2", 6200100), null);
  assert.deepEqual([all.dropped, all.readings.length], [0, 6]);
  const req = build3dRequest([l, all], null, { core: 10, depth: 40, pct: 5, floor: 0, ipPct: 5, ipFloor: 0 });
  assert.equal(req.rho.length, 10);
  const v = await mount(B); v.s.saveDcipLine(line("L1", 6200000, { leftOut: [1, 4] })); await wait(); v.s.saveDcipLine(line("L2", 6200100)); await wait();
  v.put(() => React.createElement(B.Dcip3d, { numInput: {} })); await wait(200);
  const txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join(""));
  assert.match(txt(v.root), /L1.?2 left out in 2D4 readings/); assert.match(txt(v.root), /L2.?6 readings/); // #5779: the name, what was left out under it, the count at the end
});
