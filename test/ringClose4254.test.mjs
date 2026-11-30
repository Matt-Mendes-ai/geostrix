// TASKS.csv #4254 (Kendal review) — closing a unit polygon on its first corner took a click within 2 % of the outline's size (3.5 m, about 3 px for a 170 m outline at a
// 200 m scale bar); a click 6 px away added a sixth corner. Now 12 px at the click, the same reach as the other corners. Synthetic corners only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closesRing, CLOSE_PX } from "../src/lib/viewer/interpretDraw.js";
import { SNAP_PX } from "../src/lib/viewer/interpretSnap.js";

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ring = [{ x: 0, y: 0 }, { x: 120, y: 30 }, { x: 125, y: 120 }, { x: 85, y: 125 }, { x: 70, y: 80 }]; // about 170 m across
const mPerPx = 200 / 160; // a 200 m scale bar over 160 px: 1.25 m a pixel

test("the reach is the snap reach in pixels, not 2 % of the outline", () => {
  assert.equal(CLOSE_PX, SNAP_PX);
  const near = { x: 7.7, y: 0 }; // 6.2 px away
  assert.ok(!closesRing(ring, near), "by 2 % of 170 m = 3.5 m: not closed (the bug)");
  assert.ok(closesRing(ring, near, CLOSE_PX * mPerPx), "by 12 px = 15 m: closed");
  assert.ok(!closesRing(ring, { x: 20, y: 0 }, CLOSE_PX * mPerPx), "16 px away: not closed");
  assert.ok(closesRing(ring, { x: 0.5, y: 0 }), "the old rule still holds with no camera");
  assert.ok(!closesRing(ring.slice(0, 2), near, 15), "fewer than three corners never close");
  assert.ok(closesRing(ring, { x: 3, y: 0 }, NaN), "an unknown reach falls back to the old rule");
});

test("wiring: the click carries its reach, the hover highlight uses it, and a closing click with no unit named asks for the name", () => {
  const v = src("modules/ViewerModule.jsx");
  assert.match(v, /points: \[\.\.\.s\.points, \{ \.\.\.world, at, closeTolM \}\]/);
  assert.match(v, /worldPt, originRef\.current, CLOSE_PX \* \(metresPerPixel\(camera, camState\.current\?\.radius, mount\.clientHeight\) \|\| 0\)\)/);
  const u = src("components/UnitPolygonPane.jsx");
  assert.match(u, /closesRing\(pts\.slice\(0, -1\), pts\[n - 1\], pts\[n - 1\]\.closeTolM\)/);
  assert.match(u, /if \(!unit\.trim\(\)\) \{ onUndo\(\); setMsg\(nameUnitText\); return; \}/);
});
