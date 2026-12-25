// TASKS.csv #5706
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { liftSurfacesOnDark } from "../src/lib/viewer/viewBackdrop.js";

test("a surface gives a little of its colour back on a dark view only; its colour and opacity stay", () => {
  const mat = new THREE.MeshLambertMaterial({ color: 0xc8a24a, transparent: true, opacity: 0.45 }), mesh = { material: mat };
  liftSurfacesOnDark([mesh, null], "#10151c");
  assert.ok(mat.emissive.r > 0);
  assert.equal(mat.color.getHex(), 0xc8a24a);
  assert.equal(mat.opacity, 0.45);
  liftSurfacesOnDark([mesh], "#ffffff");
  assert.equal(mat.emissive.getHex(), 0);
});
