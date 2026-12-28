// TASKS.csv #5985 — which intercepts of one vein code are which flat sheet (lib/veinSheets.js), on made-up veins: 25 vertical holes on 50 m unless said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { veinSheets, rockBetween, holesTwice } from "../src/lib/veinSheets.js";
import { attitudeOf, foldTest, normalOf, planeFrame } from "../src/lib/sheetedPlanes.js";
import { buildVeinModel } from "../src/lib/vein.js";

// cuts(a, b, k): [[offset across the vein, true thickness], …] of hole k at (a, b); the vein dips `dip` to 090
function drill(cuts, { dip = 0, n = 5, step = 50 } = {}) {
  const { n: N, u: U, v: V } = planeFrame(normalOf(dip, 90)), out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = i * step, b = j * step, at = (w) => ({ x: U[0] * a + V[0] * b, y: U[1] * a + V[1] * b, z: U[2] * a + V[2] * b + w / N[2] });
    for (const [w, t] of cuts(a, b, i * n + j).slice().sort((p, q) => q[0] - p[0])) { const hw = at(w + t / 2), fw = at(w - t / 2); out.push({ holeId: `H${i}_${j}`, from: 1000 - hw.z, to: 1000 - fw.z, hw, fw }); }
  }
  return out;
}
// as the run does it: the plane fitted through every intercept, the fold test, then the sheets
function sheets(list) {
  const m = buildVeinModel(list, {}), normal = normalOf(m.plane.dip, m.plane.dipDir), mid = (p) => ({ x: (p.hw.x + p.fw.x) / 2, y: (p.hw.y + p.fw.y) / 2, z: (p.hw.z + p.fw.z) / 2 });
  if (foldTest(list.map(mid), normal).folded) return { folded: true, n: 1, twice: holesTwice(list, normal).length };
  const r = veinSheets(list, { normal, thick: m.thickness.trueMean, refit: true });
  return { ...r, n: r.sheets.length, twice: r.sheets.reduce((s, q) => s + q.twice.length, 0), dip: attitudeOf(r.normal).dip, who: r.sheets.map((s) => s.ids.map((i) => `${list[i].holeId}@${list[i].from.toFixed(2)}`).sort()) };
}
const two = (apart, t = 10) => () => [[-apart / 2, t], [apart / 2, t]];

test("two parallel sheets are two from a gap of half their thickness on, flat or dipping, on their own dip, in any order of the rows", () => {
  for (const dip of [0, 60]) for (const [apart, n] of [[12, 1], [14, 1], [15, 2], [20, 2], [39, 2], [41, 2], [60, 2]]) {
    const list = drill(two(apart), { dip }), r = sheets(list), what = `${apart} m apart, dip ${dip}`; assert.equal(r.n, n, what); assert.equal(r.twice, n === 1 ? 25 : 0, what);
    if (n === 2) { assert.deepEqual(r.sheets.map((s) => s.ids.length), [25, 25]); assert.ok(Math.abs(r.dip - dip) < 0.01, `${what}: ${r.dip}`); assert.ok(r.sheets.every((s) => s.rms < 0.01)); }
    for (const other of [[...list].reverse(), [...list].sort((a, b) => Math.sin(a.from * 97 + a.hw.x) - Math.sin(b.from * 97 + b.hw.x))]) assert.deepEqual(sheets(other).who, r.who, what);
  }
});

test("most of the holes: 13 of 25 cutting both is two sheets, 12 of 25 is one; two holes are not enough", () => {
  const some = (k0) => sheets(drill((a, b, k) => ((k * 7) % 25 < k0 ? [[-10, 10], [10, 10]] : [[10, 10]])));
  assert.deepEqual([some(13).n, some(12).n, some(12).twice], [2, 1, 12]);
  const pair = drill(two(20)).filter((p) => ["H0_0", "H4_1"].includes(p.holeId)); assert.equal(veinSheets(pair, { normal: [0, 0, 1], thick: 10 }).sheets.length, 1);
});

test("three sheets, and four, each its own; thin veins well inside the old 15 m; two that roll together", () => {
  assert.equal(sheets(drill(() => [[-15, 5], [0, 5], [15, 5]])).n, 3); assert.equal(sheets(drill(() => [[-12, 2], [-4, 2], [4, 2], [12, 2]], { dip: 45 })).n, 4);
  assert.equal(sheets(drill(two(6, 1), { dip: 30 })).n, 2);
  assert.equal(sheets(drill((a, b) => { const r = 5 * Math.sin(a / 40) * Math.cos(b / 55); return [[r - 4, 2], [r + 4, 2]]; })).n, 2);
});

test("one vein stays one: flat, folded, pinched, with a waste band, a sample break, a tight fold or a split whose two sides meet inside the drilling", () => {
  const n = (f, o) => sheets(drill(f, o)), meet = (wide, joined) => (a) => { const s = wide(a); return s < 6 ? [[0, joined]] : [[-s / 2, 5], [s / 2, 5]]; };
  assert.equal(n(() => [[0, 5]], { dip: 40 }).n, 1); assert.equal(n((a) => [[60 * ((a - 100) / 100) ** 2, 5]]).folded, true); assert.equal(n((a) => [[0, Math.max(0.1, Math.abs(a - 100) / 10)]]).n, 1);
  assert.equal(n(() => [[-3, 4], [3, 4]]).n, 2, "2 m of rock, half the 4 m"); assert.equal(n(() => [[-2.75, 4.5], [2.75, 4.5]]).n, 1); assert.deepEqual([n(() => [[-0.4, 0.5], [0.4, 0.5]]).n, n(() => [[-0.4, 0.5], [0.4, 0.5]]).twice], [1, 0]);
  for (const f of [meet((a) => 60 * (1 - a / 200), 10), meet((a) => 40 * (a / 200), 6)]) { const r = n(f, { n: 7, step: 33.3 }); assert.equal(r.n, 1); assert.ok(r.twice > 20, String(r.twice)); }
  assert.equal(n((a) => { const s = 30 - (14 * a) / 200; return [[-s / 2, 5], [s / 2, 5]]; }).n, 2, "two that only come nearer");
});

test("scattered veinlets, two a hole, are not made into sheets", () => {
  let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, r = sheets(drill(() => [[40 * rnd() - 20, 1], [40 * rnd() - 20, 1]]));
  assert.equal(r.n, 1); assert.ok(r.twice > 10);
});

test("rock between: what the lithology log says; 'not logged', a hole not logged there and the vein's own rows are not rock; without a lithology log the vein log is read", () => {
  const row = (hole_id, from, to, value) => ({ hole_id, from, to, value }), litho = [row("A", 0, 100, "AND"), row("B", 0, 10, "AND"), row("B", 10, 20, "Not logged"), row("C", 0, 10, "AND"), row("D", 10, 14, "AND"), row("D", 14, 20, "nl")];
  const rows = [row("E", 12, 19, "QV"), row("F", 10, 20, "unknown")], ask = (listed) => rockBetween({ litho, rows, ofVein: (r) => r.value === "QV", listed });
  assert.deepEqual("ABCDEFG".split("").map((h) => ask(true)(h, 10, 20)), [true, false, false, false, false, false, true]); assert.equal(ask(false)("G", 10, 20), false);
});

test("1,600 holes that all cut both take well under a few seconds (the nearest holes are found once, not for every level tried: that took over a minute)", () => {
  const list = drill((a, b) => { const r = Math.sin(a / 90) + Math.cos(b / 70); return [[r - 10, 2], [r + 10, 2]]; }, { n: 40 }), t0 = performance.now();
  assert.equal(veinSheets(list, { normal: [0, 0, 1], thick: 2, refit: true }).sheets.length, 2); assert.ok(performance.now() - t0 < 15000, `${performance.now() - t0} ms`);
});
