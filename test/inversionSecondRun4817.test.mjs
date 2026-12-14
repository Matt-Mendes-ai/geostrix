// TASKS.csv #4817 — a second run while the first one's result is downloading (or waiting for its tab) loses neither.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply, gate, until, count, tabs } from "./helpers/sidecarMock.mjs";
const J = await import("../src/lib/inversionJobs.js");

function twoJobs(hold = null) {
  let n = 0;
  engine(async (p) => {
    if (p === "/v1/jobs") return reply({ id: `j${++n}`, plan: {} });
    const [, , , id, what] = p.split("/");
    if (what === "result") { if (id === "j1" && hold) await hold.wait; return reply({ from: id }); }
    return reply({ state: "done" });
  });
}

test("#4817 the run lasts until its result is here: a second start is refused meanwhile, then both deliver", async () => {
  const t = tabs(), g = gate(), got = [];
  twoJobs(g);
  const run = () => J.startInversionJob({}, { label: "run" }, { startJob: t.startJob, onDone: (r) => got.push(r.from) });
  assert.equal((await run()).ok, true);
  await until(() => count(/\/j1\/result$/) === 1);
  const early = await run();
  assert.equal(early.ok, false, "j1's result is still downloading");
  assert.equal(J.currentInversionJob().status.state, "running");
  g.open();
  await until(() => got.length === 1);
  assert.equal(J.currentInversionJob().status.state, "done");
  assert.equal((await run()).ok, true);
  await until(() => got.length === 2);
  assert.deepEqual(got, ["j1", "j2"]);
  assert.equal(t.registered("A"), 0);
});

test("#4817 a result waiting for its tab does not block the next run, and arrives after it", async () => {
  const t = tabs(), g = gate(), got = [];
  twoJobs(g);
  const run = () => J.startInversionJob({}, { label: "run" }, { startJob: t.startJob, onDone: (r) => got.push(r.from) });
  await run();
  await until(() => count(/\/result$/) === 1);
  t.show("B"); g.open();
  await until(() => t.notes.some((e) => e.kind === "held"));
  assert.equal((await run()).ok, true);
  await until(() => got.length === 1);
  t.show("A");
  await until(() => got.length === 2);
  assert.deepEqual(got, ["j2", "j1"]);
  assert.equal(t.registered("A") + t.registered("B"), 0);
});
