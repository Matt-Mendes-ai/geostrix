// TASKS.csv #5706
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ringedFragment } from "../src/lib/viewer/collarMarkerShader.js";

test("the ring reads the marker's drawn colour, which a batched marker keeps per instance", () => {
  assert.match(ringedFragment(THREE.ShaderLib.basic.fragmentShader), /dot\(diffuseColor\.rgb/);
});
