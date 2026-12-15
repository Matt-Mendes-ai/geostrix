// TASKS.csv #4910 (Codex audit 27, GS-262) — a planned trace wholly inside a solid crossed nothing, so nothing was said about it
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { piercePoints, pierceGroups, piercePointRows } from "../src/lib/piercePoints.js";

const box = (id, a, b) => {
  const v = [[a, a, a], [b, a, a], [b, b, a], [a, b, a], [a, a, b], [b, a, b], [b, b, b], [a, b, b]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return { id, name: id, positions: Float64Array.from(v.flat()), indices: Uint32Array.from(f.flat()) };
};
const trace = [{ md: 0, x: 10, y: 11, z: 20 }, { md: 5, x: 10, y: 11, z: 15 }, { md: 10, x: 10, y: 11, z: 10 }];
const groupsOf = (surfaces) => pierceGroups(trace, surfaces, piercePoints(trace, surfaces));

test("inside from the collar to the end: 10 m, no crossing to export", () => {
  const [g] = groupsOf([box("shell", 4, 24)]);
  assert.deepEqual([g.surfaceName, g.closed, g.insideM, g.rows.length], ["shell", true, 10, 0]);
  assert.deepEqual(g.runs, [{ fromMd: 0, toMd: 10, metres: 10, atCollar: true, atEnd: true, entry: null }]);
  assert.deepEqual(piercePointRows([{ hole: { name: "P" }, pierces: piercePoints(trace, [box("shell", 4, 24)]) }]), []);
});

test("a solid it is outside of says nothing, and the others sort by where they begin", () => {
  assert.deepEqual(groupsOf([box("far", 40, 60)]), []);
  assert.deepEqual(groupsOf([box("under", 0, 12), box("around", 4, 24), box("far", 40, 60)]).map((g) => g.surfaceName), ["around", "under"]);
  assert.match(fs.readFileSync("src/components/PlannedHoleParts.jsx", "utf8"), /if \(!\(pierceInfo\.get\(hole\.id\)\?\.groups\.length\)\) return/);
});
