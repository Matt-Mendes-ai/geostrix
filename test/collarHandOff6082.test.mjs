// TASKS.csv #6082 — Undrilled zones and the three pit tools sent their worker the collars as { x, y, z } alone, so the rules for which collars are
// ground (a 0 m elevation, one assumed at import, underground drilling) had nothing to read there: one collar at 0 m on a 500 m plateau put the
// worker's ground 20 m from it at 61 m while the pane said that collar was left out, and the solid above 61 m was dropped as air.
// The checks run the workers themselves, through a structured clone as postMessage does, and compare with the page's own rule on the whole rows.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { collarGround, collarsLookUnderground } from "../src/lib/collarGround.js";
import { groundForWorker, collarSurface } from "../src/lib/collarHandOff.js";
import { undrilledZones } from "../src/lib/undrilledZones.js";
import { runPitShell, runPitSeries } from "../src/lib/pitShell.js";
import { downholeLikeness } from "../src/lib/downholeLikeness.js";
import { surveyChecks, surveyChecksInput } from "../src/lib/surveyChecks.js";
import { collarLevelsText } from "../src/lib/collarLevelsText.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
// 5 x 5 holes at 100 m on a gently sloping plateau near `z`; k: the plan unit (feet: 1 / 0.3048), at: the corner (a mine grid)
const plateau = ({ z = 500, k = 1, at = [0, 0], slope = 0.02 } = {}) => {
  const out = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) out.push({ hole_id: `H${i}-${j}`, x: at[0] + i * 100 * k, y: at[1] + j * 100 * k, z: z * k + slope * i * 100 * k, dip: 60, azimuth: 90, length: 150, attrs: { hole_type: "DDH", company: "x" }, extra: { big: 1 } });
  return out;
};
const change = (list, over) => list.map((c) => (over[c.hole_id] ? { ...c, ...over[c.hole_id] } : c));
const places = (list) => { const o = list[0], w = list[24].x - o.x, out = []; for (let a = -0.1; a < 1.15; a += 0.11) for (let b = -0.1; b < 1.15; b += 0.13) out.push([o.x + a * w, o.y + b * w]); return out; };
const sent = (collars, survey) => structuredClone(groundForWorker(collars, survey));

const CASES = {
  "all measured": [plateau(), []],
  "one collar at 0 m": [change(plateau(), { "H2-2": { z: 0 } }), []],
  "0 m, marked at import": [change(plateau(), { "H2-2": { z: 0, zSuspect: true } }), []],
  "assumed: the median": [change(plateau(), { "H2-2": { z: 430, zAssumed: "median" }, "H3-3": { z: 430, zAssumed: "median" } }), []],
  "assumed: a fixed elevation": [change(plateau(), { "H1-1": { z: 700, zAssumed: "fixed" } }), []],
  "assumed: 0": [change(plateau(), { "H1-1": { z: 0, zAssumed: "zero" } }), []],
  "from a terrain (it stays)": [change(plateau(), { "H2-2": { z: 470, zAssumed: "terrain" } }), []],
  "a stray elevation": [[...plateau(), ...Array.from({ length: 90 }, (_, i) => ({ hole_id: `K${i}`, x: 1000 + 20 * i, y: 50, z: 505 }))].map((c) => (c.hole_id === "H2-2" ? { ...c, z: 5050 } : c)), []],
  "underground by hole type": [[...plateau(), ...Array.from({ length: 6 }, (_, i) => ({ hole_id: `U${i}`, x: 190 + 4 * i, y: 205, z: 200, dip: 5, attrs: { "Hole Type": "UDDH" } }))], []],
  "one hole starting upward in the survey only": [[...change(plateau(), Object.fromEntries(plateau().map((c) => [c.hole_id, { dip: null }]))), { hole_id: "UP", x: 205, y: 205, z: 350 }], [{ hole_id: "UP", depth: 0, dip: -20 }, { hole_id: "UP", depth: 50, dip: 10 }, { hole_id: "H0-0", depth: 0, dip: 60 }]],
  "a hole that turns up at depth (it stays)": [change(plateau(), { "H2-2": { dip: null, z: 480 } }), [{ hole_id: "H2-2", depth: 0, dip: 40 }, { hole_id: "H2-2", depth: 120, dip: -4 }]],
  "benches": [[...plateau(), { hole_id: "B1", x: 205, y: 200, z: 488 }], []],
  "feet": [change(plateau({ k: 1 / 0.3048 }), { "H2-2": { z: 0 } }), []],
  "a mine grid": [change(plateau({ z: 3120, at: [10000, 50000] }), { "H2-2": { z: 0 }, "H0-3": { z: 3000, zAssumed: "median" } }), []],
};
for (const [name, [collars, survey]] of Object.entries(CASES)) test(`#6082 the worker's ground is the page's: ${name}`, () => {
  const h = sent(collars, survey), w = collarSurface(h.collars, h.survey), page = collarGround(collars, survey);
  assert.equal(w.why, null);
  for (const [x, y] of places(collars)) near(w.at(x, y), page(x, y));
  assert.deepEqual(collarsLookUnderground(h.collars, h.survey), collarsLookUnderground(collars, survey));
});

test("#6082 a collar at 0 m, or assumed, does not pull the ground down beside it", () => {
  for (const n of ["one collar at 0 m", "assumed: the median", "assumed: a fixed elevation", "assumed: 0", "a mine grid"]) {
    const [collars, survey] = CASES[n], h = sent(collars, survey), o = collars[0], z = n === "a mine grid" ? 3120 : 500;
    near(collarSurface(h.collars, h.survey).at(o.x + 220, o.y + 200), z + 4, 3);
  }
});

test("#6082 suspect is judged over all the collars, not over those left once the underground ones are set aside", () => {
  // two surface collars and one at 0 m; the mine's 30 typed collars say that 0 m is no elevation here (three surface collars: too few to judge without them)
  const mine = Array.from({ length: 30 }, (_, i) => ({ hole_id: `U${i}`, x: 40 * i, y: 900, z: 300 + i, dip: 20, attrs: { hole_type: "UG" } }));
  const collars = [...mine, { hole_id: "A", x: 0, y: 0, z: 500, dip: 60 }, { hole_id: "B", x: 100, y: 0, z: 502, dip: 60 }, { hole_id: "C", x: 0, y: 100, z: 501, dip: 60 }, { hole_id: "Z", x: 50, y: 50, z: 0, dip: 60, zAssumed: null }];
  near(collarGround(collars, [])(50, 50), 501, 1);
  const two = collars.filter((c) => c.hole_id !== "C"), h = sent(two, []);
  assert.equal(collarSurface(h.collars, h.survey).why, "few"); // A and B alone: never Z's 0 m
  near(collarGround(two, [])(50, 50), 501, 1.5); // and the page's own rule leaves Z out too
});

test("#6082 fewer than 3 real collars once some are left out: no ground, and it says so; 1 or 2 collars with nothing left out are used as before", () => {
  const all = plateau(), bad = Object.fromEntries(all.slice(2).map((c) => [c.hole_id, { z: 430, zAssumed: "median" }]));
  const w = collarSurface(change(all, bad), []);
  assert.deepEqual([w.at, w.why, w.real, w.of], [null, "few", 2, 25]);
  const none = collarSurface(all.map((c) => ({ ...c, z: 0, zAssumed: "zero" })), []);
  assert.deepEqual([none.at, none.why, none.real], [null, "few", 0]);
  near(collarSurface(all.slice(0, 2), []).at(10, 10), 500, 1);
  assert.deepEqual([collarSurface([], []).at, collarSurface([], []).why], [null, "none"]);
  assert.equal(collarSurface(null, null).why, "none");
});

// ---- elevations typed at import for a file with none ("fixed"): the person said where the ground is
const typedAt = (z, keep = 0) => plateau().map((c, i) => (i < keep ? c : { ...c, z, zAssumed: "fixed" })); // the first `keep` collars are real (500 m, along x = 0)
const surfaceOf = (list, survey = []) => { const h = sent(list, survey); return collarSurface(h.collars, h.survey); };
test("#6082 every elevation typed at import: they are the ground, at that level, and it is said", () => {
  const list = typedAt(400), w = surfaceOf(list);
  assert.deepEqual([w.why, w.real, w.typed, w.of], [null, 0, 25, 25]);
  for (const [x, y] of places(list)) near(w.at(x, y), 400);
  assert.equal(collarLevelsText(list, [], true), "Ground: 25 collar elevation(s) typed at import, 0 real.");
  assert.equal(collarLevelsText(list, []), null); // the tools on the page, as before
  near(surfaceOf(typedAt(400).slice(0, 2)).at(5, 5), 400); // one or two collars, all typed, as one or two real ones
});
test("#6082 three real ones: the typed ones are left out, and named", () => {
  const list = typedAt(400, 3), w = surfaceOf(list);
  assert.deepEqual([w.why, w.real, w.typed, w.left.length], [null, 3, 0, 22]);
  for (const [x, y] of places(list)) near(w.at(x, y), 500, 1e-6);
  assert.match(collarLevelsText(list, [], true), /^22 collar\(s\) left out of the ground, their elevation assumed at import or suspect: H0-3 \(400 m\)/);
});
test("#6082 one or two real ones and the rest typed: each real one rules at its place, the typed level elsewhere", () => {
  for (const keep of [1, 2]) {
    const list = [...typedAt(400, keep), { hole_id: "T", x: 6, y: 4, z: 400, zAssumed: "fixed", dip: 60 }], w = surfaceOf(list); // T: typed, 7 m from the real H0-0
    assert.deepEqual([w.why, w.real, w.typed], [null, keep, 26 - keep]);
    near(w.at(1, 1), 500, 1); // never lowered by the bench rule to T's typed level
    near(w.at(400, 400), 400, 0.5);
    assert.ok(!w.used.some((c) => c.hole_id === "T"));
    assert.equal(collarLevelsText(list, [], true), `Ground: ${26 - keep} collar elevation(s) typed at import, ${keep} real.`);
  }
});
test("#6082 the median and 0 m never become the ground beside typed ones, nor when there is nothing else", () => {
  const list = typedAt(400).map((c, i) => (i % 2 ? { ...c, z: 0, zAssumed: "zero" } : i % 4 ? { ...c, z: 90, zAssumed: "median" } : c)), w = surfaceOf(list);
  assert.deepEqual([w.why, w.real, w.typed, w.left.length], [null, 0, 7, 18]);
  for (const [x, y] of places(list)) near(w.at(x, y), 400);
  assert.match(collarLevelsText(list, [], true), /^Ground: 7 collar elevation\(s\) typed at import, 0 real\. 18 collar\(s\) left out/);
  assert.equal(surfaceOf(list.map((c, i) => (i > 4 && c.zAssumed === "fixed" ? { ...c, zAssumed: "median" } : c))).why, "few"); // two typed of 25
  assert.equal(surfaceOf(typedAt(400).map((c) => ({ ...c, zAssumed: "median" }))).why, "few");
});
test("#6082 typed elevations on underground collars are no ground", () => {
  assert.equal(surfaceOf(typedAt(400).map((c) => ({ ...c, attrs: { hole_type: "UG" } }))).why, "underground");
});

test("#6082 underground collars are refused in the worker, by type and by a survey the collars do not carry", () => {
  const typed = plateau().map((c) => ({ ...c, attrs: { hole_type: "UDDH" } })), h = sent(typed, []);
  assert.equal(collarSurface(h.collars, h.survey).why, "underground");
  const bare = plateau().map((c) => ({ ...c, dip: null })), survey = bare.slice(0, 8).flatMap((c) => [{ hole_id: c.hole_id, depth: 0, dip: -30 }, { hole_id: c.hole_id, depth: 30, dip: -28 }]);
  const g = sent(bare, survey), r = collarSurface(g.collars, g.survey);
  assert.equal(r.why, "underground");
  assert.equal(r.underground.upward, 8);
});

test("#6082 what is sent: the rule's fields only, and at most two survey rows a hole", () => {
  const [collars] = CASES["one collar at 0 m"], survey = collars.flatMap((c) => Array.from({ length: 40 }, (_, d) => ({ hole_id: c.hole_id, depth: 5 * d, azimuth: 90, dip: d > 30 ? -2 : 50 })));
  const h = groundForWorker(collars, survey);
  assert.equal(h.collars.length, collars.length);
  assert.equal(h.survey.length, 2 * collars.length);
  for (const c of h.collars) assert.ok(!("extra" in c) && !("length" in c) && c.attrs === undefined);
});

// ---- the workers
const box = (x0, x1, y0, y1, z0, z1) => ({ positions: new Float64Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]), indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7]) });
const out = [];
before(() => { globalThis.self = { postMessage: (m) => out.push(m) }; });
after(() => { delete globalThis.self; });
const run = async (worker, data) => { await import(`../src/lib/${worker}.worker.js`); const f = worker; handlers[f] ??= globalThis.self.onmessage; out.length = 0; handlers[f]({ data: structuredClone(data) }); return out.at(-1); };
const handlers = {};

test("#6082 Undrilled zones: a flat solid under the plateau loses nothing to a collar at 0 m (made-up body, before and after)", async () => {
  const solid = box(100, 300, 100, 300, 300, 480), args = { solid, traces: [[{ x: 110, y: 110, z: 500 }, { x: 110, y: 110, z: 300 }]], coverM: 40, cellM: 10, minZoneM3: null, minZoneBlocks: 8 };
  const [collars, survey] = CASES["one collar at 0 m"];
  const { result: r } = await run("undrilledZones", { args, ground: groundForWorker(collars, survey) });
  const truth = undrilledZones({ ...args, groundAt: collarGround(collars, survey) });
  assert.equal(r.aboveGroundCells, 0);
  assert.deepEqual([r.unitCells, r.uncoveredCells, r.zones.length], [truth.unitCells, truth.uncoveredCells, truth.zones.length]);
  const old = undrilledZones({ ...args, groundAt: collarGround(collars.map(({ x, y, z }) => ({ x, y, z }))) }); // what was sent before
  assert.ok(old.aboveGroundCells > 500, `${old.aboveGroundCells} blocks were dropped as air`);
  assert.ok(old.uncoveredCells < r.uncoveredCells);
});

test("#6082 Undrilled zones cuts at the typed level", async () => {
  const solid = box(100, 300, 100, 300, 300, 480), args = { solid, traces: [[{ x: 110, y: 110, z: 400 }, { x: 110, y: 110, z: 300 }]], coverM: 40, cellM: 10, minZoneM3: null, minZoneBlocks: 8 };
  const { result: r } = await run("undrilledZones", { args, ground: groundForWorker(typedAt(400), []) }), flat = undrilledZones({ ...args, groundAt: () => 400 });
  assert.deepEqual([r.aboveGroundCells, r.unitCells, r.uncoveredCells], [flat.aboveGroundCells, flat.unitCells, flat.uncoveredCells]);
  near(r.aboveGroundCells * r.cellVolume, 200 * 200 * 80, 1);
});

const model = () => { const cells = []; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) for (let k = 0; k < 12; k++) cells.push({ x: 105 + 10 * i, y: 105 + 10 * j, z: 385 + 10 * k, dx: 10, dy: 10, dz: 10, value: i > 6 && i < 13 && j > 6 && j < 13 ? 3 : 0.01 }); return cells; };
const columns = (cells) => { const c = Object.fromEntries(["x", "y", "z", "dx", "dy", "dz", "value"].map((k) => [k, Float64Array.from(cells, (q) => q[k])])), n = cells.length; return { ...c, coverage: new Float64Array(n).fill(NaN), nHoles: new Uint16Array(n), support: new Uint8Array(n) }; };
const inputs = { unit: "ppm", element: "Au", price: 2000, priceUnit: "oz", recovery: 90, miningCost: 3, processingCost: 15, density: 2.7, slopeDeg: 45, revenueFactor: 1, size: null };

test("#6082 the pit shell, the nested pits and the pit design: the same pit as with the whole collars, and too few real ones take the model's top", async () => {
  const cells = model(), cols = columns(cells), [collars, survey] = CASES["one collar at 0 m"], g = groundForWorker(collars, survey);
  const good = runPitShell({ ...inputs, cells }, { groundAt: collarGround(collars, survey) });
  const { result: a } = await run("pitShell", { inputs, columns: cols, terrain: null, ground: g });
  assert.equal(a.groundSource, "collars");
  near(a.rockT, good.rockT, 1); near(a.money, good.money, 1);
  const { result: s } = await run("pitSeries", { inputs, rfs: [0.6, 1], columns: cols, terrain: null, ground: g });
  const gs = runPitSeries({ ...inputs, cells }, [0.6, 1], { groundAt: collarGround(collars, survey) });
  assert.equal(s.groundSource, "collars");
  near(s.runs.at(-1).rockT, gs.runs.at(-1).rockT, 1);
  const world = Float64Array.from(good.positions), opts = { benchH: 10, berm: 5, batterDeg: 70, density: 2.7, cutoff: 0.5 };
  const { result: d } = await run("pitDesign", { shellPositions: world, columns: cols, opts, terrain: null, ground: g });
  const { result: t } = await run("pitDesign", { shellPositions: world, columns: cols, opts, terrain: null, ground: groundForWorker(CASES["all measured"][0], []) });
  assert.equal(d.groundSource, "collars");
  near(d.totals.rockT, t.totals.rockT, 0.01 * t.totals.rockT);

  const few = groundForWorker(collars.map((c, i) => (i > 1 ? { ...c, z: 0, zAssumed: "zero" } : c)), []);
  for (const [w, data] of [["pitShell", { inputs, columns: cols }], ["pitSeries", { inputs, rfs: [1], columns: cols }], ["pitDesign", { shellPositions: world, columns: cols, opts }]]) assert.equal((await run(w, { ...data, terrain: null, ground: few })).result.groundSource, "model top", w);
  const typed = groundForWorker(typedAt(460), []), flat = runPitShell({ ...inputs, cells }, { groundAt: () => 460 });
  for (const [w, data] of [["pitShell", { inputs, columns: cols }], ["pitSeries", { inputs, rfs: [1], columns: cols }], ["pitDesign", { shellPositions: world, columns: cols, opts }]]) {
    const { result: q } = await run(w, { ...data, terrain: null, ground: typed });
    assert.equal(q.groundSource, "collars", w);
    if (w !== "pitDesign") near((q.runs?.at(-1) ?? q).rockT, flat.rockT, 1);
  }
  const ug = groundForWorker(plateau().map((c) => ({ ...c, attrs: { hole_type: "UG" } })), []);
  assert.equal((await run("pitShell", { inputs, columns: cols, terrain: null, ground: ug })).result.failed, "underground");
  assert.equal((await run("pitDesign", { shellPositions: world, columns: cols, opts, terrain: null, ground: ug })).failed, "underground");
});

test("#6082 the Inversion pane's 'these are not stations' check: a collar with no real elevation is no ground beside it", () => {
  const collars = change(plateau({ slope: 0 }), { "H2-2": { z: 0 } }), down = [];
  for (let d = 0; d <= 300; d += 2) down.push({ x: 205 + 0.1 * d, y: 200, z: 500 - d }); // readings down a hole beside the 0 m collar
  assert.equal(downholeLikeness(down, plateau({ slope: 0 })).isDownhole, true);
  assert.equal(downholeLikeness(down, collars).isDownhole, true);
  const i = structuredClone(surveyChecksInput(down, null, collars)), r = surveyChecks(i.packed, i.terrain, i.collars).downhole;
  assert.deepEqual(r, downholeLikeness(down, collars));
  assert.ok(r.nearCollarShare > 0.3); // it is still a collar in plan
  assert.equal(downholeLikeness(down, plateau({ slope: 0 }).map((c) => ({ ...c, zAssumed: "fixed" }))).isDownhole, true); // typed at import: the ground
  assert.equal(downholeLikeness(down, collars.map((c) => ({ ...c, z: 0, zAssumed: "zero" }))), null, "no real elevation: nothing to compare with");
});

test("#6082 no client strips the collars itself, and the panes say it when no ground is made of them (source pins)", () => {
  const rd = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  for (const f of ["pitShellClient", "pitSeriesClient", "pitDesignClient", "undrilledZonesClient", "surveyChecks"]) assert.doesNotMatch(rd(`lib/${f}.js`), /=> \(\{ x: c\.x, y: c\.y, z: c\.z \}\)/, f);
  for (const f of ["PitShellPane", "NestedPitsPane", "PitDesignPane", "UndrilledZonesPane"]) assert.match(rd(`components/${f}.jsx`), /groundForWorker\(collars, survey\)/, f);
  assert.match(rd("components/UndrilledZonesPane.jsx"), /result\.fewReal && .*No air was cut: only \{n\} of \{m\} collars give a ground elevation/);
});
