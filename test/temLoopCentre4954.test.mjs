// TASKS.csv #4954 — a fixed loop's centre is its area's, however its corners are listed. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { fileSystemGuess } from "../src/lib/temInvert.js";

const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
const centre = (pts) => fileSystemGuess({ header: {}, components: {}, loop: pts.map(([x, y]) => ({ x: x + 500000, y: y + 6000000, z: 0 })) }).centre;
for (const [what, pts] of [["open", sq], ["closed", [...sq, sq[0]]], ["reversed and closed", [...sq, sq[0]].reverse()], ["extra collinear points", [[0, 0], [25, 0], [50, 0], [100, 0], [100, 100], [0, 100]]], ["a repeated corner", [sq[0], sq[0], ...sq.slice(1)]]]) {
  test(`#4954 ${what}`, () => {
    const c = centre(pts);
    assert.ok(Math.abs(c.x - 500050) < 1e-4 && Math.abs(c.y - 6000050) < 1e-4, `${c.x - 500000} ${c.y - 6000000}`);
  });
}
test("#4954 corners on one line fall back to their mean", () => {
  assert.ok(Math.abs(centre([[0, 0], [50, 0], [100, 0]]).x - 500050) < 1e-4);
});
