// The Quebec drill logs behind the Rouyn-Noranda sample: up to ten units a hole, each given by its bottom depth. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import { logIntervals, mainCode } from "../scripts/samples/sigeomLogs.mjs";

const row = (units) => Object.fromEntries(Array.from({ length: 10 }, (_, i) => [[`PROF${i + 1}`, String(units[i]?.[0] ?? "")], [`LITH${i + 1}`, units[i]?.[1] ?? ""]]).flat());

test("each unit runs from the bottom of the one above to its own, and nothing is stretched to the end of the hole", () => {
  const r = logIntervals(row([[4.5, "MT"], [120, "V2J[MA]Si"], [130.2, "V1B,[PP],QZ-V2J"]]));
  assert.deepEqual(r.rows.map((u) => [u.from, u.to, u.code]), [[0, 4.5, "MT"], [4.5, 120, "V2J"], [120, 130.2, "V1B"]]);
  assert.equal(r.rows[1].text, "V2J[MA]Si");
  assert.equal(r.left, 0);
});

test("a unit that repeats or goes back over a depth is left out and counted", () => {
  const r = logIntervals(row([[10, "MT"], [10, "V1B"], [8, "V1D"], [25, "I1"]]));
  assert.deepEqual(r.rows.map((u) => [u.from, u.to, u.code]), [[0, 10, "MT"], [10, 25, "I1"]]);
  assert.equal(r.left, 2);
});

test("a depth with no code is unlogged ground, a note that names no rock first gets no main code", () => {
  const r = logIntervals(row([[10, "MT"], [20, ""], [30, "[vn]QZ,CP/V2J"]]));
  assert.deepEqual(r.rows.map((u) => [u.from, u.to, u.code]), [[0, 10, "MT"], [20, 30, ""]]);
  assert.equal(mainCode("? FORAGE"), "");
  assert.equal(mainCode("v2j,Si"), "v2j");
});
