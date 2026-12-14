// TASKS.csv #4663 (audit of 5dd0fc2, GS-41) — the Variogram client's Cancel rejected the request and stopped the worker, but the points went on being
// packed (50,000 points: 100,000 reads of x after Cancel), and with no worker a cancelled request still resolved (its timer was outside the pending list).
// Mock worker; synthetic only.
import test from "node:test";
import assert from "node:assert/strict";

class FakeWorker {
  static posts = []; static answer = true; static live = 0;
  constructor() { FakeWorker.live++; }
  postMessage(m) { FakeWorker.posts.push(m); if (FakeWorker.answer) setTimeout(() => this.onmessage?.({ data: { id: m.id, result: { kind: m.kind, sent: !!m.packed } } }), 0); }
  terminate() { FakeWorker.live--; }
}
const RealWorker = globalThis.Worker;
globalThis.Worker = FakeWorker;
const { makeVariogramClient } = await import("../src/lib/variogramClient.js");

let reads = 0, onRead = null;
const counted = (n) => Array.from({ length: n }, (_, i) => { const p = { y: i % 97, z: 0, v: i % 13 }; Object.defineProperty(p, "x", { enumerable: true, get() { reads++; onRead?.(); return i % 101; } }); return p; });
const cancelled = (e) => e?.cancelled === true;

test("#4663 cancelled before packing: no point is read and nothing is posted; the next request goes through", async () => {
  FakeWorker.posts = []; reads = 0;
  const c = makeVariogramClient(), pts = counted(50000);
  const p = c.variogram(pts, {});
  c.cancel();
  await assert.rejects(p, cancelled);
  await new Promise((r) => setTimeout(r, 400)); // the reads came 20-100 ms later
  assert.equal(reads, 0);
  assert.equal(FakeWorker.posts.length, 0);
  assert.deepEqual(await c.variogram(pts, {}), { kind: "vg", sent: true });
  c.stop();
});

test("#4663 cancelled midway through packing: it stops at the next slice, posts nothing; the next request goes through", async () => {
  FakeWorker.posts = []; reads = 0;
  const c = makeVariogramClient(), pts = counted(50000);
  let atCancel = null;
  onRead = () => { if (reads === 20000 && atCancel == null) { atCancel = reads; c.cancel(); } };
  const p = c.variogram(pts, {});
  await assert.rejects(p, cancelled);
  await new Promise((r) => setTimeout(r, 400));
  onRead = null;
  assert.ok(reads - atCancel <= 8000, `${reads - atCancel} reads after Cancel (one slice at most)`);
  assert.equal(FakeWorker.posts.length, 0);
  assert.deepEqual(await c.variogram(pts, {}), { kind: "vg", sent: true });
  c.stop();
});

test("#4663 cancelled after posting: rejects as cancelled and the worker is stopped; a new request starts a new one", async () => {
  FakeWorker.posts = []; FakeWorker.answer = false;
  const c = makeVariogramClient(), pts = counted(100);
  const p = c.variogram(pts, {});
  while (!FakeWorker.posts.length) await new Promise((r) => setTimeout(r, 1));
  const live = FakeWorker.live;
  c.cancel();
  await assert.rejects(p, cancelled);
  assert.equal(FakeWorker.live, live - 1);
  FakeWorker.answer = true;
  assert.deepEqual(await c.variogram(pts, {}), { kind: "vg", sent: true }, "the new worker is sent the points again");
  c.stop();
});

test("#4663 with no worker: Cancel rejects the request (its timer cleared), and a new request is answered here", async () => {
  globalThis.Worker = undefined;
  try {
    const c = makeVariogramClient();
    const pts = Array.from({ length: 60 }, (_, i) => ({ x: i * 10, y: (i % 7) * 10, z: 0, v: Math.sin(i) }));
    const opts = { field: "v", lag: 10, nLags: 4 };
    const p = c.variogram(pts, opts);
    c.cancel();
    await assert.rejects(p, cancelled);
    const r = await c.variogram(pts, opts);
    assert.ok(r && typeof r === "object");
  } finally { globalThis.Worker = FakeWorker; }
});

test.after(() => { globalThis.Worker = RealWorker; });
