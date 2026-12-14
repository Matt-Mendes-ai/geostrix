// TASKS.csv #4821 — a run given up on after lost contact is no longer the project's: closing the project says nothing about it.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply, until, tabs } from "./helpers/sidecarMock.mjs";
const J = await import("../src/lib/inversionJobs.js");

test("#4821 five failed status checks release the project's job", async () => {
  const t = tabs();
  engine((p) => (p === "/v1/jobs" ? reply({ id: "l1", plan: {} }) : p === "/v1/jobs/l1" ? reply({ detail: "down" }, 500) : reply({ cancelled: true })));
  await J.startInversionJob({}, { label: "run" }, { startJob: t.startJob });
  await until(() => J.currentInversionJob().status.state === "failed");
  assert.match(J.currentInversionJob().error, /Lost contact/);
  t.close("A");
  assert.deepEqual(t.notes, []);
});
