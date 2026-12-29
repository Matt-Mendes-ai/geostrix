// TASKS.csv #6010 — an evidence from samples depended on the order they were loaded in: at a spot sampled twice the first reading was the value, and of the samples
// at the same distance as the twelfth only the first in the list took part (common on a regular grid). Made-up soils.
import test from "node:test";
import assert from "node:assert/strict";
import { pointEvidence } from "../src/lib/evidence.js";
import { depthTestedPoints, holeGradePoints, layerFieldPoints } from "../src/lib/evidenceSources.js";

let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const shuffled = (a) => { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
const same = (a, b, what) => { for (let k = 0; k < a.length; k++) if (Number.isNaN(a[k]) !== Number.isNaN(b[k]) || Math.abs(a[k] - b[k]) > 1e-5) assert.fail(`${what}: cell ${k}, ${a[k]} and ${b[k]}`); };

const soils = [];
for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) {
  soils.push({ x: i * 50, y: j * 50, value: rnd() * 5 - 1 });
  if (rnd() < 0.15) soils.push({ x: i * 50, y: j * 50, value: rnd() * 5 - 1 });
  if (rnd() < 0.05) soils.push({ x: i * 50, y: j * 50, value: NaN });
}

test("the order of the samples changes nothing, over the whole grid", () => {
  for (const off of [0, 25, 12.5]) for (const maxDistance of [60, 200, 500]) {
    const g = { x0: off, yTop: 650 + off, dx: 25, dy: 25, nx: 27, ny: 27 }, one = pointEvidence(g, soils, { maxDistance });
    for (let r = 0; r < 4; r++) same(one, pointEvidence(g, shuffled(soils), { maxDistance }), `offset ${off}, reach ${maxDistance}`);
    same(one, pointEvidence(g, soils.slice().reverse(), { maxDistance }), "reversed");
  }
});

test("two readings at one spot count once, with their mean", () => {
  const g = { x0: 0, yTop: 0, dx: 10, dy: 10, nx: 2, ny: 1 };
  const twice = [{ x: 0, y: 0, value: 2 }, { x: 0, y: 0, value: 6 }, { x: 30, y: 0, value: 10 }];
  assert.equal(pointEvidence(g, twice)[0], 4);
  assert.ok(Math.abs(pointEvidence(g, twice)[1] - pointEvidence(g, [{ x: 0, y: 0, value: 4 }, { x: 30, y: 0, value: 10 }])[1]) < 1e-6, "no double weight beside it");
});

test("a repeat with no value neither empties the spot nor counts as 0; a spot with none is no sample", () => {
  const g = { x0: 0, yTop: 0, dx: 10, dy: 10, nx: 1, ny: 1 };
  for (const none of [NaN, null, undefined]) {
    assert.equal(pointEvidence(g, [{ x: 0, y: 0, value: none }, { x: 0, y: 0, value: 3 }])[0], 3);
    assert.equal(pointEvidence(g, [{ x: 0, y: 0, value: none }, { x: 5, y: 0, value: 7 }])[0], 7);
    assert.ok(Number.isNaN(pointEvidence(g, [{ x: 0, y: 0, value: none }])[0]));
  }
});

test("every sample as far as the twelfth takes part", () => {
  // 4 at 100 m, 4 at 200 m and 8 at 223.6 m: the twelfth nearest is one of the eight
  const pts = [...[[100, 0], [-100, 0], [0, 100], [0, -100], [200, 0], [-200, 0], [0, 200], [0, -200]].map(([x, y]) => ({ x, y })), ...[[200, 100], [200, -100], [-200, 100], [-200, -100], [100, 200], [100, -200], [-100, 200], [-100, -200]].map(([x, y]) => ({ x, y }))].map((p, i) => ({ x: p.x, y: p.y, value: i }));
  let num = 0, den = 0; for (const p of pts) { const w = 1 / (p.x ** 2 + p.y ** 2); num += w * p.value; den += w; }
  const v = pointEvidence({ x0: 0, yTop: 0, dx: 10, dy: 10, nx: 1, ny: 1 }, pts, { maxDistance: 500 })[0];
  assert.ok(Math.abs(v - num / den) < 1e-6, `${v} and ${num / den}`);
  const farther = [...pts, { x: 300, y: 0, value: 1000 }];
  assert.ok(Math.abs(pointEvidence({ x0: 0, yTop: 0, dx: 10, dy: 10, nx: 1, ny: 1 }, farther, { maxDistance: 500 })[0] - v) < 1e-6, "one farther than the twelfth does not");
});

const hole = (x, y = 0) => [{ md: 0, x, y, z: 300 }, { md: 400, x, y, z: -100 }];
test("deepest sample: a hole drilled again from the same collar counts as the deeper one, not a mean; a metre away is another spot", () => {
  const traces = new Map([["A", hole(0)], ["A-R", hole(0)], ["B", hole(1)]]), rows = [{ hole_id: "A", from: 28, to: 30 }, { hole_id: "A-R", from: 298, to: 300 }, { hole_id: "B", from: 98, to: 100 }];
  for (const r of [rows, rows.slice().reverse(), [rows[1], rows[2], rows[0]]]) {
    const pts = depthTestedPoints(r, traces).sort((a, b) => a.x - b.x);
    assert.deepEqual(pts.map((p) => [p.x, Math.round(p.z), p.hole_id]), [[0, 0, "A-R"], [1, 200, "B"]]);
  }
});

test("one point per 25 m, equal values: the higher, then the lower E, then the lower N, whatever the order of the rows", () => {
  const traces = new Map([["A", hole(2, 9)], ["B", hole(2, 3)], ["C", hole(1, 20)], ["D", hole(20, 1)], ["E", hole(11, 11)]]);
  const at = (h, d, v) => ({ hole_id: h, from: d, to: d + 2, values: { Au: v }, ms: v }), equal = [at("E", 50, 0.005), at("D", 9, 0.005), at("A", 9, 0.005), at("B", 9, 0.005)];
  for (const lowest of [false, true]) for (let r = 0; r < 12; r++) {
    const p = holeGradePoints(shuffled([...equal, at("C", 100, lowest ? 1 : 0.001)]), "Au", "ppm", { Au: "ppm" }, traces, undefined, null, lowest);
    assert.deepEqual(p.map((q) => [q.x, q.y, q.z, q.value]), [[2, 3, 290, 0.005]]);
  }
  for (let r = 0; r < 6; r++) assert.deepEqual(layerFieldPoints(shuffled(equal), "ms", traces).map((q) => [q.x, q.y, q.z]), [[2, 3, 290]]);
  // a better value lower down still wins
  assert.equal(holeGradePoints([...equal, at("C", 100, 2)], "Au", "ppm", { Au: "ppm" }, traces)[0].value, 2);
});

test("values equal but for a rounding count as equal, judged against the best one", () => {
  const traces = new Map([["A", hole(2)], ["B", hole(5)], ["C", hole(8)]]), v = 0.3, step = v * 0.8e-9; // A and B, B and C within the tolerance; A and C not
  const rows = [["A", 10, v], ["B", 100, v + step], ["C", 200, v + 2 * step]].map(([h, d, ms]) => ({ hole_id: h, depth: d, ms }));
  for (let r = 0; r < 12; r++) assert.equal(layerFieldPoints(shuffled(rows), "ms", traces)[0].x, 5, "B: the higher of the two within the tolerance of the best (C)");
});

test("stacked readings at one station: their mean, not the first twelve rows", () => {
  const g = { x0: 0, yTop: 0, dx: 10, dy: 10, nx: 3, ny: 1 }, pts = [];
  for (const x of [0, 100, 200]) for (let d = 0; d < 20; d++) pts.push({ x, y: 0, z: -d * 10, value: d * 10 });
  for (const o of [pts, pts.slice().reverse(), shuffled(pts)]) for (const v of pointEvidence(g, o)) assert.ok(Math.abs(v - 95) < 1e-4, String(v));
});
