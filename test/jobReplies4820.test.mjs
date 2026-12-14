// TASKS.csv #4820 — an unreadable status or result ends the run as failed, with a message, and releases the project's job.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply, until, count, tabs } from "./helpers/sidecarMock.mjs";
const J = await import("../src/lib/inversionJobs.js");
const DJ = await import("../src/lib/desktopJobs.js");

async function fails(status, result) {
  const t = tabs(), chip = [];
  engine((p) => {
    if (p === "/v1/jobs") return reply({ id: "r1", plan: {} });
    if (p === "/v1/jobs/r1") return reply(status);
    if (p === "/v1/jobs/r1/result") return reply(result);
    return reply({ cancelled: true });
  });
  let delivered = false;
  await J.startInversionJob({}, { label: "run" }, { startJob: t.startJob, setTaskProgress: (p) => chip.push(p), onDone: () => { delivered = true; } });
  await until(() => J.currentInversionJob().status.state !== "running");
  assert.equal(J.currentInversionJob().status.state, "failed");
  assert.equal(delivered, false);
  assert.equal(chip.at(-1) ?? null, null, "progress cleared");
  assert.equal(t.registered("A"), 0); // #4821 — given up on: nothing left registered
  return J.currentInversionJob().error;
}

for (const [name, status] of [["null", "null"], ["not JSON", "<html>"], ["an unknown state", { state: "paused" }]]) {
  test(`#4820 a status reply that is ${name}`, async () => {
    assert.match(await fails(status), /unreadable reply/);
  });
}

test("#4820 a status reply that is null is a miss for the other job loops too", async () => {
  engine((p) => (p === "/v1/jobs" ? reply({ id: "p1" }) : p === "/v1/jobs/p1" ? reply("null") : reply({ cancelled: true })));
  const r = await DJ.runPfieldsJob({});
  assert.equal(r.ok, false);
  assert.match(r.error, /unreadable reply/);
  assert.equal(count(/\/cancel$/), 1);
});

test("#4820 a binary result that does not decode", async () => {
  const cells = { x: { dtype: "f4", n: 1, b64: Buffer.from([1]).toString("base64") } };
  assert.match(await fails({ state: "done" }, { kind: "inversion", cells }), /column x/);
});
