// TASKS.csv #5779 (group 14, Matt's yes of 2026-12-27) — "which contacts the survey can see" as one table: a point keeps its row from the tick to the fit. The numbers behind
// it are today's; what is new is how they are shown. Made-up points only.
import test from "node:test";
import assert from "node:assert/strict";
import { figure, tenths, notices, movedShown, pointTable, livePicks } from "../src/lib/structFitTable.js";
import { movableSurfaces, resultRows, fitRows, fitPointsCsv } from "../src/lib/structFit.js";

const O = { x: 457200, y: 6562900, z: 312 };
const record = (dz = 0) => ({ tool: "Implicit model", origin: O, surfaces: [
  { name: "Basalt", fault: false, points: [[299.56, "SYN-01"], [299.56], [192.4], [237.36], [52.01]].map(([z, h], i) => ({ x: O.x + 300 + i * 100, y: O.y + 500, z: z + dz, hole_id: h || null })), orientations: [] },
  { name: "Ultramafic", fault: false, points: [-426.8, -426.8, -461.8].map((z, i) => ({ x: O.x + 300 + i * 100, y: O.y + 1500, z: z + dz, hole_id: null })), orientations: [] } ] });
const at = (r, surface, index) => { const p = r.surfaces.find((s) => s.name === surface).points[index]; return { surface, index, x: p.x - O.x, y: p.y - O.y, z: p.z - O.z }; };
const answer = (r) => ({ points: [
  { ...at(r, "Basalt", 1), maxM: 100, rmsPerM: 0.0369, shiftForOneSigma: 27.1, seen: true }, { ...at(r, "Basalt", 3), maxM: 100, rmsPerM: 0.0421, shiftForOneSigma: 23.76, seen: true },
  { ...at(r, "Ultramafic", 0), maxM: 100, rmsPerM: 0.000998, shiftForOneSigma: 1002.4, seen: false }, { ...at(r, "Ultramafic", 1), maxM: 100, rmsPerM: 0, shiftForOneSigma: null, seen: false, note: "no contact of two units here" }] });

test("'Notices a move of' is today's 'm for 1 σ', figure for figure, and one divided by 'σ per m'", () => {
  const today = (v, d = 3) => (v == null || !Number.isFinite(v) ? "–" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Number(v.toPrecision(d)).toLocaleString()); // StructFitPanel's fmt before #5779
  for (const v of [27.1, 23.76, 1002.4, 99.96, 100, 0.187, 2558.4, 1e-4, 0, -61.56, null, NaN, undefined]) assert.equal(figure(v), today(v), String(v));
  for (const r of resultRows(answer(record()), record())) {
    assert.equal(notices(r), r.shiftForOneSigma == null ? "–" : today(r.shiftForOneSigma));
    if (r.verdict !== "none") assert.ok(Math.abs(1 / r.rmsPerM - r.shiftForOneSigma) / r.shiftForOneSigma < 0.01);
  }
});

test("Elevation, Fitted and Moved add up as they are shown, to the tenth; the CSV keeps the exact figures", () => {
  const n = (s) => Number(s.replace("−", "-").replace(/,/g, ""));
  // the first is the row that did not add up: 300 -> 299, moved -0.187; the next two do not add up when each is rounded alone
  const cases = [[299.56, 299.373], [237.36, 199.34], [31.62, 33.662], [-3.38, 32.096], [-75.56, -61.556], [1234.55, 1234.55], [10.04, 10.06]];
  for (let i = 0; i < 400; i++) cases.push([-600 + i * 3.017, -600 + i * 3.017 + Math.sin(i) * 90]);
  for (const [a, b] of cases) {
    const m = movedShown(a, b);
    assert.equal(Math.round(10 * (n(tenths(a)) + n(m))), Math.round(10 * n(tenths(b))), `${a} -> ${b}: ${tenths(a)} ${m} ${tenths(b)}`);
    assert.ok(Math.abs(n(m) - (b - a)) <= 0.1 + 1e-9, "never further than a tenth from the exact move");
  }
  assert.equal(tenths(299.56), "299.6"); assert.equal(tenths(299.373), "299.4"); assert.equal(movedShown(299.56, 299.373), "−0.2");
  assert.equal(movedShown(192.4, 199.54), "+7.1"); assert.equal(movedShown(5, 5), "0.0"); assert.equal(tenths(-0.04), "0.0"); assert.equal(tenths(-461.75), "−461.8"); assert.equal(tenths(461.75), "461.8"); assert.equal(tenths(null), "–");
  const rows = fitRows({ points: [{ surface: "Basalt", index: 1, x: 0, y: 0, zStart: -12.44, z: -12.627, movedM: -0.187, maxM: 100, constrained: true }] }, record());
  assert.match(fitPointsCsv(rows), /299\.56,299\.37,-0\.19,100\.00,yes/);
});

const table = (o = {}) => { const r = o.record || record(); return pointTable({ surfaces: movableSurfaces(r), picked: [], tested: null, fitted: null, ...o }); };
test("after the test: the rows keep the order of the model when a point was ticked again and so tested last", () => {
  const r = record(), tested = resultRows(answer(r), r), picked = tested.map(({ surface, index }) => ({ surface, index }));
  const keys = (l) => table({ picked, tested: l, fitted: null }).rows.map((x) => x.key);
  assert.ok(tested.length > 2);
  assert.deepEqual(keys([...tested.slice(1), tested[0]]), keys(tested));
});

test("before the test: every point that may move, of every surface, in order, ticked or not; a drillhole's contact is not there", () => {
  const { rows, more } = table({ picked: [{ surface: "Ultramafic", index: 2 }] });
  assert.deepEqual(rows.map((r) => `${r.surface} ${r.index}${r.on ? " on" : ""}`), ["Basalt 1", "Basalt 2", "Basalt 3", "Basalt 4", "Ultramafic 0", "Ultramafic 1", "Ultramafic 2 on"]);
  assert.equal(more, false); assert.ok(rows.every((r) => r.current && !r.test && !r.fit));
});

test("after the test and the fit: the same row holds the point's tick, its test and its fit; tested points come first", () => {
  const r = record(), tested = resultRows(answer(r), r), picked = tested.map(({ surface, index }) => ({ surface, index }));
  const fitted = fitRows({ points: [{ ...at(r, "Basalt", 3), zStart: 237.36 - O.z, z: 199.34 - O.z, movedM: -38.02, maxM: 100, constrained: true }] }, r);
  const { rows } = table({ picked, tested, fitted });
  assert.deepEqual(rows.map((x) => [x.surface, x.index, x.on, x.test?.verdict ?? null, !!x.fit]), [["Basalt", 1, true, "seen", false], ["Basalt", 3, true, "seen", true], ["Ultramafic", 0, true, "not constrained", false], ["Ultramafic", 1, true, "none", false],
    ["Basalt", 2, false, null, false], ["Basalt", 4, false, null, false], ["Ultramafic", 2, false, null, false]]);
  assert.equal(rows.length, new Set(rows.map((x) => x.key)).size, "one row a point");
});

test("a result of a model that was run again since is never laid on the new model's point of the same number", () => {
  const old = record(), now = record(-40), tested = resultRows(answer(old), old);
  const { rows } = table({ record: now, tested, picked: [{ surface: "Basalt", index: 1 }] });
  const first = rows.slice(0, 4);
  assert.ok(first.every((r) => r.test && !r.current && !r.on), "the old results keep their own rows, with nothing to tick");
  assert.equal(first[0].z.toFixed(2), "299.56");
  const mine = rows.find((r) => r.current && r.surface === "Basalt" && r.index === 1);
  assert.equal(mine.z.toFixed(2), "259.56"); assert.equal(mine.test, null); assert.equal(mine.on, true);
  assert.equal(rows.length, new Set(rows.map((x) => x.key)).size);
});

test("a long surface lists 400 points, and always the ticked and the tested ones", () => {
  const surfaces = [{ name: "S", points: Array.from({ length: 1000 }, (_, i) => ({ index: i, x: i, y: 0, z: 1 })) }, { name: "T", points: [{ index: 0, x: 0, y: 1, z: 1 }] }];
  const { rows, more } = pointTable({ surfaces, picked: [{ surface: "S", index: 950 }], tested: [{ surface: "S", index: 700, x: 700, y: 0, z: 1, verdict: "seen" }], fitted: null });
  assert.equal(more, true); assert.ok(rows.some((r) => r.index === 950 && r.on)); assert.equal(rows[0].index, 700); assert.ok(rows.some((r) => r.surface === "T")); assert.ok(rows.length <= 403);
});

test("ticks left from a surface the model no longer has are not counted or sent", () => {
  const s = movableSurfaces(record());
  assert.deepEqual(livePicks(s, [{ surface: "Basalt", index: 1 }, { surface: "Basalt", index: 0 }, { surface: "Gone", index: 1 }]), [{ surface: "Basalt", index: 1 }]); // 0 is a drillhole's contact
  assert.deepEqual(livePicks(s, null), []);
});

// ---- the pane itself, over the real store with a stand-in engine
const { wait, until } = await import("./helpers/twoTabStore.mjs");
const { pane, words } = await import("./helpers/inversionPane.mjs");
const has = (p, re) => re.test(words(p.v.root)), tables = (p) => p.v.root.findAll((n) => n.type === "table" && /sf-table/.test(n.props.className || ""));
const press = async (p, re) => { const b = p.v.root.findAll((n) => n.type === "button" && re.test(words(n)) && !n.props.disabled)[0]; assert.ok(b, `a button ${re}`); b.props.onClick(); await wait(); };

test("with Contacts open only the points table is in the main area; the forward model's own result is back when it is left", async () => {
  const p = await pane(); await p.choose("grav.csv");
  p.v.s.setLastImplicitRequest({ ...record(), extent: [0, 2000, 0, 2000, -1000, 0], resolution: [24, 24, 24], relation: "erode" }); await wait();
  p.kept.set("inversion.lastResult", { result: { kind: "forward", method: "grav", body: "plate", rmsObserved: 0.3, runs: [{ dip: 60, rmsResidual: 0.21, baseLevel: 0.1, plateCells: 40, predicted: [0.1, 0.2] }] }, prepared: { stations: [[500000, 6200000, 800], [500050, 6200000, 800]], observed: [0.1, 0.3] }, meta: {} });
  await press(p, /^Forward model$/); await until(() => has(p, /Forward model result/), "the forward model's result");
  assert.equal(tables(p).length, 0);
  await press(p, /^Contacts$/); await until(() => tables(p).length === 1, "the points table");
  assert.ok(!has(p, /Forward model result/), "the other result has left the main area");
  assert.match(words(p.v.root), /model from Implicit model, 2 surfaces/); assert.match(words(p.v.root), /1 of the Basalt points come from drillhole contacts and cannot move\./);
  const rows = () => tables(p)[0].findAll((n) => n.type === "tr" && n.findAll((c) => c.type === "input").length);
  assert.equal(rows().length, 7); assert.match(words(p.v.root), /0 \/ 20/);
  rows()[4].findAll((n) => n.type === "input")[0].props.onChange(); await wait();
  assert.equal(rows()[4].findAll((n) => n.type === "input")[0].props.checked, true); assert.match(words(p.v.root), /1 \/ 20/);
  await press(p, /^Spread out$/); assert.match(words(p.v.root), /5 \/ 20/); await press(p, /^Clear$/); assert.match(words(p.v.root), /0 \/ 20/);
  await press(p, /^Body$/); await until(() => has(p, /Forward model result/), "back again"); assert.equal(tables(p).length, 0);
});

test("a finished test and fit: verdicts, the bar, what the survey notices and the move in the points' own rows; without a tick a seen point is not fitted", async () => {
  const p = await pane(); await p.choose("grav.csv");
  const r = { ...record(), extent: [0, 2000, 0, 2000, -1000, 0], resolution: [24, 24, 24], relation: "erode" }; p.v.s.setLastImplicitRequest(r); await wait();
  const tested = resultRows(answer(r), r);
  p.kept.set("inversion.structfit", { surface: "Basalt", picked: tested.map(({ surface, index }) => ({ surface, index })), maxM: "100", by: { grav: { props: { 1: "2.67", 2: "2.97", 3: "2.99" }, resolve: false, bounds: {} } } });
  p.kept.set("structfit.out|grav.csv|grav", { result: { points: [] }, rows: tested, units: [], request: { properties: {} } });
  p.kept.set("structfit.fit|grav.csv|grav", { result: { stopped: "target", rmsStart: 2.84, rmsEnd: 0.938, history: [{}, { reasons: ["units would touch"] }] }, rows: fitRows({ points: [{ ...at(r, "Basalt", 3), zStart: 237.36 - O.z, z: 199.34 - O.z, movedM: -38.02, maxM: 38.02, constrained: true }] }, r) });
  await press(p, /^Forward model$/); await press(p, /^Contacts$/); await until(() => tables(p).length === 1, "the table");
  const lines = tables(p)[0].findAll((n) => n.type === "tr").map((t) => t.findAll((n) => n.type === "td").map(words));
  assert.deepEqual(lines[1].slice(1), ["Basalt #2", "457,600", "6,563,400", "299.6", "27.1", "seen", "–", "–"]);
  assert.deepEqual(lines[2].slice(1), ["Basalt #4", "457,800", "6,563,400", "237.4", "23.8", "seen", "199.3", "−38.1 (at the limit)"]);
  assert.deepEqual(lines[3].slice(4), ["-426.8".replace("-", "−"), "1,002", "not constrained", "–", "–"]); assert.deepEqual(lines[4].slice(5, 7), ["–", "no contact here"]);
  assert.match(words(p.v.root), /Steps refused: units would touch/); assert.match(words(p.v.root), /A point at the limit of its distance/);
  assert.match(words(p.v.root), /4 of at most 20/); assert.match(words(p.v.root), /Fit the 2 points/);
  tables(p)[0].findAll((n) => n.type === "input")[0].props.onChange(); await wait();
  assert.match(words(p.v.root), /Fit the point/); assert.match(words(p.v.root), /3 of at most 20/);
});

test("the values, the test and the fit are the survey's and its method's own: densities are not susceptibilities, and a gravity test is not shown or fitted as a magnetic one", async () => {
  const p = await pane(); await p.choose("grav.csv");
  const r = { ...record(), extent: [0, 2000, 0, 2000, -1000, 0], resolution: [24, 24, 24], relation: "erode" }; p.v.s.setLastImplicitRequest(r); await wait();
  await press(p, /^Forward model$/); await press(p, /^Contacts$/); await until(() => tables(p).length === 1, "the table");
  const box = (label) => p.v.root.findAll((n) => n.props?.["aria-label"] === label && n.props.onChange && "value" in n.props)[0]?.props;
  for (const [k, v] of [["Background", 2.67], ["Basalt", 2.97], ["Ultramafic", 2.99]]) { box(`${k} (g/cm³)`).onChange(v); await wait(); }
  assert.equal(box("Basalt (g/cm³)").value, "2.97");
  const tested = resultRows(answer(r), r);
  p.kept.set("structfit.out|grav.csv|grav", { result: { points: [] }, rows: tested, units: [], request: { properties: {} } });
  const choose = async (s) => { await p.choose(s); await wait(); };
  await choose("mag.csv"); await until(() => box("Basalt (SI)"), "the susceptibility boxes");
  assert.deepEqual(["Background", "Basalt", "Ultramafic"].map((k) => box(`${k} (SI)`).value ?? null), [null, null, null], "a density is not a susceptibility");
  assert.ok(!has(p, /Test again|Fit the/), "no gravity test on the magnetic survey");
  box("Basalt (SI)").onChange(0.03); await wait();
  await choose("grav.csv"); await until(() => box("Basalt (g/cm³)"), "gravity again");
  assert.equal(box("Basalt (g/cm³)").value, "2.97"); assert.ok(has(p, /Test again/), "and its test is there");
});
