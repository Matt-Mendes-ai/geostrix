// TASKS.csv #4653 — a cancel that lands while a job request is in flight is honoured: no result is returned as a success.
// fetch is mocked; the desktop bridge is a stub (desktop.js reads window.desktop once, at import).
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = { desktop: { isDesktop: true, getSidecarToken: async () => "tok", ensureSidecar: async () => ({ spawned: false }) }, dispatchEvent() {} };
const D = await import("../src/lib/desktop.js");
const J = await import("../src/lib/desktopJobs.js"); // TASKS.csv #4712: the jobs moved out of desktop.js

let calls, server;
const json = (o, s = 200) => ({ ok: s < 400, status: s, text: async () => JSON.stringify(o), json: async () => o });
globalThis.fetch = async (url) => {
  const u = new URL(url);
  if (u.pathname === "/health") return json({ proof: await D.sidecarProof("tok", u.searchParams.get("nonce")) });
  calls.push(u.pathname);
  return server(u.pathname);
};

// A job whose status is `state`; the caller's signal is aborted while the request named `during` is being answered.
function run(runner, during, state = "done") {
  const ac = new AbortController();
  calls = [];
  server = (p) => {
    const at = p === "/v1/jobs" ? "start" : p.endsWith("/result") ? "result" : p.endsWith("/cancel") ? "cancel" : "status";
    if (at === during) ac.abort();
    if (at === "start") return json({ id: "j1" });
    if (at === "status") return state === "down" ? json({ detail: "no" }, 500) : json({ state, error: "boom" });
    if (at === "result") return json({ surfaces: [] });
    return json({ cancelled: true });
  };
  return runner(ac.signal);
}

const RUNNERS = {
  "runSidecarJobKind": (signal) => J.runPfieldsJob({}, { signal }),
  "pythonImplicitModel": (signal) => J.pythonImplicitModel([0, 1, 0, 1, 0, 1], [], { signal }),
};

for (const [name, runner] of Object.entries(RUNNERS)) {
  for (const [during, state] of [["start", "running"], ["status", "done"], ["status", "failed"], ["status", "running"], ["status", "down"], ["result", "done"]]) {
    test(`#4653 ${name}: aborted during the ${during} request (job ${state}) reports Cancelled`, async () => {
      const r = await run(runner, during, state);
      assert.equal(r.ok, false, JSON.stringify(r));
      assert.equal(r.cancelled, true, JSON.stringify(r));
      assert.equal(calls.filter((p) => p.endsWith("/result")).length, during === "result" ? 1 : 0, "no result fetched after the abort");
      // the engine is told whenever the job may still be running
      if (during !== "result" && state !== "done" && state !== "failed") assert.ok(calls.includes("/v1/jobs/j1/cancel"), calls.join(" "));
    });
  }
  test(`#4653 ${name}: no abort still returns the result`, async () => {
    const r = await run(runner, "never");
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(!calls.includes("/v1/jobs/j1/cancel"));
  });
}
