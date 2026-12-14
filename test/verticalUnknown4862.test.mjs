// TASKS.csv #4862 (Codex audit 23, GS-215) — verticalShare (the Variogram tool's default Downhole mode, and whether a flat search is offered)
// read a collar with no dip as vertical (Number(undefined) is NaN, which passed) but a null or blank dip as 0° (Number(null) is 0): one missing
// value, two answers, and a hole of unknown attitude counted as proof of vertical drilling. A hole is now vertical only on a measured dip (the
// collar's or a survey station's) and none off vertical; one with no measured dip at all is unknown, never vertical, and holeAttitudes counts
// it. Synthetic collars.
import test from "node:test";
import assert from "node:assert/strict";
import { verticalShare, holeAttitudes } from "../src/lib/variogram.js";

test("an omitted, null or blank dip is unknown: never vertical", () => {
  for (const c of [{ hole_id: "DH-1" }, { hole_id: "DH-1", dip: null }, { hole_id: "DH-1", dip: "" }, { hole_id: "DH-1", dip: "  " }]) {
    assert.equal(verticalShare([c], []), 0, JSON.stringify(c));
    assert.deepEqual(holeAttitudes([c], []), { n: 1, vertical: 0, inclined: 0, unknown: 1 }, JSON.stringify(c));
  }
});

test("a measured vertical collar is vertical, of either sign (the control)", () => {
  assert.equal(verticalShare([{ hole_id: "DH-1", dip: 90 }, { hole_id: "DH-2", dip: -89 }, { hole_id: "DH-3", dip: "-90" }], []), 1);
});

test("survey stations give the attitude when the collar has none", () => {
  const collars = [{ hole_id: "DH-1" }, { hole_id: "DH-2", dip: null }, { hole_id: "DH-3" }];
  const survey = [{ hole_id: "DH-1", depth: 0, dip: -90 }, { hole_id: "DH-1", depth: 100, dip: -88 }, { hole_id: "DH-2", depth: 50, dip: -60 }];
  assert.deepEqual(holeAttitudes(collars, survey), { n: 3, vertical: 1, inclined: 1, unknown: 1 });
  assert.equal(verticalShare(collars, survey), 1 / 3);
});

test("a measured vertical collar that bends off vertical down the hole is inclined", () => {
  assert.deepEqual(holeAttitudes([{ hole_id: "DH-1", dip: -90 }], [{ hole_id: "DH-1", depth: 80, dip: -70 }]), { n: 1, vertical: 0, inclined: 1, unknown: 0 });
});
