// TASKS.csv #5804 — mineral slices were drawn at the Mineralization layer's 0.85 opacity, and a batch under opacity 1 writes no depth: the discs
// between intervals and the hole's trace showed through. Slices are solid unless the style sets an opacity. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildDrillholeScene, BUILT_ROW_KEYS } from "../src/modules/viewer/drillholeScene.js";
import { loadSlices } from "../src/lib/viewer/slicesRegistry.js";

const ctx2d = new Proxy({}, { get: (t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };

async function mineralMaterials(style) {
  const groups = {};
  for (const k of [...BUILT_ROW_KEYS, "holes", "hole_labels", "assay", "geophys_pts", "surface_samples"]) groups[k] = new THREE.Group();
  const ref = () => ({ current: null }), noop = () => {};
  const ids = Array.from({ length: 20 }, (_, i) => `H${i}`);
  const ctx = {
    tracesRef: { current: [] }, layerGroupsRef: { current: groups }, buildDefer: { skip: () => false }, desurveyMethod: "minimumCurvature", rebuildSeq: 0,
    collars: ids.map((hole_id, i) => ({ hole_id, x: i * 10, y: 0, z: 100, azimuth: 0, dip: -90, depth: 100 })), survey: [],
    layers: { mnlgy: ids.flatMap((hole_id) => [0, 20, 40].flatMap((from) => [["Py", 1], ["Sph", 1]].map(([value, extra]) => ({ hole_id, from, to: from + 20, value, extra })))) },
    layerStyles: style ? { mnlgy: style } : {}, customLayers: [], boundaries: [], mapLayers: [], rasters: [], voxelModels: [], omfObjects: [], surfaceStructures: [], placedSurfaceSamples: [],
    originRef: ref(), bgColorRef: ref(), collarMaterialRef: ref(), hasAutoFitRef: ref(), holeLabelAnchorsRef: ref(), holeLabelModeRef: { current: "off" }, lastHoleTraceCountRef: ref(), lastTracesRef: ref(),
    applyHoleVisibilityRef: { current: noop }, buildAssaySpheresRef: { current: noop }, buildGeophysPtsRef: { current: noop }, buildSurfaceSamplesRef: { current: noop },
    pointBuildersStale: () => [false, false, false], isRowVisibleForBuild: () => true, effectiveLabel: (k, v) => v, baseColorForBuild: () => "#888888", numericRange: () => null,
  };
  await buildDrillholeScene(new Proxy(ctx, { get: (t, k) => (k in t ? t[k] : noop) }));
  const drawn = groups.mnlgy.children.filter((c) => c.isMesh);
  assert.ok(drawn.length, "the layer is drawn");
  return drawn.map((c) => ({ wedge: /^wedge/.test(c.geometry.userData.protoKey), opacity: c.material.opacity, depthWrite: c.material.depthWrite }));
}

test("#5804 mineral slices are solid: nothing inside shows through", async () => {
  await loadSlices();
  for (const m of await mineralMaterials({ slices: true })) assert.deepEqual(m, { wedge: true, opacity: 1, depthWrite: true });
});

test("#5804 an opacity the user set still counts, and the plain tubes keep theirs", async () => {
  await loadSlices();
  for (const m of await mineralMaterials({ slices: true, opacity: 0.5 })) assert.deepEqual([m.wedge, m.opacity], [true, 0.5]);
  for (const m of await mineralMaterials(null)) assert.deepEqual([m.wedge, m.opacity], [false, 0.85]);
});
