// TASKS.csv #4822 — an abandoned engine job stays remembered until the engine says it stopped or is gone.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply, count } from "./helpers/sidecarMock.mjs";
const DJ = await import("../src/lib/desktopJobs.js");

const busy = (id) => reply({ detail: "Another modelling or inversion job is already running", running_job: id }, 409);
const down = () => reply({ detail: "starting" }, 503);

test("#4822 a failed retry keeps the id: a later start cancels it again and recovers", async () => {
  engine(down);
  await DJ.abandonSidecarJob("old1");
  engine((p) => (p === "/v1/jobs" ? busy("old1") : down()));
  assert.equal((await DJ.startSidecarJob("dcip2d", {})).status, 409);
  let running = true;
  engine((p) => {
    if (p === "/v1/jobs") return running ? busy("old1") : reply({ id: "new1" });
    if (p === "/v1/jobs/old1/cancel") { running = false; return reply({ cancelled: true }); }
    return reply({ state: "cancelled" });
  });
  const r = await DJ.startSidecarJob("dcip2d", {});
  assert.equal(r.ok, true, r.error);
  assert.equal(count(/old1\/cancel$/), 1);
});

test("#4822 a job the engine no longer knows is forgotten, and another run's job is left alone", async () => {
  engine(down);
  await DJ.abandonSidecarJob("old2");
  engine((p) => (p === "/v1/jobs" ? busy("old2") : reply({ detail: "No such job." }, 404)));
  await DJ.startSidecarJob("dcip2d", {});
  engine((p) => (p === "/v1/jobs" ? busy("old2") : reply({ cancelled: true })));
  await DJ.startSidecarJob("dcip2d", {});
  assert.equal(count(/cancel$/), 0, "forgotten after the 404");
  engine((p) => (p === "/v1/jobs" ? busy("theirs") : reply({ cancelled: true })));
  await DJ.startSidecarJob("dcip2d", {});
  assert.equal(count(/cancel$/), 0);
});
