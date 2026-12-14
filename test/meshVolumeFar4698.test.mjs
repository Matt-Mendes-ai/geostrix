// TASKS.csv #4698 — computeMeshVolume multiplied absolute coordinates (v0 . (v1 x v2)): a correctly wound 1 m cube at UTM-sized
// coordinates (500000.13, 6100000.37, 350.57) came out 0.894 m3, a 0.1 m cube 0.0129 against 0.001. Each part is now summed relative to
// one of its own vertices. Synthetic geometry only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { geometryLike } from "../src/lib/surfaceVersions.js";
import { box, join } from "./helpers/meshBoxes.mjs";

const vol = (m) => computeMeshVolume(geometryLike(m.positions, m.indices)).volumeM3;

test("cubes of several sizes at several distances from the origin keep their volume", () => {
  for (const [x, y, z] of [[0, 0, 0], [1000, 1000, 1000], [500000.13, 6100000.37, 350.57], [7.5e6, 1.2e7, -2500.25]]) {
    for (const s of [0.1, 1, 25]) {
      const v = vol(box("c", [x, y, z], [x + s, y + s, z + s]));
      assert.ok(Math.abs(v - s ** 3) <= 1e-6 * s ** 3, `${s} m cube at ${x}: ${v}`);
    }
  }
});

test("two bodies far apart, both far from the origin: each summed near itself", () => {
  const m = join(box("a", [500000.13, 6100000.37, 300.57], [500001.13, 6100001.37, 301.57]), box("b", [512000.71, 6123000.29, 900.33], [512002.71, 6123001.29, 901.33]));
  assert.ok(Math.abs(vol(m) - 3) < 1e-6, String(vol(m)));
});

test("a solid's mean thickness (the block-size suggestion) is right far from the origin too", async () => {
  const { solidThickness } = await import("../src/lib/surfaceSolids.js");
  const near0 = box("s", [0, 0, 0], [10, 10, 0.5]), far = box("s", [500000.13, 6100000.37, 350.57], [500010.13, 6100010.37, 351.07]);
  const t0 = solidThickness(near0.positions, near0.indices), t1 = solidThickness(far.positions, far.indices);
  assert.ok(Math.abs(t1 - t0) < 1e-6 * t0, `${t0} vs ${t1}`);
});
