// TASKS.csv #6133 (Codex, spatial review of 0.2.49) — holes that count as too few filled every sample place and the block was left blank, with another hole inside the search. The search
// goes on to the nearest hole that meets the minimum; a block that had an estimate keeps it. Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateBlockModel, estimateDenseGrid, makeSupportClassifier, crossValidate, siteCounter } from "../src/lib/estimation.js";

const hole = (id, x, value, extra = {}) => [-5, -3, -1, 1, 3, 5].map((z) => ({ x, y: 0, z, value, hole_id: id, length: 2, ...extra }));
const A = hole("A", 10, 1), B = hole("B", 11, 2), C = hole("C", 50, 3), FAR = hole("C", 150, 3);
const box = { bounds: { xmin: -1, xmax: 1, ymin: -1, ymax: 1, zmin: -1, zmax: 1 }, cellSize: { dx: 2, dy: 2, dz: 2 } }, base = { ...box, method: "idw2", searchRadius: 100, minSamples: 3, maxSamples: 12, minHoles: 2 };
const at0 = (pts, o = {}) => estimateBlockModel(pts, { ...base, ...o }).cells[0] ?? null;
// the samples it should be made from: all 6 of A, 5 of B, the nearest of C (IDW2, equal lengths)
const by = (list) => { let w = 0, s = 0; for (const p of list) { const f = 1 / (p.x ** 2 + p.z ** 2); w += f; s += f * p.value; } return s / w; };

test("two holes of one pad fill the places: the block takes the next hole's nearest sample, in any order of the holes", () => {
  const want = by([...A, ...B.filter((p) => p.z !== 5), C.find((p) => p.z === -1)]);
  for (const pts of [[...A, ...B, ...C], [...C, ...B, ...A], [...B, ...C, ...A].reverse()]) {
    const c = at0(pts); assert.ok(c, "an estimate"); assert.ok(Math.abs(c.value - want) < 1e-9, `${c.value} vs ${want}`); assert.equal(c.nHoles, 3);
  }
});

test("only the pad's two holes, or the third beyond the search: still blank", () => {
  assert.equal(at0([...A, ...B]), null);
  assert.equal(at0([...A, ...B, ...FAR]), null);
  assert.ok(at0([...A, ...B, ...FAR], { searchRadius: 160 }));
});

test("no pad: 16 places at 4 a hole are 4 holes; with 5 asked for and 5 in reach the block is estimated", () => {
  const ring = Array.from({ length: 5 }, (_, h) => { const a = (h * 2 * Math.PI) / 5, r = 30 + 8 * h; return [-5, -3, -1, 1, 3, 5].map((z) => ({ x: r * Math.cos(a), y: r * Math.sin(a), z, value: h + 1, hole_id: `H${h}`, length: 2 })); }).flat();
  const c = at0(ring, { maxSamples: 16, minHoles: 5 }); assert.equal(c?.nHoles, 5); assert.equal(c.nSamples, 16);
  assert.equal(at0(ring, { maxSamples: 16, minHoles: 6 }), null);
});

test("the domain rule holds: a third hole of another domain does not count", () => {
  const d = (list, domain) => list.map((p) => ({ ...p, domain })), o = { restrictToDomain: true };
  assert.equal(at0([...d(A, "ore"), ...d(B, "ore"), ...d(C, "waste")], o), null);
  assert.ok(at0([...d(A, "ore"), ...d(B, "ore"), ...d(C, "ore")], o));
});

test("a block by a shared collar is not passed by the same pad's fan far below it (#4231)", () => {
  const fan = (id, az) => Array.from({ length: 60 }, (_, i) => { const md = 1 + 2 * i, r = md * 0.5; return { x: r * Math.cos(az), y: r * Math.sin(az), z: -md * 0.866, value: 1, hole_id: id, length: 2 }; });
  const pts = [...fan("P1", 0), ...fan("P2", 2.1), ...fan("P3", 4.2)];
  assert.equal(siteCounter(pts, 2)(new Set(["P1", "P2"]), []), 2); // no samples given: nothing lies together
  assert.equal(at0(pts, { searchRadius: 200, maxSamples: 8 }), null);
});

test("the 5 % rule is as it was: blank by it, blank still", () => {
  assert.equal(at0([...A, ...B, ...C], { materialHoles: true }), null);
});

test("one rule for the block, its support class, a grade shell's node and the hole-out check", () => {
  const pts = [...A, ...B, ...C], v = at0(pts, { support: true });
  assert.notEqual(v.support, "unsupported");
  assert.notEqual(makeSupportClassifier(pts, { ...base, bracketTol: 1 })(0, 0, 0).cls, "unsupported");
  assert.equal(estimateDenseGrid(pts, base).values[0], v.value);
  const T = [{ x: 0, y: 0, z: 0, value: 9, hole_id: "T", length: 2 }], r = crossValidate([...pts, ...T], base), k = r.holeIds.indexOf("T");
  assert.ok(k >= 0, "T is scored"); assert.ok(Math.abs(r.estimate[k] - v.value) < 1e-9);
});

test("the walk goes past where it had settled: a third hole many rings out, among thousands of near samples", () => {
  const near = ["A", "B"].flatMap((id, h) => Array.from({ length: 1500 }, (_, i) => ({ x: 10 + h, y: 0, z: -750 + i, value: 1 + h, hole_id: id, length: 1 })));
  assert.equal(at0(near, { searchRadius: 400 }), null);
  const c = at0([...near, ...hole("C", 380, 3), ...hole("D", 390, 4)], { searchRadius: 400 }); assert.ok(c); assert.equal(c.nHoles, 3); assert.equal(c.nSamples, 12);
  assert.ok(at0([...near, ...hole("C", 380, 3)], { searchRadius: null }), "no limit on the search");
});
