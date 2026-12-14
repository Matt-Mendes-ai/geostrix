// TASKS.csv #4815 — the job belongs to the project it was started in, although the engine answers the start after a tab switch.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply, gate, until, count, tabs } from "./helpers/sidecarMock.mjs";
const J = await import("../src/lib/inversionJobs.js");

const slowStart = (id) => {
  const g = gate();
  engine(async (p) => {
    if (p === "/v1/jobs") { await g.wait; return reply({ id, plan: {} }); }
    if (p === `/v1/jobs/${id}`) return reply({ state: "done" });
    if (p === `/v1/jobs/${id}/result`) return reply({ kind: "x" });
    return reply({ cancelled: true });
  });
  return g;
};

test("#4815 switching tabs before the start reply: the result waits for the project the run was started in", async () => {
  const t = tabs(), g = slowStart("a1"), got = [];
  const started = J.startInversionJob({}, { label: "run" }, { startJob: t.startJob, onDone: () => got.push(t.shown) });
  t.show("B");
  g.open();
  assert.equal((await started).ok, true);
  await until(() => t.notes.some((e) => e.kind === "held"));
  assert.deepEqual(got, []);
  t.show("A");
  await until(() => got.length);
  assert.deepEqual(got, ["A"]);
});

for (const reason of ["closed", "replaced"]) {
  test(`#4815 the project ${reason} before the start reply: the engine job is cancelled and nothing lands`, async () => {
    const t = tabs(), g = slowStart(`c-${reason}`), got = [];
    const started = J.startInversionJob({}, { label: "run" }, { startJob: t.startJob, onDone: () => got.push(1) });
    t.show("B"); t.close("A", reason);
    g.open();
    const r = await started;
    assert.equal(r.ok, false);
    assert.equal(r.cancelled, true);
    await until(() => count(/\/cancel$/) === 1);
    assert.equal(count(/^GET /), 0, "not polled");
    assert.deepEqual(got, []);
  });
}

test("#4815 a refused start leaves nothing registered, and a second start during the first is refused", async () => {
  const t = tabs(), g = gate();
  engine(async (p) => { if (p === "/v1/jobs") { await g.wait; return reply({ detail: "no memory" }, 500); } return reply({}, 404); });
  const first = J.startInversionJob({}, { label: "one" }, { startJob: t.startJob });
  const second = await J.startInversionJob({}, { label: "two" }, { startJob: t.startJob });
  assert.equal(second.ok, false);
  assert.match(second.error, /already running/);
  g.open();
  assert.equal((await first).ok, false);
  assert.equal(t.registered("A"), 0);
});
