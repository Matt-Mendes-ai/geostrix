// TASKS.csv #4235 (Kendal review) — with a terrain, a surface sample whose recorded elevation is under the ground was drawn under it and nothing said so
// (134 of 199 rock chips hidden at a 50 m scale bar). Synthetic points only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { placeSurfaceSamples, surfacePlacementCounts, samePlacement, BURIED_TOL_M } from "../src/lib/viewer/surfacePlacement.js";
import { recordedElevationField } from "../src/lib/viewer/identify.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const terrain = { bbox: [0, 0, 100, 100] };
const groundAt = (t, x, y) => (x < 0 || x > 100 || y < 0 || y > 100 ? NaN : 300);
const S = [
  { sample_id: "under", x: 10, y: 10, z: 250 },     // 50 m under
  { sample_id: "just", x: 20, y: 10, z: 299 },      // 1 m under: inside the tolerance
  { sample_id: "above", x: 30, y: 10, z: 340 },     // above the ground: drawn where it is
  { sample_id: "outside", x: 500, y: 10, z: 100 },  // off the terrain: no ground to put it on
  { sample_id: "none", x: 40, y: 10, z: null },
];

test("a sample more than the tolerance under the ground is drawn on it, its recorded elevation kept and counted", () => {
  assert.equal(BURIED_TOL_M, 2);
  const src = new WeakMap();
  const placed = placeSurfaceSamples(S, terrain, 300, groundAt, src);
  const by = Object.fromEntries(placed.map((r) => [r.sample_id, r]));
  assert.equal(by.under.z, 300); assert.equal(by.under.zOwn, 250); assert.ok(by.under.zBuried);
  assert.equal(src.get(by.under), S[0]);
  assert.equal(by.just, S[1]); assert.equal(by.above, S[2]); assert.equal(by.outside, S[3]);
  assert.ok(by.none.zDraped && by.none.z === 300);
  const c = surfacePlacementCounts(S, placed);
  assert.equal(c.buried, 1); assert.equal(c.buriedMaxM, 50);
});

test("no terrain, or collars drilled from underground: nothing is moved, and the same array comes back when every sample has its own z", () => {
  const own = S.filter((r) => Number.isFinite(r.z));
  assert.equal(placeSurfaceSamples(own, null, 300, groundAt, null), own);
  assert.equal(placeSurfaceSamples(own, terrain, 300, groundAt, null, null, true), own);
  const onGround = [{ sample_id: "a", x: 1, y: 1, z: 300 }, { sample_id: "b", x: 2, y: 2, z: 310 }];
  assert.equal(placeSurfaceSamples(onGround, terrain, 300, groundAt, null), onGround);
});

test("a re-placement that moves the same samples to the same ground is the same placement", () => {
  const a = placeSurfaceSamples(S, terrain, 300, groundAt, null), b = placeSurfaceSamples(S, terrain, 300, groundAt, null);
  assert.ok(samePlacement(a, b));
  assert.ok(!samePlacement(a, placeSurfaceSamples(S, terrain, 300, () => 320, null)));
});

test("Identify gives the recorded elevation and where the sample is drawn", () => {
  const f = recordedElevationField(placeSurfaceSamples(S, terrain, 300, groundAt, null)[0]);
  assert.equal(f[0], "Elevation (recorded)");
  assert.match(f[1], /250 m, under the terrain: drawn on it at 300 m/);
});

test("wiring: the notice, the hook's underground flag and the tip", () => {
  assert.match(rd("../src/modules/viewer/SurfacePlacementNotices.jsx"), /counts\.buried > 0/);
  assert.match(rd("../src/modules/viewer/useSurfacePlacement.js"), /placedSrc, collarAt, underground\)/);
  assert.match(rd("../src/lib/viewer/sampleTip.js"), /row\.zBuried \?/);
});
