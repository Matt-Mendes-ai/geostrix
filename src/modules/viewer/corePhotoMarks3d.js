// TASKS.csv #5296 phase 2 — the camera marks of the core photos in the 3D view. Loaded on first use (nothing here is imported by ViewerModule). One THREE.Points set under the scene's
// root, outside the layer groups (never picked by the hole pick, never cleared by a rebuild), a camera picture at a constant size on screen, drawn over the holes.
// It keeps itself in step: the points are rebuilt when the view's traces or the checked holes change (seen on the next frame), and the camera and the canvas come from the renderer
// itself (onBeforeRender), so the host passes only the handles useHoleHighlight already has. The pointer is read here, not by the scene's ray test: the nearest mark in screen
// pixels within a few pixels, which is what a person aims at when the marks are 20 px wide and a hole is a thin line.
import * as THREE from "three";
import { wholeX } from "../../lib/viewCentreShare.js"; // TASKS.csv #5302
import { marks3d, nearestMark } from "../../lib/corePhotos/marks.js";

export const MARKS_NAME = "core_photo_marks";
const SIZE = 20; // px
let texture = null;

function cameraTexture() {
  if (texture) return texture;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(20,26,34,0.92)"; g.beginPath(); g.roundRect(4, 14, 56, 40, 8); g.fill(); // the body
  g.beginPath(); g.roundRect(20, 6, 22, 12, 4); g.fill(); // the top
  g.fillStyle = "#ffd24a"; g.beginPath(); g.arc(32, 34, 14, 0, Math.PI * 2); g.fill(); // the lens, a bright ring so the mark reads on any ground
  g.fillStyle = "rgba(20,26,34,0.95)"; g.beginPath(); g.arc(32, 34, 8, 0, Math.PI * 2); g.fill();
  texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function clearMarks(root) {
  const old = root?.getObjectByName?.(MARKS_NAME);
  if (!old) return;
  root.remove(old);
  old.geometry?.dispose?.(); old.material?.dispose?.();
}

// view: holeView (useHoleHighlight.js) { sceneRef, tracesRef, visibleHolesRef, lastActivityRef }; items: project.corePhotos.items
// hover(mark, clientX, clientY) | hover(null); pick(mark) on a click that was not a drag. Returns the function that takes it all away.
export function showMarks(view, items, { hover, pick }) {
  let dead = false, raf = 0, tries = 0, pts = null, root = null, el = null, cam = null, marks = [], seen = {}, redrawing = false, last = null, down = null, rafMove = 0;
  const draw = () => {
    redrawing = false; if (dead || !pts) return;
    const traces = view.tracesRef.current || [], vis = view.visibleHolesRef.current || {};
    seen = { t: view.tracesRef.current, v: view.visibleHolesRef.current };
    marks = marks3d(items, traces, vis);
    const pos = new Float32Array(marks.length * 3);
    marks.forEach((m, i) => { pos[i * 3] = m.x; pos[i * 3 + 1] = m.y; pos[i * 3 + 2] = m.z; });
    pts.geometry.dispose(); pts.geometry = new THREE.BufferGeometry(); pts.geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    if (view.lastActivityRef) view.lastActivityRef.current = Date.now(); // wake the render loop
  };
  const project = (m) => {
    if (!cam || !root) return null;
    const v = new THREE.Vector3(m.x, m.y, m.z).applyMatrix4(root.matrixWorld).project(cam);
    if (v.z > 1 || v.z < -1) return null;
    const r = el.getBoundingClientRect();
    return [(v.x * 0.5 + 0.5) * r.width, (-v.y * 0.5 + 0.5) * r.height];
  };
  const at = (e) => { if (!el) return null; const r = el.getBoundingClientRect(); return nearestMark(marks, project, wholeX(e.clientX - r.left), e.clientY - r.top, SIZE * 0.6); };
  const move = (e) => {
    last = e;
    if (e.buttons) { hover(null); return; } // not while the view is being turned
    if (rafMove) return;
    rafMove = requestAnimationFrame(() => { rafMove = 0; const m = last && at(last); hover(m, last?.clientX, last?.clientY); });
  };
  const leave = () => hover(null);
  const dn = (e) => { down = { x: e.clientX, y: e.clientY }; };
  const click = (e) => {
    const was = down; down = null;
    if (was && Math.hypot(e.clientX - was.x, e.clientY - was.y) > 4) return; // a drag
    const m = at(e); if (!m) return;
    e.stopPropagation(); hover(null); pick(m);
  };
  const attach = (canvas) => {
    el = canvas;
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave); el.addEventListener("pointerdown", dn, true); el.addEventListener("click", click, true);
  };
  const start = () => {
    if (dead) return;
    root = view.sceneRef?.current?.getObjectByName("root");
    if (!root) { if (tries++ < 300) raf = requestAnimationFrame(start); return; } // the scene is not built yet
    clearMarks(root);
    const mat = new THREE.PointsMaterial({ map: cameraTexture(), size: SIZE, sizeAttenuation: false, transparent: true, alphaTest: 0.05, depthTest: false, depthWrite: false });
    pts = new THREE.Points(new THREE.BufferGeometry(), mat); pts.name = MARKS_NAME; pts.renderOrder = 996; pts.frustumCulled = false; pts.userData = { noPick: true };
    pts.onBeforeRender = (renderer, _scene, camera) => {
      cam = camera;
      if (!el) attach(renderer.domElement);
      if (!redrawing && (view.tracesRef.current !== seen.t || view.visibleHolesRef.current !== seen.v)) { redrawing = true; queueMicrotask(draw); }
    };
    root.add(pts); draw();
  };
  start();
  return () => {
    dead = true; cancelAnimationFrame(raf); cancelAnimationFrame(rafMove);
    if (el) { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); el.removeEventListener("pointerdown", dn, true); el.removeEventListener("click", click, true); }
    if (root) clearMarks(root);
    if (view.lastActivityRef) view.lastActivityRef.current = Date.now();
  };
}
