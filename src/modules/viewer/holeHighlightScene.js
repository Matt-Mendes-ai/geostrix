// TASKS.csv #4319 — the highlighted drill holes in the 3D view. Loaded on first use (startup size). Nothing here rebuilds the drillhole scene:
// - the highlighted holes are drawn as their own small overlay, under the scene's root and outside the layer groups (never picked, never
//   cleared by a rebuild): a wide dark under-stroke and a bright screen-space line over each trace (Line2 widths in pixels, depthTest off,
//   so a hole behind terrain or other holes still shows), a round collar dot and an id label that keep their size on screen at any zoom;
// - its intervals stay readable: the batches' instances of those holes are copied into the overlay (same geometry, an undimmed clone of
//   the batch material) and drawn after the line, so the interval colours sit inside a bright rim (whatever "colour holes by" is set to);
// - "Dim others": every drillhole layer's materials (batches, trace chunks, labels) get a lower opacity (a material uniform; an opaque
//   one turns transparent, one program compile, cached). Restored on clear; applied again after each rebuild (its new materials). The strips
//   and bars beside the holes (useTraceBars.js) are dimmed and copied the same way (#5823).
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { makeTextSprites, fitScreenLabels } from "../../lib/viewer/textSprite.js";
import { declutterHoleLabels } from "../../lib/viewer/holeLabels.js";
import { traceBarsOf } from "../../lib/viewer/traceBars.js";

export const HIGHLIGHT_NAME = "hole_highlight";
export const HL_COLOUR = 0xff1fa8;
export const DIM_FACTOR = 0.25;
export const LABEL_CAP = 300; // labels drawn; more highlighted holes keep their line and dot
const NOT_HOLES = new Set(["surface_samples", "geophys_pts", "outcrop_labels", "sample_labels"]); // not drillhole layers: never dimmed
const NO_COPY = new Set(["holes", "hole_labels"]); // drawn by the overlay itself
const ORDER = { under: 990, line: 991, copies: 992, dot: 995, label: 1000 };

// an object's hole: its holeId, else the first line of its tip (as the Holes list's visibility pass reads it)
export function holeIdOf(ud) {
  if (!ud) return "";
  if (ud.holeId != null) return String(ud.holeId);
  const tip = ud.tip;
  if (typeof tip !== "string") return "";
  const n = tip.indexOf("\n");
  return n < 0 ? tip : tip.slice(0, n);
}

// ---------- dimming ----------
const shade = (m) => { const u = m.uniforms?.uOpacity; if (u) u.value = m.opacity; }; // #5823 — a bar's shader reads its own opacity
const dimmed = new Set(); // materials dimmed now
export function dimMaterial(m, f = DIM_FACTOR) {
  if (!m || m.opacity === undefined || m.isPickOnlyMaterial) return;
  const u = m.userData, prev = u.hlBase;
  if (prev && Math.abs(m.opacity - u.hlDim) < 1e-6) return; // dimmed already
  // a new opacity set since it was dimmed (a layer's opacity slider): that is the new base
  u.hlBase = { opacity: m.opacity, transparent: prev ? prev.transparent : m.transparent, depthWrite: prev ? prev.depthWrite : m.depthWrite };
  m.opacity *= f; u.hlDim = m.opacity; shade(m);
  if (!m.transparent) { m.transparent = true; m.needsUpdate = true; } // the program's 'opaque' key: once per program, then cached
  m.depthWrite = false;
  dimmed.add(m);
}
export function undimMaterial(m) {
  const u = m?.userData, b = u?.hlBase;
  if (!b) return;
  if (Math.abs(m.opacity - u.hlDim) < 1e-6) m.opacity = b.opacity; // else changed since: keep that
  shade(m);
  if (m.transparent !== b.transparent) { m.transparent = b.transparent; m.needsUpdate = true; }
  m.depthWrite = b.depthWrite;
  delete u.hlBase; delete u.hlDim;
}
export function undimAll() { for (const m of dimmed) undimMaterial(m); dimmed.clear(); }
const materialsOf = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);
// groups: the layer groups ({ name: THREE.Group }). Only the drawn objects are reached (a batch's members are not its children).
export function dimHoleGroups(groups, f = DIM_FACTOR) {
  for (const [name, g] of Object.entries(groups || {})) {
    if (!g || NOT_HOLES.has(name)) continue;
    g.traverse((o) => { if (o !== g) materialsOf(o).forEach((m) => dimMaterial(m, f)); });
  }
}

// ---------- the overlay ----------
const sizeV = new THREE.Vector2();
const setResolution = (mat) => (renderer) => { renderer.getSize(sizeV); if (sizeV.x && sizeV.y) mat.resolution.copy(sizeV); };
function screenLine(positions, { color, width, opacity, order }) {
  const geo = new LineSegmentsGeometry();
  geo.setPositions(positions);
  const mat = new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthTest: false, depthWrite: false });
  mat.resolution.set(1024, 768); // replaced at each draw
  const line = new LineSegments2(geo, mat);
  line.onBeforeRender = setResolution(mat);
  line.renderOrder = order; line.frustumCulled = false;
  return line;
}
let dotTexture = null;
function dotMap() {
  if (dotTexture) return dotTexture;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const ctx = c.getContext("2d");
  ctx.beginPath(); ctx.arc(32, 32, 28, 0, Math.PI * 2); ctx.fillStyle = "#1a2028"; ctx.fill();
  ctx.beginPath(); ctx.arc(32, 32, 20, 0, Math.PI * 2); ctx.fillStyle = "#" + HL_COLOUR.toString(16).padStart(6, "0"); ctx.fill();
  ctx.beginPath(); ctx.arc(32, 32, 7, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill();
  dotTexture = new THREE.CanvasTexture(c);
  return dotTexture;
}
// an undimmed copy of a batch's material, with its shader hooks (pixel tube floor, collar marker); drawn in the transparent pass so it
// comes after the overlay's lines
function copyMaterial(src, cache) {
  let m = cache.get(src);
  if (m) return m;
  m = src.clone();
  m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey;
  const b = src.userData?.hlBase;
  if (b) { m.opacity = b.opacity; m.depthWrite = b.depthWrite; }
  if (src.uniforms) m.uniforms = { ...src.uniforms, uOpacity: { value: m.opacity } }; // the shared ones (the view's height, the tube's width) stay shared
  delete m.userData.hlBase; delete m.userData.hlDim;
  m.transparent = true;
  cache.set(src, m);
  return m;
}
// of an object: one material, or a list (a big project's tubes have an end cap's too: #5823, the highlight failed there)
const copyMaterials = (o, cache) => (Array.isArray(o.material) ? o.material.map((m) => copyMaterial(m, cache)) : copyMaterial(o.material, cache));
const _m = new THREE.Matrix4(), _c = new THREE.Color();
// the instances of the highlighted holes in one layer group -> objects for the overlay (one InstancedMesh per batch)
function copiesOf(g, set, cache) {
  const out = [];
  for (const c of g.children) {
    const bm = c.userData?.batchMembers, cp = c.userData?.compact;
    if (c.userData?.barPick) { // #5823 — strips and bars
      const o = traceBarsOf(c, (h) => set.has(String(h)), copyMaterial(c.material, cache));
      if (o) { o.renderOrder = ORDER.copies; out.push(o); }
      continue;
    }
    if ((bm || cp) && c.isInstancedMesh) {
      const rows = [];
      const n = bm ? bm.length : cp.rows.length;
      for (let i = 0; i < n; i++) {
        if (bm ? bm[i].visible === false : cp.hidden[i]) continue;
        if (set.has(holeIdOf(bm ? bm[i].userData : cp.rows[i]))) rows.push(i);
      }
      if (!rows.length) continue;
      const inst = new THREE.InstancedMesh(c.geometry, copyMaterials(c, cache), rows.length);
      rows.forEach((i, k) => {
        if (cp) _m.fromArray(cp.base, i * 16); else c.getMatrixAt(i, _m);
        inst.setMatrixAt(k, _m);
        if (c.instanceColor) { c.getColorAt(i, _c); inst.setColorAt(k, _c); }
      });
      inst.matrixAutoUpdate = false; inst.matrix.copy(c.matrixWorld); inst.matrixWorld.copy(c.matrixWorld);
      inst.renderOrder = ORDER.copies; inst.frustumCulled = false;
      inst.userData.ownGeometry = false;
      out.push(inst);
    } else if (!c.userData?.pickIgnore && !c.userData?.traceChunk && (c.isMesh || c.isLine || c.isPoints) && c.visible !== false && set.has(holeIdOf(c.userData))) {
      const o = new c.constructor(c.geometry, copyMaterials(c, cache));
      o.matrixAutoUpdate = false; o.matrix.copy(c.matrixWorld); o.matrixWorld.copy(c.matrixWorld);
      o.renderOrder = ORDER.copies; o.frustumCulled = false;
      o.userData.ownGeometry = false;
      out.push(o);
    }
  }
  return out;
}

export function disposeHighlight(overlay) {
  if (!overlay) return;
  overlay.parent?.remove(overlay);
  const mats = new Set();
  overlay.traverse((o) => {
    if (o.userData?.ownGeometry !== false) o.geometry?.dispose?.();
    if (o.isInstancedMesh) o.dispose(); // its instance buffers (the geometry is the batch's)
    materialsOf(o).forEach((m) => mats.add(m));
  });
  for (const m of mats) { if (m.map && m.map !== dotTexture) m.map.dispose?.(); m.dispose?.(); }
}

// root: the scene's root group; groups: the layer groups; traces: [{ hole_id, pts }] (scene coordinates); ids: the highlighted holes;
// prev: the overlay drawn last (removed and disposed). -> the new overlay, or null when nothing is highlighted
export function syncHighlight(root, layerGroups, traces, ids, { dim = true, visibleHoles = {}, prev = null } = {}) {
  disposeHighlight(prev);
  undimAll();
  if (!root || !ids?.length) return null;
  const bars = root.children.find((c) => c.name === "trace_bars"); // #5823 — a group of its own, not one of the layers
  const groups = bars ? { ...layerGroups, trace_bars: bars } : layerGroups;
  const set = new Set(ids.map(String));
  const holes = (traces || []).filter((t) => set.has(String(t.hole_id)) && visibleHoles[t.hole_id] !== false && t.pts?.length);
  const overlay = new THREE.Group(); overlay.name = HIGHLIGHT_NAME; overlay.matrixAutoUpdate = false;
  overlay.userData = { noPick: true, count: holes.length, subs: [] };
  if (holes.length) {
    const pos = [];
    for (const t of holes) {
      const p = t.pts;
      if (p.length === 1) { pos.push(p[0].x, p[0].y, p[0].z, p[0].x, p[0].y - 1, p[0].z); continue; }
      for (let i = 0; i + 1 < p.length; i++) pos.push(p[i].x, p[i].y, p[i].z, p[i + 1].x, p[i + 1].y, p[i + 1].z);
    }
    overlay.add(screenLine(pos, { color: 0x1a2028, width: 9, opacity: 0.55, order: ORDER.under }));
    overlay.add(screenLine(pos, { color: HL_COLOUR, width: 5, opacity: 1, order: ORDER.line }));
    // the intervals of those holes, per layer (shown while their layer is: tickHighlight)
    const drawn = new Set(holes.map((t) => String(t.hole_id))); // not a hole unchecked in the Holes list
    const cache = new Map();
    for (const [name, g] of Object.entries(groups || {})) {
      if (!g || NOT_HOLES.has(name) || NO_COPY.has(name)) continue;
      const copies = copiesOf(g, drawn, cache);
      if (!copies.length) continue;
      const sub = new THREE.Group(); sub.name = `hl_${name}`; sub.matrixAutoUpdate = false;
      copies.forEach((o) => sub.add(o));
      sub.visible = g.visible !== false;
      overlay.add(sub); overlay.userData.subs.push([sub, name, g]);
    }
    // collar dots
    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(holes.flatMap((t) => [t.pts[0].x, t.pts[0].y, t.pts[0].z]), 3));
    const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ size: 16, sizeAttenuation: false, map: dotMap(), transparent: true, alphaTest: 0.1, depthTest: false, depthWrite: false }));
    dots.renderOrder = ORDER.dot; dots.frustumCulled = false;
    overlay.add(dots);
    // id labels, above the collar
    const labels = new THREE.Group(); labels.name = "hl_labels";
    const shown = holes.slice(0, LABEL_CAP);
    makeTextSprites(shown.map((t) => String(t.hole_id)), { color: "#ffffff", bg: "rgba(200,0,120,0.95)" }).forEach((sp, i) => {
      const p = shown[i].pts[0];
      sp.position.set(p.x, p.y, p.z); sp.renderOrder = ORDER.label;
      sp.userData = { tip: String(shown[i].hole_id) };
      labels.add(sp);
    });
    overlay.add(labels); overlay.userData.labels = labels;
  }
  root.add(overlay);
  overlay.updateMatrixWorld(true);
  // the copies keep the batches' world matrices (updateMatrixWorld recomposed nothing: matrixAutoUpdate is off)
  if (dim && holes.length) dimHoleGroups(groups); // none drawn (all unchecked): nothing to stand out, nothing dimmed
  return overlay;
}

// each drawn frame: a layer's copies shown with the layer; the labels sized and thinned for the camera
export function tickHighlight(overlay, groups, camera, width, height) {
  if (!overlay?.parent) return;
  for (const [sub, name, g] of overlay.userData.subs) { const v = (groups?.[name] || g)?.visible !== false; if (sub.visible !== v) sub.visible = v; }
  const labels = overlay.userData.labels;
  if (labels?.children.length) { fitScreenLabels(labels, camera, height); declutterHoleLabels(labels, camera, width, height); }
}
