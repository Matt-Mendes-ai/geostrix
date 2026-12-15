// TASKS.csv #5103 (audit GS-449) — hung by collar elevation, a hole with none is set apart and named, not drawn level with the highest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { composeStripLogs } from "../src/lib/multiStripLog.js";

const opts = (zs) => ({
  collars: zs.map((z, i) => ({ hole_id: `H${i}`, z, length: 50 })),
  layers: { litho: zs.map((_, i) => ({ hole_id: `H${i}`, from: 0, to: 50, value: "BAS" })) },
});

test("#5103 no elevation: last, after a rule, and named; 0 is an elevation", () => {
  const r = composeStripLogs(["H0", "H1", "H2"], opts([100, null, 0]), { align: "rl", pxPerMeter: 2 });
  assert.deepEqual(r.holes.map((h) => [h.holeId, h.y]), [["H0", 0], ["H2", 200], ["H1", 0]]);
  assert.deepEqual(r.unhung, ["H1"]);
  assert.match(r.note, /H1/);
  assert.match(r.svg, /stroke-dasharray/);
});

test("#5103 by depth nothing is set apart", () => {
  const r = composeStripLogs(["H0", "H1"], opts([100, null]), { align: "depth", pxPerMeter: 2 });
  assert.deepEqual(r.holes.map((h) => h.holeId), ["H0", "H1"]);
  assert.deepEqual(r.unhung, []);
  assert.doesNotMatch(r.svg, /stroke-dasharray="6/);
});

test("#5103 an elevation the import assumed (median, 0 m) is not hung on; a terrain height is", () => {
  const o = opts([100, 90, 80, 70]);
  o.collars[1].zAssumed = "median";
  o.collars[2].zAssumed = "terrain";
  o.collars[3].zAssumed = "zero";
  const r = composeStripLogs(["H0", "H1", "H2", "H3"], o, { align: "rl", pxPerMeter: 2 });
  assert.deepEqual(r.holes.map((h) => [h.holeId, h.y]), [["H0", 0], ["H2", 40], ["H1", 0], ["H3", 0]]);
  assert.deepEqual(r.unhung, ["H1", "H3"]);
});
