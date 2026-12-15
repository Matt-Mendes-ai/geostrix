// TASKS.csv #5172 (audit GS-507) — rapid changes of the correlation selection queued every obsolete request behind the one the shared worker was
// computing (each a whole synchronous matrix), and a cancelled request's promise stayed unsettled. Now one request is in the worker at a time,
// the newest waits behind it (an older waiting one is dropped), the newest wins, and a cancelled request settles: it rejects with { cancelled: true }.
import test from "node:test";
import assert from "node:assert/strict";
import { correlationMatrix } from "../src/lib/correlation.js";
import { createCorrelationClient } from "../src/lib/correlationClient.js";

const cols = { A: [1, 2, 3, 4, 5], B: [2, 4, 5, 8, 9], C: [5, 3, 4, 1, 2], D: [1, 1, 2, 3, 9] };
// a worker that holds every request until answer() is called, and keeps the columns it was sent
const held = () => {
  const w = { got: {}, posts: [], onmessage: null, onerror: null, postMessage(d) { w.posts.push(d); Object.assign(w.got, d.cols); }, terminate() {},
    answer(i = 0) { const d = w.posts[i]; const plain = Object.fromEntries(Object.entries(w.got).map(([k, v]) => [k, Array.from(v)])); w.onmessage({ data: { id: d.id, matrix: correlationMatrix(plain, d.symbols, d.method) } }); } };
  return w;
};
const mk = () => { const w = held(); return { w, client: createCorrelationClient({ makeWorker: () => w }) }; };
const ask = (client, symbols) => client.compute({ epoch: 1, cols, symbols, method: "pearson", cache: new Map() });

test("#5172 five rapid changes: the worker gets the first and the last only, and the last answer is the newest's", { timeout: 3000 }, async () => {
  const { w, client } = mk();
  const reqs = [["A", "B"], ["A", "C"], ["A", "D"], ["B", "C"], ["B", "D"]].map((s) => ask(client, s));
  reqs.slice(0, 4).forEach((r) => r.cancel());
  assert.equal(w.posts.length, 1, "only the first is in the worker while it computes");
  w.answer(0);
  await Promise.resolve();
  assert.equal(w.posts.length, 2, "then the newest");
  assert.deepEqual(w.posts[1].symbols, ["B", "D"]);
  w.answer(1);
  assert.deepEqual(await reqs[4].promise, correlationMatrix(cols, ["B", "D"], "pearson"));
});

test("#5172 a cancelled request settles as cancelled, whether it was running or waiting", { timeout: 3000 }, async () => {
  const { w, client } = mk();
  const running = ask(client, ["A", "B"]), waiting = ask(client, ["A", "C"]);
  running.cancel(); waiting.cancel();
  const [r1, r2] = await Promise.allSettled([running.promise, waiting.promise]);
  assert.equal(r1.status, "rejected"); assert.equal(r1.reason.cancelled, true);
  assert.equal(r2.status, "rejected"); assert.equal(r2.reason.cancelled, true);
  w.answer(0); // the running one finishes later: nothing is delivered, nothing more is posted
  await Promise.resolve();
  assert.equal(w.posts.length, 1);
});

test("#5172 a request the next one superseded while waiting is settled too, and the answer still arrives for the one that stays", { timeout: 3000 }, async () => {
  const { w, client } = mk();
  const first = ask(client, ["A", "B"]), second = ask(client, ["A", "C"]), third = ask(client, ["A", "D"]);
  const s2 = await Promise.race([second.promise.then(() => "answered", (e) => (e.cancelled ? "cancelled" : "other")), new Promise((r) => setTimeout(() => r("unsettled"), 30))]);
  assert.equal(s2, "cancelled");
  w.answer(0);
  assert.deepEqual(await first.promise, correlationMatrix(cols, ["A", "B"], "pearson"));
  await Promise.resolve();
  w.answer(1);
  assert.deepEqual(await third.promise, correlationMatrix(cols, ["A", "D"], "pearson"));
});

test("#5172 a worker error answers the running and the waiting request from this thread", { timeout: 3000 }, async () => {
  const { w, client } = mk();
  const a = ask(client, ["A", "B"]), b = ask(client, ["B", "C"]);
  w.onerror({ preventDefault() {} });
  assert.deepEqual(await a.promise, correlationMatrix(cols, ["A", "B"], "pearson"));
  assert.deepEqual(await b.promise, correlationMatrix(cols, ["B", "C"], "pearson"));
});
