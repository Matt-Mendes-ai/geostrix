// TASKS.csv #5252 — the fold trend offer (#5251) belongs to the last run: a GemPy stack that solved with a bedding girdle offers it; a
// layer-cake (asked for, or switched to by the thin-units question) clears it; a failed or cancelled solve leaves it. Synthetic values only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { nextFoldOffer } from "../src/lib/viewer/foldOffer.js";

const axis = { trend: 0, plunge: 5, n: 40 }, key = "stack:LST|MDS|SST";

test("#5252 the offer follows the run that solved", () => {
  const fresh = nextFoldOffer(null, { key, axis }, true);
  assert.deepEqual(fresh, { key, axis, axialDip: 90, side: 1 });
  const edited = { ...fresh, axialDip: 60, side: -1 };
  assert.equal(nextFoldOffer(edited, { key, axis: { ...axis } }, true), edited, "the same axis again keeps the dip and side the user set");
  assert.deepEqual(nextFoldOffer(edited, { key, axis: { trend: 10, plunge: 5, n: 40 } }, true), { key, axis: { trend: 10, plunge: 5, n: 40 }, axialDip: 90, side: 1 });
  assert.equal(nextFoldOffer(edited, { key, axis }, false), null, "a layer-cake clears it");
  assert.equal(nextFoldOffer(edited, { key, axis: null }, true), null, "no girdle, no offer");
  assert.equal(nextFoldOffer(edited, null, true), null);
});

test("#5252 wiring: set after the solve lands, from the stack's own axis; never before the solve", () => {
  const m = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(m, /if \(stackOpts\.foldOffer && \(cakeRun \|\| res\.ok\)\) setFoldOffer\(\(o\) => nextFoldOffer\(o, stackOpts\.foldOffer, !cakeRun\)\);/, "set from the solve; a layer-cake clears it; a failed solve leaves it");
  // after the run landed in its own project (#3953), never before
  assert.ok(m.indexOf("if (stackOpts.foldOffer && (cakeRun || res.ok))") > m.indexOf("if (!(await landed(job)))"));
  const stack = m.slice(m.indexOf("const runStackModel = async"));
  assert.doesNotMatch(stack.slice(0, stack.indexOf("await runSurfaceStack([...faultSpecs, ...specs]")), /setFoldOffer\(/, "runStackModel no longer sets it before the solve");
  assert.match(stack, /await runSurfaceStack\(\[\.\.\.faultSpecs, \.\.\.specs\], \{[^\n]*foldOffer: \{ key: offerKey, axis: fold\?\.axis \|\| null \}/);
  // the thin-units switch to a layer-cake re-runs with the same options, so it reaches the clear with cakeRun set
  assert.match(m, /return runSurfaceStack\(rawSpecs, \{ \.\.\.stackOpts, engine: "layercake", offerCake: false \}\);/);
});
