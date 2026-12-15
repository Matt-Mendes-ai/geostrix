// TASKS.csv #5167-#5170 (GS-502 to GS-505), Codex audit 41 — the planner's repeated scans: pad grouping, the composite cursor, comparing drilled holes and
// applying many holes' results. Each against the straightforward version it replaced, and counted.
import test from "node:test";
import assert from "node:assert/strict";
import { padsFromCollars, centres, twinShare } from "../src/lib/drillPlanner/program.js";
import { applyHolePatches, compositesByHole } from "../src/lib/drillPlanner/plannedPatches.js";
import { normalStream } from "../src/lib/drillPlanner/gaussian.js";

// the original padsFromCollars, kept here as the reference
function padsReference(collars, padM = 10) {
  const pads = [];
  for (const c of collars || []) {
    const x = Number(c.x), y = Number(c.y), z = Number(c.z);
    if (![x, y, z].every(Number.isFinite)) continue;
    const p = pads.find((q) => Math.hypot(q.x - x, q.y - y) <= padM && Math.abs(q.z - z) <= padM);
    if (p) { p.holes.push(String(c.hole_id)); const n = p.holes.length; p.x += (x - p.x) / n; p.y += (y - p.y) / n; p.z += (z - p.z) / n; }
    else pads.push({ id: `pad:${pads.length + 1}`, x, y, z, holes: [String(c.hole_id)], isNew: false });
  }
  return pads;
}

test("#5167: pads from collars are the reference's, member for member and in order, on random, boundary and drifting cases", () => {
  const e = normalStream(3);
  const cases = [];
  // a cloud with many near neighbours, negative coordinates, collars exactly padM apart and across cell lines
  for (const spread of [8, 25, 120]) cases.push(Array.from({ length: 400 }, (_, i) => ({ hole_id: "H" + i, x: spread * e(), y: spread * e(), z: 100 + 0.4 * spread * e() })));
  cases.push([0, 10, 20, 30, 10.0000001, 9.9999999, -10, -20].map((x, i) => ({ hole_id: "B" + i, x, y: 0, z: 0 })));
  cases.push([0, 6, 12, 18, 24, 30, 36].map((x, i) => ({ hole_id: "D" + i, x, y: 0, z: 0 }))); // each joins and the centre drifts on
  cases.push([{ hole_id: "N", x: NaN, y: 0, z: 0 }, { hole_id: "M", x: 1, y: 2, z: "x" }, { hole_id: "O", x: 1, y: 2, z: 3 }]);
  cases.push([]);
  for (const collars of cases) for (const padM of [10, 3, 0.5, 40]) assert.deepEqual(padsFromCollars(collars, padM), padsReference(collars, padM));
  assert.deepEqual(padsFromCollars(null), []);
});

test("#5167: 1,000 collars 50 m apart are not 499,500 distance checks", () => {
  const collars = Array.from({ length: 1000 }, (_, i) => ({ hole_id: "H" + i, x: (i % 40) * 50, y: Math.floor(i / 40) * 50, z: 0 }));
  const real = Math.hypot; let calls = 0;
  Math.hypot = (...a) => { calls++; return real(...a); };
  let pads;
  try { pads = padsFromCollars(collars); } finally { Math.hypot = real; }
  assert.equal(pads.length, 1000);
  assert.ok(calls < 5000, `${calls} checks`);
});

// the original centres()
function centresReference(c, step) {
  const out = [], L = c.trace[c.trace.length - 1].md;
  for (let a = 0; a + step <= L + 1e-6; a += step) {
    const md = a + step / 2;
    if (c.inside && !c.inside.some(([lo, hi]) => md >= lo && md <= hi)) continue;
    let i = 0; while (i < c.trace.length - 2 && c.trace[i + 1].md < md) i++;
    const p = c.trace[i], q = c.trace[i + 1], t = q.md > p.md ? (md - p.md) / (q.md - p.md) : 0;
    out.push({ md, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
  }
  return out;
}
const trace = (mds) => mds.map((md, i) => ({ md, x: md * 0.6 + (i % 3), y: md * 0.3, z: 100 - md * 0.7 + (i % 2) }));

test("#5168: centres by a cursor are the search from the start's: sparse, dense, clipped and repeated depths", () => {
  const dense = Array.from({ length: 1001 }, (_, i) => i);
  const sparse = [0, 40, 100, 250];
  const repeated = [0, 10, 10, 10, 30, 30, 55, 80];
  const cases = [[dense, 1, null], [dense, 2.5, null], [sparse, 3, null], [sparse, 50, null], [repeated, 2, null], [dense, 1, [[100, 200], [600, 650.5]]], [sparse, 7, [[0, 20], [90, 260]]], [[0, 1], 0.4, null]];
  for (const [mds, step, inside] of cases) { const c = { trace: trace(mds), inside }; assert.deepEqual(centres(c, step), centresReference(c, step)); }
});

test("#5168: a one-metre trace of 1,000 segments reads depths about linearly, not 505,500 times", () => {
  let reads = 0;
  const tr = Array.from({ length: 1001 }, (_, i) => ({ get md() { reads++; return i; }, x: i, y: 0, z: 0 }));
  const c = { trace: tr, inside: null };
  const out = centres(c, 1);
  assert.equal(out.length, 1000);
  assert.ok(reads < 10000, `${reads} depth reads`);
  const near = { nearest: () => null };
  assert.equal(twinShare({ trace: trace(Array.from({ length: 200 }, (_, i) => i)), inside: null }, 1, near, 5), 0);
});

test("#5169: composites grouped once by the hole id as text, in order, with missing and mixed ids", () => {
  const pts = [{ hole_id: 7, from: 0, to: 1, value: 1 }, { hole_id: "7", from: 1, to: 2, value: 2 }, { hole_id: "A", from: 0, to: 1, value: 3 }, { from: 0, to: 1, value: 4 }, { hole_id: 7, from: 2, to: 3, value: 5 }];
  const by = compositesByHole(pts);
  assert.deepEqual(by.get("7").map((c) => c.value), [1, 2, 5], "7 and \"7\" are one hole, in order");
  assert.deepEqual(by.get("A"), [{ from: 0, to: 1, value: 3 }]);
  assert.deepEqual(by.get("undefined").map((c) => c.value), [4], "the same as the filter by String() it replaced");
  assert.equal(by.get("B"), undefined);
  const reference = (id) => pts.filter((p) => String(p.hole_id) === String(id)).map((p) => ({ from: p.from, to: p.to, value: p.value }));
  for (const id of [7, "7", "A", "B", undefined]) assert.deepEqual(by.get(String(id)) || [], reference(id));
  assert.equal(compositesByHole(null).size, 0);
  let reads = 0;
  const many = Array.from({ length: 1000 }, (_, i) => ({ get hole_id() { reads++; return "H" + Math.floor(i / 10); }, from: 0, to: 1, value: i }));
  const g = compositesByHole(many);
  for (let h = 0; h < 200; h++) g.get("H" + (h % 100));
  assert.equal(reads, 1000, "each point's id read once, however many holes are compared");
});

test("#5170: patches for 1,000 holes are one traversal; unrelated fields, other holes and unknown ids are untouched; two patches for a hole merge in order", () => {
  let reads = 0;
  const list = Array.from({ length: 1000 }, (_, i) => ({ get id() { reads++; return "h" + i; }, name: "N" + i, notes: "keep", prediction: null }));
  const patches = list.map((h, i) => [h.id, { prediction: { gt: i } }]).filter((_, i) => i % 2 === 0); // 500 holes
  patches.push(["missing", { prediction: 1 }], ["h0", { notes: "second" }]);
  reads = 0;
  const out = applyHolePatches(list, patches);
  assert.ok(reads <= 1500, `${reads} reads: one pass (1,000) and the 500 copies, not 500 passes`);
  assert.equal(out.length, 1000);
  assert.equal(out[0].prediction.gt, 0); assert.equal(out[0].notes, "second"); assert.equal(out[0].name, "N0");
  assert.equal(out[1], list[1], "an untouched hole is the same object");
  assert.equal(out[2].prediction.gt, 2); assert.equal(out[2].notes, "keep");
  assert.equal(applyHolePatches(list, []), list); assert.equal(applyHolePatches(list, [["nope", {}]]), list, "no match, the same list");
  assert.equal(applyHolePatches(list, null), list);
});

test("#5170: the panel applies its results in one update, through updatePlannedHoles, and the store adds it", async () => {
  const { readFileSync } = await import("node:fs");
  const panel = readFileSync(new URL("../src/components/ProbableGradePanel.jsx", import.meta.url), "utf8");
  const store = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(panel, /\bupdatePlannedHole\(h\.id/);
  assert.equal((panel.match(/updatePlannedHoles\(patches\)/g) || []).length, 2, "the forecasts and the comparison");
  assert.match(store, /updatePlannedHoles = useCallback\(\(patches\) => setPlannedHoles\(\(p\) => applyHolePatches\(p, patches\)\), \[\]\)/);
  assert.match(store, /plannedHoles, addPlannedHole, updatePlannedHole, updatePlannedHoles, removePlannedHole,/);
  assert.match(panel, /compositesByHole\(prep\.points\)/);
  assert.doesNotMatch(panel, /prep\.points\.filter/);
});
