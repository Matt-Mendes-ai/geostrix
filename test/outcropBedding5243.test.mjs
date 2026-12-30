// TASKS.csv #5243 — the Strat. stack left outcrop bedding stations out without a word (folded synthetic case: 12 stations, an identical
// result). The run now says how many were left out and why. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { outcropBeddingRows } from "../src/lib/viewer/outcropBedding.js";

const row = (station, cls, dip, dipDir, x = 600100, y = 6200100) => ({ station, cls, type: cls, dip, dipDir, strike: (dipDir + 270) % 360, x, y, z: 450 });

test("#5243 outcrop bedding rows: bedding with a position and an attitude, from every set", () => {
  const sets = [
    { name: "stations A", rows: [row("ST-01", "bedding", 20, 90), row("ST-02", "fault", 80, 10), row("ST-03", "bedding", 35, 270)] },
    { name: "stations B", visible: false, rows: [row("ST-04", "bedding", 15, 180), row("ST-05", "bedding", null, 180), row("ST-06", "bedding", 15, 180, NaN)] },
    { name: "empty" }, null,
  ];
  assert.deepEqual(outcropBeddingRows(sets).map((r) => r.station), ["ST-01", "ST-03", "ST-04"]);
  assert.deepEqual(outcropBeddingRows(undefined), []);
});

test("#5243 the stack run says how many outcrop bedding measurements it left out", () => {
  const runs = readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8");
  const key = "{n} of {all} outcrop bedding measurement(s), those near the stack's holes, helped find folds and their axis; none are in the surfaces.";
  const at = runs.indexOf("outcropBeddingRows(surfaceStructures)");
  assert.ok(at > runs.indexOf("const runStackModel"), "said by the stack run");
  assert.ok(runs.indexOf(key, at) > at);
  assert.match(readFileSync(new URL("../src/modules/viewer/useModelling.js", import.meta.url), "utf8"), /surfaceStructures: store\.surfaceStructures/);
  for (const l of ["es", "pt", "fr", "ar"]) assert.ok(key in JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")), l);
});
