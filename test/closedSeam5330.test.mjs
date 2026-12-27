// TASKS.csv #5330 — a solid made by Clip or Combine is a closed mesh whose volume is the tool's volume (it counted as open, so it had no
// volume or tonnage anywhere but the tool's own Result step). Synthetic boxes at UTM-sized coordinates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clipSolidBySurface, solidBoolean } from "../src/lib/solidBoolean.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";

const O = [512000, 6123000, -300];
function box(x, y, z, dx, dy, dz) {
  const p = [];
  for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.push(O[0] + x + i * dx, O[1] + y + j * dy, O[2] + z + k * dz);
  const q = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return { positions: Float64Array.from(p), indices: Uint32Array.from(q.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])) };
}
const volume = (r) => computeMeshVolume({
  attributes: { position: { count: r.positions.length / 3, getX: (k) => r.positions[3 * k], getY: (k) => r.positions[3 * k + 1], getZ: (k) => r.positions[3 * k + 2] } },
  index: { count: r.indices.length, getX: (k) => r.indices[k] },
});
// closed, one volume on the card and in the Result step, and that volume the exact one (the second mesh is nudged 1 mm, so to 0.03 %)
function sealed(r, exact, bodies = 1) {
  assert.equal(r.ok, true);
  assert.equal(r.closed, true, `${r.boundaryEdges} open edges`);
  assert.equal(r.boundaryEdges, 0);
  assert.equal(r.components, bodies);
  const v = volume(r);
  assert.equal(v.watertight, true);
  assert.ok(Math.abs(v.volumeM3 - r.volumeM3) <= r.volumeM3 * 1e-9, `${v.volumeM3} in the list, ${r.volumeM3} in the tool`);
  assert.ok(Math.abs(r.volumeM3 - exact) <= exact * 3e-4, `${r.volumeM3} m3, exact ${exact}`);
}

const A = box(0, 0, 0, 100, 80, 60), B = box(33.3, 21.7, 17.1, 100, 80, 60), shared = 66.7 * 58.3 * 42.9, one = 480000;
test("Combine: intersection, union and difference of two boxes are closed", () => {
  sealed(solidBoolean(A, B, "intersection"), shared);
  sealed(solidBoolean(A, B, "union"), 2 * one - shared);
  sealed(solidBoolean(A, B, "difference"), one - shared);
});

test("Combine: a bar through the middle of a face, whose corners fall inside one triangle", () => {
  const bar = box(40, 30, 40, 7, 5, 60);
  sealed(solidBoolean(A, bar, "intersection"), 7 * 5 * 20);
  sealed(solidBoolean(A, bar, "union"), one + 7 * 5 * 40);
  sealed(solidBoolean(A, bar, "difference"), one - 7 * 5 * 20);
});

// z = z0 + 0.1 (x - 50), a grid wider than the box
function plane(z0, n = 20) {
  const p = [], t = [], step = 200 / n;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(O[0] - 50 + i * step, O[1] - 60 + j * step, O[2] + z0 + 0.1 * (-100 + i * step));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; t.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
  return { positions: Float64Array.from(p), indices: Uint32Array.from(t) };
}
test("Clip: both sides of a box cut by a surface are closed", () => {
  for (const z of [30, 45, 55]) {
    sealed(clipSolidBySurface(A, plane(z), { keep: "positive" }), 8000 * (60 - z));
    sealed(clipSolidBySurface(A, plane(z), { keep: "negative" }), 8000 * z);
  }
});

test("a box wound inside out combines the same", () => {
  const inward = { positions: A.positions, indices: Uint32Array.from(A.indices, (_, k) => A.indices[k - (k % 3) + [0, 2, 1][k % 3]]) };
  sealed(solidBoolean(inward, B, "difference"), one - shared);
});

test("boxes on round numbers, sharing faces and levels, leave slivers a millimetre wide: still closed, and nothing where they only touch (#5889)", () => {
  for (const [p, q] of [[[30, 20, 10, 50, 40, 10], [30, 30, 0, 50, 20, 10]], [[50, 20, 30, 20, 10, 40], [50, 0, 0, 40, 30, 30]], [[0, 0, 10, 40, 40, 50], [0, 20, 10, 50, 10, 50]], [[10, 30, 40, 50, 50, 50], [20, 30, 50, 40, 40, 20]]]) {
    const a = box(...p), b = box(...q), vol = (s) => s[3] * s[4] * s[5];
    const common = [0, 1, 2].reduce((t, k) => t * Math.max(0, Math.min(p[k] + p[k + 3], q[k] + q[k + 3]) - Math.max(p[k], q[k])), 1);
    for (const [op, exact] of [["intersection", common], ["union", vol(p) + vol(q) - common], ["difference", vol(p) - common]]) {
      const r = solidBoolean(a, b, op);
      if (exact === 0) { assert.equal(r.empty, true, `${op} of ${p} and ${q}: ${r.volumeM3} m3 of nothing`); continue; }
      assert.equal(r.closed, true, `${op} of ${p} and ${q}: ${r.boundaryEdges} open edges`);
      assert.ok(Math.abs(volume(r).volumeM3 - exact) <= 2 + exact * 2e-4, /* boxes that only touch overlap by the 1 mm nudge: about 1 m3 */ `${op} of ${p} and ${q}: ${volume(r).volumeM3}, exact ${exact}`);
    }
  }
});

test("a surface that stops inside the solid still answers, as open", () => {
  const stub = { positions: Float64Array.from([-10, -10, 30, 50, -10, 30, 50, 90, 30, -10, 90, 30].map((v, k) => v + O[k % 3])), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) };
  const r = clipSolidBySurface(A, stub, { keep: "positive" });
  assert.equal(r.ok, true);
  if (!r.empty) assert.equal(r.closed, false);
});
