// TASKS.csv #5462 — a read-out belongs to its project: Identify's answer and the measured points go with a New / Open / tab switch.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { useIdentify } from "../src/modules/viewer/useIdentify.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window ||= { addEventListener() {}, removeEventListener() {} };

test("Identify's answer and marker do not outlive their project; the tool stays on", async () => {
  const added = [];
  const scene = { getObjectByName: () => null, add: (m) => { m.parent = scene; added.push(m); }, remove: (m) => added.splice(added.indexOf(m), 1) };
  const r = {
    sceneRef: { current: scene }, cameraRef: { current: { position: {} } }, lastActivityRef: { current: 0 }, collars: [], kinds: [], units: [], voxelModels: [], layerGroupsRef: { current: {} }, assays: {}, pickHits: () => [], mapLayerGroupRef: { current: null }, surfStructGroupRef: { current: null },
    mountRef: { current: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) } },
  };
  let api;
  const Probe = ({ seq }) => { api = useIdentify(new Proxy({ ...r, projectSeq: seq }, { get: (o, k) => (k in o ? o[k] : ["rasterMeshesRef", "mapLayerMeshesRef", "surfStructObjsRef"].includes(String(k)) ? { current: {} } : String(k).endsWith("Ref") ? { current: null } : {}) })); return null; };
  let root;
  await act(async () => { root = TestRenderer.create(React.createElement(Probe, { seq: 1 })); });
  await act(async () => { api.setOn(true); });
  await act(async () => { await api.handleViewClick({ clientX: 50, clientY: 50 }); });
  assert.ok(api.result, "a click answers, here with nothing under it");
  await act(async () => { root.update(React.createElement(Probe, { seq: 1 })); });
  assert.ok(api.result, "a re-render of the same project keeps the answer");
  await act(async () => { root.update(React.createElement(Probe, { seq: 2 })); });
  assert.equal(api.result, null);
  assert.equal(api.on, true);
});

test("the view passes the project's sequence to Identify and drops the measured points with it", () => {
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /useIdentify\(\{[^\n]*projectSeq: viewerUiStateSeq/);
  assert.match(v, /useEffect\(\(\) => setMeasurePts\(\[\]\), \[viewerUiStateSeq\]\)/);
});
