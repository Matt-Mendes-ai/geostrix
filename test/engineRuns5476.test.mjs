// TASKS.csv #5476 — App remounts Geophysics on every project tab switch: a run that ended after one wrote to the pane that started it, which was
// gone. The DC / IP Result step, the 3D inversion's message and TEM's running progress were lost. The real store and panes; the engine is a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const runs = [];
globalThis.__engine = (name, args) => new Promise((done) => runs.push({ name, args, done }));
const jobsSource = fs.readFileSync(new URL("../src/lib/desktopJobs.js", import.meta.url), "utf8");
const jobNames = [...jobsSource.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onResolve({ filter: /desktopJobs\.js$/ }, () => ({ path: "desktop", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine("inversion", o); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {};
    export const currentInversionJob = () => null;` }));
  b.onLoad({ filter: /^desktop$/, namespace: "fake" }, () => ({ loader: "js", contents: jobNames.map((n) => (/^run(Tem|Em)1dJob$/.test(n)
    ? `export const ${n} = (request, o) => globalThis.__engine("${n}", o);` : `export const ${n} = async () => ({ ok: false });`)).join("\n") }));
} };
const B = await buildStore([
  `export { default as Dcip } from "./src/components/DcipPanel.jsx";`,
  `export { default as Tem } from "./src/components/TemInvertPanel.jsx";`,
  `export { readTemText } from "./src/lib/temLines.js";`,
  `export { keptIn, scopeOf, setKept, useKeptResult } from "./src/lib/keptState.js";`,
].join("\n"), { plugins: [fake] });

// two project tabs, the pane under the first; `open` mounts it keyed by the tab, as App keys GeophysicsModule
async function twoProjects(make) {
  const v = await mount(B);
  v.s.setProjectName("Alpha");
  await wait(200);
  const A = v.tab(), Bt = await v.newTab();
  await v.show(A);
  globalThis.document ??= { activeElement: null, body: {} };
  const scope = B.scopeOf(v.s.getProjectToken());
  const open = async () => { v.put((s) => React.createElement(React.Fragment, { key: s.activeTabId }, make(s))); await wait(); };
  return { v, A, Bt, scope, open, away: async () => { await v.show(Bt); await wait(); }, back: async () => { await v.show(A); await wait(); } };
}
const said = (v) => v.root.findAll((n) => typeof n.type === "string" && /^(status|alert)$/.test(n.props.role || "")).flatMap((n) => n.children).filter((c) => typeof c === "string").join(" ");

const numbers = [1, 2, 3, 4, 5, 6];
const headers = ["A", "B", "M", "N", "Rho"];
const dcipFile = { name: "syn.csv", headers, rows: numbers.map((i) => ({ A: String(i * 25), B: String(i * 25 - 25), M: String(i * 25 + 25), N: String(i * 25 + 50), Rho: "100" })) };
const dcResult = {
  cells: { s: [50, 150], z: [90, 90], ds: [50, 50], dz: [10, 10], resistivity: [100, 200], support: [1, 1] }, electrodes: [], phi_d: 6, target: 6, reachedTarget: true,
  iterations: 3, history: [], predicted: numbers.map(() => 100), standardDeviation: numbers.map(() => 5), mesh: {}, versions: {}, seconds: 4,
};

// the DC / IP pane under the first project, its file and line set, ready to run
async function dcipReady() {
  runs.length = 0;
  const t = await twoProjects(() => React.createElement(B.Dcip, { numInput: {} }));
  const kept = B.keptIn(t.scope);
  kept.set("dcip.file", dcipFile);
  kept.set("dcip.mapping", { a: "A", b: "B", m: "M", n: "N", rho: "Rho" });
  kept.set("dcip.line", { x0: "500000", y0: "6200000", x1: "500500", y1: "6200000", ground: "100", scale: "", stations: null });
  kept.set("dcip.opts", { cell: "10", depth: "60", pct: "5", floor: "", ipPct: "", ipFloor: "", maxIter: 20, supportCutoff: 0.02, voxObserved: true, voxExtrapolated: false });
  await t.open();
  const pane = () => t.v.root.find((n) => n.props?.id === "dcip" && n.props.steps).props;
  return { t, pane, lines: () => t.v.s.dcipLines };
}

test("a DC / IP inversion that ends after a tab switch has its Result step and its message in its own project only", async () => {
  const { t, pane, lines } = await dcipReady();
  pane().action.onClick();
  await until(() => lines().length === 1, "the line kept"); // a fixed wait was too short on a loaded machine
  assert.equal(runs.length, 1, said(t.v) || "the run started");
  await t.away();
  assert.equal(pane().result, null);
  await t.back();
  runs[0].args.onDone(dcResult); // what lands once the project is shown again: the pane that started the run is gone
  await until(() => pane().result?.body && /Inverted 6 readings/.test(said(t.v)), "the result");
  assert.ok(pane().result?.body, "the Result step is there");
  assert.match(said(t.v), /Inverted 6 readings/);
  await t.away();
  assert.equal(pane().result, null);
  assert.doesNotMatch(said(t.v), /Inverted 6 readings/);
  await t.back();
  assert.match(said(t.v), /Inverted 6 readings/);
});

// a write still waiting to render when a tab is left was in neither project: the snapshot reads the rendered fields, then the load replaced them
test("the line a run keeps is not lost when the tab is left before it has rendered", async () => {
  const { t, pane, lines } = await dcipReady();
  pane().action.onClick(); // no render between
  await t.away();
  assert.deepEqual(lines(), [], "nothing of it in the other project");
  await t.back();
  assert.equal(lines().length, 1);
  runs[0].args.onDone(dcResult);
  await until(() => lines()[0]?.section, "its section");
});

test("the section of a run that ends as the tab is left is kept", async () => {
  const { t, pane, lines } = await dcipReady();
  pane().action.onClick();
  await until(() => lines().length === 1, "the line kept");
  runs[0].args.onDone(dcResult); // and the tab is left in the same turn
  await t.away();
  assert.deepEqual(lines(), []);
  await t.back();
  assert.ok(lines()[0]?.section, "said as saved, so it is saved");
});

// SYNTHETIC decays, as test/temInvert3440
const HM = [0.05, 0.08, 0.12, 0.2, 0.35, 0.6, 1.0];
const temHead = ["LINE_NO", "E_UTM12N", "N_UTM12N", "Ytopbathv2", "TX_ALTITUDE", ...HM.map((_, i) => `HM_Time[${i}]`), ...HM.map((_, i) => `HM_Data[${i}]`)];
const temRows = Array.from({ length: 4 }, (_, i) => [100, 540000 + i * 30, 4930000, 2400, 30, ...HM.map((ms) => ms / 1000), ...HM.map((ms) => 2e-9 * Math.exp(-ms / 0.4))].join(","));
const tem = B.readTemText([temHead.join(","), ...temRows].join("\n"), "SYNTHETIC_tem.csv");

test("a result written after a pane is drawn and before it listens is shown", async () => {
  const seen = [];
  const Writes = () => { React.useLayoutEffect(() => { B.setKept("early", "result", "ended"); }, []); return null; }; // after the drawing, before the panes' effects
  const Shows = () => { seen.push(B.useKeptResult("early", "result")); return React.createElement(Writes); };
  const v = await mount(B);
  v.put(() => React.createElement(Shows));
  await wait(200);
  assert.equal(seen.at(-1), "ended");
});

test("a running TEM inversion still shows as running after a tab switch, and how it ended is said", async () => {
  runs.length = 0;
  const t = await twoProjects(() => React.createElement(B.Tem, { data: tem, groups: [tem.groups[0]], timesOf: (g) => tem.gateTimes(g), line: null, setLayers: () => {}, updateGeophysSurvey: () => {} }));
  await t.open();
  const invert = () => t.v.root.findAll((n) => n.type === "button" && /gs-btn--primary/.test(n.props.className || ""));
  const cancel = () => t.v.root.findAll((n) => n.type === "button" && n.children[0] === "Cancel");
  invert()[0].props.onClick();
  await wait();
  assert.equal(runs.length, 1, said(t.v) || "the run started");
  assert.equal(cancel().length, 1);
  await t.away();
  assert.equal(cancel().length, 0, "the other project has no run");
  assert.equal(invert().length, 1);
  await t.back();
  assert.equal(invert().length, 0, "Invert cannot be pressed a second time");
  assert.equal(cancel().length, 1);
  cancel()[0].props.onClick();
  assert.equal(runs[0].args.signal.aborted, true, "Cancel still reaches the run");
  runs[0].done({ ok: false, cancelled: true });
  await wait();
  assert.equal(invert().length, 1);
  assert.match(said(t.v), /Cancelled/);
});

test("the other engine panes keep their run's outcome and progress per project", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8");
  assert.match(src("InversionPanel"), /useKeptResult\(keptScope, "inversion\.lastResult"\)/);
  assert.match(src("Dcip3dPanel"), /useKeptOutcome\(scope, "dcip3d\.done"\)/);
  for (const k of ["file", "options", "made"]) assert.match(src("Dcip3dArrayPanel"), new RegExp(`useKeptPane\\(scope, "dcip3dArray\\.${k}"`));
  assert.match(src("Dcip3dArrayPanel"), /useKeptOutcome\(scope, "dcip3dArray\.done"\)/);
  for (const k of ["busy", "progress", "msg"]) assert.match(src("FdemPane"), new RegExp(`useKeptPane\\(scope, "fdem\\.${k}"`));
  assert.match(src("FdemPane"), /keptRef\(scope, "fdem\.abort"\)/);
});
