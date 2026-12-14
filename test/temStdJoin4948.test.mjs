// TASKS.csv #4948 — uncertainty columns are joined to their data by gate number, not by position. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { temChannelGroups, noiseGroupFor, channelMatrix } from "../src/lib/temLines.js";

const file = (cols) => {
  const groups = temChannelGroups(cols);
  const data = { n: 1, get: (c) => Float64Array.of(Number(c.match(/(\d+)\]?$/)[1]) / 100) }; // each column holds its own gate number / 100
  const d = groups.find((g) => g.prefix === "LM_Data"), n = noiseGroupFor(groups, d);
  return { d, n, v: n ? Array.from(channelMatrix(data, n).v) : null };
};
const seq = (p, list) => list.map((i) => `${p}[${i}]`);

test("#4948 a shifted sequence: each gate takes its own uncertainty, a gate without one takes none", () => {
  const { v } = file([...seq("LM_Data", [1, 2, 3, 4]), ...seq("LM_Data_STD", [2, 3, 4, 5])]);
  assert.deepEqual(v, [NaN, 0.02, 0.03, 0.04]);
});
test("#4948 shuffled columns pair by number", () => {
  const { v } = file([...seq("LM_Data", [3, 1, 4, 2]), ...seq("LM_Data_STD", [4, 2, 1, 3])]);
  assert.deepEqual(v, [0.01, 0.02, 0.03, 0.04]);
});
test("#4948 a surplus column is ignored; no number in common is no uncertainty", () => {
  assert.deepEqual(file([...seq("LM_Data", [1, 2, 3, 4]), ...seq("LM_Data_STD", [1, 2, 3, 4, 5])]).v, [0.01, 0.02, 0.03, 0.04]);
  assert.equal(file([...seq("LM_Data", [1, 2, 3, 4]), ...seq("LM_Data_STD", [11, 12, 13, 14])]).n, null);
});
test("#4948 a gate number written twice gives that gate none", () => {
  const { v } = file([...seq("LM_Data", [1, 2, 3, 4]), ...seq("LM_Data_STD", [1, 2, 3, 4]), "LM_Data_STD2"]);
  assert.deepEqual(v, [0.01, NaN, 0.03, 0.04]);
});
