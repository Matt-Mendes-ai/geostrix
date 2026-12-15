// TASKS.csv #5158 (audit GS-493) — a correlation request whose send failed must not leave its columns marked as sent: the retry in the same
// epoch posted nothing, and the worker computed n = 0 for populated columns. A replaced worker starts with no columns, so the marks go too.
import test from "node:test";
import assert from "node:assert/strict";
import { correlationMatrix } from "../src/lib/correlation.js";
import { createCorrelationClient } from "../src/lib/correlationClient.js";

const cols = { A: [1, 2, 3, 4], B: [2, 4, 6, 8] };
// a worker that remembers the columns it was sent and answers with the real matrix over them
const fake = (opts = {}) => {
  const w = { got: {}, posts: 0, onmessage: null, onerror: null, terminated: false,
    postMessage(d) {
      w.posts++;
      if (opts.failFirst && w.posts === 1) throw new Error("DataCloneError");
      Object.assign(w.got, d.cols);
      const m = correlationMatrix(Object.fromEntries(Object.entries(w.got).map(([k, v]) => [k, Array.from(v, (x) => (Number.isNaN(x) ? null : x))])), d.symbols, d.method);
      setTimeout(() => w.onmessage?.({ data: { id: d.id, matrix: m } }), 0);
    },
    terminate() { w.terminated = true; } };
  return w;
};

test("#5158 a failed send is not remembered: the retry in the same epoch carries the columns", async () => {
  const workers = [];
  const client = createCorrelationClient({ makeWorker: () => { const w = fake({ failFirst: workers.length === 0 }); workers.push(w); return w; } });
  const want = correlationMatrix(cols, ["A", "B"], "pearson");
  const first = await client.compute({ epoch: 1, cols, symbols: ["A", "B"], method: "pearson", cache: new Map() }).promise.catch((e) => e);
  assert.deepEqual(first, want, "the failed send still answers, from this thread");
  const again = await client.compute({ epoch: 1, cols, symbols: ["A", "B"], method: "pearson", cache: new Map() }).promise;
  assert.deepEqual(again, want);
});

test("#5158 a terminated client that is used again sends every column to its new worker", async () => {
  const workers = [];
  const client = createCorrelationClient({ makeWorker: () => { const w = fake(); workers.push(w); return w; } });
  await client.compute({ epoch: 1, cols, symbols: ["A", "B"], method: "pearson", cache: new Map() }).promise;
  client.terminate();
  const want = correlationMatrix(cols, ["A", "B"], "pearson");
  assert.deepEqual(await client.compute({ epoch: 1, cols, symbols: ["A", "B"], method: "pearson", cache: new Map() }).promise, want);
  assert.equal(workers.length, 2);
  assert.deepEqual(Object.keys(workers[1].got).sort(), ["A", "B"]);
});
