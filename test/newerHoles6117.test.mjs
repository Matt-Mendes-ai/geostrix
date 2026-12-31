// TASKS.csv #6117 — a block model against newer holes, bench by bench (lib/newerHoles.js). Made-up data; every expected figure is worked out by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { benchHeightOf, benchSpans, compareNewerHoles, compareStats, modelBasis } from "../src/lib/newerHoles.js";
import { isBlastHole, normalizeHoleType } from "../src/lib/holeType.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
// blocks of 10 m, x and y 0..100, elevations 80..100; value by the bench: 1 in 90..100, 2 in 80..90
const blocks = (value = (z) => (z > 90 ? 1 : 2)) => { const cells = []; for (let x = 5; x < 100; x += 10) for (let y = 5; y < 100; y += 10) for (const z of [95, 85]) cells.push({ x, y, z, dx: 10, dy: 10, dz: 10, value: value(z, x, y) }); return { id: "m", cells, params: {} }; };
const hole = (id, x, y, o = {}) => ({ hole_id: id, x, y, z: 100, azimuth: 0, dip: 90, max_depth: 20, ...o });
const assay = (id, from, to, Cu) => ({ hole_id: id, from, to, values: { Cu } });
const run = (o, opts = {}, model = blocks()) => compareNewerHoles({ model, survey: [], desurveyMethod: "minimum_curvature", newer: new Set(o.collars.map((c) => c.hole_id)), ...o }, { symbol: "Cu", unit: "%", elementUnits: { Cu: "%" }, benchH: 10, ...opts });

test("a straight hole through two benches: length-weighted grade and the model along the same metres", async () => {
  const r = await run({ collars: [hole("N1", 5, 5)], assays: [assay("N1", 0, 4, 1), assay("N1", 4, 12, 2), assay("N1", 12, 20, 3)] });
  assert.deepEqual(r.benches.map((b) => b.floor), [90, 80]);
  near(r.benches[0].holes, (4 * 1 + 6 * 2) / 10); near(r.benches[0].model, 1);
  near(r.benches[1].holes, (2 * 2 + 8 * 3) / 10); near(r.benches[1].model, 2);
  near(r.metres, 20); assert.equal(r.compared, 1); assert.equal(r.benches[0].enough, false, "one sample: no difference"); assert.equal(r.benches[0].pct, null);
});

test("a bench counts from half its height, and metres outside the model or with no assay are in neither mean", async () => {
  const r = await run({ collars: [hole("A", 5, 5), hole("B", 15, 5), hole("OUT", 500, 5), hole("NONE", 25, 5)], assays: [assay("A", 0, 6, 1), assay("A", 10, 14, 9), assay("B", 5, 10, 3), assay("OUT", 0, 20, 5)] });
  assert.equal(r.benches.length, 1, "4 m of 10 in the lower bench is too little"); assert.equal(r.benches[0].samples, 2); near(r.benches[0].holes, 2);
  assert.deepEqual(r.left, { used: 0, noGrade: 1, outside: 1, tooNear: 0 }); assert.equal(r.asked, 4); assert.equal(r.compared, 2);
});

test("a hole the estimate used is never one of the newer holes", async () => {
  const r = await run({ collars: [hole("OLD", 5, 5), hole("NEW", 45, 5)], assays: [assay("OLD", 0, 20, 9), assay("NEW", 0, 20, 1)], used: new Set(["OLD"]) });
  assert.equal(r.left.used, 1); assert.deepEqual([...new Set(r.points.map((p) => p.hole_id))], ["NEW"]); near(r.all.holes, 1);
});

test("holes in one block are averaged first, so close blast holes do not outweigh the rest", async () => {
  const close = [1, 3, 5, 7].map((x, i) => hole("C" + i, x, 5)), far = hole("F", 55, 5);
  const r = await run({ collars: [...close, far], assays: [...close.map((c) => assay(c.hole_id, 0, 10, 4)), assay("F", 0, 10, 2)] });
  assert.equal(r.benches[0].samples, 2); near(r.benches[0].holes, 3);
});

test("the top cut, the unsampled metres' value, codes below detection and QC samples are read as the model did", async () => {
  const c = [hole("N", 5, 5)], a = [assay("N", 0, 5, 20), assay("N", 5, 10, 2)];
  near((await run({ collars: c, assays: a }, { cap: 6 })).benches[0].holes, 4); near((await run({ collars: c, assays: a })).benches[0].holes, 11);
  const gap = [assay("N", 0, 6, 1), assay("N", 10, 20, 1)];
  near((await run({ collars: c, assays: gap })).benches[0].holes, 1); near((await run({ collars: c, assays: gap }, { fill: 0 })).benches[0].holes, 0.6);
  near((await run({ collars: c, assays: [assay("N", 0, 6, 1), assay("N", 6, 10, -9999)] })).benches[0].holes, 1, 1e-6);
});

test("an inclined hole: benches by elevation, not by depth", async () => {
  const spans = benchSpans([{ md: 0, x: 0, y: 0, z: 100 }, { md: 40, x: 0, y: 34.64, z: 80 }], 10, 0);
  assert.deepEqual(spans.map((s) => [s.k, Math.round(s.from), Math.round(s.to)]), [[9, 0, 20], [8, 20, 40]]);
  assert.deepEqual(benchSpans([{ md: 0, z: 100 }, { md: 20, z: 80 }], 10, 5).map((s) => [s.k, s.from, s.to]), [[9, 0, 5], [8, 5, 15], [7, 15, 20]], "a datum of 5 m");
});

test("a difference is given from 5 samples, and marked only when it is 10 % or more and larger than chance", () => {
  const s = (hole, model, i) => ({ hole, model, holes: ["H" + i] });
  const same = [1, 1.1, 0.9, 1, 1, 1].map((v, i) => s(v, v * 1.2, i)), wild = [0.2, 3, 0.1, 2.5, 0.3, 1].map((v, i) => s(v, 1.4, i)), small = [1, 1, 1, 1, 1].map((v, i) => s(v, 1.05, i));
  const a = compareStats(same); near(a.pct, 20, 1e-6); assert.equal(a.clear, true);
  const b = compareStats(wild); assert.ok(b.pct > 10); assert.equal(b.clear, false, "it may be chance"); assert.equal(compareStats(small).clear, false, "5 % is small");
  assert.equal(compareStats(same.slice(0, 4)).pct, null);
  const oneHole = Array.from({ length: 10 }, (_, i) => ({ hole: 1, model: i < 5 ? 1.5 : 1.3, holes: [i < 5 ? "A" : "B"] }));
  near(compareStats(oneHole).se, (Math.sqrt(0.5 ** 2 * 2) / 10) * Math.sqrt(2), 1e-9); // ten benches of two holes are two holes
});

test("newer holes beside older ones are counted, and left out only with a least distance", async () => {
  const o = { collars: [hole("OLD", 5, 5), hole("BY", 9, 5), hole("FAR", 75, 5)], assays: ["OLD", "BY", "FAR"].map((id) => assay(id, 0, 20, 1)), used: new Set(["OLD"]) };
  const r = await run(o); assert.equal(r.beside, 1); assert.equal(r.compared, 2);
  const f = await run(o, { leastM: 20 }); assert.equal(f.compared, 1); assert.equal(f.left.tooNear, 1);
  assert.equal((await run({ ...o, used: null })).beside, null, "a model that does not say its holes");
});

test("unmeasured blocks are no value; the bench height and the record come from the model", async () => {
  const m = blocks(); for (const c of m.cells) if (c.z > 90) c.unmeasured = true;
  const r = await run({ collars: [hole("N", 5, 5)], assays: [assay("N", 0, 20, 1)] }, {}, m); assert.deepEqual(r.benches.map((b) => b.floor), [80]);
  assert.equal(benchHeightOf(blocks()), 10); assert.equal(benchHeightOf({ cells: [{ dz: 0.5 }] }), 2);
  const b = modelBasis({ params: { element: "Cu", unit: "%", holeIds: ["A"], capValue: 1.8, unsampledValue: 0.01, unsampledFilledM: 4 } }); assert.deepEqual([b.symbol, b.cap, b.fill, b.used.has("A")], ["Cu", 1.8, 0.01, true]);
  assert.equal(modelBasis({ params: { element: "Cu", unit: "%", declaredGrade: true } }).used, null);
  await assert.rejects(run({ collars: [], assays: [] }, { benchH: 0 }), /bench height/);
});

test("a blast hole is a type of its own; BH may be a borehole", () => {
  for (const s of ["Blast hole", "BLASTHOLE", "blast-hole", "Blast"]) assert.equal(normalizeHoleType(s), "Blast hole");
  assert.equal(normalizeHoleType("BH"), "BH"); assert.equal(isBlastHole({ attrs: { "hole type": "Blast hole" } }), true); assert.equal(isBlastHole({}), false);
});
