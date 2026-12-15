// TASKS.csv #5159 (audit GS-494) — a grid import whose worker fails while the file is still being read: the error handler was installed after the
// read, so nothing listened, the file was then posted to a dead worker, and the import never settled. Now the failure is heard at once, the
// file is read here instead (once), and the worker is cleaned up once.
import test from "node:test";
import assert from "node:assert/strict";
import { parseGridFileOffThread } from "../src/lib/raster.js";

const settles = (p, ms = 300) => Promise.race([p.then(() => "resolved", (e) => `rejected: ${e.message}`), new Promise((r) => setTimeout(() => r("pending"), ms))]);
const slowFile = (name, readMs) => {
  let reads = 0;
  return { name, get reads() { return reads; }, arrayBuffer() { reads++; return new Promise((r) => setTimeout(() => r(new TextEncoder().encode("not a grid").buffer), readMs)); }, text() { reads++; return new Promise((r) => setTimeout(() => r("not a grid"), readMs)); } };
};
const deadWorker = () => {
  const w = { posts: 0, terminated: 0, onmessage: null, onerror: null, postMessage() { w.posts++; }, terminate() { w.terminated++; } };
  return w;
};

for (const kind of ["gxf", "grd"]) {
  test(`#5159 ${kind}: a worker that fails before the read ends settles the import and is not posted to`, async () => {
    const w = deadWorker();
    const file = slowFile(`g.${kind}`, 40);
    const p = parseGridFileOffThread(file, kind, { makeWorker: () => w });
    setTimeout(() => w.onerror?.({ preventDefault() {}, message: "startup failed" }), 5); // before the read returns
    const out = await settles(p);
    assert.notEqual(out, "pending", "the import must not wait for ever");
    assert.match(out, /^rejected: /, "the reader's own message for a file it refuses");
    assert.equal(w.posts, 0, "nothing is posted to a dead worker");
    assert.equal(w.terminated, 1, "cleaned up once");
  });
}

test("#5159 a worker error after the post and then a message do not fall back twice", async () => {
  const w = deadWorker();
  const file = slowFile("g.grd", 1);
  const p = parseGridFileOffThread(file, "grd", { makeWorker: () => w });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(w.posts, 1);
  w.onerror?.({ preventDefault() {} });
  w.onerror?.({ preventDefault() {} });
  assert.match(await settles(p), /^rejected: /);
  assert.equal(w.terminated, 1);
});
