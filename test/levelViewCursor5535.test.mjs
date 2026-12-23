// TASKS.csv #5535 — in a side view, with nothing under the pointer, there is no position (the flat plane was met 273 km away).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { worldPointOnGround } from "../src/modules/viewer/worldPoint.js";

const origin = { x: 512800, y: 5630400, z: 900 };
const ray = (dy) => new THREE.Ray(new THREE.Vector3(0, -200, 800), new THREE.Vector3(0, dy, -1).normalize());

test("a ray near level gives no point on the reference level", () => {
  assert.equal(worldPointOnGround(ray(0.001), [], origin), null);
  assert.equal(worldPointOnGround(ray(0), [], origin), null);
});

test("a ray from above the pointer's level still gives one", () => {
  const w = worldPointOnGround(ray(0.5), [], origin);
  assert.ok(w.plane && Math.abs(w.y - (origin.y - 400)) < 1e-6, JSON.stringify(w));
});
