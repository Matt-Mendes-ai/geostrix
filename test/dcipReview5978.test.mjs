// TASKS.csv #5978 to #5983 — how a DC / IP result is reported (the 3D inversion review of 2026-12-28). The real store and panes; the engine is a stand-in, the surveys are made up.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";
import * as fits from "../src/lib/inversion.js";
import { slimDcipResult } from "../src/lib/dcip.js";
import { fitOf } from "../src/lib/dcip3dReadings.js";

const jobNames = [...fs.readFileSync(new URL("../src/lib/desktopJobs.js", import.meta.url), "utf8").matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
const engine = { runs: [] };
globalThis.__engine5978 = engine;
const PLAN = { ok: true, reasons: [], limit: null, readings: 6, electrodes: 12, cells: 100, active: 80, peakRamBytes: 1e9, seconds: 60 };
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /inversionJobs\.js$/ }, () => ({ path: "inversion", namespace: "fake" }));
  b.onResolve({ filter: /desktopJobs\.js$/ }, () => ({ path: "desktop", namespace: "fake" }));
  b.onLoad({ filter: /^inversion$/, namespace: "fake" }, () => ({ loader: "js", contents: `
    export const subscribeInversionJob = (fn) => { fn(null); return () => {}; };
    export const startInversionJob = async (request, meta, o) => { globalThis.__engine5978.runs.push({ request, ...o }); return { ok: true, id: "j1" }; };
    export const cancelInversionJob = async () => {};
    export const currentInversionJob = () => null;` }));
  b.onLoad({ filter: /^desktop$/, namespace: "fake" }, () => ({ loader: "js", contents: jobNames.map((n) => `export const ${n} = async () => (${n === "sidecarPlanDcip3d" ? `{ ok: true, data: ${JSON.stringify(PLAN)} }` : "{ ok: false }"});`).join("\n") }));
} };
const B = await buildStore(`export { default as Lines } from "./src/components/Dcip3dPanel.jsx"; export { default as Cloud } from "./src/components/Dcip3dArrayPanel.jsx";`, { plugins: [fake] });
const text = (n) => (typeof n === "string" ? n : (n?.children || []).map(text).join(""));

// two saved lines of three readings with a chargeability; the array file: four current positions with one far return, over a 100 m grid of receivers
const entry = (name, y) => ({ name, readings: [[0, 25, 50, 75], [25, 50, 75, 100], [50, 75, 100, 125]], rho: [100, 110, 120], ip: [5, 6, 7], line: { x0: "1000", y0: String(y), x1: "1200", y1: String(y), ground: "750", scale: "", stations: null }, opts: { pct: "5", floor: "", ipPct: "5", ipFloor: "" } });
const FAR = [2000, 200];
const arrayFile = () => {
  const rows = ["C1_X,C1_Y,C1_Z,C2_X,C2_Y,C2_Z,P1_X,P1_Y,P1_Z,P2_X,P2_Y,P2_Z,Ra,Mx"];
  for (const c of [[50, 50], [350, 50], [50, 350], [350, 350]]) for (let x = 0; x < 400; x += 100) for (let y = 0; y <= 400; y += 100) rows.push([...c, 100, ...FAR, 100, x, y, 100, x + 100, y, 100, 100 + x / 10, 5].join(","));
  return { name: "made-up.csv", text: async () => rows.join("\n"), arrayBuffer: async () => new TextEncoder().encode(rows.join("\n")).buffer };
};
const pane = (v) => v.root.find((n) => n.props?.action?.onClick && n.props.steps).props;
async function ran(v, result) {
  const press = async () => { pane(v).action.onClick(); await wait(); };
  engine.runs = [];
  await press(); await until(() => /Invert in 3D/.test(pane(v).action.label), "the estimate");
  await press(); await until(() => engine.runs.length === 1, "the start");
  const { request, onDone } = engine.runs[0], r = result(request);
  onDone(r); await until(() => v.s.voxelModels.length > 0, "the model"); await wait();
  return { v, request, result: r, models: v.s.voxelModels, said: text(v.root).replace(/\s+/g, " ") };
}
const runLines = async (result) => {
  const v = await mount(B);
  globalThis.document ??= { activeElement: null, body: {} };
  for (const l of [entry("L1", 5100), entry("L2", 5200)]) v.s.saveDcipLine(l);
  await until(() => v.s.dcipLines.length === 2, "the lines");
  v.put(() => React.createElement(B.Lines)); await wait();
  return ran(v, result);
};
const runArray = async (result) => {
  const v = await mount(B);
  globalThis.document ??= { activeElement: null, body: {} };
  v.put(() => React.createElement(B.Cloud)); await wait();
  v.root.find((n) => n.type === "input" && n.props.type === "file").props.onChange({ target: { files: [arrayFile()], value: "" } });
  await until(() => v.root.findAll((n) => n.props?.action?.onClick && n.props.steps).length && /readings/.test(text(v.root)) && v.root.findAll((n) => n.props?.["aria-label"] === "Resistivity uncertainty (%)").length, "the file");
  for (const k of ["Resistivity uncertainty (%)", "Chargeability uncertainty (%)"]) { const box = v.root.findAll((n) => n.props?.["aria-label"] === k && n.props.onChange); if (box.length) { box[0].props.onChange(5); await wait(); } }
  return ran(v, result);
};

// what an engine returns over a request's electrodes: cells of `d` m, seen to 0.9 at the top and worse downward. rho, ip: (x, y, level) -> value; support: per level
const made = ({ d = 25, support = [0.9, 0.7, 0.5, 0.2], rho = (x, y, k) => 100 + 10 * k, ip = () => 5, more = {} } = {}) => (request) => {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], chargeability: [], support: [] };
  const at = request.readings.flatMap((r) => [0, 3, 6, 9].filter((k) => r[k] != null).map((k) => [r[k], r[k + 1], r[k + 2]])), lo = [0, 1].map((k) => Math.min(...at.map((p) => p[k])) - 2 * d), hi = [0, 1].map((k) => Math.max(...at.map((p) => p[k])) + 2 * d), top = at[0][2];
  for (let x = lo[0] + d / 2; x < hi[0]; x += d) for (let y = lo[1] + d / 2; y < hi[1]; y += d) support.forEach((s, k) => {
    c.x.push(x); c.y.push(y); c.z.push(top - d * (k + 0.5)); c.dx.push(d); c.dy.push(d); c.dz.push(d);
    c.resistivity.push(rho(x, y, k)); c.chargeability.push(ip(x, y, k)); c.support.push(typeof s === "function" ? s(x, y) : s);
  });
  return { cells: c, mesh: { core: d, depth: d * support.length }, phi_d: 279, target: 348, reachedTarget: true, iterations: 8, history: [], solver: "x", versions: {}, seconds: 4, supportReference: { depthM: 60 },
    ip: { phi_d: 167.378, target: 232, readingsUsed: 232, reachedTarget: true, iterations: 3, fitChoice: { how: "last", lastPhi: 167.378, iteration: 3 } }, ...more };
};
const paramsOf = (o, method) => o.models.find((m) => m.method === method).params;

// ---- #5978: 348 readings, 232 of them with a chargeability; the review's own numbers
const SOME = { phi_d: 279, target: 348, reachedTarget: true, iterations: 8, ip: { phi_d: 167.378, target: 232, readingsUsed: 232, reachedTarget: true, iterations: 3, fitChoice: { how: "last", lastPhi: 167.378, iteration: 3 } } };
test("#5978 the IP fit is judged on the readings the IP model used", () => {
  const some = fits.ipFitOf(SOME);
  assert.deepEqual([some.chi, some.level], [0.721, "ok"]);
  const all = fits.ipFitOf({ ...SOME, ip: { ...SOME.ip, phi_d: 281.68, target: 348 } }); // every reading has one
  assert.deepEqual([all.chi, all.level], [0.809, "ok"]);
  const { target, readingsUsed, ...older } = SOME.ip; // an engine or a record without the IP's own count
  assert.equal(fits.ipFitOf({ ...SOME, ip: { ...older, phi_d: 281.68 } }).chi, 0.809);
  // the last iteration's figure too
  assert.match(fits.ipFitOf({ ...SOME, ip: { ...SOME.ip, phi_d: 220, fitChoice: { how: "refined", lastPhi: 116, iteration: 3 } } }).verdict, /overshot to 0\.50x/);
});
test("#5978 the record keeps the IP target and how many readings were left out", () => {
  const r = fits.ipFitRecord(SOME);
  assert.deepEqual([r.phiD, r.target, r.readingsLeftOut, r.chi, r.level, r.iterations], [167.378, 232, 116, 0.721, "ok", 3]);
  assert.ok(!("readingsLeftOut" in fits.ipFitRecord({ ...SOME, ip: { ...SOME.ip, target: 348 } })));
  const { target, readingsUsed, ...older } = SOME.ip;
  assert.equal(fits.ipFitRecord({ ...SOME, ip: older }).target, 348);
  // a 2D section saved with the project is judged again when it is shown: from its own IP count, or as before where it has none
  const cells = { s: [0], z: [0], ds: [1], dz: [1], resistivity: [1], support: [1] };
  assert.equal(fits.ipFitOf(JSON.parse(JSON.stringify(slimDcipResult({ ...SOME, cells })))).chi, 0.721);
  assert.equal(fits.ipFitOf(JSON.parse(JSON.stringify(slimDcipResult({ ...SOME, ip: older, cells })))).chi, 0.481);
});
test("#5978 3D lines: the message and the model's record", async () => {
  const o = await runLines(made());
  assert.match(o.said, /0\.80×Reached0\.72×Reached/);
  const { ip } = paramsOf(o, "ip-3d").fit;
  assert.deepEqual([ip.target, ip.readingsLeftOut, ip.chi, ip.level], [232, 116, 0.721, "ok"]);
  const none = await runLines((q) => { const r = made()(q); delete r.cells.chargeability; return { ...r, ip: null }; }); // no reading has one
  assert.match(none.said, /target0\.80×ReachedReadings/); assert.ok(!("ip" in paramsOf(none, "dc-3d").fit));
});
test("#5978 a 3D array says the same", async () => {
  const o = await runArray(made({ d: 50 }));
  assert.match(o.said, /0\.80×Reached0\.72×Reached/);
  const { ip } = paramsOf(o, "ip-3d").fit;
  assert.deepEqual([ip.target, ip.readingsLeftOut], [232, 116]);
});

// ---- #5979: the limit is a depth averaged with the neighbouring columns, so some blocks above it do not reach the cut-off, and some below it do
const stepped = made({ d: 25, support: [0.9, (x) => (Math.floor(x / 25) % 2 ? 0.7 : 0.6), (x) => (Math.floor(x / 75) % 2 ? 0.7 : 0.3), 0.2] });
test("#5979 the message counts the blocks inside the sensitivity limit, and apart those that reach the cut-off", async () => {
  const o = await runLines(stepped), m = o.models.find((q) => q.method === "dc-3d"), inside = m.cells.filter((c) => !c.unmeasured), strict = inside.filter((c) => c.support >= 0.5).length, beyond = m.cells.filter((c) => c.unmeasured && c.support >= 0.5).length;
  assert.ok(strict < inside.length && beyond > 0, `${strict} of ${inside.length}, ${beyond}`);
  assert.ok(o.said.includes(`${m.cells.length.toLocaleString()} resistivity blocks, ${inside.length.toLocaleString()} inside the sensitivity limit (${strict.toLocaleString()} with support ≥ 0.5)`), o.said);
  assert.doesNotMatch(o.said, /measured/i);
  assert.equal(m.params.sensitivityLimit, `${inside.length} blocks are inside it, ${inside.length - strict} of them with support under 0.5; ${beyond} below it reach 0.5`);
  assert.doesNotMatch(JSON.stringify(m.params), /measured/i);
});
test("#5979 where every block inside the limit reaches the cut-off, there is one count", async () => {
  const o = await runLines(made());
  assert.match(o.said, /inside the sensitivity limit \(support ≥ 0\.5\)/);
});
test("#5979 no inverted value is called measured: the legend, the records, the exports, and what a shell says it counts", async () => {
  const { voxelLegendGroups } = await import("../src/lib/legendGroups.js"), { blocksCounted, countedTag, writtenModel } = await import("../src/lib/viewer/geomath.js"), { groundCounted, groundLeftOut } = await import("../src/lib/unmeasuredText.js");
  const { blockModelCsvTextSync, blockModelParamLines } = await import("../src/lib/blockModelExport.js"), { volumeElementFromModel } = await import("../src/lib/omfWriter.js"), { isBlockField } = await import("../src/lib/blockFields.js"), { shellCells } = await import("../src/lib/shellVolume.js");
  const m = (await runLines(stepped)).models.find((q) => q.method === "dc-3d"), { element } = volumeElementFromModel(m), csv = blockModelCsvTextSync(m).split("\r\n");
  const words = [JSON.stringify(voxelLegendGroups([m])), groundCounted(m), groundLeftOut(3), blocksCounted(m), countedTag(m), csv[0], element.description, ...element.data.map((d) => d.name), ...["grey", "hide"].flatMap((unmeasured) => blockModelParamLines(writtenModel({ ...m, unmeasured })))];
  for (const w of words) assert.doesNotMatch(w, /measured/i);
  assert.ok(csv[0].includes("INSIDE_LIMIT") && element.data.some((d) => d.name === "inside_limit"));
  for (const k of ["INSIDE_LIMIT", "MEASURED"]) assert.ok(isBlockField(k)); // a file from the version before still opens on its values
  const inside = m.cells.filter((c) => !c.unmeasured).length;
  for (const counted of ["measured blocks only" /* a shell made before */, blocksCounted(m)]) assert.equal(shellCells({ blocksCounted: counted }, m).length, inside);
});

// ---- #5980: a made-up array with a real return electrode 1.6 km east of its receivers (FAR), spacing 100 m
const near = (x, y, [a, b], d) => Math.hypot(x - a, y - b) < d;
test("#5980 a strongest value beside a far current electrode is said, with the strongest inside the receivers' area", async () => {
  const o = await runArray(made({ d: 50, ip: (x, y, k) => (near(x, y, FAR, 80) ? 22 : near(x, y, [200, 200], 80) ? 16 : 5), rho: (x, y) => (near(x, y, FAR, 80) ? 40 : 110) }));
  assert.match(o.said, /Highest chargeability 22 ms: \d+ m from a current electrode, outside the receivers\. Inside them: 16 ms\./);
  assert.match(o.said, /Lowest resistivity 40 ohm·m: \d+ m from a current electrode, outside the receivers\. Inside them: 110 ohm·m\./);
  assert.doesNotMatch(o.said, /Highest resistivity|false|artefact/i);
  assert.match(paramsOf(o, "ip-3d").highestOutsideReceivers, /^22, \d+ m from a current electrode, outside the receivers' area; inside it the highest is 16$/);
  assert.match(paramsOf(o, "dc-3d").lowestOutsideReceivers, /^40, .*the lowest is 110$/);
  assert.ok(o.models.find((m) => m.method === "ip-3d").cells.some((c) => c.value === 22 && !c.unmeasured)); // the value stays in the model
});
test("#5980 nothing is said of a strongest value inside the receivers' area, nor of one far from every electrode", async () => {
  for (const at of [[200, 200], [50, 50] /* at a current electrode among the receivers */, [1000, 200] /* outside, between the return and the receivers */]) {
    const o = await runArray(made({ d: 50, ip: (x, y) => (near(x, y, at, 80) ? 22 : 5) }));
    assert.doesNotMatch(o.said, /current electrode, outside/, String(at));
    assert.ok(!("highestOutsideReceivers" in paramsOf(o, "ip-3d")));
  }
});
test("#5980 the rule goes by the survey's own spacing: more than half of it beyond the receivers, within one of a current electrode", async () => {
  const { receiverArea, extremeAway } = await import("../src/lib/dcip3dExtreme.js");
  for (const s of [10, 100, 250]) {
    const readings = [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => [6 * s, 0, 0, null, null, null, i * s, j * s, 0, (i + 1) * s, j * s, 0])), area = receiverArea(readings);
    assert.equal(area.spacing, s);
    const cell = (x, y, z, value) => ({ x: x * s, y: y * s, z: z * s, dx: s / 2, dy: s / 2, dz: s / 4, value }), at = (x, y, z) => extremeAway([cell(1, 1, 0, 5), cell(x, y, z, 9)], area);
    assert.deepEqual(at(5.5, 0, 0), { value: 9, electrodeM: s / 2, inside: 5 });
    assert.equal(at(4.4, 0, 0), null); // under half a spacing out
    assert.equal(at(4.6, 0, 0), null); // out, but 1.4 spacings from the electrode
    assert.equal(at(6, 0, -2), null); // deep under it
    assert.equal(extremeAway([cell(1, 1, 0, 5), { ...cell(6, 0, 0, 9), unmeasured: true }], area), null); // extrapolated: no part
  }
});
test("#5980 3D lines say it in the survey's units", async () => {
  const o = await runLines(made({ d: 12.5, ip: (x) => (x < 1010 ? 30 : 6) }));
  assert.match(o.said, /Highest chargeability 30 mV\/V: \d+ m from a current electrode, outside the receivers\. Inside them: 6 mV\/V\./);
});

// ---- #5981: the readings of the made-up array run from 100 to 130 ohm·m, those of the lines from 100 to 120
const farOff = (x, y, k) => (near(x, y, [150, 150], 60) ? 12 : near(x, y, [250, 250], 60) ? 900 : 110);
test("#5981 both 3D tools warn of blocks far outside the readings' range, and change none", async () => {
  for (const [run, o, range] of [["array", await runArray(made({ d: 50, rho: farOff })), "100–130"], ["lines", await runLines(made({ d: 12.5, rho: (x) => (x < 1030 ? 12 : x > 1090 ? 900 : 110) })), "100–120"]]) {
    const cells = o.models.find((m) => m.method === "dc-3d").cells.filter((c) => !c.unmeasured), hi = +range.split("–")[1], k = cells.filter((c) => c.value < 100 / 3 || c.value > 3 * hi).length;
    assert.ok(k > 0, run);
    assert.ok(o.said.includes(`${k} of ${cells.length.toLocaleString()} resistivity blocks lie far outside the readings (${range} ohm·m).`), `${run}: ${k} of ${cells.length} | ${o.said}`);
    assert.match(o.said, /Check electrode positions, the return electrode and poorly fitted readings\./);
    assert.equal(Math.max(...cells.map((c) => c.value)), 900); assert.equal(Math.min(...cells.map((c) => c.value)), 12); // no clamp
    assert.match(paramsOf(o, "dc-3d").outsideDataRange, new RegExp(`^${k} of ${cells.length} blocks inside the sensitivity limit are below 1/3 or above 3x`));
    assert.ok(!("outsideDataRange" in paramsOf(o, "ip-3d")));
  }
});
test("#5981 nothing is said where the model stays near the readings", async () => {
  const o = await runArray(made({ d: 50 }));
  assert.doesNotMatch(o.said, /far outside/); assert.ok(!("outsideDataRange" in paramsOf(o, "dc-3d")));
});

// ---- #5982: the #682 rule on the array tool too, in the words of the several-lines tool
test("#5982 IP computed on a resistivity model that did not fit is called unfinished by both 3D tools, in the message and the record", async () => {
  const unfit = { phi_d: 3 * 348, reachedTarget: false };
  for (const o of [await runArray(made({ d: 50, more: unfit })), await runLines(made({ more: unfit }))]) {
    assert.match(o.said, /3\.00×Not reached0\.72×Reached.*rests on a resistivity model that did not fit/); // the two fits, and that one rests on the other: the result card (#5984, result3d5984.test.mjs)
    assert.equal(fitOf(paramsOf(o, "ip-3d"), true).rests, true);
    const { ip } = paramsOf(o, "ip-3d").fit;
    assert.deepEqual([ip.level, ip.dcUnfitted, ip.reachedTarget, ip.chi, ip.target, ip.readingsLeftOut], ["dc-unfitted", true, false, 0.721, 232, 116]);
  }
  const fitted = await runArray(made({ d: 50 }));
  assert.match(fitted.said, /0\.80×Reached0\.72×Reached/); assert.equal(paramsOf(fitted, "ip-3d").fit.ip.level, "ok");
});

// ---- #5983: blocks of 20 m, 30 x 30 x 4; high and low: [x, y] of bodies 100 m across, 60 m deep: 75 blocks, more than the 2 %
const grid = ({ high = [], low = [], to = 30, d = 20, more = {} } = {}) => Array.from({ length: 30 * 30 * 4 }, (_, i) => { const x = d * (Math.floor(i / 120) + 0.5), y = d * (Math.floor((i % 120) / 4) + 0.5), z = -d * ((i % 4) + 0.5), at = (l) => l.some(([a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b)) <= 50 && z > -55);
  return { x, y, z, dx: d, dy: d, dz: d, value: at(high) ? 1000 : at(low) ? 10 : 100 + i / 1e4, ...more }; }).filter((c) => c.x < to * d);
test("#5983 a resistivity comparison places the lowest 2 % too, and says how many blocks have a partner and how many groups each end makes", async () => {
  const { compareBlockModels } = await import("../src/lib/dcipArray.js");
  const a = grid({ high: [[110, 110], [470, 470]], low: [[110, 470]] }), b = grid({ high: [[110, 110]], low: [[190, 470]], to: 27 }), c = compareBlockModels(a, b, { log: true });
  assert.deepEqual([c.n, c.of], [27 * 30 * 4, 30 * 30 * 4]);
  assert.deepEqual([c.groups, c.low.groups], [{ a: 2, b: 1 }, { a: 1, b: 1 }]);
  assert.ok(Math.abs(c.low.offsetM.plan - 80) < 1 && Math.abs(c.low.offsetM.vertical) < 1, JSON.stringify(c.low.offsetM));
  assert.ok(Math.abs(c.offsetM.plan - Math.hypot(180, 180)) < 1); // the first model's centre falls between its two bodies: no block there is high
  assert.equal(compareBlockModels(a, b).low, null); // a chargeability has no conductors to place
  const back = compareBlockModels([...a].reverse(), [...b].reverse(), { log: true }).low;
  assert.ok(Math.abs(back.offsetM.plan - c.low.offsetM.plan) < 1e-6 && back.groups.a === 1);
});
test("#5983 the array tool's comparison shows it, with units", async () => {
  const o = await runArray(made({ d: 50, rho: (x, y) => (near(x, y, [100, 100], 80) || near(x, y, [300, 300], 80) ? 20 : 110 + x / 100), ip: (x) => 5 + x / 100 })), mine = o.models.find((m) => m.method === "dc-3d"), ip = o.models.find((m) => m.method === "ip-3d");
  const other = (name, property, of, value) => ({ name, property, source: "ubc", cells: of.cells.map(({ x, y, z, dx, dy, dz, value: v }) => ({ x, y, z, dx, dy, dz, value: value(v, x) })), min: 0, max: 1, visible: false });
  o.v.s.addVoxelModel(other("theirs.con", "Conductivity (S/m)", mine, (v) => 1 / v)); o.v.s.addVoxelModel(other("theirs.chg", "", ip, (v, x) => v + x / 1000));
  await until(() => o.v.s.voxelModels.length === 4, "the contractor's models");
  for (const [label, name] of [["Compare the resistivity with", "theirs.con"], ["Compare the chargeability with", "theirs.chg"]]) { const box = o.v.root.find((n) => n.type === "select" && n.props["aria-label"] === label); box.props.onChange({ target: { value: String(o.v.s.voxelModels.find((m) => m.name === name).id) } }); await wait(); }
  const said = text(o.v.root).replace(/\s+/g, " "), n = mine.cells.filter((c) => !c.unmeasured).length.toLocaleString();
  assert.ok(said.includes(`${n} of ${n} blocks have a partner: rank correlation 1.00 (on the logs), medians `), said);
  assert.match(said, /medians [\d.,]+ ohm·m here and [\d.,]+ ohm·m there\./);
  assert.match(said, /Highest 2 %: 0 m apart in plan, 0 m in elevation\./);
  assert.match(said, /Lowest 2 %: 0 m apart in plan, 0 m in elevation\. Groups: 2 here, 2 there; a centre can lie between them\./);
  assert.match(said, /medians [\d.,]+ ms here and [\d.,]+ \(unit not stated\) there\./);
});

// ---- #5986: IP readings without a signal; zeroModel is the engine's (python-sidecar/tests, test_ip_without_a_signal)
const withIp = (ip, more = {}) => ({ ...SOME, ...more, ip: { ...SOME.ip, ...ip } });
const ZERO = { phi_d: 0, iterations: 0, fitChoice: { how: "zero" }, zeroModel: { phi_d: 0, readingsZero: true } }, WEAK = { phi_d: 23.2, zeroModel: { phi_d: 81.2, readingsZero: false } };
test("#5986 the verdict: every reading zero, and readings that need no chargeable body", () => {
  for (const more of [{}, { phi_d: 900, reachedTarget: false }]) { // a model of zero stands whatever the resistivity's fit
    const z = fits.ipFitOf(withIp(ZERO, more));
    assert.deepEqual([z.level, z.chi, z.verdict], ["ok", 0, "Every IP reading used is zero, so the IP model is zero everywhere."]);
  }
  const w = fits.ipFitOf(withIp(WEAK));
  assert.deepEqual([w.level, w.chi, w.verdict], ["not-needed", 0.1, "The IP readings need no chargeable body: a model of zero fits them too (misfit 0.35x the target)."]);
  const both = fits.ipFitOf(withIp(WEAK, { phi_d: 900, reachedTarget: false }));
  assert.ok(both.dcUnfitted && /need no chargeable body/.test(both.verdict) && /resistivity model that did not fit/.test(both.verdict), both.verdict);
  assert.equal(fits.ipFitOf(withIp({ phi_d: 23.2 })).level, "over"); // an engine that does not say: as before
});
test("#5986 the finding stays with the result: the record, and a 2D section saved and opened again", () => {
  assert.deepEqual([fits.ipFitRecord(withIp(WEAK)).zeroModel, fits.ipFitRecord(withIp(ZERO)).zeroModel], [{ phiD: 81.2, readingsZero: false }, { phiD: 0, readingsZero: true }]);
  assert.ok(!("zeroModel" in fits.ipFitRecord(SOME)));
  const cells = { s: [0, 5], z: [0, 0], ds: [5, 5], dz: [5, 5], resistivity: [100, 100], support: [1, 1], chargeability: [0, 0] };
  const again = JSON.parse(JSON.stringify(slimDcipResult({ ...withIp(ZERO), cells })));
  assert.equal(fits.ipFitOf(again).verdict, fits.ipFitOf(withIp(ZERO)).verdict);
  assert.deepEqual(again.cells.chargeability, [0, 0]);
});
test("#5986 both 3D tools: a chargeability of zero everywhere has one colour, no strongest place, and stays zero in an export", async () => {
  const { colorForVoxelValue } = await import("../src/lib/layers.js"), { blockModelCsvChunks } = await import("../src/lib/blockModelExport.js");
  for (const o of [await runLines(made({ ip: () => 0, more: { ip: withIp(ZERO).ip } })), await runArray(made({ d: 50, ip: () => 0, more: { ip: withIp(ZERO).ip } }))]) {
    assert.match(o.said, /Every IP reading used is zero, so the IP model is zero everywhere\./);
    assert.ok(!/Highest chargeability/.test(o.said), o.said);
    const m = o.models.find((x) => x.method === "ip-3d");
    assert.deepEqual([m.min, m.max, m.rangeMax], [0, 1, 0]);
    assert.equal(new Set(m.cells.filter((c) => !c.unmeasured).map((c) => colorForVoxelValue(m, c.value, c))).size, 1);
    assert.equal(m.params.fit.ip.zeroModel.readingsZero, true);
    const [head, ...rows] = [...blockModelCsvChunks(m)].join("").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split(",")), at = head.findIndex((h) => /charg/i.test(h));
    assert.ok(at >= 0 && rows.length === m.cells.length && rows.every((r) => Number(r[at]) === 0), head.join());
  }
});
test("#5986 readings that need no chargeable body: said in one line, the solver's model kept", async () => {
  const o = await runLines(made({ ip: (x) => 1 + x / 1e4, more: { ip: withIp(WEAK).ip } }));
  assert.match(o.said, /The IP readings need no chargeable body: a model of zero fits them too \(misfit 0\.35x the target\)\./);
  const m = o.models.find((x) => x.method === "ip-3d");
  assert.ok(m.cells.every((c) => c.value > 1) && m.max > 1 && m.params.fit.ip.level === "not-needed");
});
test("#5986 a missing chargeability is never sent as a zero reading", async () => {
  const { ipRequest } = await import("../src/lib/dcip.js");
  assert.deepEqual(ipRequest([0, 0, 0]), { chargeability: [0, 0, 0] }); // measured zeros
  assert.deepEqual(ipRequest([0, null, 4]), { chargeability: [0, 0, 4], ipUse: [true, false, true] });
  assert.equal(ipRequest([null, null]), null);
});
