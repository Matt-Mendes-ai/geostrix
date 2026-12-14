// TASKS.csv #4655 — a job poll's abort listener goes when its wait ends: 1,000 polls never leave more than one on the caller's signal.
// fetch is mocked and the one-second waits are skipped (a mock clock); the desktop bridge is a stub.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = { desktop: { isDesktop: true, getSidecarToken: async () => "tok", ensureSidecar: async () => ({ spawned: false }) }, dispatchEvent() {} };
const D = await import("../src/lib/desktop.js");
const J = await import("../src/lib/desktopJobs.js"); // TASKS.csv #4712: the jobs moved out of desktop.js

const realSetTimeout = globalThis.setTimeout;
let server;
const json = (o, s = 200) => ({ ok: s < 400, status: s, text: async () => JSON.stringify(o), json: async () => o });
globalThis.fetch = async (url) => {
  const u = new URL(url);
  if (u.pathname === "/health") return json({ proof: await D.sidecarProof("tok", u.searchParams.get("nonce")) });
  return server(u.pathname);
};

function watched() {
  const ac = new AbortController(), live = new Set(), seen = { most: 0 };
  const add = ac.signal.addEventListener.bind(ac.signal), remove = ac.signal.removeEventListener.bind(ac.signal);
  ac.signal.addEventListener = (type, fn, o) => { if (type === "abort") { live.add(fn); seen.most = Math.max(seen.most, live.size); } add(type, fn, o); };
  ac.signal.removeEventListener = (type, fn, o) => { live.delete(fn); remove(type, fn, o); };
  return { ac, live, seen };
}

const RUNNERS = {
  "runSidecarJobKind": (signal) => J.runPfieldsJob({}, { signal }),
  "pythonImplicitModel": (signal) => J.pythonImplicitModel([0, 1, 0, 1, 0, 1], [], { signal, maxMinutes: 0 }),
};

for (const [name, runner] of Object.entries(RUNNERS)) {
  for (const stop of ["done", "abort"]) {
    test(`#4655 ${name}: 1,000 polls then ${stop} leave no abort listener`, async () => {
      const { ac, live, seen } = watched();
      let polls = 0;
      server = (p) => {
        if (p === "/v1/jobs") return json({ id: "j1" });
        if (p.endsWith("/result")) return json({ surfaces: [] });
        if (p.endsWith("/cancel")) return json({ cancelled: true });
        polls++;
        if (stop === "abort" && polls === 1000) ac.abort();
        return json({ state: stop === "done" && polls === 1000 ? "done" : "running" });
      };
      globalThis.setTimeout = (fn, ms, ...a) => (ms === 1000 ? (setImmediate(fn), 0) : realSetTimeout(fn, ms, ...a));
      try {
        const r = await runner(ac.signal);
        assert.equal(r.ok, stop === "done", JSON.stringify(r));
      } finally {
        globalThis.setTimeout = realSetTimeout;
      }
      assert.equal(polls, 1000);
      assert.equal(seen.most, 1, "at most one wait listener at a time");
      assert.equal(live.size, 0, "none after the run");
    });
  }
}

test("#4655 an abort during a wait ends it at once and removes its listener", async () => {
  const { ac, live } = watched();
  server = (p) => (p === "/v1/jobs" ? json({ id: "j1" }) : json({ cancelled: true }));
  globalThis.setTimeout = (fn, ms, ...a) => (ms === 1000 ? (realSetTimeout(() => ac.abort(), 5), realSetTimeout(fn, 60000)) : realSetTimeout(fn, ms, ...a));
  try {
    const t0 = Date.now();
    const r = await J.runPfieldsJob({}, { signal: ac.signal });
    assert.equal(r.cancelled, true, JSON.stringify(r));
    assert.ok(Date.now() - t0 < 5000);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  assert.equal(live.size, 0);
});
