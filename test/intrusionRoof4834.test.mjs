// TASKS.csv #4834 (Codex audit 22, GS-192) — an intrusion body's base was set from the ground on its OUTLINE only: a 400 m square with a 500 m
// rim and a 50 m depression inside kept its base at 400 m (depth 100) while 183 roof vertices sat below it, and the roof was reported as
// 500-500 m. The whole roof is sampled first, the base is `depthM` below its lowest point (the outcrop's), the reported extremes are the
// built roof's, and a body whose roof still dips under its walls (a narrowing or sheet body over a valley) is refused. Made-up ground.
import test from "node:test";
import assert from "node:assert/strict";
import { intrusionBody } from "../src/lib/intrusionBody.js";
import { validateSolid } from "../src/lib/meshValidate.js";

const E0 = 500000, N0 = 6000000, C = [E0 + 200, N0 + 200];
const square = [[E0, N0], [E0 + 400, N0], [E0 + 400, N0 + 400], [E0, N0 + 400], [E0, N0]];
const roofOf = (b) => { const z = []; const top = b.positions.length / 3; for (let i = 0; i < top; i++) if (b.positions[i * 3 + 2] !== b.baseZ) z.push(b.positions[i * 3 + 2]); return z; };
const valley = (x, y) => (Math.abs(x - C[0]) < 90 && Math.abs(y - C[1]) < 90 ? 50 : 500);
const peak = (x, y) => 500 + Math.max(0, 300 - Math.hypot(x - C[0], y - C[1]));
const flat = () => 500;

test("the audit's case: a depression inside the rim puts the base below it, and the roof is reported as built", () => {
  const b = intrusionBody(square, valley, { depthM: 100, wallDip: 90 });
  assert.equal(b.baseZ, -50, "100 m below the lowest roof point");
  const roof = roofOf(b);
  assert.equal(roof.filter((z) => z <= b.baseZ).length, 0, "no roof vertex at or below the base");
  assert.deepEqual(b.topZ, [Math.min(...roof), Math.max(...roof)]);
  assert.deepEqual(b.topZ, [50, 500]);
  assert.equal(validateSolid(b.positions, b.indices).selfIntersectingPairs, 0);
});

test("a peak and flat ground: base below the lowest ground, extremes from the roof, a valid solid", () => {
  for (const [name, g] of [["peak", peak], ["flat", flat]]) {
    const b = intrusionBody(square, g, { depthM: 100, wallDip: 90 });
    const roof = roofOf(b);
    assert.equal(b.baseZ, Math.min(...roof) - 100, name);
    assert.deepEqual(b.topZ, [Math.min(...roof), Math.max(...roof)], name);
    assert.equal(validateSolid(b.positions, b.indices).selfIntersectingPairs, 0, name);
  }
  assert.ok(intrusionBody(square, peak, { depthM: 100 }).topZ[1] > 750, "the peak inside is reported");
  assert.deepEqual(intrusionBody(square, flat, { depthM: 100 }).topZ, [500, 500]);
});

test("outward walls over the valley stay a valid solid; a narrowing body whose walls cut the valley is refused", () => {
  const out = intrusionBody(square, valley, { depthM: 100, wallDip: 60, flare: "out" });
  assert.equal(validateSolid(out.positions, out.indices).selfIntersectingPairs, 0);
  const deep = (x, y) => (Math.abs(x - C[0]) < 185 && Math.abs(y - C[1]) < 185 ? 50 : 500); // a pit reaching nearly to the rim
  assert.throws(() => intrusionBody(square, deep, { depthM: 100, wallDip: 80, flare: "in" }), /ground inside this outline/);
  assert.throws(() => intrusionBody(square, deep, { depthM: 100, sheet: { dip: 45, dipDir: 90 } }), /ground inside this outline/);
});
