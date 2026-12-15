// TASKS.csv #5124 (Codex audit 39, GS-461), #5125 (GS-462), #5126 (GS-463), #5132 (GS-469) and #5133 (GS-470) — the adaptive loop: a re-run's
// comparison of designs, the drilled result against its forecast, and the as-drilled link offered. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { asDrilledOffers, compareToActual, calibration, whatChanged } from "../src/lib/drillPlanner/adaptive.js";

const rules = { cutoff: 1, minLength: 1, maxInternalDilution: 2 };
const pred = (o = {}) => ({ step: 2, rules, gt: [0, 5, 10], ...o });

test("#5125: a 1 m interval at grade 6 is 6 wherever it sits; a 2 m interval starting at 1 m is 12 over 1-3 m", () => {
  const p = pred({ gt: [0, 5, 100] });
  assert.equal(compareToActual(p, [{ from: 0, to: 1, value: 6 }]).gt, 6, "0-1 m was 12");
  assert.equal(compareToActual(p, [{ from: 1, to: 2, value: 6 }]).gt, 6, "1-2 m was 0");
  const r = compareToActual(p, [{ from: 1, to: 3, value: 6 }]);
  assert.equal(r.gt, 12); assert.deepEqual([r.best.from, r.best.to], [1, 3], "it was 2-4 m");
  // partial composites either side of a gap are bridged by their own lengths: 1 m at 6, a 1 m gap, 1 m at 6
  const g = compareToActual(p, [{ from: 0, to: 1, value: 6 }, { from: 2, to: 3, value: 6 }]);
  assert.equal(g.gt, 12); assert.equal(g.best.length, 3);
});

test("#5126: the forecast's own depths decide: an extension, an early stop and a gap in coverage are said apart", () => {
  // forecast 0-10 m, grade x length 0-10
  const p = pred({ lengthM: 10, band: { md: [1, 3, 5, 7, 9] }, gt: [0, 5, 10] });
  const ext = compareToActual(p, [{ from: 0, to: 2, value: 1 }, { from: 10, to: 12, value: 9 }]);
  assert.equal(ext.gt, 2, "the 10-12 m extension at 9 does not set the value");
  assert.equal(ext.where, "inside"); assert.equal(ext.extension, 2); assert.equal(ext.short, 0);
  // an early stop: 6 m of 10 drilled, a result inside the range is not a comparison, one already above it still is
  const early = compareToActual(p, [{ from: 0, to: 6, value: 1.5 }]);
  assert.equal(early.short, 4); assert.equal(early.where, "none");
  assert.equal(compareToActual(p, [{ from: 0, to: 6, value: 9 }]).where, "above");
  // results confined to a gap in the forecast's coverage (4-6 m beyond the drilling)
  const gap = pred({ lengthM: 10, band: { md: [1, 3, 7, 9] }, gt: [1, 5, 10] });
  const none = compareToActual(gap, [{ from: 4, to: 6, value: 9 }, { from: 0, to: 0.5, value: 0.1 }, { from: 6, to: 10, value: 0.1 }]);
  assert.equal(none.gt, 0); assert.equal(none.where, "below", "its covered metres are low");
  assert.equal(compareToActual(gap, [{ from: 4, to: 6, value: 9 }]).where, "none", "only the gap drilled: nothing to compare");
  // a forecast restricted to a target: the metres outside it are a boundary, not part of an intercept
  const tgt = pred({ lengthM: 10, band: { md: [5, 9] }, inside: [[4, 6], [8, 10]], rules: { cutoff: 1, minLength: 6, maxInternalDilution: 2 }, gt: [0, 5, 10] });
  assert.equal(compareToActual(tgt, [{ from: 4, to: 10, value: 5 }]).gt, 0, "4 m in two windows is not a 6 m intercept");
  // calibration leaves a result that could not be compared out
  const c = calibration([{ where: "inside" }, { where: "none" }, { where: "below" }, null]);
  assert.equal(c.n, 2); assert.equal(c.inside, 1);
});

test("#5124: a changed length, elevation or bend is a different design, not 'still suggested'", () => {
  const base = { id: "h", name: "P1", x: 0, y: 0, z: 500, azimuth: 90, dip: -60, length: 100 };
  const same = { id: "c", order: 1, x: 0.4, y: 0, z: 500.3, azimuth: 90.1, dip: -60, length: 101 };
  assert.equal(whatChanged([base], [same]).keep.length, 1, "within the tolerances");
  for (const [what, c] of [["length", { ...same, length: 300 }], ["elevation", { ...same, z: 1000 }], ["drift", { ...same, drift: 15 }], ["lift", { ...same, lift: 2 }]]) {
    const w = whatChanged([base], [c]);
    assert.equal(w.keep.length, 0, what); assert.equal(w.drop.length, 1, what); assert.equal(w.add.length, 1, what);
  }
  assert.equal(whatChanged([{ ...base, drift: 15 }], [same]).keep.length, 0, "a drifted plan against a straight design");
  assert.equal(whatChanged([{ id: "o", name: "OLD", x: 0, y: 0, azimuth: 90, dip: -60 }], [same]).keep.length, 1, "a plan with no elevation or length is compared on what both have");
});

test("#5132: an exact name is reserved across all the plans before any is matched by distance, in either order", () => {
  const H = { id: "h", name: "H", x: 0, y: 0, z: 0, azimuth: 0, dip: -60 }, D = { id: "d", name: "D", x: 0, y: 0, z: 0, azimuth: 0, dip: -60 };
  const collars = [{ hole_id: "D", x: 0, y: 0, z: 0, azimuth: 0, dip: 60 }];
  for (const plans of [[H, D], [D, H]]) {
    const o = asDrilledOffers(plans, collars);
    assert.deepEqual(o.map((x) => [x.holeId, x.collarId, x.by]), [["d", "D", "name"]]);
  }
  // two plans with one name: neither takes the collar by name; they are marked as a tie
  const t = asDrilledOffers([{ ...H, id: "a", name: "X" }, { ...H, id: "b", name: "X" }], [{ hole_id: "X", x: 0, y: 0, z: 0, azimuth: 0, dip: 60 }]);
  assert.equal(t.length, 1); assert.equal(t[0].tied, true);
});

test("#5133: a plan's dip is negative down and a drilled hole's stored dip positive down, never folded; the separation is 3D", () => {
  const down = { id: "p", name: "P", x: 0, y: 0, z: 500, azimuth: 90, dip: -60 };
  const drilledDown = { hole_id: "A", x: 0, y: 0, z: 500, azimuth: 90, dip: 60 }; // 60 below horizontal
  assert.equal(asDrilledOffers([down], [drilledDown]).length, 1, "a valid downward match");
  assert.equal(asDrilledOffers([{ ...down, dip: 60 }], [drilledDown]).length, 0, "a planned +60 (up) is not a hole drilled 60 down");
  assert.equal(asDrilledOffers([down], [{ ...drilledDown, dip: -60 }]).length, 0, "a drilled hole stored 60 up is not a plan 60 down");
  assert.equal(asDrilledOffers([{ ...down, dip: 60 }], [{ ...drilledDown, dip: -60 }]).length, 1, "an uphole match");
  assert.equal(asDrilledOffers([down], [{ ...drilledDown, z: 1000 }]).length, 0, "500 m apart in elevation is another hole");
  assert.equal(asDrilledOffers([down], [{ hole_id: "A", x: 0, y: 0, azimuth: 90, dip: 60 }]).length, 1, "no elevation recorded: plan distance alone");
});
