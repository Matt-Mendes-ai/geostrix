// TASKS.csv #5302b — Compare in the 3D view (docs/model-interpretations.md §5): one renderer, two viewports side by side with one camera (linked
// by construction), each drawing only its interpretation's outputs; or, with Difference, one view of the cells where the two differ, in one colour
// (Matt's answer, Q5). Loaded by Compare only. refs: ViewerModule's (lib/viewCentreShare.js viewCentre.refs).
import * as THREE from "three";
import { viewCentre } from "../../lib/viewCentreShare.js";

export const DIFFER_COLOUR = "#d6336c"; // "they differ": no lithology default uses it

const meshOf = (refs, id) => refs.implicitMeshesRef.current?.[id] || refs.voxelMeshesRef.current?.[id];

// draw(): with the outputs in vis (id -> shown) set so, then each put back as it was
function withVisibility(refs, vis, draw) {
  const was = [];
  for (const [id, v] of vis) { const m = meshOf(refs, id); if (m) { was.push([m, m.visible]); m.visible = v; } }
  try { return draw(); } finally { for (const [m, v] of was) m.visible = v; }
}

// sides: one visibility map per viewport (two: side by side; one: the whole view). -> the render loop's split(renderer, camera, mount, drawMain)
export function makeSplit(refs, sides) {
  return (renderer, camera, mount, main) => {
    const W = mount.clientWidth, H = mount.clientHeight;
    if (sides.length === 1) return withVisibility(refs, sides[0], main);
    const half = Math.floor(W / 2), persp = camera.isPerspectiveCamera, keep = persp ? camera.aspect : [camera.left, camera.right];
    renderer.setScissorTest(true);
    try {
      sides.forEach((vis, k) => {
        const x = k ? half : 0, w = k ? W - half : half;
        renderer.setViewport(x, 0, w, H); renderer.setScissor(x, 0, w, H);
        if (persp) camera.aspect = w / H;
        else { const c = (keep[0] + keep[1]) / 2, hw = ((keep[1] - keep[0]) * w) / W / 2; camera.left = c - hw; camera.right = c + hw; }
        camera.updateProjectionMatrix();
        withVisibility(refs, vis, main);
      });
    } finally {
      if (persp) camera.aspect = keep; else { camera.left = keep[0]; camera.right = keep[1]; }
      camera.updateProjectionMatrix();
      renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
    }
  };
}

// Picking while Compare is on. The view's own tools (hover tip, status bar, Identify, Measure, a section's clicks) take the whole canvas for one view:
// in the split they met what is drawn elsewhere, so a tip named another hole. Their rays are moved here to the half under the pointer and meet only
// what that half draws. Each half has the whole view's scale, so its point is the whole view's, moved sideways by the halves' centres.
let picking = null; // { refs, sides } while Compare is on
const sideOf = new WeakMap(); // raycaster -> the half its last ray was cast in
let patched = false;
const halfAt = (px, W) => { const half = Math.floor(W / 2), k = px < half ? 0 : 1; return { k, x: px + (W - (k ? W + half : half)) / 2 }; };

// the hits this half draws; a surface shown in it but hidden in the live view answers as shown (its live state stays as it is)
function drawnHits(rc, hits) {
  const k = picking ? sideOf.get(rc) : undefined;
  if (k === undefined) return hits;
  const shown = new Map();
  for (const [id, v] of picking.sides[k]) { const m = meshOf(picking.refs, id); if (m) shown.set(m, v); }
  const kept = hits.filter((h) => { for (let o = h.object; o; o = o.parent) if (shown.get(o) === false) return false; return true; });
  for (const h of kept) if (shown.get(h.object) && !h.object.visible) h.object = Object.create(h.object, { visible: { value: true } });
  hits.length = 0; for (const h of kept) hits.push(h); // in place: the caller may hold the array it passed in
  return hits;
}

function patchRaycaster() { // once, and inert while picking is null (verticalExaggeration.js patches the same method; either order works)
  if (patched) return;
  patched = true;
  const P = THREE.Raycaster.prototype, cast = P.setFromCamera, one = P.intersectObject, many = P.intersectObjects;
  P.setFromCamera = function setFromCameraCompare(coords, camera) {
    sideOf.delete(this);
    if (!picking || camera !== picking.refs.orthoTopRef.current?.camera()) return cast.call(this, coords, camera);
    if (picking.sides.length === 1) { sideOf.set(this, 0); return cast.call(this, coords, camera); }
    const W = picking.refs.mountRef.current?.clientWidth || 1, h = halfAt(((coords.x + 1) / 2) * W, W);
    sideOf.set(this, h.k);
    return cast.call(this, new THREE.Vector2((h.x / W) * 2 - 1, coords.y), camera);
  };
  P.intersectObject = function (...a) { return drawnHits(this, one.apply(this, a)); };
  P.intersectObjects = function (...a) { return drawnHits(this, many.apply(this, a)); };
}

// sides as makeSplit's, or null when Compare closes. viewCentre.fullX(px): the whole view's x of a pixel in the split, for what is found by projection.
export function setPicking(refs, sides) {
  picking = refs && sides ? { refs, sides } : null;
  if (picking) patchRaycaster();
  if (picking && sides.length === 2) viewCentre.fullX = (px) => halfAt(px, refs.mountRef.current?.clientWidth || 1).x;
  else delete viewCentre.fullX;
}

// cells: interpretationCompare.js differCells(...) (world E, N, elevation); origin: the scene's world origin. Scene axes: x = E, y = up, z = -N.
export function differenceMesh(cells, origin) {
  const n = cells.centres.length / 3, [dx, dy, dz] = cells.size;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(dx, dz, dy), new THREE.MeshLambertMaterial({ color: DIFFER_COLOUR, transparent: true, opacity: 0.55, depthWrite: false }), Math.max(1, n));
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m.makeTranslation(cells.centres[i * 3] - origin.x, cells.centres[i * 3 + 2] - origin.z, origin.y - cells.centres[i * 3 + 1]);
    mesh.setMatrixAt(i, m);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.userData = { compareDiff: true, a: cells.a, b: cells.b };
  return mesh;
}

export function disposeMesh(mesh) {
  mesh?.parent?.remove(mesh);
  mesh?.geometry?.dispose(); mesh?.material?.dispose(); mesh?.dispose?.();
}

// the cell under a pointer event, or null: { a, b } unit names (interpretationCompare.js NONE "" for no unit)
export function cellUnder(refs, mesh, e) {
  const dom = refs.rendererRef.current?.domElement, cam = refs.orthoTopRef.current?.camera();
  if (!dom || !cam || !mesh) return null;
  const r = dom.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
  const hit = ray.intersectObject(mesh, false)[0];
  return hit && hit.instanceId != null ? { a: mesh.userData.a[hit.instanceId], b: mesh.userData.b[hit.instanceId] } : null;
}
