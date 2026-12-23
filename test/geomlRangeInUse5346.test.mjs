// TASKS.csv #5346 (Matt, 2026-12-23) — a geoML model stores the range it uses, and the distance its blocks were kept within under that name; "trainedRangeM" was
// that distance under a wrong name. Made-up numbers. That in_use equals the model's own range: addons/geoml/tests/test_range_in_use.py (needs geoML).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { rangeParams } from "../src/lib/geomlRange.js";
import { paramRows, rangeNamed } from "../src/lib/paramRows.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";
import { provenanceText } from "../src/lib/modelExport.js";
import { provenanceLines } from "../src/lib/meshExport.js";

const report = { start: 150, trained: 322.4, mid_fct: 0.9, min_fct: 0.8, in_use: [1117.2, 1058.6, 774.9] };
const old = { tool: "geoML grade model", element: "Cu", unit: "%", startingRangeM: 150, trainedRangeM: 322.4, kernel: "exponential" };

test("#5346 the range in use as the add-on sends it; without it, only the distance the blocks were kept within", () => {
  assert.deepEqual(rangeParams(report, 322), { startingRangeM: 150, rangeInUseM: "1117 / 1059 / 775 (longest / middle / shortest axis)", blocksWithinM: 322 });
  for (const r of [{ ...report, in_use: null }, { ...report, in_use: undefined }]) assert.deepEqual(rangeParams(r, 322), { startingRangeM: 150, rangeInUseM: null, blocksWithinM: 322 }, "a fold-following model, or add-on 0.1.9 and before");
  assert.deepEqual(rangeParams(undefined, 400), { startingRangeM: 400, rangeInUseM: null, blocksWithinM: 400 });
});

test("#5346 Parameters used names both, also for a model saved before", () => {
  const rows = (p) => Object.fromEntries(paramRows(p).map((r) => [r.label, r.text]));
  const now = rows({ tool: "geoML grade shell", ...rangeParams(report, 322) }), before = rows(old);
  assert.equal(now["Range in use (m)"], "1117 / 1059 / 775 (longest / middle / shortest axis)"); assert.equal(now["Blocks within (m of a sample)"], "322");
  assert.equal(before["Blocks within (m of a sample)"], "322.400"); assert.ok(!("Range in use (m)" in before) && !("Trained Range M" in before));
  assert.deepEqual(Object.keys(rangeNamed(old)), ["tool", "element", "unit", "startingRangeM", "blocksWithinM", "kernel"]); assert.equal(old.trainedRangeM, 322.4, "the project is not changed");
  assert.equal(rangeNamed(null), null); const p = { a: 1 }; assert.equal(rangeNamed(p), p);
});

test("#5346 no export calls it the trained range: block model, model package, mesh", () => {
  const cells = [{ x: 0, y: 0, z: 0, dx: 10, dy: 10, dz: 10, value: 1 }];
  for (const [params, says] of [[old, /blocksWithinM"?: 322\.4/], [{ ...old, trainedRangeM: undefined, ...rangeParams(report, 322) }, /rangeInUseM"?: "?1117 \/ 1059 \/ 775 \(longest/]]) {
    const model = { name: "geoML — Cu", source: "geoml", cells, params }, t = { adaptive: true, n: 1, sizes: [10], x: { min: 0, max: 1 }, y: { min: 0, max: 1 }, z: { min: 0, max: 1 } };
    for (const text of [blockModelParamLines(model).join("\n"), provenanceText(model, t, [], 26909, []), provenanceLines("geoML — unit body", { ...params, tool: "geoML domain model", element: undefined }).join("\n").replace(/ = /g, ": ")]) {
      assert.match(text, says); assert.doesNotMatch(text, /trainedRange|Trained Range/i);
    }
  }
});

test("#5346 the blocks are still cut at the same distance, and that distance is the one stored", () => {
  const p = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8");
  assert.equal(p.split("...rangeParams(res.range, range)").length, 3);
  assert.match(p, /const range = Math\.round\(res\.range\?\.trained \|\| 400\);/); assert.match(p, /const range = Math\.round\(res\.range\?\.trained \|\| 150\);/);
  assert.doesNotMatch(p, /trainedRangeM|in_use/);
});
