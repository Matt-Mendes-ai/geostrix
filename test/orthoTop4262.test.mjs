// TASKS.csv #4262 (the perspective-picking family: #3838, #3839, #4171, #4173, #4236) — a flat map view (an orthographic Top camera) while a
// drawing tool is on, derived from the orbit state; and the labels drawn whole while the 3D slice is on (#4227 (5), left over). Synthetic only.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { syncOrthoTop, createOrthoTop, activeCameraHandle, holdTopPhi, atTop, orthoHalfHeight } from "../src/modules/viewer/orthoTop.js";
import { renderWithLabelsUnclipped, anchorInSlab, markOutOfSlab } from "../src/lib/viewer/sliceLabels.js";
import { metresPerPixel } from "../src/lib/viewer/symbolScale.js";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const orbit = (o = {}) => ({ theta: 0.7, phi: 0.02, radius: 800, target: new THREE.Vector3(120, 40, -310), ...o });
const persp = (aspect = 1.6) => { const c = new THREE.PerspectiveCamera(45, aspect, 0.1, 5e6); c.updateProjectionMatrix(); return c; };
const place = (cam, cs) => { cam.position.set(cs.target.x + cs.radius * Math.sin(cs.phi) * Math.sin(cs.theta), cs.target.y + cs.radius * Math.cos(cs.phi), cs.target.z + cs.radius * Math.sin(cs.phi) * Math.cos(cs.theta)); cam.lookAt(cs.target); cam.updateMatrixWorld(true); };
const hitAtLevel = (cam, ndc, y) => { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), cam); return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3()); };

test("#4262 a click at a pixel lands on the same easting and northing whatever is raised under it (the perspective one did not)", () => {
  const cs = orbit(), p = persp(); place(p, cs);
  const o = syncOrthoTop(new THREE.OrthographicCamera(), p, cs);
  for (const ndc of [{ x: 0.8, y: -0.6 }, { x: -0.4, y: 0.9 }]) {
    const ground = hitAtLevel(o, ndc, 0), label = hitAtLevel(o, ndc, 35); // a label or marker 35 m above the ground
    assert.ok(Math.hypot(ground.x - label.x, ground.z - label.z) < 1e-6, JSON.stringify({ ground, label }));
    const pg = hitAtLevel(p, ndc, 0), pl = hitAtLevel(p, ndc, 35);
    assert.ok(Math.hypot(pg.x - pl.x, pg.z - pl.z) > 5, "the perspective ray met the raised object metres off the ground point");
  }
  // whatever the radius, the pixel at the view's centre is the target's E / N, and a pixel off centre moves with the zoom only
  for (const radius of [60, 800, 9000]) {
    const c = orbit({ radius }), q = syncOrthoTop(new THREE.OrthographicCamera(), p, c), h = hitAtLevel(q, { x: 0, y: 0 }, -250);
    assert.ok(Math.abs(h.x - c.target.x) < 1e-6 && Math.abs(h.z - c.target.z) < 1e-6);
  }
});

test("#4262 zoom keeps the same metres per pixel across the switch, and screen-up is where the live Top view had it", () => {
  const cs = orbit(), p = persp(); place(p, cs);
  const o = syncOrthoTop(new THREE.OrthographicCamera(), p, cs);
  assert.equal(o.top, orthoHalfHeight(cs.radius, 45));
  assert.ok(Math.abs(o.right / o.top - 1.6) < 1e-12, "the canvas's aspect");
  const pmpp = metresPerPixel(p, cs.radius, 900), ompp = (o.top - o.bottom) / 900;
  assert.ok(Math.abs(pmpp - ompp) < 1e-12 * pmpp, `${pmpp} vs ${ompp}`);
  assert.ok(Math.abs(o.position.distanceTo(cs.target) - cs.radius) < 1e-9, "the orbit distance, as the perspective camera's at Top");
  // a point a little away from the camera's azimuth (up the screen in the live Top view) is up the screen here too
  const away = cs.target.clone().add(new THREE.Vector3(-Math.sin(cs.theta), 0, -Math.cos(cs.theta)).multiplyScalar(50));
  const sp = away.clone().project(p), so = away.clone().project(o);
  assert.ok(sp.y > 0 && so.y > 0 && Math.abs(so.x) < 1e-9, JSON.stringify({ sp, so }));
  // deep holes stay inside the frustum
  assert.ok(o.far - cs.radius >= 30000);
});

test("#4262 the controller: the flat map only while a drawing tool is on and the view is at Top; the drag turns but never tilts it", () => {
  const p = persp(), ref = { current: orbit({ phi: 0.9 }) }, seen = [];
  const ctl = createOrthoTop(p, ref, (on) => seen.push(on));
  assert.equal(ctl.camera(), p);
  assert.equal(ctl.setTool(true), false, "oblique: offered, not forced");
  assert.equal(ctl.camera(), p);
  ref.current.phi = 0.02; ctl.update();
  assert.equal(ctl.camera(), ctl.ortho);
  assert.equal(holdTopPhi(ctl, 0.02, 0.4), 0.02);
  ctl.setTool(false);
  assert.equal(ctl.camera(), p);
  assert.equal(holdTopPhi(ctl, 0.02, 0.4), 0.4);
  assert.deepEqual(seen, [true, false]);
  assert.equal(atTop({ phi: 0.0205 }), true); assert.equal(atTop({ phi: 0.03 }), false); assert.equal(atTop(null), false);
  const handle = activeCameraHandle({ current: p }, { current: ctl });
  assert.equal(handle.current, p);
  ctl.setTool(true);
  assert.equal(handle.current, ctl.ortho);
  assert.equal(activeCameraHandle({ current: p }, { current: null }).current, p, "before the view is built");
});

// a renderer stand-in: records each pass, what it drew and with which planes
const fakeRenderer = (log) => ({ clippingPlanes: [], autoClear: true, render(obj) { log.push({ obj: obj.name, planes: this.clippingPlanes.length, autoClear: this.autoClear, shown: obj.children.filter((c) => c.visible).map((c) => c.name) }); } });
const labels = (name, pts) => { const g = new THREE.Group(); g.name = name; pts.forEach(([x, y, z], i) => { const s = new THREE.Sprite(); s.name = `${name}${i}`; s.position.set(x, y, z); g.add(s); }); return g; };

test("#4262 / #4227 (5) while the slice is on, the labels sit out the clipped pass and are drawn whole after it; those of holes outside the slab stay hidden", () => {
  const slab = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 25), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 25)]; // -25 <= x <= 25
  const holes = labels("hole", [[0, 0, 0], [24, 5, 0], [80, 0, 0]]), samples = labels("sample", [[-30, 0, 0]]), empty = new THREE.Group();
  const log = [], r = fakeRenderer(log), scene = new THREE.Scene(); scene.name = "scene"; scene.add(holes, samples);
  const ret = renderWithLabelsUnclipped(r, {}, [holes, samples, empty, null], slab, () => { log.push({ main: true, planes: r.clippingPlanes.length, holes: holes.visible, samples: samples.visible }); return 7; });
  assert.equal(ret, 7);
  assert.deepEqual(log[0], { main: true, planes: 2, holes: false, samples: false });
  assert.deepEqual(log.slice(1), [
    { obj: "hole", planes: 0, autoClear: false, shown: ["hole0", "hole1"] },
    { obj: "sample", planes: 0, autoClear: false, shown: [] },
  ]);
  assert.equal(r.autoClear, true); assert.deepEqual(r.clippingPlanes, []);
  assert.ok(holes.visible && samples.visible && holes.children.every((c) => c.visible) && samples.children[0].visible, "everything put back");
  holes.updateMatrixWorld(true);
  assert.equal(anchorInSlab(holes.children[1].matrixWorld, slab), true); assert.equal(anchorInSlab(holes.children[2].matrixWorld, slab), false);
});

test("#4262 the labels outside the slab sit out the declutter, so the slab's own labels are not thinned out in their favour", () => {
  const slab = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 25), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 25)];
  const holes = labels("hole", [[0, 0, 0], [80, 0, 0], [-90, 0, 0]]), idle = new THREE.Group();
  assert.deepEqual(markOutOfSlab([holes, idle, null], slab), [holes]);
  assert.deepEqual(holes.children.map((c) => !!c.userData.outOfSlab), [false, true, true]);
  assert.deepEqual(markOutOfSlab([holes], slab), [], "unchanged: no new declutter");
  assert.deepEqual(markOutOfSlab([holes], []), [holes], "the slice off: cleared once");
  assert.deepEqual(holes.children.map((c) => !!c.userData.outOfSlab), [false, false, false]);
  assert.deepEqual(markOutOfSlab([holes], []), [], "and then nothing to do");
  assert.match(read("../src/lib/viewer/holeLabels.js"), /const hidden = \(sp\) => sp\.userData\?\.holeHidden === true \|\| sp\.userData\?\.outOfSlab === true;/);
  assert.match(viewerWithSidebar(), /resortTransparentVoxels\(now, camera, Object\.values\(voxelMeshesRef\.current\)\);\r?\n\s+markOutOfSlab\(sliceLabelGroups\(\), slicePlanesRef\.current\);/);
});

test("#4262 with no slice the frame is one pass, as before", () => {
  const holes = labels("hole", [[0, 0, 0]]), log = [], r = fakeRenderer(log);
  renderWithLabelsUnclipped(r, {}, [holes], [], () => log.push({ main: true, holes: holes.visible }));
  assert.deepEqual(log, [{ main: true, holes: true }]);
  holes.visible = false;
  renderWithLabelsUnclipped(r, {}, [holes], [new THREE.Plane()], () => log.push({ main: true }));
  assert.equal(log.length, 2, "a hidden label group is not drawn again");
});

test("#4262 wiring: the view renders, picks and projects with the active camera; the capture keeps the slice and its labels whole", () => {
  const v = viewerWithSidebar();
  assert.match(v, /const orthoTop = createOrthoTop\(camera, camState, setFlatMapOn, \(cs\) => orthoGroundRef\.current\?\.\(cs\) \?\? null\); orthoTopRef\.current = orthoTop;/);
  // the handle is itself ref-shaped: activeCameraRef.current must be a camera, never the handle (found live: a useRef around it gave every click the raycaster's default ray)
  assert.match(v, /const \[activeCameraRef\] = useState\(\(\) => activeCameraHandle\(cameraRef, orthoTopRef\)\);/);
  assert.ok(!/activeCameraRef\.current\.current|activeCameraRef = useRef/.test(v));
  assert.match(v, /      orthoTop\.update\(\); \/\/ #4262/);
  assert.match(v, /camera\.updateProjectionMatrix\(\); orthoTop\.update\(\); renderer\.setSize\(w, h\);/);
  assert.match(v, /const camera = orthoTop\.camera\(\); \/\/ #4262/);
  assert.match(v, /renderWithLabelsUnclipped\(renderer, camera, sliceLabelGroups\(\), slicePlanesRef\.current, \(\) => renderer\.render\(scene, camera\)\);/);
  assert.match(v, /withEveryLabel\(hl, renderCamera, outW, outH, \(\) => renderWithLabelsUnclipped\(renderer, renderCamera, sliceLabelGroups\(\), slicePlanesRef\.current/);
  assert.ok(!/renderer\.clippingPlanes = slicePlanesRef\.current/.test(v), "the slice planes are set in one place (sliceLabels.js)");
  assert.equal((v.match(/setFromCamera\([^;]*, orthoTop\.camera\(\)\)/g) || []).length, 2, "hover and the context menu");
  assert.match(v, /wheelZoom\(e, renderer\.domElement, orthoTop\.camera\(\)/);
  assert.equal((v.match(/raycaster\.setFromCamera\([^;]*, cameraRef\.current\)/g) || []).length, 0, "every click raycast takes the active camera");
  assert.match(v, /const drawTool = !!\(sectionMode \|\| measureMode \|\| interpret\.on\);/);
  assert.match(v, /\{drawTool && !flatMapOn && <button data-btn-own="" onClick=\{goFlatMap\}/);
  assert.match(v, /cs\.phi = holdTopPhi\(orthoTop, cs\.phi,/);
});
