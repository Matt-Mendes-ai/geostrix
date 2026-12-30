// TASKS.csv #4831 — a package is solved as one group, so "offsets this unit and below" can only start at a package's top unit. Made-up units.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { faultFromIndex, packageStarts, surfacePackages } from "../src/lib/viewer/stackPackages.js";

const specs = (breaks) => ["cover", "older", "deep"].map((meshName, i) => ({ meshName, ...(breaks ? { package: surfacePackages(3, new Set(breaks))[i] } : {}) }));

test("#4831 inside a package: blocked, naming the unit it shares with", () => {
  const s = specs([0]); // cover + older (the top under the unconformity) | deep
  assert.deepEqual(faultFromIndex(s, s[1], "erode"), { blocked: "cover" });
  assert.deepEqual(faultFromIndex(s, s[2], "erode"), { from: 2 });
  assert.deepEqual(faultFromIndex(s, s[0], "erode"), { from: 0 });
});

test("#4831 no packages: an erosional stack starts anywhere; a conformable one is offset whole", () => {
  const s = specs(null);
  assert.deepEqual(faultFromIndex(s, s[1], "erode"), { from: 1 });
  assert.deepEqual(faultFromIndex(s, s[1], "onlap"), { from: 0 });
  assert.deepEqual(faultFromIndex(s, undefined, "erode"), { from: 0 });
});

test("#4831 the selector offers package tops only", () => {
  assert.deepEqual([...packageStarts(["a", "b", "c", "d"], ["b"])], ["a", "d"]);
  assert.deepEqual([...packageStarts(["a", "b", "c"], ["a"])], ["a", "c"]);
  assert.deepEqual([...packageStarts(["a", "b", "c"], [])], ["a", "b", "c"]);
  assert.deepEqual([...packageStarts(["a", "b", "c"], ["b"])], ["a", "b", "c"]); // a break under the last unit makes no package
  const pane = readFileSync(new URL("../src/modules/viewer/panes/StackPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /disabled=\{!starts\.has\(u\)\}/);
  const run = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(run, /faultStart\(\{ units: unitNamesAll, of: specKey, specs, from: cfg\.from, relation: stackRelation \}\)/);
  assert.match(run, /if \(blockedFaults\.length\) \{/);
});
