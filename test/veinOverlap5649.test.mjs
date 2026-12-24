// TASKS.csv #5649 — two rows of one vein over the same metres of a hole were two intercepts: only back-to-back rows were joined. Now they are one, down to the
// deeper end; the guided card counts the same way. The rows' pattern is the root sample's (made-up data). Synthetic logs.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeTouchingIntervals } from "../src/lib/viewer/intervals.js";
import { VEINS } from "../src/modules/viewer/guided/guidedTools.js";

const rowsOf = (pieces, hole_id = "DH-26-006", value = "QV") => pieces.map(([from, to]) => ({ hole_id, from, to, value }));
const joined = (pieces) => mergeTouchingIntervals(rowsOf(pieces)).map((r) => [r.from, r.to, r.merged ?? 1]);

test("rows over the same metres are one intercept, down to the deeper end", () => {
  assert.deepEqual(joined([[111.3, 111.7], [111.3, 111.9]]), [[111.3, 111.9, 2]]); // the pattern found
  assert.deepEqual(joined([[111.3, 111.9], [111.3, 111.7]]), [[111.3, 111.9, 2]]); // the same rows the other way round
  assert.deepEqual(joined([[50, 60], [52, 53]]), [[50, 60, 2]]); // inside another: never shorter
  assert.deepEqual(joined([[50, 60], [52, 53], [58, 61], [61, 62]]), [[50, 62, 4]]); // inside, then partly over, then touching the deeper end
  assert.deepEqual(joined([[50, 60], [52, 53], [53, 54]]), [[50, 60, 3]]);
  assert.deepEqual(joined([[50, 52], [51, 54]]), [[50, 54, 2]]); // a part shared
  assert.deepEqual(joined([[50, 52], [50, 52]]), [[50, 52, 2]]); // the same row twice
  assert.deepEqual(joined([[12, 12.4], [12.4, 13.1]]), [[12, 13.1, 2]]); // back to back, as before
  assert.deepEqual(joined([[50, 60], [52, 53], [60.5, 61]]), [[50, 60, 2], [60.5, 61, 1]]); // a gap stays a gap, measured from the deeper end
});

test("rows of other holes are not joined, depths written as text are read as numbers, and the log is not changed", () => {
  const log = [...rowsOf([[50, 52]], "DH-26-001"), ...rowsOf([[51, 53]], "DH-26-002"), { hole_id: "DH-26-003", from: "99.5", to: "101", value: "QV" }, { hole_id: "DH-26-003", from: "100", to: "100.5", value: "QV" }], before = structuredClone(log);
  assert.deepEqual(mergeTouchingIntervals(log).map((r) => [r.hole_id, r.from, r.to]), [["DH-26-001", 50, 52], ["DH-26-002", 51, 53], ["DH-26-003", 99.5, 101]]);
  assert.deepEqual(log, before);
});

test("the guided card counts them once, and never joins rows of different veins", () => {
  const holes = ["DH-26-001", "DH-26-002", "DH-26-003", "DH-26-004"], ctx = (pieces, more = []) => ({ veins: [...holes.flatMap((h) => rowsOf(pieces, h)), ...more], rows: [], roleOf: () => "other" });
  assert.equal(VEINS.auto(ctx([[50, 54], [50, 51], [51.5, 52], [53, 54.5]]), "QV").ok, true); // four rows, one intercept a hole
  const apart = [[50, 51], [60, 61], [70, 71], [80, 81]], other = holes.flatMap((h) => rowsOf([[50, 81]], h, "CARB")); // one long row of another vein over all four
  assert.equal(VEINS.auto(ctx(apart, other), "QV").ok, false); assert.equal(VEINS.auto(ctx(apart, other), "CARB").ok, true);
});
