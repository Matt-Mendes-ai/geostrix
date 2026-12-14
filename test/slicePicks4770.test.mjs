// TASKS.csv #4770 (Codex audit 17, GS-132) — the 3D slice hides what lies outside it (the renderer's clipping planes), but the pick did not
// know: a box cut away above the slice still won the cursor point, the hover, the pick index's answer and Identify's first line. Every hit
// is now kept only on the drawn side of every slice plane. Made-up boxes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { hitsInSlice, inSlice } from "../src/lib/viewer/sliceHits.js";

const box = (y, h = 1, side = THREE.FrontSide) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, h, 1), new THREE.MeshBasicMaterial({ side })); m.position.set(0, y, 0); m.updateMatrixWorld(true); return m; };
const down = (objs) => { const rc = new THREE.Raycaster(new THREE.Vector3(0.1, 20, 0.2), new THREE.Vector3(0, -1, 0)) /* off the faces' diagonals: one hit a face */; return rc.intersectObjects(objs, false); };
const plane = (n, p) => new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
// as ViewerModule's slice effect builds them: one plane keeps the negative-normal side; a slab two planes facing inward
const below = (y) => [plane(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, y, 0))];
const slab = (c, t) => [plane(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, c + t / 2, 0)), plane(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, c - t / 2, 0))];
const ys = (hits) => hits.map((h) => +h.point.y.toFixed(3));

test("one plane: the box above the kept side is not picked; the one below is", () => {
  const hits = down([box(8), box(2)]);
  assert.deepEqual(ys(hits), [8.5, 2.5], "the ray meets both top faces");
  assert.deepEqual(ys(hitsInSlice(hits, below(5))), [2.5]);
});

test("a slab keeps only what lies between its planes", () => {
  const hits = down([box(8), box(2)]);
  assert.deepEqual(ys(hitsInSlice(hits, slab(2, 2))), [2.5]);
  assert.deepEqual(ys(hitsInSlice(hits, slab(8, 2))), [8.5]);
  assert.deepEqual(ys(hitsInSlice(hits, slab(5, 1))), [], "an empty slab: nothing");
});

test("a mesh across the plane: its face outside goes, the face inside stays", () => {
  const hits = down([box(5, 10, THREE.DoubleSide)]);
  assert.deepEqual(ys(hits), [10, 0]);
  assert.deepEqual(ys(hitsInSlice(hits, below(5))), [0]);
});

test("slicing off: the hits as they are", () => {
  const hits = down([box(8), box(2)]);
  assert.equal(hitsInSlice(hits, []), hits);
  assert.equal(hitsInSlice(hits, null), hits);
  assert.equal(hitsInSlice(hits, undefined), hits);
});

test("a face on the plane (a slice's filled face) is kept; a label is judged by its anchor, as it is drawn", () => {
  const pl = below(5);
  assert.equal(inSlice(new THREE.Vector3(0, 5, 0), pl), true);
  assert.equal(inSlice(new THREE.Vector3(0, 5.0005, 0), pl), true, "within a millimetre");
  assert.equal(inSlice(new THREE.Vector3(0, 5.01, 0), pl), false);
  const label = new THREE.Sprite(); label.position.set(0, 4.9, 0); label.updateMatrixWorld(true);
  const hit = { object: label, point: new THREE.Vector3(0, 5.2, 0), distance: 14.8 }; // the top of its quad, past the plane
  assert.deepEqual(hitsInSlice([hit], pl), [hit]);
  label.position.set(0, 5.5, 0); label.updateMatrixWorld(true);
  assert.deepEqual(hitsInSlice([{ ...hit, point: new THREE.Vector3(0, 4.9, 0) }], pl), [], "anchor outside: hidden, so not picked");
});

test("wired: the one pick path, and Identify's own map / structure ray, keep only the slice's hits", () => {
  const v = readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(v, /return targets\.length \? hitsInSlice\(raycaster\.intersectObjects\(targets, false\), slicePlanesRef\.current\) : \[\];/);
  assert.match(v, /useIdentify\(\{[^\n]*slicePlanesRef[,\s]/);
  const id = readFileSync(new URL("../src/lib/viewer/identify.js", import.meta.url), "utf8");
  assert.match(id, /hits\.push\(\.\.\.hitsInSlice\(rc\.intersectObjects\(\[r\.mapLayerGroupRef\.current, r\.surfStructGroupRef\.current\]\.filter\(Boolean\), true\), r\.slicePlanesRef\?\.current\)\);/);
});
