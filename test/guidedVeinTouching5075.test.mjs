// TASKS.csv #5075 (Codex audit 37, GS-421) — four back-to-back one-metre V rows in each of four holes were four hits per hole to the guide, so it
// called V a vein set and refused it, while the Vein run merges touching rows into one intercept (lib/viewer/intervals.js mergeTouchingIntervals)
// and builds it. The guide now counts merged intercepts, for its suggestion and its check; rows apart are still separate hits. Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { VEINS } from "../src/modules/viewer/guided/guidedTools.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003", "DH-23-004"];
const ctxOf = (veins) => ({ veins, rows: [], roleOf: () => "other" });
const rowsOf = (pieces) => HOLES.flatMap((hole_id) => pieces.map(([from, to]) => ({ hole_id, from, to, value: "V" })));

test("a continuous interval and its four subdivisions read the same; four separate veins per hole are still a set", () => {
  const whole = VEINS.auto(ctxOf(rowsOf([[50, 54]])), "V");
  assert.equal(whole.ok, true);
  const split = VEINS.auto(ctxOf(rowsOf([[50, 51], [51, 52], [52, 53], [53, 54]])), "V");
  assert.deepEqual(split, whole);
  assert.deepEqual(VEINS.choices(ctxOf(rowsOf([[50, 51], [51, 52], [52, 53], [53, 54]]))), ["V"]);
  const apart = VEINS.auto(ctxOf(rowsOf([[50, 51], [60, 61], [70, 71], [80, 81]])), "V");
  assert.equal(apart.ok, false);
  assert.match(apart.verdict.join(" "), /vein set \(about 4 per hole\)/);
});
