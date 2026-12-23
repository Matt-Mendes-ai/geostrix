// TASKS.csv #5437 — Correlation matrix: 'All' below 20,000 samples froze the window for up to seconds. The route (here or the worker) goes by what the choice
// still costs, and the detection-floor note and the below-detection counts are read in slices. Synthetic data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { correlationMatrix, correlationLeft } from "../src/lib/correlation.js";
import { createCorrelationClient, correlationOffThread, inSlices } from "../src/lib/correlationClient.js";

let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const names = (k) => Array.from({ length: k }, (_, i) => "E" + i);
const table = (n, S) => Object.fromEntries(S.map((s, k) => [s, Array.from({ length: n }, () => (rnd() < 0.1 * (k % 3) ? null : Math.round(rnd() * 60) / 10 - (k % 5 === 4 ? 1 : 0)))])); // ties, gaps, values at and below zero
const flags = (n, S) => Object.fromEntries(S.map((s) => [s, new Uint8Array(n)]));
const empty = () => ({ cols: {}, lt: {}, pairs: new Map() });

test("#5437 a wide choice goes to the worker below 20,000 rows, a cheap one stays here, and over 20,000 it always goes", () => {
  const S = names(64);
  for (const m of ["spearman", "log", "pearson"]) {
    assert.equal(correlationOffThread(19999, S, m, empty()), true, `All, ${m}`); assert.equal(correlationOffThread(20000, S, m, empty()), true);
    assert.equal(correlationOffThread(2000, names(12), m, empty()), false, `the first twelve on a small table, ${m}`);
    assert.equal(correlationOffThread(20001, names(2), m, empty()), true);
  }
  assert.equal(correlationOffThread(5000, S, "spearman", empty()), true, "few rows, many pairs");
});

test("#5437 the count is of what is left: one more tick on a computed set stays here, another method on all of them does not", () => {
  const n = 3000, S = names(12), cols = table(n, [...S, "New"]), lt = flags(n, S), pairs = new Map();
  assert.deepEqual(correlationLeft(S, "spearman", pairs), { preps: 12, pairs: 78 });
  correlationMatrix(cols, S, "spearman", pairs);
  assert.deepEqual(correlationLeft(S, "spearman", pairs), { preps: 0, pairs: 0 }); assert.deepEqual(correlationLeft([...S, "New"], "spearman", pairs), { preps: 1, pairs: 13 }); assert.deepEqual(correlationLeft(S, "log", pairs), { preps: 12, pairs: 78 });
  const have = { cols: Object.fromEntries(S.map((s) => [s, cols[s]])), lt, pairs };
  assert.equal(correlationOffThread(19999, S, "spearman", have), false, "all of it known");
  assert.equal(correlationOffThread(19999, [...S, "New"], "spearman", have), false, "one tick");
});

// the worker's own file against a stand-in Worker, as in correlationWorker3032.test.mjs
async function client() {
  const src = fs.readFileSync(new URL("../src/lib/correlation.worker.js", import.meta.url), "utf8");
  const body = src.replace(/^import .*$/m, ""), w = { onmessage: null, terminate() {} }, self = { postMessage: (d) => setImmediate(() => w.onmessage?.({ data: structuredClone(d) })) };
  new Function("self", "correlationMatrix", body)(self, correlationMatrix);
  w.postMessage = (d) => { const c = structuredClone(d); setImmediate(() => self.onmessage({ data: c })); };
  return createCorrelationClient({ makeWorker: () => w });
}
test("#5437 both routes give the same r and n to the last digit, with ties and gaps, at 19,999 / 20,000 / 20,001 rows", async () => {
  const S = names(7), c = await client();
  for (const n of [19999, 20000, 20001]) { const cols = table(n, S); for (const m of ["spearman", "log", "pearson"]) assert.deepEqual(await c.compute({ epoch: cols, cols, symbols: S, method: m, cache: new Map() }).promise, correlationMatrix(cols, S, m), `${n} ${m}`); }
});

test("#5437 inSlices: every step once and in order, a pause when due, stopped by a cancellation at the next pause", async () => {
  const seen = []; let k = 0;
  assert.equal(await inSlices(6, (i) => seen.push(i), undefined, () => (++k % 2 ? null : Promise.resolve())), true); assert.deepEqual(seen, [0, 1, 2, 3, 4, 5]);
  const some = []; assert.equal(await inSlices(6, (i) => some.push(i), () => some.length >= 3, () => Promise.resolve()), false); assert.deepEqual(some, [0, 1, 2]);
  assert.equal(await inSlices(0, () => assert.fail()), true);
});

test("#5437 wiring: the route by work, the last answer of either route kept, floors and counts out of the render", () => {
  const s = fs.readFileSync(new URL("../src/components/CorrelationMatrix.jsx", import.meta.url), "utf8");
  assert.match(s, /const big = useMemo\(\(\) => correlationOffThread\(assays\.length, symbols, method, caches\), \[assays, symbols, method, caches\]\);/);
  assert.match(s, /if \(matrix\) last\.current = \{ caches, method, m: matrix \};/); assert.match(s, /last\.current\.caches === caches && last\.current\.method === method \? last\.current\.m : null/);
  assert.match(s, /const ltPairs = \(a, b\) => caches\.pairs\.get\(ltKey\(a, b\)\) \|\| 0;/); assert.doesNotMatch(s, /useMemo\(\(\) => floorElements/);
  assert.equal(s.split("inSlices(").length, 3);
});
