// TASKS.csv #4824 — a cancel that reached the engine is not a cancelled job: the message says what the engine answered. fetch is mocked.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = { desktop: { isDesktop: true, getSidecarToken: async () => "tok", ensureSidecar: async () => ({ spawned: false }) }, dispatchEvent() {} };
const D = await import("../src/lib/desktop.js");
const DJ = await import("../src/lib/desktopJobs.js");
const J = await import("../src/lib/inversionJobs.js");

let server, calls;
const json = (o, s = 200) => ({ ok: s < 400, status: s, text: async () => JSON.stringify(o), json: async () => o });
const down = () => { const e = new Error("t"); e.name = "TimeoutError"; throw e; };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.pathname === "/health") return json({ proof: await D.sidecarProof("tok", u.searchParams.get("nonce")) });
  calls.push(`${opts.method || "GET"} ${u.pathname}`);
  return server(u.pathname);
};

const cases = [
  ["done", () => json({ cancelled: false, state: "done" }), /the job had already finished\.$/],
  ["failed", () => json({ cancelled: false, state: "failed" }), /the job had already failed\.$/],
  ["cancelled", () => json({ cancelled: true, state: "cancelled" }), /the job was cancelled\.$/],
  ["unknown", () => json({ detail: "No such job." }, 404), /the engine no longer has that job\.$/],
  ["unreachable", down, /it will be cancelled automatically when you start the next run\.$/],
];

for (const [name, answer, want] of cases) {
  test(`#4824 implicit run lost contact, the cancel answers ${name}`, async () => {
    calls = [];
    server = (p) => (p === "/v1/jobs" ? json({ id: `i-${name}` }) : p.endsWith("/cancel") ? answer() : down());
    const r = await DJ.pythonImplicitModel([0, 1, 0, 1, 0, 1], [], {});
    assert.match(r.error, want);
  });
}

test("#4824 an inversion that finished before the cancel is not reported as cancelled", async () => {
  calls = [];
  server = (p) => (p === "/v1/jobs" ? json({ id: "inv9", plan: {} }) : p.endsWith("/cancel") ? json({ cancelled: false, state: "done" }) : down());
  await J.startInversionJob({}, { label: "test" }, { kind: "potential" });
  for (let i = 0; i < 100 && J.currentInversionJob().status.state === "running"; i++) await new Promise((r) => setTimeout(r, 100));
  assert.match(J.currentInversionJob().error, /the job had already finished\.$/);
});

test("#4824 a job the engine no longer knows is not kept to be cancelled again", async () => {
  calls = [];
  server = () => json({ detail: "No such job." }, 404);
  await DJ.abandonSidecarJob("gone");
  server = (p) => (p === "/v1/jobs" ? json({ detail: "busy", running_job: "gone" }, 409) : json({}, 404));
  calls = [];
  await DJ.startSidecarJob("pfields", {});
  assert.deepEqual(calls, ["POST /v1/jobs"]);
});
