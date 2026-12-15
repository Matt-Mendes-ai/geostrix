// TASKS.csv #5178-#5180 (Codex audit 42, GS-513 to GS-515) — the calibration over drilled results: a result belongs to one link and one forecast
// (#5178), the banner counts only the grade model and composite length on screen (#5179), and a drilled hole counts once however many plans point at it (#5180).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activeActual, predictionId } from "../src/lib/drillPlanner/predictionInputs.js";
import { calibration } from "../src/lib/drillPlanner/adaptive.js";

const pred = (over = {}) => ({ date: "2026-12-01T00:00:00Z", stamp: "s1", element: "Au", step: 2, beyond: false, ...over });
const plan = (id, link, over = {}) => {
  const prediction = pred(over.prediction);
  return { id, asDrilledHoleId: link, prediction, actual: { date: "2026-12-02T00:00:00Z", pred: predictionId(prediction), element: prediction.element, hole: link, gt: 5, where: "inside", ...over.actual } };
};

test("#5178: an unlink, a relink, a revised forecast or a failed comparison leaves the old result unused", () => {
  const h = plan("p1", "H");
  assert.equal(activeActual(h)?.gt, 5, "linked and compared: shown");
  assert.equal(activeActual({ ...h, asDrilledHoleId: null }), null, "unlinked");
  assert.equal(activeActual({ ...h, asDrilledHoleId: "" }), null, "unlinked (empty)");
  assert.equal(activeActual({ ...h, asDrilledHoleId: "K" }), null, "relinked to K before a comparison: H's result is not shown against K");
  assert.equal(activeActual({ ...h, asDrilledHoleId: "H" })?.gt, 5, "linked back to H (Undo): the result of H against this forecast is valid again");
  assert.equal(activeActual({ ...h, prediction: pred({ stamp: "s2" }) }), null, "the forecast was made again");
  assert.equal(activeActual({ ...h, prediction: pred({ element: "Cu" }) }), null, "another element");
  assert.equal(activeActual({ ...h, prediction: { ...pred(), beyond: true } }), null, "beyond the drilling");
  assert.equal(activeActual({ ...h, prediction: null }), null, "no forecast");
  assert.equal(activeActual({ ...h, actual: null }), null);
});

test("#5178: a numeric hole id is the same link as its text, and a result saved before `pred` was kept is read by collar and element", () => {
  const h = plan("p1", "7");
  assert.equal(activeActual({ ...h, asDrilledHoleId: 7 })?.gt, 5);
  const legacy = { ...h, actual: { ...h.actual, pred: undefined } };
  assert.equal(activeActual(legacy)?.gt, 5);
  assert.equal(activeActual({ ...legacy, asDrilledHoleId: "8" }), null);
});

test("#5179: Au on screen: one inside Au result and eight below-range Cu results are 1 of 1, not an overconfident 1 of 9", () => {
  const holes = [plan("a", "H1")];
  for (let i = 0; i < 8; i++) holes.push(plan("c" + i, "C" + i, { prediction: { element: "Cu" }, actual: { where: "below" } }));
  const old = calibration(holes.map((h) => h.actual));
  assert.deepEqual([old.n, old.inside, old.overconfident], [9, 1, true], "the pooled count the audit saw");
  const au = calibration(holes.map((h) => activeActual(h, { element: "Au", step: 2 })));
  assert.deepEqual([au.n, au.inside, au.overconfident], [1, 1, false]);
  const cu = calibration(holes.map((h) => activeActual(h, { element: "Cu", step: 2 })));
  assert.deepEqual([cu.n, cu.below, cu.overconfident], [8, 8, true]);
});

test("#5179: another composite length, or a forecast made again, is not counted", () => {
  const a = plan("a", "H1"), b = plan("b", "H2", { prediction: { step: 5 } }), c = plan("c", "H3", { prediction: { stamp: "s2" } });
  assert.equal(calibration([a, b, c].map((h) => activeActual(h, { element: "Au", step: 2 }))).n, 2, "the 5 m forecast is left out; the stamp is not part of the scope");
  assert.equal(activeActual({ ...c, prediction: pred({ stamp: "s3" }) }, { element: "Au", step: 2 }), null, "but its own result goes when its forecast is revised");
});

test("#5180: two plans linked to one collar are one drilled hole; the later result stands", () => {
  const a = plan("a", "H", { actual: { date: "2026-12-02T00:00:00Z", where: "below" } });
  const b = plan("b", "H", { actual: { date: "2026-12-03T00:00:00Z", where: "inside" } });
  const cal = calibration([a.actual, b.actual]);
  assert.deepEqual([cal.n, cal.inside, cal.below], [1, 1, 0]);
  const two = calibration([a, b, plan("c", "K")].map((h) => h.actual));
  assert.equal(two.n, 2, "H and K");
  assert.equal(calibration([null, undefined, { where: "none", hole: "H" }, { where: "inside" }]).n, 1, "a result with no collar is kept, one with no like-for-like depths is not");
});

test("#5178-#5180: the panel, the planned-hole lines and the AI-app tools read results only through activeActual", () => {
  const panel = readFileSync(new URL("../src/components/ProbableGradePanel.jsx", import.meta.url), "utf8");
  const parts = readFileSync(new URL("../src/components/PlannedHoleParts.jsx", import.meta.url), "utf8");
  const mcp = readFileSync(new URL("../src/lib/drillPlanner/mcpPlanner.js", import.meta.url), "utf8");
  assert.match(panel, /calibration\(plannedHoles\.map\(\(h\) => activeActual\(h, \{ element: source\?\.element, step \}\)\)\)/);
  assert.match(panel, /pred: predictionId\(h\.prediction\)/);
  assert.doesNotMatch(parts, /hole\.actual\b/);
  assert.doesNotMatch(mcp, /\b(?:h|planned)\??\.actual\b/);
  assert.match(mcp, /activeActual\(h, \{ element: p\.element \}\)/);
});
