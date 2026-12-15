// TASKS.csv #5149 (Codex audit 40, GS-486) — for six samples Mean + 2 SD (log) has no value (fewer than MIN_N_ROBUST), and thresholdUnreachable
// is false for a missing value, so a rule picked by hand passed the Save check and wrote an empty threshold. A rule now needs a finite value in
// every population it would be saved for (missingThresholdIn), in the pane and the AI app's set_threshold alike. Synthetic values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setThreshold } from "../src/lib/mcpGeo.js";
import { missingThresholdIn } from "../src/lib/thresholds.js";

const sample = (i, medium, v) => ({ sample_id: `S-${medium}-${i}`, x: i * 10, y: medium === "soil" ? 0 : 500, medium, values: { Cu: v } });
const save = (surfaceSamples, rule) => {
  let list = [];
  const st = { surfaceSamples, surfaceElements: [{ symbol: "Cu", unit: "ppm" }], geochemThresholds: [], setGeochemThresholds: (f) => { list = f(list); } };
  return { r: setThreshold({ element: "Cu", source: "surface", rule }, st), list };
};

test("six samples: Mean + 2 SD (log) has no value and is not saved", () => {
  const six = [12, 18, 25, 31, 44, 60].map((v, i) => sample(i, "soil", v));
  const { r, list } = save(six, "mean2sd");
  assert.equal(r.ok, false);
  assert.equal(list.length, 0);
});

test("mixed population sizes: a rule missing for the small population is refused, a rule every population has is saved", () => {
  const soil = [10, 12, 15, 18, 22, 25, 30, 35, 41, 50, 62, 80].map((v, i) => sample(i, "soil", v));
  const stream = [14, 20, 26, 33, 47, 70].map((v, i) => sample(i, "stream", v));
  const refused = save([...soil, ...stream], "mean2sd");
  assert.equal(refused.r.ok, false);
  assert.match(refused.r.error, /'stream'/);
  const ok = save([...soil, ...stream], "p90");
  assert.equal(ok.r.ok, true);
  assert.ok(Object.values(ok.list[0].values).every(Number.isFinite));
});

test("missingThresholdIn lists the populations without a finite value; the pane's Save reads it", () => {
  const pops = [{ key: "a", cand: { values: { mean2sd: 40 } } }, { key: "b", cand: { values: { mean2sd: null } } }];
  assert.deepEqual(missingThresholdIn(pops, "mean2sd").map((p) => p.key), ["b"]);
  assert.match(readFileSync(new URL("../src/components/ThresholdToolkit.jsx", import.meta.url), "utf8"), /const chosenUnusable = method \? unreachableIn\(method\)\.length > 0 \|\| missingThresholdIn\(pops, method\)\.length > 0 : true;/);
});
