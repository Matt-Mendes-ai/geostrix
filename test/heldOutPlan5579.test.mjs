// TASKS.csv #5579 / #5580 (Codex Predictive review ML01, ML02) — the held-back test is planned from the training holes alone, and its sentence names the
// holes held back (it gave the holes that could have been: 'On 3 of 12 held-back holes' with 3 held back and all 3 scored). Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { heldOutSplit, heldOutPlan, heldOutRequest, heldOutDistance } from "../src/lib/geomlHoldout.js";
import { planDomain } from "../src/lib/geomlPlan.js";
import { desurveyHole, pointOnTrace } from "../src/lib/desurvey.js";

const id = (i) => `DH-${String(i + 1).padStart(2, "0")}`;
const Q = { targets: new Set(["T"]), exclude: new Set(["OB"]), trainSpacing: 5, inducingSpacing: 40, iterations: 10 };
// 24 holes 5 m apart, 2 km deep, two of them (4 and 5) 4 km away: over the point budget, so the run is sized
const collars = Array.from({ length: 24 }, (_, i) => ({ hole_id: id(i), x: i === 3 ? 4000 : i === 4 ? 4050 : i * 5, y: 0, z: 0, dip: 90, azimuth: 0, length: 2000 }));
const cuts = (i) => i < 4 || (i >= 6 && i <= 11);
const logs = (depth4 = 2000, unit4 = true) => collars.map((c, i) => ({ hole_id: c.hole_id, from: 0, to: i === 3 ? depth4 : 2000, value: cuts(i) && (i !== 3 || unit4) ? "T" : "O" }));
const plan = (iv, held) => heldOutPlan({ ...Q, collars, intervals: iv }, held);
const settings = (p) => ({ train: [...p.train].sort(), test: [...p.test].sort(), s: p.plan.trainSpacing, i: p.plan.inducingSpacing, dense: p.plan.denseOn });

test("the split is the add-on's: every 4th logged hole by id, apart for holes with and without the unit", () => {
  const s = heldOutSplit({ ...Q, collars, intervals: [...logs(), { hole_id: "DH-99", from: 0, to: 9, value: "T" }] }); // no collar: not eligible
  assert.equal(s.withUnit.length, 10); assert.equal(s.without.length, 14);
  assert.deepEqual([...s.held], ["DH-04", "DH-10", "DH-14", "DH-18", "DH-22"]);
  const py = fs.readFileSync(new URL("../addons/geoml/geostrix_geoml/models.py", import.meta.url), "utf8");
  assert.match(py, /return with_unit, without, set\(with_unit\[3::4\]\) \| set\(without\[3::4\]\)/);
  assert.equal(heldOutSplit({ ...Q, collars, intervals: collars.map((c) => ({ hole_id: c.hole_id, from: 0, to: 5, value: "OB" })) }).held.size, 0); // left-out codes only
});

test("changing only a held-back hole's log leaves the training plan as it was, though it moves the run's own", () => {
  const run = (iv) => planDomain({ ...Q, collars, intervals: iv }), held = heldOutSplit({ ...Q, collars, intervals: logs() }).held;
  assert.notEqual(run(logs()).trainSpacing, run(logs(1000)).trainSpacing); // what the test used to train with
  const base = settings(plan(logs()));
  assert.deepEqual(settings(plan(logs(1000))), base);
  assert.deepEqual(settings(plan(logs(2000, false), held)), base); // its unit gone: the same split, the same plan (DH-05, its neighbour, included or not alike)
  assert.notEqual(run(logs()).nHoles, run(logs(2000, false)).nHoles);
  assert.ok(![...held].some((h) => base.train.includes(h)));
});

test("a run within budget trains the test on every other hole with the quality's own spacing", () => {
  const iv = collars.flatMap((c, i) => [{ hole_id: c.hole_id, from: 0, to: 20, value: "O" }, { hole_id: c.hole_id, from: 20, to: 40, value: cuts(i) ? "T" : "O" }]);
  const p = plan(iv);
  assert.deepEqual([p.plan.trainSpacing, p.plan.inducingSpacing, p.train.size, p.test.size], [5, 40, 19, 5]);
  assert.equal(heldOutPlan({ ...Q, collars: collars.slice(0, 3), intervals: iv.slice(0, 6) }), null); // nothing to hold back
});

test("the request carries the test's plan, and the holes the run itself left out", () => {
  const p = plan(logs()), sent = collars.filter((c) => c.hole_id !== "DH-05" && c.hole_id !== "DH-10");
  const iv = logs(), holes = (ids) => ({ collars: collars.filter((c) => ids.has(c.hole_id)), survey: [] });
  const r = heldOutRequest({ ...p, train: new Set([...p.train, "DH-05"]), test: new Set(["DH-10"]) }, { collars: sent }, holes, iv);
  assert.equal(r.held, 5); assert.equal(r.train_spacing, p.plan.trainSpacing);
  assert.deepEqual(r.extra.collars.map((c) => c.hole_id), ["DH-05", "DH-10"]);
  assert.deepEqual(r.extra.intervals.map((x) => x.hole_id), ["DH-05", "DH-10"]);
  assert.equal(heldOutRequest(p, { collars }, holes, iv).extra, undefined);
});

test("the distance to the nearest trained hole: between the logged parts of the traces, the middle hole's", () => {
  const near = (test, train, cs = collars, iv = logs()) => heldOutDistance({ test, train, intervals: iv, collars: cs, survey: [], desurveyHole, pointOnTrace, method: "minimumCurvature" });
  assert.ok(Math.abs(near(["DH-10", "DH-14", "DH-18"], ["DH-09", "DH-13", "DH-19"]) - 5) < 1e-6);
  // two holes from one pad: the collars touch, the holes part at depth
  const fan = [{ hole_id: "A", x: 0, y: 0, z: 0, dip: 90, azimuth: 0, length: 200 }, { hole_id: "B", x: 0, y: 0, z: 0, dip: 45, azimuth: 90, length: 200 }];
  const d = near(["B"], ["A"], fan, [{ hole_id: "A", from: 0, to: 200, value: "T" }, { hole_id: "B", from: 0, to: 200, value: "T" }]);
  assert.ok(d > 60 && d < 80, String(d));
  assert.equal(near(["DH-10"], ["none"]), null);
});

test("the panel: an add-on that cannot read the plan is not sent it, and the sentence names the holes held back", () => {
  const s = fs.readFileSync(new URL("../src/components/PredictivePanel.jsx", import.meta.url), "utf8"), srv = fs.readFileSync(new URL("../addons/geoml/geostrix_geoml/server.py", import.meta.url), "utf8");
  assert.match(s, /!addonHas\(health, "held_out_plan"\)\) \{ params = \{ \.\.\.params \}; delete params\.held_out_plan; \}/);
  assert.match(srv, /FEATURES = \[[^\]]*"held_out_plan"/);
  assert.match(s, /tr\("Tested on \{k\} of \{h\} held-back holes \(\{n\} in the model\): [^"]*", \{ k: ho\.holes_scored \?\? ho\.holes_left_out [^}]*h: ho\.holes_left_out, n: ho\.holes,/);
  assert.doesNotMatch(s, /On \{k\} of \{n\} held-back/);
  assert.match(s, /own_plan \? heldOutSplit\(|&& !ho\.own_plan \? heldOutSplit\(/);
});
