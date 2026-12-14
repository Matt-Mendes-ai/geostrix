// TASKS.csv #4823 — a cancelled request submits nothing; a job accepted before the cancel is remembered if the engine can't be told.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply, count, calls } from "./helpers/sidecarMock.mjs";
const DJ = await import("../src/lib/desktopJobs.js");

const RUNNERS = {
  pfields: (signal) => DJ.runPfieldsJob({}, { signal }),
  implicit: (signal) => DJ.pythonImplicitModel([0, 1, 0, 1, 0, 1], [], { signal }),
};

for (const [name, run] of Object.entries(RUNNERS)) {
  test(`#4823 ${name}: already cancelled, nothing is sent`, async () => {
    engine(() => reply({ id: "x" }));
    const r = await run(AbortSignal.abort());
    assert.equal(r.cancelled, true);
    assert.deepEqual(calls, []);
  });
  test(`#4823 ${name}: cancelled during the start while /cancel fails: the next start frees the slot`, async () => {
    const ac = new AbortController();
    engine((p) => { if (p === "/v1/jobs") { ac.abort(); return reply({ id: `k-${name}` }); } return reply({ detail: "no" }, 503); });
    assert.equal((await run(ac.signal)).cancelled, true);
    let running = true;
    engine((p) => {
      if (p === "/v1/jobs") return running ? reply({ detail: "busy", running_job: `k-${name}` }, 409) : reply({ id: "n" });
      if (p.endsWith("/cancel")) { running = false; return reply({ cancelled: true }); }
      return reply({ state: "cancelled" });
    });
    assert.equal((await DJ.startSidecarJob("implicit", {})).ok, true);
    assert.equal(count(/\/cancel$/), 1);
  });
}
