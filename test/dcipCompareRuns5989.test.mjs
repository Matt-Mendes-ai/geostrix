// TASKS.csv #5989 — "Compare with a loaded model" after a second run on the same array file. The new model is stored as "... (2)"; it was offered against itself (a perfect match) and the
// earlier run was hidden. The real store and pane; the engine is a stand-in, the survey is made up.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import { reciprocalModel } from "../src/lib/reciprocalModel.js";

const jobNames = [...fs.readFileSync(new URL("../src/lib/desktopJobs.js", import.meta.url), "utf8").matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
const engine = { runs: [] };
globalThis.__engine5989 = engine;
const PLAN = { ok: true, reasons: [], limit: null, readings: 80, electrodes: 30, cells: 100, active: 80, peakRamBytes: 1e9, seconds: 60 };
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onResolve({ filter: /desktopJobs\.js$/ }, () => ({ path: "desktop", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine5989.runs.push({ request, ...o }); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {};
    export const currentInversionJob = () => null;` }));
  b.onLoad({ filter: /^desktop$/, namespace: "fake" }, () => ({ loader: "js", contents: jobNames.map((n) => `export const ${n} = async () => (${n === "sidecarPlanDcip3d" ? `{ ok: true, data: ${JSON.stringify(PLAN)} }` : "{ ok: false }"});`).join("\n") }));
} };
const B = await buildStore(`export { default as Cloud } from "./src/components/Dcip3dArrayPanel.jsx";`, { plugins: [fake] });
const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join(""));

const arrayFile = () => {
  const rows = ["C1_X,C1_Y,C1_Z,C2_X,C2_Y,C2_Z,P1_X,P1_Y,P1_Z,P2_X,P2_Y,P2_Z,Ra,Mx"];
  for (const c of [[50, 50], [350, 50], [50, 350], [350, 350]]) for (let x = 0; x < 400; x += 100) for (let y = 0; y <= 400; y += 100) rows.push([...c, 100, 2000, 200, 100, x, y, 100, x + 100, y, 100, 100 + x / 10, 5].join(","));
  return { name: "made-up.csv", text: async () => rows.join("\n"), arrayBuffer: async () => new TextEncoder().encode(rows.join("\n")).buffer };
};
// cells of `d` m over the receivers; the values fall eastward or rise, so the two runs do not agree
const result = (d, sign) => {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], chargeability: [], support: [] };
  for (let x = d / 2; x < 400; x += d) for (let y = d / 2; y < 400; y += d) for (let k = 0; k < 3; k++) {
    c.x.push(x); c.y.push(y); c.z.push(100 - d * (k + 0.5)); c.dx.push(d); c.dy.push(d); c.dz.push(d); c.support.push(0.9);
    c.resistivity.push(300 + sign * (x / 2 + y / 7 + k)); c.chargeability.push(20 + sign * (x / 40 + y / 90 + k / 9));
  }
  return { cells: c, mesh: { core: d, depth: 3 * d }, phi_d: 70, target: 80, reachedTarget: true, iterations: 5, history: [], solver: "x", versions: {}, seconds: 4, supportReference: { depthM: 60 },
    ip: { phi_d: 60, target: 80, readingsUsed: 80, reachedTarget: true, iterations: 3, fitChoice: { how: "last", lastPhi: 60, iteration: 3 } } };
};
const pane = (v) => v.root.find((n) => n.props?.action?.onClick && n.props.steps).props;
const box = (v, label) => v.root.findAll((n) => n.props?.name === label && n.props.options && n.props.onChange)[0].props;
const RHO = "Compare the resistivity with", IP = "Compare the chargeability with";
const offered = (v, label) => box(v, label).options.map((o) => String(o[0])).filter(Boolean);
async function run(v, d, sign) {
  const before = v.s.voxelModels.length, press = async () => { pane(v).action.onClick(); await wait(); };
  engine.runs = [];
  if (!/Invert in 3D/.test(pane(v).action.label)) await press();
  await until(() => /Invert in 3D/.test(pane(v).action.label), "the estimate");
  await press(); await until(() => engine.runs.length === 1, "the start");
  engine.runs[0].onDone(result(d, sign)); await until(() => v.s.voxelModels.length === before + 2, "the models"); await wait(5);
  return v.s.voxelModels.slice(before);
}
async function opened() {
  const v = await mount(B);
  globalThis.document ??= { activeElement: null, body: {} };
  v.put(() => React.createElement(B.Cloud)); await wait();
  v.root.find((n) => n.type === "input" && n.props.type === "file").props.onChange({ target: { files: [arrayFile()], value: "" } });
  await until(() => v.root.findAll((n) => n.props?.["aria-label"] === "Resistivity uncertainty (%)").length, "the file");
  for (const k of ["Resistivity uncertainty (%)", "Chargeability uncertainty (%)"]) { v.root.findAll((n) => n.props?.["aria-label"] === k && n.props.onChange)[0].props.onChange(5); await wait(); }
  return v;
}

test("#5989 after a second run on the same file the earlier models are offered, and the new ones are not", async () => {
  const v = await opened(), [rho1, ip1] = await run(v, 100, 1);
  assert.deepEqual([offered(v, RHO), offered(v, IP)], [[], []]); // one run: nothing to compare with
  const [rho2, ip2] = await run(v, 50, -1);
  assert.deepEqual([rho2.name, ip2.name], [`${rho1.name} (2)`, `${ip1.name} (2)`]);
  assert.deepEqual([offered(v, RHO), offered(v, IP)], [[rho1.id], [ip1.id]]);
  box(v, RHO).onChange(rho1.id); await wait();
  const said = text(v.root);
  assert.match(said, /blocks have a partner/);
  assert.doesNotMatch(said, /rank correlation 1\.00/); // two models that disagree
});
test("#5989 a model chosen before the next run stays chosen, and the next run's own are still left out", async () => {
  const v = await opened(), [rho1] = await run(v, 100, 1), [rho2] = await run(v, 50, -1);
  box(v, RHO).onChange(rho1.id); await wait();
  const [rho3] = await run(v, 50, 1);
  assert.equal(rho3.name, `${rho1.name} (3)`);
  assert.deepEqual(offered(v, RHO), [rho1.id, rho2.id]);
  assert.equal(String(box(v, RHO).value), rho1.id);
});
test("#5989 a new model cannot be chosen by any road, nor its own 1 / x copy", async () => {
  const v = await opened(); await run(v, 100, 1);
  const [rho2] = await run(v, 50, -1);
  v.s.addVoxelModel({ ...reciprocalModel(rho2).model, name: "a copy as conductivity (1 / x)" }); await wait(5);
  const copy = v.s.voxelModels.at(-1);
  assert.ok(!offered(v, RHO).includes(copy.id), "the copy is offered");
  for (const id of [rho2.id, copy.id]) {
    box(v, RHO).onChange(id); await wait();
    assert.equal(box(v, RHO).value, "");
    assert.doesNotMatch(text(v.root), /blocks have a partner/);
  }
});
test("#5989 the colour range offers every other model of the property, never the model itself, also under one name", async () => {
  const { rangeSources } = await import("../src/lib/dcip3dShow.js"), m = (id, name) => ({ id, name, property: "Resistivity (ohm·m)", min: 1, max: 9, cells: [{}] });
  const all = [m("a", "one"), m("b", "one"), m("c", "one (2)")];
  assert.deepEqual(rangeSources(all[1], all).map((x) => x.id), ["a", "c"]);
});
