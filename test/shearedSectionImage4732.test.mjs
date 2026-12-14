// TASKS.csv #4732 (Codex audit 13, GS-104) — worldToPx solved u from the top edge and v from the heights only, ignoring that the left edge of a
// sheared picture leans: corners (0,0,100), (100,0,110), (120,0,10), (20,0,0) on a 1000 x 1000 picture took pixel (500, 500) to (60, 0, 55) and back
// to (600, 510). pxToWorld already handled the full parallelogram; worldToPx now inverts the same two-axis map (distance along the section and
// elevation), and refuses a frame whose edges are parallel. The terrain line drawn over the picture (terrainProfilePx) uses it.
import test from "node:test";
import assert from "node:assert/strict";
import { pxToWorld, worldToPx, terrainProfilePx } from "../src/lib/sectionVertical.js";

const sheared = { width: 1000, height: 1000, corners: [[0, 0, 100], [100, 0, 110], [120, 0, 10], [20, 0, 0]] };
const rect = { width: 800, height: 400, corners: [[100, 500, 500], [900, 500, 500], [900, 500, 100], [100, 500, 100]] };
// a section running north-east, sheared and tilted, to check the along-section distance in two horizontal axes
const c = Math.SQRT1_2, at = (s, z) => [1000 + s * c, 2000 + s * c, z];
const diagonal = { width: 600, height: 300, corners: [at(0, 400), at(300, 420), at(330, 120), at(30, 100)] };

const back = (im, px, py, tol = 1e-6) => {
  const w = pxToWorld(im, px, py), p = worldToPx(im, w.x, w.y, w.z);
  assert.ok(p && Math.abs(p.px - px) < tol && Math.abs(p.py - py) < tol, `${px},${py} -> ${JSON.stringify(w)} -> ${JSON.stringify(p)}`);
};

test("#4732 the audit's case: pixel (500, 500) -> (60, 0, 55) -> (500, 500)", () => {
  const w = pxToWorld(sheared, 500, 500);
  assert.deepEqual([w.x, w.y, w.z], [60, 0, 55]);
  back(sheared, 500, 500);
});

test("#4732 corners and centre go there and back, sheared, rectangular and on a diagonal line", () => {
  for (const im of [sheared, rect, diagonal]) for (const [px, py] of [[0, 0], [im.width, 0], [im.width, im.height], [0, im.height], [im.width / 2, im.height / 2], [123, 77]]) back(im, px, py);
  const p = worldToPx(rect, 500, 500, 400); assert.deepEqual([p.px, p.py], [400, 100]);
});

test("#4732 a frame whose edges are parallel is refused", () => {
  assert.equal(worldToPx({ width: 10, height: 10, corners: [[0, 0, 10], [10, 0, 20], [20, 0, 30], [10, 0, 20]] }, 5, 0, 15), null);
  assert.equal(worldToPx({ width: 10, height: 10, corners: [[0, 0, 10], [10, 0, 10], [10, 0, 10], [0, 0, 10]] }, 5, 0, 10), null);
});

test("#4732 the terrain line lands on the picture where the terrain is, on a sloped profile", () => {
  // terrain rising 0.5 m a metre eastward: z = 20 + 0.5 x; the picture's line is along y = 0
  const gw = 21, gh = 3, terrain = { bbox: [-20, -10, 180, 10], gridW: gw, gridH: gh, elevations: Float32Array.from({ length: gw * gh }, (_, i) => 20 + 0.5 * (-20 + (i % gw) * 10)) };
  const runs = terrainProfilePx(sheared, terrain, 40);
  assert.ok(runs.length && runs[0].length > 10, JSON.stringify(runs));
  for (const [px, py] of runs.flat()) {
    const w = pxToWorld(sheared, px, py);
    assert.ok(Math.abs(w.z - (20 + 0.5 * w.x)) < 1e-6, `pixel ${px},${py} is at ${JSON.stringify(w)}, the terrain there is ${20 + 0.5 * w.x}`);
  }
});
