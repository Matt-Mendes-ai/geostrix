// TASKS.csv #6112 — the line test of a 3D IP result: the request built again from the project's lines, what is kept, how a line is judged, and that it survives a reopened and a moved project
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lineIn3d, thin, build3dRequest, voxel3dModels } from "../src/lib/dcip3d.js";
import { lineReadingsOf, moveReadings, readingsOf, savedRuns } from "../src/lib/dcip3dReadings.js";
import { alongLine, hasLineTest, lineTestCsv, lineTestOf, lineTestRecord, lineTestRequest, linesIn } from "../src/lib/dcip3dLineTest.js";
import { compactVoxelModels, expandVoxelModels } from "../src/lib/projectFields.js";
import { reciprocalModel } from "../src/lib/reciprocalModel.js";
import { f32ToB64 } from "../src/lib/base64.js";
import { ipFitRecord } from "../src/lib/inversion.js";

// three made-up lines east-west, 100 m apart, pole-dipole; chargeability 4, 10 and 4 mV/V, one reading of the first without
const readings = [];
for (let c = 0; c <= 500; c += 50) for (let n = 1; n <= 4; n++) if (c + 50 * (n + 1) <= 700) readings.push([c, c + 50 * n, c + 50 * (n + 1)]);
const line = (name, y, ip) => ({ id: name, name, lineName: name, readings: readings.map(([a, m, n]) => [a, null, m, n]), rho: readings.map((_, i) => 100 + i), ip, err: null, topo: [],
  line: { x0: "1000", y0: String(y), x1: "1700", y1: String(y), scale: "", stations: { file: "gps.txt", line: name, list: Array.from({ length: 15 }, (_, i) => ({ s: 50 * i, x: 1000 + 50 * i, y, z: 100 })) } }, opts: { geometricFactor: "flat", errKind: "rhoPct" } });
const flat = (v) => readings.map((_, i) => v + 0.5 * ((i % 3) - 1));
const LINES = [line("L1", 5000, flat(4).map((v, i) => (i === 3 ? null : v))), line("L2", 5100, flat(10)), line("L3", 5200, flat(4))];

function made(lines = LINES, opts = {}) {
  const parts = lines.map((l) => lineIn3d(l, null));
  assert.ok(parts.every((l) => l.ok), parts.find((l) => !l.ok)?.reason);
  const o = { core: 50, depth: 200, step: 1, pct: 5, floor: 0, ipPct: 5, ipFloor: 0.5, maxIter: 12, ...opts }, request = build3dRequest(parts, null, o), n = request.rho.length;
  const from = lineReadingsOf(lines.map((entry, i) => ({ entry, keep: thin(parts[i], o.step).keep })));
  const cells = { x: [1000, 1050], y: [5100, 5100], z: [0, 0], dx: [50, 50], dy: [50, 50], dz: [25, 25], resistivity: [100, 120], chargeability: [4, 5], support: [1, 1] };
  const fit = (pred, std) => ({ predicted: pred, standardDeviation: pred.map(() => std), phi_d: n, target: n, reachedTarget: true, iterations: 4 });
  const result = { cells, mesh: { core: 50, depth: 200 }, supportReference: { depthM: 100 }, ...fit([...request.rho], 5), ip: fit(request.chargeability.map((v) => v + 0.1), 0.5) };
  const params = { lines: lines.map((l) => l.name).join(", "), lineCount: lines.length, readings: n, currentPositions: o.step > 1 ? `every ${o.step}nd current position of each line` : "all", mesh: { coreM: 50, coreDepthM: 200 }, generatedAt: "t1", supportCutoff: 0.5, geometricFactor: "flat",
    uncertainty: { resistivityPercent: 5, resistivityFloor: 0, chargeabilityPercent: 5, chargeabilityFloorMvV: 0.5 }, fit: { phiD: n, target: n, iterations: 4, maxIterations: 12, ip: { phiD: n, target: n, iterations: 4 } } };
  const models = voxel3dModels(result, { cut: 0.5, request, params, fields: [["resistivity", "dc", "Resistivity (ohm·m)", "R"], ["chargeability", "ip", "Chargeability (mV/V)", "C"]],
    from: { dc: from, ip: from } }).map((m, i) => ({ id: `m${i}`, ...m.model }));
  return { request, result, models, run: savedRuns(models)[0] };
}
// the engine's reply: L2 comes back as `two`, the others as `rest`
function reply(request, result, { hide = [0, 1, 2], two = 4, rest = 4, top = [1300, 5100, 40, 12] } = {}) {
  const on = request.lineTest.lineOf;
  return { kind: "dcip3dLineTest", dcPredicted: result.predicted, predicted: result.ip.predicted, phi_d: 1, target: 1, top, seconds: 14,
    lines: hide.map((k) => ({ line: k, predicted: on.map((v, i) => (v === k && request.ipUse?.[i] !== false ? (k === 1 ? two : rest) : null)), phi_d: 94, target: 100, iterations: 3, top: [1300, 5000 + 100 * k, 40, 6] })) };
}
const tested = (o, m = made()) => { const request = lineTestRequest(m.run, LINES, null, o?.hide || [0, 1, 2]), t = lineTestRecord(reply(request, m.result, o), request, m.run); return { ...m, request, t, model: { ...m.run.ip, readings3d: { ...m.run.ip.readings3d, lineTest: t } } }; };

test("#6112 the request is the run's own, with the lines to hide", () => {
  const { run, request } = made(), r = lineTestRequest(run, [...LINES].reverse(), null, [1]);
  const { lineTest, ipStart, ...rest } = r;
  assert.deepEqual(rest, request, "the same readings, errors, mesh and settings");
  assert.deepEqual(lineTest.hide, [1]);
  assert.equal(lineTest.cut, 0.5);
  assert.equal(lineTest.lineOf.length, request.rho.length);
  assert.deepEqual([...new Set(lineTest.lineOf)], [0, 1, 2]);
  assert.equal(request.ipUse.filter((v) => !v).length, 1);
});

test("#6113 a line test starts where its run started: at 1 before the median, at the median since", () => {
  const { run } = made(), ip = { phi_d: 9, target: 9, reachedTarget: true, iterations: 3 };
  assert.equal(lineTestRequest(run, LINES, null, [0]).ipStart, 1);
  const record = ipFitRecord({ target: 9, ip: { ...ip, start: { value: 3.07, from: "median" } } });
  assert.deepEqual([record.startValue, record.startFrom], [3.07, "median of the readings used"]);
  assert.ok(!("startFrom" in ipFitRecord({ target: 9, ip })), "2D, and a model of zero, say nothing of it");
  const since = { ...run, params: { ...run.params, fit: { ...run.params.fit, ip: { ...run.params.fit.ip, ...record } } } };
  assert.ok(!("ipStart" in lineTestRequest(since, LINES, null, [0])));
});

test("#6112 a run on every 2nd current position is tested on those", () => {
  const { run, request } = made(LINES, { step: 2 }), r = lineTestRequest(run, LINES, null, [0]);
  assert.equal(r.rho.length, request.rho.length);
  assert.ok(r.rho.length < 3 * readings.length);
  assert.equal(r.lineTest.lineOf.length, r.rho.length);
});

test("#6112 lines that are no longer as they were: no test", () => {
  const { run } = made(), with1 = (change) => LINES.map((l, i) => (i === 1 ? { ...l, ...change } : l));
  assert.equal(lineTestRequest(run, LINES.slice(1), null, [1]), null, "a line removed");
  assert.equal(lineTestRequest(run, with1({ ip: flat(11) }), null, [1]), null, "another chargeability");
  assert.equal(lineTestRequest(run, with1({ rho: LINES[1].rho.map((v) => v * 2) }), null, [1]), null, "another resistivity");
  assert.equal(lineTestRequest(run, with1({ line: line("L2", 5110).line }), null, [1]), null, "moved");
  assert.ok(lineTestRequest(run, LINES, null, [1]));
});

test("#6112 a line counts as predicted when its error is a quarter smaller than the flat value's", () => {
  const { model } = tested(), t = lineTestOf(model), of = (name) => t.lines.find((l) => l.name === name);
  assert.equal(t.lines.length, 3);
  assert.equal(of("L2").flat, 4, "the median of the other lines, about 4");
  assert.ok(Math.abs(of("L2").err - of("L2").flatErr) < 1e-6);
  assert.equal(of("L2").state, "no");
  const at = (two) => lineTestOf(tested({ two }).model).lines[1];
  assert.equal(at(10).state, "yes");
  assert.equal(at(5).state, "level", "a little better than the flat value is not enough"); // 5 against 6
  assert.equal(at(5.4).state, "level"); // 4.6 of 6: 0.77
  assert.equal(at(5.6).state, "yes"); // 4.4 of 6: 0.73
  assert.equal(of("L1").at.length, readings.length - 1, "a reading without a chargeability is not judged");
  assert.equal(lineTestOf(tested({ two: 10 }).model).passed, 3);
  assert.equal(t.passed, 2);
});

test("#6112 how far the highest block moved, to 10 m; none with no body to follow", () => {
  const t = lineTestOf(tested().model);
  assert.deepEqual(t.lines.map((l) => l.moved), [100, 0, 100]);
  assert.deepEqual(lineTestOf(tested({ top: [1300, 5100, 40, 0] }).model).lines.map((l) => l.moved), [null, null, null]);
  assert.equal(t.lines[0].fit, 0.94);
  assert.equal(t.resistivityReadings, 3 * readings.length);
});

test("#6112 one line at a time adds to those tested before", () => {
  const m = made(), one = tested({ hide: [1], two: 10 }, m), run = { ...m.run, ip: one.model };
  assert.deepEqual(lineTestOf(one.model).lines.map((l) => l.name), ["L2"]);
  const request = lineTestRequest(run, LINES, null, [0]), t = lineTestRecord(reply(request, m.result, { hide: [0] }), request, run), both = lineTestOf({ ...one.model, readings3d: { ...one.model.readings3d, lineTest: t } });
  assert.deepEqual(both.lines.map((l) => l.name), ["L1", "L2"]);
  assert.ok(both.lines[1].predicted.every((v) => v === 10));
});

test("#6112 an engine that does not find the run's model again gives no test", () => {
  const { run, request, result } = tested(), r = reply(request, result);
  assert.equal(lineTestRecord({ ...r, dcPredicted: r.dcPredicted.map((v) => v + 5) }, request, run), null);
  assert.equal(lineTestRecord({ ...r, predicted: r.predicted.map((v) => v + 0.5) }, request, run), null);
  assert.ok(lineTestRecord({ ...r, dcPredicted: r.dcPredicted.map((v) => v + 0.01) }, request, run));
});

test("#6112 the test is saved with the model, moves with it, and is not its reciprocal's", () => {
  const { model } = tested(), before = lineTestOf(model), back = expandVoxelModels(JSON.parse(JSON.stringify(compactVoxelModels([model]))))[0];
  assert.deepEqual(lineTestOf(back), before);
  const there = lineTestOf({ ...model, readings3d: moveReadings(model.readings3d, (x, y) => [x + 2000, y - 300]) });
  assert.deepEqual(there.top, [3300, 4800, 40, 12]);
  assert.deepEqual(there.lines.map((l) => [l.top[0], l.top[1], l.moved]), [[3300, 4700, 100], [3300, 4800, 0], [3300, 4900, 100]]);
  assert.equal(lineTestOf(reciprocalModel({ ...model, property: "Resistivity (ohm·m)" }, "conductivity") || {}), null);
});

test("#6112 a damaged test is not shown, and the readings stay", () => {
  const { model, t } = tested(), n = readingsOf(model).n, odd = (lineTest) => lineTestOf({ ...model, readings3d: { ...model.readings3d, lineTest } });
  for (const bad of [{ ...t, predicted: "AAAA" }, { ...t, predicted: 5 }, { ...t, top: [1, 2, null, 4] }, { ...t, lines: {} }, { ...t, lines: [] }, { ...t, lines: [{ k: 9, top: t.top, fit: 1 }] }, { ...t, predicted: f32ToB64(new Float32Array(n).fill(NaN)) }]) assert.equal(odd(bad), null, JSON.stringify(bad).slice(0, 80));
  assert.equal(lineTestOf(model).lines.length, 3);
});

test("#6112 only a run of several lines with a chargeability has a test", () => {
  assert.ok(hasLineTest(made().run));
  assert.ok(!hasLineTest(made([LINES[1]]).run), "one line");
  assert.ok(!hasLineTest({ ...made().run, ip: null }));
  assert.ok(!hasLineTest({ ...made().run, tool: "array" }));
  const two = made(LINES.slice(1)).run;
  assert.ok(hasLineTest(two));
  assert.deepEqual(linesIn(readingsOf(two.ip)).map((l) => l.name), ["L2", "L3"]);
});

test("#6112 a line is drawn the way it runs, and the CSV holds every reading of the lines tested", () => {
  const { model } = tested({ hide: [1] }), d = readingsOf(model), t = lineTestOf(model), a = alongLine(d, t.lines[0].at);
  assert.equal(a.axis, 0);
  assert.ok(a.range[0] >= 999 && a.range[1] <= 1701);
  const rows = lineTestCsv(d, t, "mV/V").split("\n");
  assert.equal(rows.length, 1 + readings.length);
  assert.equal(rows[1].split(",")[0], "L2");
  assert.deepEqual(rows[1].split(",").slice(3), ["4", "4"]);
});

test("the card's column names stay whole beside \"0 of 3 predicted\"", () => {
  const css = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  const any = css.indexOf(".d3-card th {"), whole = css.search(/\.d3-card thead th \{[^}]*overflow-wrap: normal/);
  assert.ok(any > 0 && whole > any, "the rule for the names must come after the one that lets a word break");
  assert.match(css, /\.d3-card \.sp-link \{[^}]*text-align: end/, "a link on two lines stays under its column's figures");
});
