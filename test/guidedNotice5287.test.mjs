// TASKS.csv #5287 — a modelling run's failure is now a describeError notice (#5214): its line says what failed and how to go on, and the
// engine's own words sit behind More. The AI app's door (runGuided, "Nothing was built: …", #3932) passes on the run's message word for
// word, so it reads the details too. Mock runner, synthetic names.
import test from "node:test";
import assert from "node:assert/strict";
import { runGuided } from "../src/modules/viewer/guided/guidedRun.js";
import { describeError } from "../src/lib/describeError.js";
import { runFailure } from "../src/lib/runFailure.js";

const quick = { sleep: () => Promise.resolve(), settingsWaitMs: 100, quietMs: 50, runWaitMs: 2000 };

test("#5287 nothing built after a failure notice: the AI app is told the line and the engine's words", async () => {
  const notices = [];
  const tool = { feed: () => null, check: () => null, auto: () => ({ ok: true, values: {}, reasons: [], notes: [] }), prepare: () => {}, ready: () => true, notes: () => [],
    run: async () => { notices.push(describeError(runFailure("Stack model failed.", new Error("GeoStrix's Python engine isn't reachable (not started, still starting, or blocked)")))); } };
  const r = await runGuided({ tool, value: "X", ctx: {}, getApi: () => ({ surfaces: [], busy: false }), getNotices: () => notices, ...quick });
  assert.equal(r.ok, false);
  assert.match(r.error, /^Nothing was built: Stack model failed\. Click Py in the status bar\. /);
  assert.match(r.error, /isn't reachable \(not started, still starting, or blocked\)/);
});
