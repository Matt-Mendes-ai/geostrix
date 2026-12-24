// TASKS.csv #5525 — a base-of-cover run: the cover keeps its colour in the predicted map (a grey band under the ground on sections), and its section fill names it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { slabUnitAt } = await import("../src/lib/modelSection.js");

test("the predicted map does not paint a base run's cover grey", () => {
  const s = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  assert.match(s, /\.\.\.\(baseRun \? \[\] : \[\[aboveLabel, /);
});

test("above a base the slab fill reads the cover, below it nothing", () => {
  const block = { extent: [0, 10, 0, 10, 0, 10], labels: ["LAT", null] };
  const at = slabUnitAt({ nx: 2, ny: 2, xmin: 0, ymax: 10, cellX: 5, cellY: 5, tops: [Float32Array.of(5, 5, 5, 5)] }, block);
  assert.equal(at(5, 5, 8), "LAT");
  assert.equal(at(5, 5, 2), null);
});
