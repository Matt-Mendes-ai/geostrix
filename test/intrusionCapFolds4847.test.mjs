// TASKS.csv #4847 (follows #4834) — intrusion bodies with walls leaning in over wavy ground were not valid solids: on a 400 m square, 45° inward
// walls gave 191 crossing triangle pairs and a 60° sheet 73, all roof against wall. Ear clipping fanned long slivers along each straight run of
// the outline (47 m along it, 3 m in), and their flat faces sagged a metre below the ground at the outline, steeper than the wall under them.
// The cap is now a Delaunay mesh with interior points about a step apart (lib/capMesh.js), and #4834's check is the whole solid's
// (validateSolid) for walls that lean in. Made-up ground.
import test from "node:test";
import assert from "node:assert/strict";
import { intrusionBody } from "../src/lib/intrusionBody.js";
import { validateSolid } from "../src/lib/meshValidate.js";

const E0 = 500000, N0 = 6000000;
const sq = (s) => [[E0, N0], [E0 + s, N0], [E0 + s, N0 + s], [E0, N0 + s]];
const wavy = (x, y) => 500 + 40 * Math.sin(x / 90) * Math.cos(y / 70);

test("leaning walls over wavy ground build a valid solid", () => {
  for (const o of [{ wallDip: 45, flare: "in" }, { wallDip: 75, flare: "in" }, { sheet: { dip: 60, dipDir: 120 } }, { sheet: { dip: 30, dipDir: 300 } }, { wallDip: 60, flare: "out" }]) {
    const b = intrusionBody(sq(400), wavy, { depthM: 300, ...o });
    assert.equal(validateSolid(b.positions, b.indices).selfIntersectingPairs, 0, JSON.stringify(o));
  }
});

test("the cap has no slivers: its worst triangle is under 40 times longer than it is high (ear clipping made 257 to 577)", () => {
  const rings = { square: sq(400), L: [[E0, N0], [E0 + 600, N0], [E0 + 600, N0 + 200], [E0 + 200, N0 + 200], [E0 + 200, N0 + 600], [E0, N0 + 600]],
    blob: Array.from({ length: 40 }, (_, k) => { const a = (k / 40) * 2 * Math.PI, r = 300 + 60 * Math.sin(3 * a); return [E0 + r * Math.cos(a), N0 + r * Math.sin(a)]; }) };
  for (const [name, ring] of Object.entries(rings)) {
    const b = intrusionBody(ring, () => 500, { depthM: 100 });
    const X = b.positions, I = b.indices;
    let worst = 0;
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]];
      if (v.some((q) => X[3 * q + 2] !== 500)) continue; // the roof only
      const p = v.map((q) => [X[3 * q], X[3 * q + 1]]);
      const L2 = Math.max(...[0, 1, 2].map((i) => (p[i][0] - p[(i + 1) % 3][0]) ** 2 + (p[i][1] - p[(i + 1) % 3][1]) ** 2));
      const A = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
      worst = Math.max(worst, L2 / (2 * A)); // longest edge / its height
    }
    assert.ok(worst < 40, `${name}: ${worst.toFixed(1)}`);
    assert.equal(validateSolid(b.positions, b.indices).openEdges, 0, `${name}: closed`);
  }
});

test("2 km bodies: wavy ground under leaning walls is a valid solid, and the tilted square that could not be triangulated builds", () => {
  // before: 3,929 crossing pairs (75° inward walls over the wavy ground) and "This outline could not be triangulated" (60° widening walls on
  // the tilted ground: the subdivided base ring of ~5,000 points)
  const b = intrusionBody(sq(2000), wavy, { depthM: 300, wallDip: 75, flare: "in" });
  assert.equal(validateSolid(b.positions, b.indices).selfIntersectingPairs, 0);
  const t = intrusionBody(sq(2000), (x, y) => 500 + 0.3 * (x - E0) - 0.2 * (y - N0), { depthM: 300, wallDip: 60, flare: "out" });
  assert.equal(validateSolid(t.positions, t.indices).openEdges, 0);
});

test("walls that cross the top are refused with the whole solid's check", () => {
  const C = [E0 + 200, N0 + 200], pit = (x, y) => (Math.abs(x - C[0]) < 185 && Math.abs(y - C[1]) < 185 ? 50 : 500);
  assert.throws(() => intrusionBody(sq(400), pit, { depthM: 100, wallDip: 80, flare: "in" }), /Walls cross the top or each other/);
  assert.doesNotThrow(() => intrusionBody(sq(400), pit, { depthM: 100, wallDip: 90 })); // vertical walls cannot cross it
});
