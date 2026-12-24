// TASKS.csv #1431 — an inversion's or forward model's fit ("Did it fit?") vanished on any pane switch: the result was the
// panel's own useState. It is kept per project now (keptState), written to the run's own project even when the pane closed first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keptIn } from "../src/lib/keptState.js";

const src = readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the last result is kept state, not the panel's own", () => {
  assert.match(src, /const lastResult = useKeptResult\(keptScope, "inversion\.lastResult"\);/);
  assert.ok(!/const \[lastResult, setLastResult\] = useState\(/.test(src));
  assert.match(src, /const setLastResult = \(v, scope = keptScope\) => setKept\(scope, "inversion\.lastResult", v\);/);
});

test("a pane opened again picks up a run that finished while it was closed", () => {
  // #5476: every write is heard (useKeptResult), so no effect has to guess when to look again
  assert.ok(!src.includes("setLastResultState"));
  const jobs = readFileSync(new URL("../src/lib/inversionJobs.js", import.meta.url), "utf8");
  assert.match(jobs, /onDone\?\.\(r\.data, job\);[\s\S]{0,450}emit\(\);/);
});

test("keptIn: one project's result does not show in another's", () => {
  keptIn("t1431:a").set("inversion.lastResult", { id: 1 });
  assert.equal(keptIn("t1431:b").get("inversion.lastResult"), undefined);
  assert.deepEqual(keptIn("t1431:a").get("inversion.lastResult"), { id: 1 });
});
