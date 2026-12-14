// TASKS.csv #4665 (audit of 5dd0fc2, GS-43) — surveyChecksFor and pointDefaultsFor registered the packed survey as pending before posting it; when
// postMessage threw (a DataCloneError, say) the promise rejected but nothing ever removed the entry, so each failure kept its packed columns (2.4 MB per
// 100,000 stations). A mock worker here; synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { surveyChecks, pointDefaults } from "../src/lib/surveyChecks.js";

class FakeWorker {
  static fail = false; static crash = false; static posts = 0; static last = null;
  constructor() { FakeWorker.last = this; }
  postMessage(m) {
    if (FakeWorker.fail) throw new Error("DataCloneError (test)");
    FakeWorker.posts++;
    setTimeout(() => {
      if (FakeWorker.crash) { this.onerror?.({ preventDefault() {} }); return; }
      const result = m.kind === "points" ? pointDefaults(m.packed, m.opts) : surveyChecks(m.packed, m.terrain, m.collars);
      this.onmessage?.({ data: { id: m.id, result } });
    }, 0);
  }
  terminate() {}
}
globalThis.Worker = FakeWorker;
const { surveyChecksFor, pointDefaultsFor, surveyChecksKey, pendingRequests } = await import("../src/lib/surveyChecksClient.js");

const grid = (step) => { const r = []; for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) r.push({ x: i * step, y: j * step, z: 0, value: i + j }); return r; };
const opts = { slice: { lo: -1, hi: 1 } };

test("#4665 a post that throws leaves nothing pending, in both requests; the same data then succeeds", async () => {
  const rows = grid(7);
  FakeWorker.fail = true;
  for (let k = 0; k < 4; k++) {
    await assert.rejects(surveyChecksFor(surveyChecksKey(`S${k}`, rows, null, null), rows, null, null), /DataCloneError/);
    await assert.rejects(pointDefaultsFor(surveyChecksKey(`P${k}`, rows, null, null), rows, opts), /DataCloneError/);
  }
  assert.equal(pendingRequests(), 0);
  FakeWorker.fail = false;
  const c = await surveyChecksFor(surveyChecksKey("S0", rows, null, null), rows, null, null);
  assert.equal(c.spacing, 7);
  assert.ok((await pointDefaultsFor(surveyChecksKey("P0", rows, null, null), rows, opts)).shape);
  assert.equal(pendingRequests(), 0);
});

test("#4665 nothing pending after answers, nor after a worker crash (answered on this thread instead)", async () => {
  const rows = grid(11);
  const p = surveyChecksFor(surveyChecksKey("A", rows, null, null), rows, null, null);
  assert.equal(pendingRequests(), 1);
  assert.equal((await p).spacing, 11);
  assert.equal(pendingRequests(), 0);
  FakeWorker.crash = true;
  const rows2 = grid(13);
  const [a, b] = await Promise.all([surveyChecksFor(surveyChecksKey("B", rows2, null, null), rows2, null, null), pointDefaultsFor(surveyChecksKey("C", rows2, null, null), rows2, opts)]);
  FakeWorker.crash = false;
  assert.equal(a.spacing, 13); assert.ok(b.shape);
  assert.equal(pendingRequests(), 0);
});
