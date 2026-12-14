// TASKS.csv #4774 (Codex audit 17, GS-136) — Identify checked that an object and its parents were visible but not its material, so a surface
// set to opacity 0 was listed ahead of the visible one under it (the cursor already skipped it). An object now counts when it is drawn: shown,
// every parent shown, and a material shown and not fully transparent. A pick proxy (the structure discs: never drawn, there to be clicked) is
// kept. Made-up objects.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describeHits } from "../src/lib/viewer/identify.js";
import { objectDrawn } from "../src/lib/viewer/drawnObject.js";
import { drawn } from "../src/modules/viewer/pickGround.js";

const ctx = { origin: { x: 0, y: 0, z: 0 }, layerOf: () => null, rasterOf: () => null, mapLayerOf: () => null, structureSetOf: () => null, terrainMesh: null, kindOf: (o) => o.userData.kind };
const obj = (kind, mat, parent = null) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.userData.kind = kind; if (parent) parent.add(m); return m; };
const hit = (o, d) => ({ object: o, distance: d, point: new THREE.Vector3(0, 20 - d, 0) });
const listed = (hits) => describeHits(hits, ctx).map((it) => it.layer);

test("a surface at opacity 0 is not listed ahead of the visible one; nor is a hidden material or a hidden parent", () => {
  const lower = obj("Lower", new THREE.MeshBasicMaterial());
  assert.deepEqual(listed([hit(obj("Upper", new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })), 11.5), hit(lower, 17.5)]), ["Lower"]);
  assert.deepEqual(listed([hit(obj("Upper", new THREE.MeshBasicMaterial({ visible: false })), 11.5), hit(lower, 17.5)]), ["Lower"]);
  const g = new THREE.Group(); g.visible = false;
  assert.deepEqual(listed([hit(obj("Upper", new THREE.MeshBasicMaterial(), g), 11.5), hit(lower, 17.5)]), ["Lower"]);
});

test("a see-through layer, a pick proxy and a colour-write-off disc are still listed, nearest first", () => {
  const lower = obj("Lower", new THREE.MeshBasicMaterial());
  assert.deepEqual(listed([hit(obj("Glass", new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3 })), 11.5), hit(lower, 17.5)]), ["Glass", "Lower"]);
  const proxy = obj("Proxy", new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })); proxy.userData.pickProxy = true;
  assert.deepEqual(listed([hit(proxy, 11.5), hit(lower, 17.5)]), ["Proxy", "Lower"]);
  assert.deepEqual(listed([hit(obj("Disc", new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), 11.5), hit(lower, 17.5)]), ["Disc", "Lower"]);
});

test("one rule for the cursor and Identify; a material list counts when any of it is drawn", () => {
  const cases = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }), new THREE.MeshBasicMaterial({ visible: false }),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.01 }), new THREE.MeshBasicMaterial({ opacity: 0, blending: THREE.CustomBlending })];
  for (const m of cases) { const o = obj("x", m); assert.equal(drawn({ object: o }), objectDrawn(o)); }
  assert.deepEqual(cases.map((m) => objectDrawn(obj("x", m))), [true, false, false, false, false]);
  assert.equal(objectDrawn(obj("x", [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshBasicMaterial()])), true);
  assert.equal(objectDrawn(obj("x", [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 })])), false);
});

test("wired: the structure discs are marked as pick proxies", () => {
  const sb = readFileSync(new URL("../src/lib/viewer/sceneBuilders.js", import.meta.url), "utf8");
  assert.match(sb, /pick\.userData\.pickProxy = true;/);
});
