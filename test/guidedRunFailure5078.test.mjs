// TASKS.csv #5078 (Codex audit 37, GS-424) — a run that made a surface named Partial and then threw 'engine failed' came back ok: true with Partial
// listed as built and no message; with nothing made, the error was lost too. runGuided now keeps the rejection: the result fails with the engine's
// own message, and what it left is listed apart as partial. Mock runner, synthetic names.
import test from "node:test";
import assert from "node:assert/strict";
import { runGuided } from "../src/modules/viewer/guided/guidedRun.js";

const quick = { sleep: () => Promise.resolve(), settingsWaitMs: 100, quietMs: 50, runWaitMs: 2000 };
function setup(runImpl) {
  const st = { surfaces: [], busy: false };
  const api = () => ({ surfaces: st.surfaces, busy: st.busy });
  const tool = { feed: () => null, check: () => null, auto: () => ({ ok: true, values: {}, reasons: [], notes: [] }), prepare: () => {}, ready: () => true, notes: () => [], run: () => runImpl(st) };
  return { st, api, tool };
}

test("a failure after a surface was made: not ok, the engine's message kept, the surface listed as partial", async () => {
  const { api, tool } = setup(async (st) => { st.surfaces = [...st.surfaces, { id: "s1", name: "Partial" }]; throw new Error("engine failed"); });
  const r = await runGuided({ tool, value: "X", ctx: {}, getApi: api, ...quick });
  assert.equal(r.ok, false);
  assert.match(r.error, /engine failed/);
  assert.deepEqual(r.partial, ["Partial"]);
  assert.match(r.error, /It left Partial in the scene, not complete\./); // what an AI app is told
});

test("a failure before anything was made keeps its message; a run that succeeds is unchanged", async () => {
  const a = setup(async () => { throw new Error("no contacts"); });
  const r = await runGuided({ tool: a.tool, value: "X", ctx: {}, getApi: a.api, ...quick });
  assert.equal(r.ok, false);
  assert.match(r.error, /no contacts/);
  assert.equal(r.partial, undefined);
  const b = setup(async (st) => { st.surfaces = [{ id: "s2", name: "Base of OB" }]; });
  const ok = await runGuided({ tool: b.tool, value: "X", ctx: {}, getApi: b.api, ...quick });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.built, ["Base of OB"]);
});
