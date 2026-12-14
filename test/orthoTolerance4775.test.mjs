// TASKS.csv #4775 (Codex audit 17, GS-137) — Identify's six-pixel reach for map lines and points used the perspective formula (distance x the
// field of view) for every camera, and the flat map view's orthographic camera carries the perspective one's fov (orthoTop.js), so the reach
// grew with the hit's depth: a point 30 px from the click was found at depth 1,000. An orthographic camera's metres per pixel is its frustum
// height over its zoom and the canvas height, whatever the depth. Made-up points.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { pickTolerance, mapFeatureAt } from "../src/lib/viewer/identify.js";

const ortho = (zoom = 1) => { const c = new THREE.OrthographicCamera(-50, 50, 50, -50, 0.1, 5000); c.zoom = zoom; c.fov = 45; /* as orthoTop sets it */ c.updateProjectionMatrix(); return c; };
const pts = (dx) => ({ geomType: "point", features: [{ attributes: { name: "P" }, parts: [[dx, 0]] }] });

test("orthographic: 100 m over 1,000 px is 0.1 m a pixel at every depth; six pixels reach 0.6 m", () => {
  for (const depth of [10, 100, 1000, 4000]) {
    const tol = pickTolerance(ortho(), depth, 1000);
    assert.ok(Math.abs(tol - 0.6) < 1e-12, `depth ${depth}: ${tol}`);
    for (const [px, found] of [[5, true], [5.999, true], [7, false], [30, false]]) assert.equal(!!mapFeatureAt(pts(px * 0.1), 0, 0, tol), found, `${px} px at depth ${depth}`);
  }
  assert.ok(Math.abs(pickTolerance(ortho(2), 1000, 1000) - 0.3) < 1e-12, "zoomed in twice: half the ground a pixel");
  assert.ok(Math.abs(pickTolerance(ortho(), 100, 500) - 1.2) < 1e-12, "a shorter canvas: more ground a pixel");
});

test("perspective as before: six pixels at the hit's distance", () => {
  const p = new THREE.PerspectiveCamera(45, 1.5, 0.1, 10000);
  for (const d of [100, 1000]) assert.equal(pickTolerance(p, d, 1000), (6 * 2 * d * Math.tan((45 * Math.PI) / 360)) / 1000);
  assert.equal(pickTolerance({ fov: undefined }, 100, 1000), (6 * 2 * 100 * Math.tan((45 * Math.PI) / 360)) / 1000, "no fov: 45° as before");
});

test("wired: identifyAt's tolerance is pickTolerance with the camera it raycast from", () => {
  const id = readFileSync(new URL("../src/lib/viewer/identify.js", import.meta.url), "utf8");
  assert.match(id, /tolerance: \(h\) => pickTolerance\(camera, h\.distance, rect\.height\),/);
});
