// TASKS.csv #5344 — the P10 - P90 range of a geoML grade run: a second prediction, asked for by a tick (add-on 0.1.9); what was made before says it is too narrow.
// Synthetic data only. The range against a known truth, and the grade the same to the last digit: addons/geoml/tests/test_range.py (needs geoML).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isNarrowRange, RANGE_METHOD } from "../src/lib/geomlRange.js";
import { withRange } from "../src/lib/geomlClip.js";
import { gradeShells, rangeExtraSeconds } from "../src/lib/geomlBodies.js";
import { newResult, setResult, getResult, clearResult, addGroup, extendResult } from "../src/lib/geomlResult.js";
import { addonCanRange } from "../src/lib/geomlAddon.js";

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const P = { tool: "geoML grade model", element: "Cu", unit: "%" };

test("#5344 a spread or a P10 / P90 shell made before is too narrow; the grade, its shell, the rock model and new ranges are not", () => {
  const spread = { name: "geoML — Cu P90 − P10 from 50 simulations", source: "geoml", params: { ...P, value: "P90 - P10 of 50 simulations" } };
  const shell = (shellOf, more = {}) => ({ name: "geoML — Cu ≥ 1 % shell", type: "mineralization_envelope", params: { ...P, tool: "geoML grade shell", shellOf, ...more } });
  assert.equal(isNarrowRange(spread), true);
  assert.equal(isNarrowRange({ ...spread, params: undefined }), true, "saved before geoML models kept their parameters");
  assert.equal(isNarrowRange(shell("P10 of 50 simulations")), true);
  assert.equal(isNarrowRange(shell("P90 of 100 simulations")), true);
  for (const ok of [{ ...spread, params: { ...spread.params, rangeMethod: RANGE_METHOD } }, shell("P90 of 50 simulations", { rangeMethod: RANGE_METHOD }), shell("predicted grade"),
    { name: "geoML — Cu", source: "geoml", params: { ...P, value: "predicted grade (back-transformed mean)" } }, { name: "geoML — P(DACT)", source: "geoml" }, { name: "Shell", params: { tool: "Grade shell" } }, {}, null]) assert.equal(isNarrowRange(ok), false, JSON.stringify(ok));
});

const blocks = () => { const b = { cell: 10, x: [], y: [], z: [], prediction: [], p10: [], p90: [] };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) for (let k = 0; k < 9; k++) { const g = 6 - Math.hypot(i - 4, j - 4, k - 4); b.x.push(i * 10); b.y.push(j * 10); b.z.push(k * 10); b.prediction.push(g); b.p10.push(g - 0.1); b.p90.push(g + 0.1); }
  return b; };

test("#5344 the range job's P10 and P90 replace the narrow ones on the same blocks; the grade is untouched; other blocks are refused", () => {
  const b = blocks(), r = { ...b, prediction: null, p10: b.prediction.map((v) => v - 1.5), p90: b.prediction.map((v) => v + 1.5) }, w = withRange(b, r);
  assert.equal(w.prediction, b.prediction); assert.equal(w.p10, r.p10); assert.equal(w.p90, r.p90);
  assert.throws(() => withRange(b, { ...r, cell: 20 })); assert.throws(() => withRange(b, { ...r, x: [...b.x].reverse() })); assert.throws(() => withRange(b, { ...r, p90: undefined }));
  assert.throws(() => withRange(b, { ...r, x: b.x.slice(1), y: b.y.slice(1), z: b.z.slice(1), p10: r.p10.slice(1), p90: r.p90.slice(1) }));
  const both = gradeShells(w, { cutoffs: [3], bands: true, mean: false }), all = gradeShells(w, { cutoffs: [3], bands: true });
  assert.deepEqual(both.map((s) => s.kind), ["p10", "p90"]);
  assert.deepEqual(both.map((s) => s.body.volumeM3), all.slice(1).map((s) => s.body.volumeM3));
  assert.ok(both[0].body.volumeM3 < all[0].body.volumeM3 && all[0].body.volumeM3 < both[1].body.volumeM3);
  assert.equal(gradeShells(b, { cutoffs: [3] })[0].body.volumeM3, all[0].body.volumeM3, "the mean shell does not depend on the range");
});

test("#5344 the range joins the grade's result, whose added groups stay added; a result closed meanwhile leaves the range alone", () => {
  const R = newResult("Cu grade (fast)", "grade"); R.voxel("blocks", { name: "grade" }); R.line("blocks"); setResult(R.done());
  let n = 0; addGroup("blocks", { addSurface: () => "s", addVoxelModel: () => "v" + ++n });
  const L = newResult("Cu grade (fast)", "grade"); L.voxel("range", { name: "spread" }); L.surface("range", { name: "P10" }); L.line("P90 − P10");
  extendResult(R.res.id, L.done());
  let g = getResult();
  assert.deepEqual(g.groups.map((x) => [x.key, x.count]), [["blocks", 1], ["range", 2]]); assert.deepEqual(g.lines, ["blocks", "P90 − P10"]); assert.ok(g.added.blocks && !g.added.range);
  clearResult(); extendResult(R.res.id, L.done()); g = getResult();
  assert.deepEqual(g.groups.map((x) => x.key), ["range"]); clearResult();
});

test("#5344 the tick needs add-on 0.1.9 (or a development copy)", () => {
  assert.deepEqual([null, { version: "0.1.8" }, { version: "0.1.9" }, { version: "0.1.10" }, { version: "0.2.0" }, { version: "0.1.8", dev: true }].map(addonCanRange), [false, false, true, true, true, true]);
  assert.ok(rangeExtraSeconds(92120, 100) > 90 && rangeExtraSeconds(92120, 50) < 65);
});

test("#5344 the grade's job is the same with the tick on or off, its own P10 / P90 are not used, and a failed range keeps the grade", () => {
  const p = read("src/components/PredictivePanel.jsx"), grade = p.slice(p.indexOf("const runGrade = "), p.indexOf("const box = {"));
  assert.match(p, /const \[rangeTick, setRangeTick\] = useState\(false\)/, "off by default");
  assert.equal(/gradeParams[^\n]*range/i.test(grade.split("await again(")[0].replace(/\/\/.*/g, "")), false, "nothing about the range in the grade's own job");
  assert.match(grade, /await again\(\{ range_only: true \}/);
  assert.equal(/\bb\.p[19]0/.test(grade), false);
  assert.ok(grade.indexOf("setResult(R.done())") < grade.indexOf("await again("), "the grade is in the Result before the range starts");
  assert.match(grade, /\} catch \(e\) \{\n\s+if \(isProjectGone\(e\)\) throw e;\n\s+if \(e\.message === "Cancelled\."\) rangeNote/);
  const m = read("addons/geoml/geostrix_geoml/models.py"), s = read("addons/geoml/geostrix_geoml/server.py");
  assert.match(m, /"grade": \{[^}]*"range_only"/); assert.match(m, /^FULL_VARIANCE = False/m); assert.match(s, /"grade_range"/);
  for (const f of ["src/modules/GeophysicsModule.jsx", "src/modules/viewer/ModelCardParts.jsx", "src/modules/viewer/SidePanelModel.jsx"]) assert.match(read(f), /<NarrowRangeNote of=/, f);
});
