// TASKS.csv #5648 — a drillhole interval is built as a pick stand-in, its few numbers are taken into its layer's batch, and the stand-in is to be
// dropped. The hover text (made on first read) was written beside the stand-in and kept it, and its trace points, for as long as the batch lived:
// about 1 kB an interval, most of a gigabyte on 155,000 rock log intervals.
import test from "node:test";
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import * as THREE from "three";
import { buildDrillholeScene, BUILT_ROW_KEYS } from "../src/modules/viewer/drillholeScene.js";

v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");

const ctx2d = new Proxy({}, { get: (t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };

const collar = (id, x) => ({ hole_id: id, x, y: 0, z: 100, azimuth: 0, dip: -90, depth: 100 });

test("after a build no interval's stand-in is left, and every hover text still reads", async () => {
  const refs = [], add = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (...objects) { for (const o of objects) if (o?.isPickStandIn) refs.push(new WeakRef(o)); return add.apply(this, objects); };
  const groups = {};
  for (const k of [...BUILT_ROW_KEYS, "holes", "hole_labels", "assay", "geophys_pts", "surface_samples"]) groups[k] = new THREE.Group();
  const ref = () => ({ current: null }), noop = () => {};
  const ids = Array.from({ length: 40 }, (_, i) => `H${i}`);
  const rows = (value) => ids.flatMap((hole_id) => [0, 1, 2, 3].map((j) => ({ hole_id, from: j * 20, to: j * 20 + 20, value })));
  const ctx = {
    tracesRef: { current: [] }, layerGroupsRef: { current: groups }, buildDefer: { skip: () => false }, desurveyMethod: "minimumCurvature", rebuildSeq: 0,
    collars: ids.map((id, i) => collar(id, i * 10)),
    // half the holes bend, so their intervals are pieces along the trace
    survey: ids.slice(0, 20).flatMap((hole_id) => [{ hole_id, depth: 0, azimuth: 90, dip: -90 }, { hole_id, depth: 100, azimuth: 90, dip: -30 }]),
    layers: { litho: rows("GRANITE"), mnlgy: ids.map((hole_id) => ({ hole_id, from: 5, to: 5, value: 2 })) },
    layerStyles: {}, customLayers: [], boundaries: [], mapLayers: [], rasters: [], voxelModels: [], omfObjects: [], surfaceStructures: [], placedSurfaceSamples: [],
    originRef: ref(), bgColorRef: ref(), collarMaterialRef: ref(), hasAutoFitRef: ref(), holeLabelAnchorsRef: ref(), holeLabelModeRef: { current: "off" }, lastHoleTraceCountRef: ref(), lastTracesRef: ref(),
    applyHoleVisibilityRef: { current: noop }, buildAssaySpheresRef: { current: noop }, buildGeophysPtsRef: { current: noop }, buildSurfaceSamplesRef: { current: noop },
    pointBuildersStale: () => [false, false, false], isRowVisibleForBuild: () => true, effectiveLabel: (k, v) => v, baseColorForBuild: () => "#888888", numericRange: () => null,
  };
  try {
    await buildDrillholeScene(new Proxy(ctx, { get: (t, k) => (k in t ? t[k] : noop) }));
  } finally { THREE.Object3D.prototype.add = add; }
  assert.ok(refs.length >= 200, `stand-ins were built (${refs.length})`);
  await new Promise((done) => setTimeout(done, 0)); // a WeakRef holds its target to the end of the job that made it
  gc();
  assert.equal(refs.filter((r) => r.deref()).length, 0, "stand-ins still held after the build");

  const tips = [];
  for (const key of ["litho", "mnlgy"]) for (const batch of groups[key].children) for (const ud of batch.userData.compact?.rows || []) tips.push(ud.tip);
  assert.equal(tips.length, refs.length);
  assert.ok(tips.includes("H30\nLithology: GRANITE\n0–20 m"), tips.find((t) => t.startsWith("H30")));
  assert.ok(tips.some((t) => t.startsWith("H0\nMineralization")), "the markers' texts too");
});
