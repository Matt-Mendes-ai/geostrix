// TASKS.csv #5984 — a 3D DC / IP model keeps its readings: which fit poorly, where their electrodes are, and what the project file holds after it is reopened
import test from "node:test";
import assert from "node:assert/strict";
import { lineIn3d, thin, build3dRequest, voxel3dModels } from "../src/lib/dcip3d.js";
import { parseElectrodeArrayText, selectArrayReadings, buildArrayRequest } from "../src/lib/dcipArray.js";
import { readingsOf, poorOf, rolesOf, sharedElectrode, fitDots, beyondRange, readingsCsv, labelOf, flagOf, lineReadingsOf, arrayReadingsOf, savedRuns, fitOf, packReadings } from "../src/lib/dcip3dReadings.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { reciprocalModel } from "../src/lib/reciprocalModel.js";
import { EMPTY_LAYERS } from "../src/lib/projectFields.js";

const E0 = 500000, N0 = 6000000;
// a made-up array: receivers on three rows, currents between them, a return electrode 3 km off; one row flagged by the contractor, one damaged
function arrayText() {
  const out = ["Units: UTM", "ID,C1_E,C1_N,C1_Z,C2_E,C2_N,C2_Z,P1_E,P1_N,P1_Z,P2_E,P2_N,P2_Z,Ra,Ra_deleted,Mx,Mx_deleted"];
  let id = 0;
  for (const cx of [100, 300, 500]) for (const cy of [100, 300]) for (const py of [0, 200, 400]) for (const px of [0, 100, 200, 300, 400, 500]) {
    id++;
    if (id === 5) out.push("damaged");
    out.push([id, E0 + cx, N0 + cy, 100, E0 - 3000, N0 - 500, 90, E0 + px, N0 + py, 100, E0 + px + 100, N0 + py, 100, 200, id === 7 ? 1 : 0, 5, id === 9 ? 1 : 0].join(","));
  }
  return out.join("\n");
}
// an engine result: a regular mesh under the array, and what the model gives back. bad: the readings it cannot fit
function result(request, bad) {
  const c = { x: [], y: [], z: [], dx: [], dy: [], dz: [], resistivity: [], chargeability: [], support: [] };
  for (let x = -100; x <= 700; x += 50) for (let y = -100; y <= 500; y += 50) for (let z = 87.5; z > -100; z -= 25) {
    c.x.push(E0 + x); c.y.push(N0 + y); c.z.push(z); c.dx.push(50); c.dy.push(50); c.dz.push(25); c.resistivity.push(150 + (x + 100) / 4); c.chargeability.push(5); c.support.push(z > 0 ? 1 : 0.1);
  }
  const n = request.rho.length, predicted = request.rho.map((v, i) => v + (bad(request.readings[i]) ? -60 : 3)), std = request.rho.map(() => 10);
  return { cells: c, mesh: { core: 50, depth: 200 }, predicted, standardDeviation: std, phi_d: 1.5 * n, target: n, reachedTarget: false, iterations: 12, supportReference: { depthM: 100 },
    ip: { predicted: request.rho.map(() => 5.1), standardDeviation: request.rho.map(() => 0.5), phi_d: n - 1, target: n - 1, reachedTarget: true, iterations: 4 } };
}
const FIELDS3D = [["resistivity", "dc", "Resistivity (ohm·m)", "Resistivity (ohm·m) — a"], ["chargeability", "ip", "Chargeability (ms)", "Chargeability (ms) — a"]];
const BAD = [E0 + 300, N0 + 200]; // the electrode with a poor contact
function run() {
  const parsed = parseElectrodeArrayText(arrayText()), sel = selectArrayReadings(parsed, {});
  const request = buildArrayRequest(parsed, sel.idx, { core: 50, depth: 200, pct: 5, floor: 0, ipPct: 5, ipFloor: 0.5 });
  const res = result(request, (r) => (r[6] === BAD[0] && r[7] === BAD[1]) || (r[9] === BAD[0] && r[10] === BAD[1]));
  const params = { file: "a.csv", generatedAt: "t1", fit: { phiD: res.phi_d, target: res.target, iterations: 12, maxIterations: 12, ip: { phiD: res.ip.phi_d, target: res.ip.target, iterations: 4 } } };
  const made = voxel3dModels(res, { cut: 0.5, request, params, fields: FIELDS3D, from: { dc: arrayReadingsOf(parsed, sel.idx), ip: arrayReadingsOf(parsed, sel.idx, true) } });
  return { parsed, sel, request, res, models: made.map((m, i) => ({ id: `m${i}`, ...m.model })) };
}

test("#5984 each model keeps its own readings, and they come back from the project file", () => {
  const { request, res, models } = run();
  const back = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels(models))));
  const dc = readingsOf(back[0]), ip = readingsOf(back[1]);
  assert.equal(dc.n, request.rho.length); // 108 rows, one deleted
  assert.equal(dc.n, 107);
  assert.equal(ip.n, 106, "the reading whose chargeability is flagged is not an IP reading");
  for (let i = 0; i < dc.n; i++) {
    assert.ok(Math.abs(dc.predicted[i] - res.predicted[i]) < 1e-3);
    for (let k = 0; k < 4; k++) for (let a = 0; a < 3; a++) assert.ok(Math.abs(dc.electrodes[dc.ends[4 * i + k]][a] - request.readings[i][3 * k + a]) < 0.01);
  }
});

test("#5984 a reading is named by its line in the file, damaged and deleted ones counted", () => {
  const d = readingsOf(run().models[0]), text = arrayText().split("\n");
  for (const i of [0, 3, 4, 50, 106]) { const cells = text[d.rows[i] - 1].split(","); assert.equal(Number(cells[7]), Math.round(d.electrodes[d.ends[4 * i + 2]][0])); assert.equal(Number(cells[1]), Math.round(d.electrodes[d.ends[4 * i]][0])); }
  assert.equal(labelOf(d, 0), "3");
  assert.equal(flagOf(d, 0), "0");
});

test("#5984 the poor readings, and the electrode they share; the remote is not blamed", () => {
  const d = readingsOf(run().models[0]), poor = poorOf(d);
  assert.equal(poor.length, 12); // six current positions, two dipoles each
  assert.ok(poor.every((i) => Math.abs(d.off[i] - 6) < 1e-6)); // observed 60 over the model, the error 10: + reads higher
  const s = sharedElectrode(d, poor);
  assert.deepEqual(d.electrodes[s.i].slice(0, 2).map(Math.round), BAD);
  assert.equal(s.n, 12);
  const r = rolesOf(d);
  assert.equal(r.remotes.length, 1);
  assert.equal(Math.round(r.remotes[0].m), Math.round(Math.hypot(3000, 500)));
  assert.equal(r.shared, false);
  assert.ok(r.area[0] > E0 - 200, "the receivers' area does not reach the remote");
  assert.equal(sharedElectrode(d, poor.slice(0, 1)), null);
});

test("#5984 the map: a dot per pair, counts close together are one, and nothing is lost", () => {
  const d = readingsOf(run().models[0]), poor = poorOf(d);
  const far = fitDots(d, poor, "r", 10), near = fitDots(d, poor, "r", 150), tx = fitDots(d, poor, "c", 10);
  assert.equal(far.dots.length, 18);
  assert.deepEqual(far.poor.map((q) => q.readings.length), [6, 6]);
  assert.deepEqual(near.poor.map((q) => q.readings.length), [12]);
  assert.equal(Math.round(near.poor[0].x), BAD[0]);
  assert.equal(tx.dots.length, 6, "the current positions, at the electrode beside the receivers: the remote is no part of the middle");
  assert.equal(tx.poor.reduce((n, q) => n + q.readings.length, 0), 12);
});

test("#5984 the fit of each property, and an IP that rests on a resistivity that did not fit", () => {
  const { models } = run(), p = models[0].params;
  assert.deepEqual([fitOf(p).x, fitOf(p).state, fitOf(p).readings], [1.5, "stopped", 107]);
  assert.deepEqual([fitOf(p, true).x, fitOf(p, true).state, fitOf(p, true).readings, fitOf(p, true).rests], [1, "reached", 106, true]);
  assert.equal(fitOf({ fit: { ...p.fit, iterations: 5 } }).state, "short");
  assert.equal(fitOf({ fit: { phiD: 104, target: 100, iterations: 5 } }).state, "reached"); // the engine's 5 %
  assert.equal(fitOf({}), null);
});

test("#5984 one run is one saved result; a 1 / x copy is none, and does not carry the readings", () => {
  const { models } = run(), old = { ...models[0], id: "old", readings3d: undefined, params: { ...models[0].params, generatedAt: "t0", lineCount: 3 } };
  const { id, ...copy } = reciprocalModel(models[0]).model;
  assert.equal(copy.readings3d, undefined);
  const runs = savedRuns([old, ...models, { ...copy, id: "c" }, { id: "u", method: "mag", source: "simpeg", cells: [{}] }]);
  assert.deepEqual(runs.map((r) => [r.key, r.tool, r.dc?.id, r.ip?.id]), [["t0", "lines", "old", undefined], ["t1", "array", "m0", "m1"]]);
  assert.equal(readingsOf(runs[0].dc), null, "a model made before keeps its fit only");
  assert.equal(fitOf(runs[0].params).x, 1.5);
});

test("#5984 blocks beyond the colours' ends, those inside the limit only", () => {
  const cells = [1, 5, 10, 20, 90].map((value) => ({ value })).concat({ value: 1000, unmeasured: true });
  assert.deepEqual(beyondRange({ cells, min: 5, max: 20 }), { below: 1, above: 1, inside: 5 });
});

test("#5984 the electrodes move with the project's coordinate system", () => {
  const { models } = run();
  const live = { project: { epsg: 26909, crsSet: true }, collars: [], survey: [], assays: [], layers: { ...EMPTY_LAYERS }, voxelModels: [models[0]] };
  const { fields } = reprojectProject(live, 26909, 32609), a = readingsOf(models[0]), b = readingsOf(fields.voxelModels[0]);
  const c0 = models[0].cells[0], c1 = fields.voxelModels[0].cells[0];
  for (const i of [0, 5]) for (const k of [0, 1]) assert.ok(Math.abs((b.electrodes[i][k] - a.electrodes[i][k]) - (k ? c1.y - c0.y : c1.x - c0.x)) < 0.05);
  const back = reprojectProject({ ...live, voxelModels: [models[0]] }, 26909, 26910).fields.voxelModels[0]; // another zone: a real move
  assert.ok(Math.abs(readingsOf(back).electrodes[0][0] - a.electrodes[0][0]) > 100000);
});

test("#5984 lines: the line and the reading's place in it, its flag, every 2nd position and those left out for want of a factor", () => {
  const entry = (name, y, flag) => ({ name, flag, line: { x0: E0, y0: N0 + y, x1: E0 + 1000, y1: N0 + y, ground: 100 }, readings: [[0, 100, 200, 300], [0, 100, 100, 0], [100, 200, 300, 400], [200, 300, 400, 500]], rho: [100, 100, 120, 130], ip: [5, 5, 6, 7] });
  const each = { column: "QC", values: [["1", 4], ["", 1]], use: [0], each: [[0, 100, 200, 300, 100, 5, null, 0], [0, 100, 100, 0, 100, 5, null, 0], [9, 9, 9, 9, 1, 1, null, 1], [100, 200, 300, 400, 120, 6, null, 0], [200, 300, 400, 500, 130, 7, null, 0]] };
  const averaged = { column: "QC", values: [["1", 5], ["", 2]], use: null, arrays: entry("", 0).readings, rows: [[0, 100, 5, 0], [0, 101, 5, 1], [1, 100, 5, 0], [2, 120, 6, 0], [3, 130, 7, 1]] };
  const lines = [entry("L1", 0, each), entry("L2", 400, averaged), entry("L3", 800)];
  const placed = lines.map((e) => ({ e, l: lineIn3d(e, null) }));
  assert.ok(placed.every((p) => p.l.ok && p.l.left === 1));
  const of = lineReadingsOf(placed.map((p) => ({ entry: p.e, keep: thin(p.l, 1).keep })));
  assert.deepEqual(of.rows, [1, 4, 5, 1, 3, 4, 1, 3, 4]); // L1: its rows in the file; one without a geometric factor is not among them
  assert.deepEqual(of.lines, [0, 0, 0, 1, 1, 1, 2, 2, 2]);
  assert.deepEqual(of.flag.at.map((v) => of.flag.values[v] ?? null), ["1", "1", "1", "1, blank", "1", "blank", null, null, null]);
  const half = placed.map((p) => ({ entry: p.e, keep: thin(p.l, 2).keep })), req = build3dRequest(placed.map((p) => p.l), null, { core: 50, depth: 100, step: 2, pct: 5, floor: 1, ipPct: 5, ipFloor: 1 });
  assert.equal(lineReadingsOf(half).rows.length, req.rho.length);
  assert.ok(!("keep" in req) && !JSON.stringify(req).includes("\"keep\""), "nothing more goes to the engine");
});

test("#5984 the spreadsheet: every reading, the worst first, with its electrodes and flag", () => {
  const d = readingsOf(run().models[0]), rows = readingsCsv(d, "ohm·m").split("\n");
  assert.equal(rows.length, 108);
  assert.match(rows[0], /^READING,OBSERVED_ohm·m,PREDICTED_ohm·m,ERROR_ohm·m,ERRORS_OFF,FLAG_Ra_deleted,C1_E,C1_N,C1_Z,/);
  assert.equal(rows[1].split(",")[4], "6.00");
});

test("#5984 a large survey stays small in the file", () => {
  const n = 17478, el = Array.from({ length: 866 }, (_, i) => [E0 + (i % 30) * 100, N0 + Math.floor(i / 30) * 100, 1000 + (i % 7)]);
  const readings = Array.from({ length: n }, (_, i) => [i, i * 7, i * 13, i * 13 + 1].flatMap((k) => el[k % 866])), v = readings.map((_, i) => 100 + (i % 977) / 3);
  const p = packReadings({ readings, observed: v, predicted: v, error: v, of: { rows: readings.map((_, i) => i + 5), lines: null, flag: { column: "Ra_deleted", values: ["0", "1"], at: readings.map(() => 0) } } });
  const bytes = JSON.stringify(p).length;
  assert.ok(bytes / n < 34, `${(bytes / n).toFixed(1)} bytes a reading, ${(bytes / 1e6).toFixed(2)} MB`);
});

// ---- in the 3D view (lib/dcip3dShow.js) and on the panels
import fs from "node:fs";
import { areaPoints, backToOwn, ownRange, rangeLike, rangeNow, rangeSources, showOnly, withRange } from "../src/lib/dcip3dShow.js";
const src = (p) => fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("#5984 the colour range: typed ends move every colour with them, and the model's own come back as they were made", () => {
  for (const m of run().models) {
    const dc = m.method === "dc-3d", [lo, hi] = dc ? [50, 5000] : [2, 20], typed = { ...m, ...withRange(m, lo, hi) };
    assert.deepEqual([typed.min, typed.max], [lo, hi]);
    assert.ok(Math.abs(typed.stops[0].value - lo) < 1e-3 && Math.abs(typed.stops.at(-1).value - hi) < 1e-2, `${typed.stops[0].value}, ${typed.stops.at(-1).value}`);
    assert.deepEqual(typed.stops.map((s) => s.color), m.stops.map((s) => s.color));
    if (dc) assert.ok(Math.abs(typed.stops[8].value - 500) < 1, "the middle colour of a resistivity is at the middle of the logs");
    assert.equal(rangeNow(typed, []), "typed"); assert.equal(rangeNow(m, []), "own");
    const back = { ...typed, ...backToOwn(typed) };
    assert.deepEqual([back.min, back.max], ownRange(m));
    back.stops.forEach((s, i) => assert.ok(Math.abs(s.value - m.stops[i].value) <= 1e-3 * Math.max(1, Math.abs(m.stops[i].value)), `${i}: ${s.value} for ${m.stops[i].value}`));
  }
  assert.equal(withRange(run().models[0], 10, 10), null);
});

test("#5984 the same range as another model's: of the same quantity and unit only, its colours too", () => {
  const [dc, ip] = run().models, other = { ...dc, id: "o", ...withRange(dc, 20, 900) }, sus = { ...dc, id: "s", property: "Susceptibility (SI)" };
  assert.deepEqual(rangeSources(dc, [dc, ip, other, sus]).map((m) => m.id), ["o"]);
  const same = { ...dc, ...rangeLike(dc, other) };
  assert.deepEqual([same.min, same.max, same.stops], [20, 900, other.stops]);
  assert.equal(rangeNow(same, [other]), "o");
  assert.notEqual(same.stops[0], other.stops[0], "a copy: a change to one is not a change to the other");
});

test("#5984 one 3D result at a time in the view; other block models stay as they are", () => {
  const [dc, ip] = run().models, models = [{ ...dc, visible: true }, { ...ip, visible: false }, { ...dc, id: "older", visible: true }, { id: "grade", cells: [{}], visible: true }], did = [];
  showOnly(models, ip, (id, patch) => did.push([id, patch.visible]));
  assert.deepEqual(did, [["m0", false], ["m1", true], ["older", false]]);
});

test("#5984 the receivers' area leaves the far electrode out; All takes it in, as does a model without its readings its blocks", () => {
  const r = savedRuns(run().models)[0], near = areaPoints(r, false), all = areaPoints(r, true), x = (l) => Math.min(...l.map((p) => p[0]));
  assert.ok(x(near) > E0 - 200, String(x(near))); assert.equal(x(all), E0 - 3000);
  const old = { ...r, dc: { ...r.dc, readings3d: undefined }, ip: { ...r.ip, readings3d: undefined } };
  assert.equal(areaPoints(old, false).length, 2);
});

test("#5984 a run is shown in the main area by both tools, and its electrodes are drawn from a chunk of their own, outside Fit", () => {
  for (const p of ["Dcip3dPanel", "Dcip3dArrayPanel"]) { const s = src(`components/${p}.jsx`); assert.match(s, /<Dcip3dCard run=\{shown\}/); assert.match(s, /maxIterations: Number\(o\.maxIter\) \|\| 12/); }
  assert.match(src("components/DcipPanel.jsx"), /<Dcip3dResult slot=\{resultSlot\} tool=\{tool3d\} \/>/);
  assert.match(src("modules/viewer/useElectrodes3d.js"), /import\("\.\.\/\.\.\/lib\/viewer\/electrodes3d\.js"\)/);
  assert.match(src("lib/viewer/fitAll.js"), /"electrodes"/);
  assert.match(src("modules/ViewerModule.jsx"), /useModuleAction\(\["zoom-points"\]/);
});
