// TASKS.csv #6123 (Codex, v0.2.49: solids, finding 1) — a solid with a cavity whose inner faces point the wrong way: Solid tools added the cavity to the volume, where the viewer takes it away.
import test from "node:test";
import assert from "node:assert/strict";
import { solidBoolean, clipSolidBySurface } from "../src/lib/solidBoolean.js";
import { orientShells } from "../src/lib/shellWinding.js";
import { trimByDistance } from "../src/lib/trimByDistance.js";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { validateSolid } from "../src/lib/meshValidate.js";

const box = (x0, y0, z0, x1, y1, z1, inward = false) => {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return { positions: Float64Array.from(v.flat()), indices: Uint32Array.from(f.flatMap((t) => (inward ? [t[0], t[2], t[1]] : t))) };
};
const join = (...ms) => { const p = [], i = []; for (const m of ms) { const n = p.length / 3; p.push(...m.positions); i.push(...Array.from(m.indices, (k) => k + n)); } return { positions: Float64Array.from(p), indices: Uint32Array.from(i) }; };
const plane = (z) => ({ positions: Float64Array.from([-100, -100, z, 100, -100, z, 100, 100, z, -100, 100, z]), indices: Uint32Array.from([0, 1, 2, 0, 2, 3]) });
const viewer = (m) => computeMeshVolume({ attributes: { position: { count: m.positions.length / 3, getX: (i) => m.positions[3 * i], getY: (i) => m.positions[3 * i + 1], getZ: (i) => m.positions[3 * i + 2] } }, index: { count: m.indices.length, getX: (i) => m.indices[i] } }).volumeM3;
// tol: the second solid is moved about a millimetre before the cut (solidBoolean.js), so a cut face of 100 m2 is off by up to 0.1 m3
const right = (r, want, tol, name) => {
  assert.ok(r.ok && !r.empty && r.closed, name);
  assert.ok(Math.abs(r.volumeM3 - want) <= tol, `${name}: ${r.volumeM3} m3, by hand ${want}`);
  assert.ok(Math.abs(viewer(r) - r.volumeM3) < 1e-6, `${name}: the viewer measures ${viewer(r)}`);
  assert.equal(validateSolid(r.positions, r.indices).windingConflicts, 0, name);
};

for (const outer of [false, true]) for (const inner of [false, true]) test(`#6123 a 10 m cube with a 5 m cavity (outer faces ${outer ? "in" : "out"}, inner ${inner ? "in" : "out"})`, () => {
  const n = join(box(0, 0, 0, 10, 10, 10, outer), box(2, 2, 2, 7, 7, 7, inner)); // 1,000 - 125 = 875 m3
  right(solidBoolean(n, box(-1, -1, -1, 11, 11, 11), "intersection"), 875, 0.01, "inside a 12 m cube");
  right(solidBoolean(n, box(-1, -1, -1, 5, 11, 11), "intersection"), 500 - 3 * 25, 0.2, "the half below x = 5");
  right(solidBoolean(box(-1, -1, -1, 11, 11, 11), n, "difference"), 1728 - 875, 0.01, "taken from the 12 m cube");
  right(solidBoolean(n, box(8, 8, 8, 12, 12, 12), "union"), 875 + 64 - 8, 0.2, "joined to a corner cube");
  right(clipSolidBySurface(n, plane(5), { keep: "negative" }), 500 - 3 * 25, 0.2, "clipped at z = 5");
});

test("#6123 an island in the cavity is rock again", () => {
  const n = join(box(0, 0, 0, 10, 10, 10), box(2, 2, 2, 8, 8, 8), box(4, 4, 4, 6, 6, 6)); // 1,000 - 216 + 8
  right(solidBoolean(n, box(-1, -1, -1, 11, 11, 11), "intersection"), 792, 0.01, "whole");
  right(solidBoolean(n, box(-1, -1, -1, 5, 11, 11), "intersection"), 396, 0.2, "half");
});

test("#6123 two bodies apart, one of them inside out", () => {
  const n = join(box(0, 0, 0, 10, 10, 10), box(20, 0, 0, 25, 5, 5, true));
  right(solidBoolean(n, box(-1, -1, -1, 30, 11, 11), "intersection"), 1125, 0.01, "both");
  right(solidBoolean(n, box(22, -1, -1, 30, 11, 11), "difference"), 1000 + 50, 0.2, "the second one cut");
});

test("#6123 a solid listed twice is not a cavity in itself", () => {
  const n = join(box(0, 0, 0, 10, 10, 10), box(0, 0, 0, 10, 10, 10)), i = Array.from(n.indices);
  assert.deepEqual(Array.from(orientShells(n).indices), i);
});

test("#6123 the solids given are left as they were", () => {
  const n = join(box(0, 0, 0, 10, 10, 10), box(2, 2, 2, 7, 7, 7)), i = Array.from(n.indices);
  solidBoolean(n, box(-1, -1, -1, 5, 11, 11), "intersection");
  assert.deepEqual(Array.from(n.indices), i);
});

test("#6123 a trim that reaches nothing leaves the solid alone, and one that cuts takes the cavity away", () => {
  const n = join(box(0, 0, 0, 10, 10, 10), box(2, 2, 2, 7, 7, 7)), line = [[[-50, 5], [60, 5]]];
  assert.equal(trimByDistance(n, line, 30).unchanged, true);
  const half = trimByDistance(n, [[[-50, -5], [60, -5]]], 10); // kept: y from 0 to 5
  right(half, 500 - 3 * 25, 5, "within 10 m of a line at y = -5"); // the outline of the distance is traced on a grid of d / 8
});
