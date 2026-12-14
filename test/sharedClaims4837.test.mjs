// TASKS.csv #4837 (Codex audit 22, GS-195) — the input check took a later surface's points that sat on an earlier one's, even when the earlier
// one was then left out with under two points: A (x 0 and 0.1, one point after its own duplicates) claimed B's x 0, B fell to one point too,
// and the run kept no surface; listed the other way round, B was kept. A surface that is left out claims nothing, and its claims are looked at
// again until none changes; among the surfaces kept, the earlier still wins a shared point. Made-up points.
import test from "node:test";
import assert from "node:assert/strict";
import { checkStackInputs } from "../src/lib/gempyInputCheck.js";

const P = (x) => ({ x, y: 0, z: 0 });
const ori = [{ x: 0, y: 0, z: 0, dip: 10, azimuth: 90 }];
const unit = (label, xs) => ({ label, points: xs.map(P), orientations: ori });
const kept = (r) => r.specs.map((s) => [s.label, s.points.map((p) => p.x)]);

test("a surface left out does not take another's only shared point, in either order", () => {
  const ab = checkStackInputs([unit("A", [0, 0.1]), unit("B", [0, 100])]);
  assert.deepEqual(kept(ab), [["B", [0, 100]]]);
  assert.deepEqual(ab.fixes.shared, []);
  assert.deepEqual(ab.fixes.dropped, [{ label: "A", n: 1 }]);
  const ba = checkStackInputs([unit("B", [0, 100]), unit("A", [0, 0.1])]);
  assert.deepEqual(kept(ba), [["B", [0, 100]]]);
});

test("a chain: a surface that loses its points to an earlier one claims nothing from a later one", () => {
  // A (kept) takes B's 0; B, left with one point, is left out; C keeps its 50, which B would have taken
  const r = checkStackInputs([unit("A", [0, 10]), unit("B", [0.2, 50]), unit("C", [50, 90])]);
  assert.deepEqual(kept(r), [["A", [0, 10]], ["C", [50, 90]]]);
  assert.deepEqual(r.fixes.shared, [{ label: "B", other: "A", n: 1 }]);
  assert.deepEqual(r.fixes.dropped, [{ label: "B", n: 1 }]);
});

test("among surfaces kept, the earlier still wins a shared point, as before", () => {
  const r = checkStackInputs([unit("A", [0, 10, 20]), unit("B", [0, 30, 40])]);
  assert.deepEqual(kept(r), [["A", [0, 10, 20]], ["B", [30, 40]]]);
  assert.deepEqual(r.fixes.shared, [{ label: "B", other: "A", n: 1 }]);
});
