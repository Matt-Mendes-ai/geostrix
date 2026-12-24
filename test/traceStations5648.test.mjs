// TASKS.csv #5648 — each hole's desurveyed stations were held twice after a build: as desurveyed, for a later moved origin or method switch,
// and again as the drawn trace (the same md, easting, northing and elevation). The first copy is not kept; the trace gives it back.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildDrillholeScene, sceneCacheOf, BUILT_ROW_KEYS } from "../src/modules/viewer/drillholeScene.js";
import { desurveyHole } from "../src/lib/desurvey.js";

const ctx2d = new Proxy({}, { get: (t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };

const collar = (id, x) => ({ hole_id: id, x: 500000 + x, y: 6700000, z: 300, azimuth: 0, dip: -90, depth: 100 });
const survey = ["B", "C"].flatMap((hole_id) => [{ hole_id, depth: 0, azimuth: 90, dip: -90 }, { hole_id, depth: 100, azimuth: 90, dip: -40 }]);

function scene() {
  const groups = {};
  for (const k of [...BUILT_ROW_KEYS, "holes", "hole_labels", "assay", "geophys_pts", "surface_samples"]) groups[k] = new THREE.Group();
  const tracesRef = { current: [] }, originRef = { current: null }, ref = () => ({ current: null }), noop = () => {};
  const base = {
    tracesRef, originRef, layerGroupsRef: { current: groups }, buildDefer: { skip: () => false }, rebuildSeq: 0, survey,
    layers: { litho: [] }, layerStyles: {}, customLayers: [], boundaries: [], mapLayers: [], rasters: [], voxelModels: [], omfObjects: [], surfaceStructures: [], placedSurfaceSamples: [],
    bgColorRef: ref(), collarMaterialRef: ref(), hasAutoFitRef: ref(), holeLabelAnchorsRef: ref(), holeLabelModeRef: { current: "off" }, lastHoleTraceCountRef: ref(), lastTracesRef: ref(),
    applyHoleVisibilityRef: { current: noop }, buildAssaySpheresRef: { current: noop }, buildGeophysPtsRef: { current: noop }, buildSurfaceSamplesRef: { current: noop },
    pointBuildersStale: () => [false, false, false], isRowVisibleForBuild: () => true, effectiveLabel: (k, v) => v, baseColorForBuild: () => "#888888", numericRange: () => null,
  };
  const build = (collars, desurveyMethod = "minimumCurvature") => buildDrillholeScene(new Proxy({ ...base, collars, desurveyMethod }, { get: (t, k) => (k in t ? t[k] : noop) }));
  return { build, origin: () => originRef.current, cache: () => sceneCacheOf(groups), trace: (id) => tracesRef.current.find((t) => t.hole_id === id) };
}

// the trace is the desurvey of its collar: easting, northing and elevation as they are, the drawn points less the scene's origin
function isDesurveyed(s, c, method) {
  const want = desurveyHole(c, survey.filter((r) => r.hole_id === c.hole_id), method), t = s.trace(c.hole_id), o = s.cache();
  assert.deepEqual(t.wx.map((x, i) => [t.pts[i].md, x, t.wy[i], t.wz[i]]), want.map((p) => [p.md, p.x, p.y, p.z]), `${c.hole_id} ${method}`);
  assert.deepEqual(t.pts.map((p) => [p.x, p.y, p.z]), want.map((p) => [p.x - o.ox, p.z - o.oz, -(p.y - o.oy)]), `${c.hole_id} drawn, ${method}`);
}

test("after a build the stations are held once, and a moved origin and a method switch give the same traces as before", async () => {
  const s = scene(), cs = [collar("A", 0), collar("B", 20), collar("C", 40)];
  const once = () => [...s.cache().holes.values()].every((e) => !e.raw && e.trace.pts.length);
  await s.build(cs);
  assert.ok(once(), "a second copy of the stations is kept");
  for (const c of cs) isDesurveyed(s, c, "minimumCurvature");
  const ox = s.cache().ox, wx = s.trace("B").wx;
  const far = [...cs, collar("D", 4000)]; // the collars' mean moves 1 km: a new origin, no hole desurveyed again
  await s.build(far);
  assert.notEqual(s.cache().ox, ox);
  assert.deepEqual(s.trace("B").wx, wx);
  assert.ok(once());
  for (const c of far) isDesurveyed(s, c, "minimumCurvature");
  await s.build(far, "tangential");
  assert.ok(once());
  for (const c of far) isDesurveyed(s, c, "tangential");
});
