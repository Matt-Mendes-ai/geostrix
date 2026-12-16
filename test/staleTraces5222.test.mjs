// TASKS.csv #5222 — the scene's trace list is what sections, snapshots, picks and MCP get_section read: it must hold the loaded
// project's holes only, not those of a project tab shown before (or of holes since removed).
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildDrillholeScene, BUILT_ROW_KEYS } from "../src/modules/viewer/drillholeScene.js";

const collar = (id, x = 0) => ({ hole_id: id, x, y: 0, z: 100, azimuth: 0, dip: -90, depth: 50 });
const ctx2d = new Proxy({}, { get: (t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };

// the builder's context: what it does not need for the traces is a function that does nothing
function scene() {
  const groups = {};
  for (const k of [...BUILT_ROW_KEYS, "holes", "hole_labels", "assay", "geophys_pts", "surface_samples"]) groups[k] = new THREE.Group();
  const tracesRef = { current: [] }, ref = () => ({ current: null }), noop = () => {};
  const base = {
    tracesRef, layerGroupsRef: { current: groups }, buildDefer: { skip: () => false }, desurveyMethod: "minimumCurvature", rebuildSeq: 0,
    collars: [], survey: [], layers: {}, layerStyles: {}, customLayers: [], boundaries: [], mapLayers: [], rasters: [], voxelModels: [], omfObjects: [], surfaceStructures: [], placedSurfaceSamples: [],
    originRef: ref(), bgColorRef: ref(), collarMaterialRef: ref(), hasAutoFitRef: ref(), holeLabelAnchorsRef: ref(), holeLabelModeRef: { current: "off" }, lastHoleTraceCountRef: ref(), lastTracesRef: ref(),
    applyHoleVisibilityRef: { current: noop }, buildAssaySpheresRef: { current: noop }, buildGeophysPtsRef: { current: noop }, buildSurfaceSamplesRef: { current: noop },
    pointBuildersStale: () => [false, false, false], isRowVisibleForBuild: () => true, effectiveLabel: (k, v) => v, baseColorForBuild: () => "#888888", numericRange: () => null,
  };
  const build = (collars) => buildDrillholeScene(new Proxy({ ...base, collars }, { get: (t, k) => (k in t ? t[k] : noop) }));
  return { build, ids: () => tracesRef.current.map((t) => t.hole_id).sort() };
}

test("another project's holes are not left in the traces", async () => {
  const s = scene();
  await s.build([collar("A1"), collar("A2", 10)]);
  assert.deepEqual(s.ids(), ["A1", "A2"]);
  await s.build([collar("B1", 5000)]);
  assert.deepEqual(s.ids(), ["B1"]);
});

test("a project with no holes leaves no traces", async () => {
  const s = scene();
  await s.build([collar("A1")]);
  await s.build([]);
  assert.deepEqual(s.ids(), []);
});

test("a removed hole leaves the traces, and a kept hole stays", async () => {
  const s = scene(), a1 = collar("A1"), a2 = collar("A2", 10);
  await s.build([a1, a2]);
  await s.build([a1]);
  assert.deepEqual(s.ids(), ["A1"]);
});
