// TASKS.csv #5706 — viewBackdrop5706
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { backdropStops, viewBackground, withFlatBackground } from "../src/lib/viewer/viewBackdrop.js";

test("a gradient behind white and behind a very dark colour; any other colour, and light drawing, stay flat", () => {
  assert.deepEqual(backdropStops("#ffffff"), ["#dfe6ee", "#fbfaf7"]);
  const dark = backdropStops("#10151c");
  assert.equal(dark[1], "#10151c");
  assert.notEqual(dark[0], dark[1]);
  assert.equal(backdropStops("#8899aa"), null);
  assert.ok(viewBackground("#ffffff", true).isColor, "light drawing");
});

test("a capture is drawn on the plain colour, and the gradient comes back even after an error", () => {
  const scene = new THREE.Scene(), live = new THREE.Texture();
  scene.background = live;
  assert.equal(withFlatBackground(scene, "#ffffff", () => scene.background.getHex()), 0xffffff);
  assert.throws(() => withFlatBackground(scene, "#ffffff", () => { throw new Error("x"); }));
  assert.equal(scene.background, live);
});
