// TASKS.csv #4227 (Kendal review, #4191's remainder) — (5) section-line end labels printed over the hole labels; (6) vertical exaggeration
// stretched the rock-chip and point-log symbols into ellipsoids; (12b) the 3D view's Snapshot to Layout came without the legend of what it shows.
// Synthetic and source checks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { labelsToShow } from "../src/lib/viewer/holeLabels.js";
import { PickStandIn } from "../src/lib/viewer/pickStandIn.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#4227 (5) a section's end label gives way to a hole label already shown there", () => {
  const holeLabel = { x0: 100, x1: 180, y0: 40, y1: 56 };
  const sectionLabels = [{ x: 130, y: 50, w: 120, h: 16 }, { x: 600, y: 300, w: 120, h: 16 }];
  assert.deepEqual(labelsToShow(sectionLabels), [true, true], "alone, both show");
  assert.deepEqual(labelsToShow(sectionLabels, 2, [holeLabel]), [false, true]);
  const v = read("../src/modules/ViewerModule.jsx");
  assert.match(v, /declutterHoleLabels\(sl, camera, mount\.clientWidth, mount\.clientHeight, undefined, undefined, \{ against: layerGroupsRef\.current\?\.hole_labels \}/);
  assert.match(v, /\{ force: true [^}]*, against: lg === sectionLinesGroupRef\.current\?\.userData\.labels \? hl : null \}/);
  assert.match(read("../src/lib/viewer/holeLabels.js"), /if \(!force\) \{/);
});

test("#4227 (6) a sample's or a point log's symbol is a marker: round under vertical exaggeration, in a batch or on its own", () => {
  const s = new PickStandIn(new THREE.SphereGeometry(1, 8, 6), { color: "#c00", marker: true });
  assert.equal(s.material.userData.collarMarker, true);
  const mesh = s.toMesh();
  assert.equal(mesh.material.userData.collarMarker, true);
  assert.equal(typeof mesh.material.onBeforeCompile, "function");
  assert.equal(new PickStandIn(new THREE.SphereGeometry(1, 8, 6), { color: "#c00" }).material.userData, undefined, "an interval is not a marker");
  assert.match(read("../src/modules/ViewerModule.jsx"), /side: st\.shape === "disc" \? THREE\.DoubleSide : THREE\.FrontSide, marker: true \/\* #4227 \(6\)/);
  assert.match(read("../src/modules/viewer/drillholeScene.js"), /side: stP\.shape === "disc" \? THREE\.DoubleSide : THREE\.FrontSide, marker: true \/\* #4227 \(6\)/);
  assert.match(read("../src/lib/viewer/layerBatches.js"), /if \(fam\.material\.userData\?\.collarMarker\) collarMarkerMaterial\(material\);/);
});

test("#4227 (12b) the 3D view's Snapshot brings a legend bound to its viewport, loaded from the view (none when nothing has a legend)", () => {
  assert.match(read("../src/modules/ViewerModule.jsx"), /requestViewportRender\(null, "new", false, false, \{ withLegend: true/);
  const s = read("../src/lib/store.jsx");
  assert.match(s, /withLegend: !!opts\.withLegend/);
  assert.match(s, /\.\.\.\(viewportPendingRequest\.withLegend \? \{ wantLegend: true \} : \{\}\)/);
  const l = read("../src/modules/LayoutModule.jsx");
  assert.match(l, /const wanting = elements\.filter\(\(e\) => e\.type === "viewport" && e\.wantLegend && e\.capturedAt && !e\.refreshing\);/);
  assert.match(l, /boundViewportId: v\.id, autoLoad: true/);
  assert.match(l, /e\.autoLoad && !e\.loadedCapturedAt && byId\.get\(e\.boundViewportId\)\?\.capturedAt/);
  assert.match(l, /if \(!items\.length && auto && legend\.autoLoad\) \{ setElementsQuietly\(\(els\) => els\.filter\(\(el\) => el\.id !== legendId\)\); return; \}/);
});
