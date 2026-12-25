// TASKS.csv #1527 — a remount of the 3D view (a language change remounts the app; the store keeps the project) must not write its
// empty starting lists over the store's custom layers and generated surfaces. The effect order is React's; these pin the guards.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const vm = viewerWithSidebar();

test("a remounted view's empty list cannot reach the project's custom layers (no write-back since #5718)", () => {
  assert.equal((vm.match(/setStoreCustomLayers\(/g) || []).length, 1);
  assert.match(vm, /setStoreCustomLayers\(viewLayerWrite\(u\)\)/);
  assert.match(vm, /if \(!sceneRef\.current\) return;\s*const fresh = customSeqRef\.current/);
});

test("the surface mirror writes nothing while a hydration's restored list has not reached it", () => {
  assert.match(vm, /surfaceHydrationRef\.current = \{ seq: viewerUiStateSeq, installed: restored, pending: true \};/);
  assert.match(vm, /if \(surfaceHydrationRef\.current\.installed === implicitSurfaces\) \{ surfaceHydrationRef\.current\.pending = false; return; \}/);
  assert.match(vm, /if \(surfaceHydrationRef\.current\.pending\) return;/);
  assert.doesNotMatch(vm, /DBG1527/);
});
