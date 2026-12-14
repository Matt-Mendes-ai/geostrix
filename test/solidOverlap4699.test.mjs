// TASKS.csv #4699 — validateSolid passed overlapping bodies whose faces meet only in a shared plane or along an edge (the crossing test skips
// coplanar faces and hits on a triangle's border), and passed an empty mesh and a flat two-sided sheet as valid solids. Legal cases stay
// valid: separate bodies, bodies touching face to face, a cavity inside a body, and the #1693 float-noise case. Synthetic geometry only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSolid, isValidSolid } from "../src/lib/meshValidate.js";
import { solidProblems } from "../src/lib/solidCheckNote.js";
import { box, join, flipped } from "./helpers/meshBoxes.mjs";

const tet = (d = [0, 0, 0]) => ({ positions: Float64Array.from([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].flatMap((p) => p.map((x, k) => x + d[k]))), indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) });
const check = (m) => validateSolid(m.positions, m.indices);

test("a tetrahedron and a copy shifted along one axis overlap: not a valid solid (the faces meet only in shared planes)", () => {
  assert.ok(isValidSolid(check(tet())), "one tetrahedron is valid");
  const v = check(join(tet(), tet([0.2, 0, 0])));
  assert.ok(v.selfIntersectingPairs > 0, JSON.stringify(v));
  assert.equal(isValidSolid(v), false);
  assert.ok(isValidSolid(check(join(tet(), tet([2, 0, 0])))), "a copy apart is valid");
  assert.equal(isValidSolid(check(join(tet(), tet([0.2, 0.1, 0.1])))), false, "the oblique copy, as before");
});

test("grid-aligned boxes overlapping along shared planes and through each other's diagonals are caught", () => {
  for (const [lo, hi] of [[[0.5, 0, 0], [1.5, 1, 1]], [[0.5, 0.5, 0], [1.5, 1.5, 1]], [[0.5, 0.5, -0.5], [1.5, 1.5, 0.5]]]) {
    const v = check(join(box("a", [0, 0, 0], [1, 1, 1]), box("b", lo, hi)));
    assert.equal(isValidSolid(v), false, `${lo} - ${hi}: ${JSON.stringify(v)}`);
  }
});

test("legal: two boxes face to face, a box beside another touching at an edge, a cavity inside a box, nested islands", () => {
  assert.ok(isValidSolid(check(join(box("a", [0, 0, 0], [1, 1, 1]), box("b", [1, 0, 0], [2, 1, 1])))), "face to face");
  assert.ok(isValidSolid(check(join(box("a", [0, 0, 0], [1, 1, 1]), box("b", [1, 0.25, 0.25], [2, 0.75, 0.75])))), "a smaller face on a face");
  assert.ok(isValidSolid(check(join(box("a", [0, 0, 0], [1, 1, 1]), box("b", [1, 1, 0], [2, 2, 1])))), "along an edge");
  const outer = box("o", [0, 0, 0], [4, 4, 4]), cavity = flipped(box("c", [1, 1, 1], [3, 3, 3])), island = box("i", [1.5, 1.5, 1.5], [2.5, 2.5, 2.5]);
  assert.ok(isValidSolid(check(join(outer, cavity))), "a cavity");
  assert.ok(isValidSolid(check(join(outer, cavity, island))), "an island in the cavity");
});

test("far from the origin the same answers hold (no noise read as an overlap)", () => {
  const at = [500000.13, 6100000.37, 350.57], o = (x) => x.map((c, k) => c + at[k]);
  assert.ok(isValidSolid(check(join(box("a", o([0, 0, 0]), o([10, 10, 10])), box("b", o([10, 0, 0]), o([20, 10, 10]))))), "face to face");
  assert.equal(isValidSolid(check(join(box("a", o([0, 0, 0]), o([10, 10, 10])), box("b", o([5, 0, 0]), o([15, 10, 10]))))), false, "overlapping");
});

test("an empty mesh and a flat two-sided sheet are not solids, and the check says why", () => {
  const empty = check({ positions: new Float64Array(0), indices: new Uint32Array(0) });
  assert.equal(isValidSolid(empty), false);
  const sheet = { positions: Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: Uint32Array.from([0, 1, 2, 0, 2, 1]) };
  const v = check(sheet);
  assert.equal(v.openEdges, 0);
  assert.equal(isValidSolid(v), false);
  assert.ok(v.flatParts > 0);
  assert.ok(solidProblems(v).some((p) => /no volume/.test(p)), solidProblems(v).join("; "));
  // a box with a flat sheet folded inside it: still not valid
  assert.equal(isValidSolid(check(join(box("a", [0, 0, 0], [3, 3, 3]), { positions: Float64Array.from([1, 1, 1, 2, 1, 1, 1, 2, 1]), indices: Uint32Array.from([0, 1, 2, 0, 2, 1]) }))), false);
});
