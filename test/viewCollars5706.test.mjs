// TASKS.csv #5706 — viewCollars5706
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ringedVertex, ringedFragment, collarMarkerVertex, collarMarkerMaterial } from "../src/lib/viewer/collarMarkerShader.js";

test("the ringed collar: its shader takes the face direction, and has its own program", () => {
  const b = THREE.ShaderLib.basic;
  assert.match(ringedVertex(collarMarkerVertex(b.vertexShader)), /gsFace = dot\(normalize\(normalMatrix \* normal\), normalize\(-mvPosition\.xyz\)\)/);
  assert.match(ringedFragment(b.fragmentShader), /outgoingLight = mix\(outgoingLight[\s\S]*#include <opaque_fragment>/);
  const ringed = collarMarkerMaterial(new THREE.MeshBasicMaterial({ userData: { ringed: true } })), plain = collarMarkerMaterial(new THREE.MeshBasicMaterial());
  assert.notEqual(ringed.customProgramCacheKey(), plain.customProgramCacheKey());
});
