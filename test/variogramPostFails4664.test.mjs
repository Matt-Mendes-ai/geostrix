// TASKS.csv #4664 (audit of 5dd0fc2, GS-42) — a postMessage that threw inside the Variogram client's queue rejected the queue, not the caller: the caller
// waited until Cancel, the rejection went unhandled, and the points counted as sent, so a retry posted no points. Mock worker; synthetic only.
import test from "node:test";
import assert from "node:assert/strict";

class FakeWorker {
  static fail = 0; static posts = [];
  postMessage(m) {
    if (FakeWorker.fail > 0) { FakeWorker.fail--; throw new Error("DataCloneError (test)"); }
    FakeWorker.posts.push(m);
    setTimeout(() => this.onmessage?.({ data: { id: m.id, result: { kind: m.kind, sent: !!m.packed } } }), 0);
  }
  terminate() {}
}
const RealWorker = globalThis.Worker;
globalThis.Worker = FakeWorker;
const { makeVariogramClient } = await import("../src/lib/variogramClient.js");
const unhandled = [];
process.on("unhandledRejection", (e) => unhandled.push(e));
const within = (p, ms = 1000) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("still waiting")), ms))]);
const pts = Array.from({ length: 500 }, (_, i) => ({ x: i, y: i % 9, z: 0, v: i % 5 }));

test("#4664 a failing post rejects its caller once; a retry of the same array sends the points and is answered", async () => {
  FakeWorker.fail = 1; FakeWorker.posts = [];
  const c = makeVariogramClient();
  let settled = 0;
  const p = c.variogram(pts, {});
  p.then(() => settled++, () => settled++);
  await assert.rejects(within(p), /DataCloneError/);
  assert.deepEqual(await within(c.variogram(pts, {})), { kind: "vg", sent: true }, "the points went with the retry");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(settled, 1);
  assert.deepEqual(unhandled, []);
  c.stop();
});

test("#4664 a request queued behind the failing one still goes through, and so do later ones", async () => {
  FakeWorker.fail = 1; FakeWorker.posts = [];
  const c = makeVariogramClient();
  const a = c.variogram(pts, {}), b = c.directionRow(pts, {}, { az: 0 }, null);
  await assert.rejects(within(a), /DataCloneError/);
  assert.deepEqual(await within(b), { kind: "dir", sent: true }, "b carries the points the failed post never delivered");
  assert.deepEqual(await within(c.suggest(pts, { lag: true })), { kind: "suggest", sent: false }, "and the next one need not send them again");
  assert.deepEqual(unhandled, []);
  c.stop();
});

test.after(() => { globalThis.Worker = RealWorker; });
