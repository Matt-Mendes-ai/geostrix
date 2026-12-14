// TASKS.csv #4662 (Codex review batch 06, GS-40) — sortedWeighted kept every weights array it had seen, with two sorted columns
// each, for as long as the values array lived (38 MB after 16 calls on 100,000 values). The cache holds object weights weakly now.
import test from "node:test";
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import { sortedWeighted } from "../src/lib/arrayStats.js";

v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");
// array buffers are freed a turn after their owners are collected
const settle = async () => { for (let i = 0; i < 4; i++) { gc(); await new Promise((r) => setTimeout(r, 20)); } return process.memoryUsage().arrayBuffers; };

test("#4662 weights the caller has dropped are not kept while the values live", async () => {
  const values = Float64Array.from({ length: 100_000 }, (_, i) => (i * 7919) % 100_000);
  const unweighted = sortedWeighted(values);
  const before = await settle();
  let last = null;
  for (let k = 0; k < 16; k++) last = new WeakRef(sortedWeighted(values, new Float64Array(values.length).fill(k + 1)));
  const after = await settle();
  assert.ok(after - before < 3e6, `${((after - before) / 1e6).toFixed(1)} MB of array buffers kept (was 38.4)`);
  assert.ok(last.deref() === undefined, "the result for dropped weights is collected"); // ok, not equal: a failure would diff 100,000 values
  assert.ok(sortedWeighted(values) === unweighted, "the unweighted result stays cached");
});

test("#4662 weights the caller keeps still hit, per option, with the same numbers", () => {
  const values = [3, 1, 2, 1, 4], weights = [1, 2, 0, 3, 1];
  const a = sortedWeighted(values, weights), z = sortedWeighted(values, weights, { keepZero: true });
  assert.equal(sortedWeighted(values, weights), a);
  assert.equal(sortedWeighted(values, weights, { keepZero: true }), z);
  assert.notEqual(a, z, "a zero weight: the two options stay apart");
  assert.deepEqual([Array.from(a.v), Array.from(a.w), a.total], [[1, 1, 3, 4], [2, 3, 1, 1], 7], "equal values keep their input order");
  assert.deepEqual([Array.from(z.v), Array.from(z.w), z.total], [[1, 1, 2, 3, 4], [2, 3, 0, 1, 1], 7]);
  const fresh = sortedWeighted([...values], [...weights]);
  assert.deepEqual([fresh.v, fresh.w, fresh.n, fresh.total], [a.v, a.w, a.n, a.total], "fresh and cached give the same answer");
});
