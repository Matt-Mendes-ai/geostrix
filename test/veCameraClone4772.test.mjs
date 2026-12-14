// TASKS.csv #4772 — camera.clone() copies userData but not the patched methods: a perspective capture's cloned camera said 5x and drew 1x
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { setVerticalExaggeration } from "../src/modules/viewer/verticalExaggeration.js";

for (const [ve, pivot] of [[1, 0], [5, 0], [5, -40], [20, 250]]) {
  test(`#4772 a cloned camera draws as the live one: ${ve}x about elevation ${pivot}`, () => {
    const camState = { current: { target: new THREE.Vector3(0, pivot, 0), radius: 100 } };
    const live = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
    live.position.set(0, pivot, 100); live.lookAt(camState.current.target);
    setVerticalExaggeration(live, camState, ve);
    const clone = live.clone();
    setVerticalExaggeration(clone, camState, ve); // as the capture does
    clone.aspect = 1; clone.updateProjectionMatrix();
    const p = new THREE.Vector3(3, pivot + 1, 0), a = p.clone().project(live), b = p.clone().project(clone);
    assert.ok(a.distanceTo(b) < 1e-9, `live ${a.y}, clone ${b.y}`);
    // the renderer updates the matrices again on every draw: once per update, not twice
    clone.updateMatrixWorld(); clone.updateWorldMatrix(true, false); setVerticalExaggeration(clone, camState, ve);
    assert.ok(a.distanceTo(p.clone().project(clone)) < 1e-9);
    // a pick at the drawn point is mapped back to the true height
    const ray = new THREE.Raycaster(); ray.setFromCamera(b, clone);
    const t = -ray.ray.origin.z / ray.ray.direction.z;
    assert.ok(Math.abs(ray.ray.at(t, new THREE.Vector3()).y - p.y) < 1e-6);
  });
}
