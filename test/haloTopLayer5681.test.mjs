// TASKS.csv #5681 — a thin layer logged only at the tops of the holes comes out of the halo far too small (the long runs under it outvote it):
// the run says an Explicit surface at its base is the tool. Made-up logs; the run itself is in reachLimit5590.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { topLayer } from "../src/lib/haloSupport.js";

const log = (tops) => tops.flatMap(([hole_id, from, to, casing = 0]) => [
  ...(casing ? [{ hole_id, from: 0, to: casing, value: "OVB" }] : []),
  { hole_id, from, to, value: "SAP" }, { hole_id, from: to, to: 200, value: "AND" }]);
const runs = (rows) => rows.filter((r) => r.value === "SAP");
const says = (tops, spacing = 80) => { const rows = log(tops); return topLayer(runs(rows), rows, spacing); };

test("thin, at the top of the holes that log it, with much more drilled under it", () => {
  assert.equal(says([["a", 0, 8], ["b", 0, 12], ["c", 0, 5], ["d", 0, 10]]), true);
  assert.equal(says([["a", 4, 12, 4], ["b", 6, 16, 6], ["c", 0, 5]]), true, "under casing is still the top");
});

test("not for a thick unit, a layer at depth, two holes, or a log that ends with it", () => {
  assert.equal(says([["a", 0, 60], ["b", 0, 70], ["c", 0, 50]]), false);
  const deep = [["a", 40], ["b", 50], ["c", 30]].flatMap(([hole_id, at]) => [{ hole_id, from: 0, to: at, value: "AND" }, { hole_id, from: at, to: at + 8, value: "SAP" }, { hole_id, from: at + 8, to: 200, value: "AND" }]);
  assert.equal(topLayer(runs(deep), deep, 80), false);
  assert.equal(says([["a", 0, 8], ["b", 0, 9]]), false);
  const short = ["a", "b", "c"].map((hole_id) => ({ hole_id, from: 0, to: 8, value: "SAP" }));
  assert.equal(topLayer(short, short, 80), false);
});
