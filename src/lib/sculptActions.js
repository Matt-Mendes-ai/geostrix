// TASKS.csv #5671 — what a sculpt edit runs, split from useSculpt.js so that it is not in the startup JavaScript: loaded when sculpt mode starts. Each
// function takes the hook's live state, setters and refs (`c`) first; the how and why are in useSculpt.js's header.
import { notice, appendNotice, errorNotice, asFailure } from "./notices.js"; // TASKS.csv #1119 — the sculpt messages in the interface language
import { t as tr } from "./i18n.js";
import * as THREE from "three";
import { fig } from "./metreUnits.js"; // TASKS.csv #5334
import { metresBlock } from "./metresBlock.js"; // TASKS.csv #5340
import { volumeWithheld } from "./paneSteps.js"; // TASKS.csv #5720
import { shiftCorners } from "./bodyCorners.js";
import { applyBrush, brushNormal, buildBrush, captureUndo, computeVertexNormals, countFlippedTriangles, expandForNormals, restoreUndo, signedVolume, trianglesUnderBrush, updatePatchNormals, volumeDelta } from "./sculpt.js";

const DEFAULT_RADIUS = 25; // metres — a sensible starting brush for a drillhole-scale contact
const MAX_HISTORY = 30;

// ---- the brush marker (a ring on the surface + an arrow showing the offset) --------------------
// depthTest:false so the ring stays visible when the brush sits on the far side of the shell —
// otherwise the one moment you most need to see where the brush is (editing a surface you are
// looking through) is the moment it disappears.
export function clearMarker(c) {
  const { markerRef } = c;
  const m = markerRef.current;
  if (!m) return;
  m.parent?.remove(m);
  m.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  markerRef.current = null;
}

export function drawMarker(c, center, dir, r, off) {
  const { markerRef, groupRef } = c;
  clearMarker(c);
  const group = groupRef?.current;
  if (!group) return;
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x2f6fd0, depthTest: false, transparent: true, opacity: 0.95 });
  // Circle of radius r in the plane perpendicular to dir, centred on the anchor.
  const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
  const u = new THREE.Vector3().crossVectors(up, n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u).normalize();
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    pts.push(
      center.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * r,
      center.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * r,
      center.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * r,
    );
  }
  const cg = new THREE.BufferGeometry();
  cg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const ring = new THREE.Line(cg, mat);
  ring.renderOrder = 999;
  g.add(ring);
  // Offset arrow: from the anchor to where the centre vertex will end up (weight 1 there, so the
  // arrow tip is literally the new position of the vertex nearest the click).
  const ag = new THREE.BufferGeometry();
  ag.setAttribute("position", new THREE.Float32BufferAttribute([
    center.x, center.y, center.z,
    center.x + n.x * off, center.y + n.y * off, center.z + n.z * off,
  ], 3));
  const arrow = new THREE.Line(ag, new THREE.LineBasicMaterial({ color: 0xd0662f, depthTest: false, transparent: true, opacity: 0.95 }));
  arrow.renderOrder = 999;
  g.add(arrow);
  group.add(g);
  markerRef.current = g;
}

// ---- geometry plumbing ------------------------------------------------------------------------
// Push the current position array into the GPU buffer and re-shade only the affected patch.
// computeBoundingSphere/Box are NOT optional: three.js caches them, and raycasting (which is how the
// next brush gets placed) tests the bounding sphere first — a vertex pushed outside a stale sphere
// becomes unclickable.
export function refreshGeometry(c, mesh, patch) {
  const geo = mesh.geometry;
  geo.attributes.position.needsUpdate = true;
  const nrm = geo.attributes.normal;
  if (nrm && patch) {
    updatePatchNormals(geo.attributes.position.array, geo.index.array, patch, nrm.array);
    nrm.needsUpdate = true;
  } else {
    geo.computeVertexNormals();
  }
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
}

export function sceneToWorld(c, p) {
  const { originRef } = c;
  const o = originRef?.current || { x: 0, y: 0, z: 0 };
  return { x: p.x + o.x, y: o.y - p.z, z: p.y + o.z };
}

// TASKS.csv #5928 — an edit's kept scene coordinates (`of`: the arrays of `k` that hold them), moved to the origin of now: put back as they were kept, they tore
// the body once holes added or removed had moved the origin
function atOrigin(c, k, of) {
  const o = c.originRef?.current;
  if (!o || !k.origin || (o.x === k.origin.x && o.y === k.origin.y && o.z === k.origin.z)) return;
  for (const a of of) shiftCorners(a, k.origin, o);
  if (k.center) { const p = [k.center.x, k.center.y, k.center.z]; shiftCorners(p, k.origin, o); [k.center.x, k.center.y, k.center.z] = p; }
  k.origin = { ...o };
}

// ---- placing / previewing ---------------------------------------------------------------------
// Restore whatever the pending (uncommitted) preview moved, straight back from the untouched base
// copy. Called before every re-apply so a preview is always evaluated from the ORIGINAL geometry
// rather than accumulated on top of the last preview.
export function revertPreview(c) {
  const { anchorRef, meshesRef } = c;
  const a = anchorRef.current;
  if (!a) return;
  const mesh = meshesRef.current[a.surfaceId];
  if (!mesh?.geometry) return;
  atOrigin(c, a, [a.base]);
  const pos = mesh.geometry.attributes.position.array;
  for (let k = 0; k < a.brush.count; k++) {
    const i = a.brush.indices[k] * 3;
    pos[i] = a.base[i]; pos[i + 1] = a.base[i + 1]; pos[i + 2] = a.base[i + 2];
  }
  refreshGeometry(c, mesh, a.patch);
}

export function applyPreview(c, a, off, ax) {
  const { meshesRef } = c;
  const mesh = meshesRef.current[a.surfaceId];
  if (!mesh?.geometry) return null;
  atOrigin(c, a, [a.base]);
  const pos = mesh.geometry.attributes.position.array;
  const dir = ax === "vertical" ? { x: 0, y: 1, z: 0 } : a.normal;
  applyBrush(a.base, a.brush, dir, off, pos);
  refreshGeometry(c, mesh, a.patch);
  // O(brush) exact volume change — see sculpt.js volumeDelta. Reported live, and it is the real
  // number, not an estimate: the divergence-theorem sum is per-triangle, so the untouched triangles
  // cancel exactly.
  const dV = volumeDelta(a.base, pos, mesh.geometry.index.array, a.tris);
  const flip = countFlippedTriangles(a.base, pos, mesh.geometry.index.array, a.tris);
  drawMarker(c, a.center, dir, a.brush.radius, off);
  return { dV, flipped: flip.flipped, dir };
}

export function placeAnchor(c, surfaceId, center, r) {
  const { anchorRef, meshesRef, notify, setOffsetState, setAnchorInfo } = c;
  const mesh = meshesRef.current[surfaceId];
  const geo = mesh?.geometry;
  if (!geo?.index) { notify(notice("This surface has no indexed geometry, so it can't be sculpted.")); return; }
  const t0 = performance.now();
  const pos = geo.attributes.position.array;
  const idx = geo.index.array;
  // The base copy is the pending edit's "before". It is also the undo source, and the buffer every
  // preview is re-evaluated from.
  const base = Float32Array.from(pos);
  const brush = buildBrush(base, center, r);
  if (!brush.count) {
    notify(notice("No vertices within {r} m of that point — increase the brush radius and click again. (A coarse marching-cubes surface can have several metres between vertices.)", { r }));
    return;
  }
  const normals = computeVertexNormals(base, idx);
  const tris = trianglesUnderBrush(idx, brush);
  const patch = expandForNormals(idx, tris, base.length / 3);
  const normal = brushNormal(normals, brush) || { x: 0, y: 1, z: 0 };
  const baseVolume = Math.abs(signedVolume(base, idx));
  const buildMs = performance.now() - t0;
  const a = { surfaceId, center, origin: { ...c.originRef?.current }, base, brush, tris, patch, normal, baseVolume, buildMs };
  anchorRef.current = a;
  const w = sceneToWorld(c, center);
  setAnchorInfo({
    surfaceId,
    world: { x: Math.round(w.x * 100) / 100, y: Math.round(w.y * 100) / 100, z: Math.round(w.z * 100) / 100 },
    vertices: brush.count,
    triangles: tris.length,
    totalVertices: base.length / 3,
    normal: { x: +normal.x.toFixed(3), y: +normal.y.toFixed(3), z: +normal.z.toFixed(3) },
    baseVolume,
    buildMs: +buildMs.toFixed(1),
    dV: 0, flipped: 0,
  });
  setOffsetState(0);
  drawMarker(c, center, normal, r, 0);
}

// ---- the click handler ViewerModule hangs off the 3D view -------------------------------------
export function handleViewClick(c, e) {
  const { anchorRef, raycasterRef, meshesRef, mountRef, cameraRef, notify, targetId, radius } = c;
  const mesh = meshesRef.current[targetId];
  const mount = mountRef.current;
  const camera = cameraRef.current;
  if (!mesh || !mount || !camera) return;
  if (!mesh.visible) { notify(asFailure(notice("That surface is hidden — show it before sculpting."))); return; }
  const rect = mount.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const my = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycasterRef.current.setFromCamera(new THREE.Vector2(mx, my), camera);
  // Only this surface is a raycast target, deliberately: clicking "through" a drillhole trace or a
  // terrain drape that happens to sit in front of the patch you are aiming at should still land on
  // the surface being edited, not silently do nothing.
  const hits = raycasterRef.current.intersectObject(mesh, false);
  if (!hits.length) { notify(notice("That click didn't land on the surface being sculpted. Aim at the surface itself (it is drawn translucent — the nearest point on it under the cursor is what gets picked).")); return; }
  if (anchorRef.current) revertPreview(c);
  clearMarker(c);
  const center = { x: hits[0].point.x, y: hits[0].point.y, z: hits[0].point.z };
  placeAnchor(c, targetId, center, radius);
}

// ---- UI setters that re-evaluate the preview ---------------------------------------------------
export function setOffset(c, v) {
  const { anchorRef, axis, setOffsetState, setAnchorInfo } = c;
  const off = Number.isFinite(+v) ? +v : 0;
  setOffsetState(off);
  const a = anchorRef.current;
  if (!a) return;
  const res = applyPreview(c, a, off, axis);
  if (res) setAnchorInfo((p) => p && { ...p, dV: res.dV, flipped: res.flipped });
}

export function setAxis(c, v) {
  const { anchorRef, offset, setAxisState, setAnchorInfo } = c;
  setAxisState(v);
  const a = anchorRef.current;
  if (!a) return;
  revertPreview(c);
  const res = applyPreview(c, a, offset, v);
  if (res) setAnchorInfo((p) => p && { ...p, dV: res.dV, flipped: res.flipped });
}

// Changing the radius rebuilds the brush entirely. The old preview must be reverted FIRST: a
// shrinking radius would otherwise strand the vertices that were inside the old brush but are
// outside the new one, permanently displaced and no longer under anyone's control.
export function setRadius(c, v) {
  const { anchorRef, offset, axis, setRadiusState, setOffsetState, setAnchorInfo } = c;
  const r = Number.isFinite(+v) && +v > 0 ? +v : DEFAULT_RADIUS;
  setRadiusState(r);
  const a = anchorRef.current;
  if (!a) return;
  revertPreview(c);
  const center = a.center, sid = a.surfaceId;
  anchorRef.current = null;
  placeAnchor(c, sid, center, r);
  // placeAnchor resets the offset to 0 (the brush it just built is a different brush); re-apply the
  // offset the user had dialled in so changing the radius doesn't wipe their in-progress edit.
  const na = anchorRef.current;
  if (na && offset) {
    setOffsetState(offset);
    const res = applyPreview(c, na, offset, axis);
    if (res) setAnchorInfo((p) => p && { ...p, dV: res.dV, flipped: res.flipped });
  }
}

// ---- commit -----------------------------------------------------------------------------------
export function apply(c) {
  const { anchorRef, historyRef, meshesRef, setImplicitSurfaces, onGeometryEdited, notify, offset, axis, setOffsetState, setAnchorInfo, setHistoryDepth } = c;
  const a = anchorRef.current;
  if (!a) return;
  if (!offset) { notify(notice("Offset is 0 — nothing to apply.")); return; }
  const mesh = meshesRef.current[a.surfaceId];
  const geo = mesh?.geometry;
  if (!geo) return;
  atOrigin(c, a, [a.base]);
  const t0 = performance.now();
  const pos = geo.attributes.position.array;
  const idx = geo.index.array;
  // Undo record captures the ORIGINAL coordinates of exactly the vertices this brush moved (a few KB,
  // vs. a megabyte for a whole-mesh snapshot — see sculpt.js captureUndo).
  const record = { ...captureUndo(a.base, a.brush), origin: a.origin };
  const volAfter = Math.abs(signedVolume(pos, idx));
  const flip = countFlippedTriangles(a.base, pos, idx, a.tris);
  const w = sceneToWorld(c, a.center);
  const edit = {
    at: new Date().toISOString(),
    axis, offsetM: +offset.toFixed(3), radiusM: a.brush.radius,
    verticesMoved: a.brush.count,
    anchorEasting: Math.round(w.x * 100) / 100,
    anchorNorthing: Math.round(w.y * 100) / 100,
    anchorElevation: Math.round(w.z * 100) / 100,
    volumeBeforeM3: a.baseVolume,
    volumeAfterM3: volAfter,
    flippedTriangles: flip.flipped,
  };
  historyRef.current[a.surfaceId] = [...(historyRef.current[a.surfaceId] || []), record].slice(-MAX_HISTORY);
  setHistoryDepth(historyRef.current[a.surfaceId].length);

  // PROVENANCE. A hand-edited surface is no longer the output of its stated parameters, and anyone
  // reading its export six months later has to be able to see that. `edited`/`editCount`/`edits` go
  // on the surface (which persists through store.jsx's generatedSurfaces, TASKS.csv #52), and
  // `params.manuallyEdited` goes into the params block that meshExport.js's provenanceLines stamps
  // into every OBJ/DXF/glTF. Both, not one: the surface fields drive the panel, the params flag
  // travels with the mesh out of the app.
  setImplicitSurfaces((p) => p.map((s) => s.id !== a.surfaceId ? s : {
    ...s,
    edited: true,
    editCount: (s.editCount || 0) + 1,
    edits: [...(s.edits || []), edit].slice(-MAX_HISTORY),
    params: s.params ? { ...s.params, manuallyEdited: true, manualEditCount: (s.editCount || 0) + 1, lastManualEditAt: edit.at } : s.params,
  }));
  // The #52 sync-out effect caches the world-space serialisation of each mesh keyed on the
  // GEOMETRY'S uuid, so that a pure metadata edit doesn't re-serialise tens of thousands of vertices.
  // Sculpting mutates the position buffer IN PLACE — the uuid does not change — so without this the
  // edit would render correctly and then be silently dropped from the saved project file. Dropping
  // the cache entry is what makes the next sync-out re-read the real geometry.
  onGeometryEdited?.(a.surfaceId);

  anchorRef.current = null;
  setAnchorInfo(null);
  setOffsetState(0);
  clearMarker(c);
  const dV = volAfter - a.baseVolume;
  const ms = performance.now() - t0;
  const fmt0 = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  const done = notice("Sculpted \"{name}\": moved {count} vertices by up to {offset} m {how} within a {radius} m brush at {e} E / {n} N / {z} m.", { name: (mesh.userData?.tip || "surface").split("\n")[0], count: a.brush.count.toLocaleString(), offset: offset.toFixed(2), how: axis === "vertical" ? tr("vertically") : tr("along the surface normal"), radius: a.brush.radius,
    e: edit.anchorEasting.toFixed(1), n: edit.anchorNorthing.toFixed(1), z: edit.anchorElevation.toFixed(1) });
  const volume = noVolume(c, a.surfaceId) ? "" : tr(" Enclosed volume {v0} → {v1} m³ ({dv} m³).", { v0: fig(fmt0(a.baseVolume)), v1: fig(fmt0(volAfter)), dv: fig(`${dV >= 0 ? "+" : ""}${fmt0(dV)}`) });
  notify(appendNotice(done, volume + (flip.flipped ? tr(" WARNING: {n} triangle(s) are now inside out. Undo and use a smaller offset or a larger radius; until then the volume above cannot be trusted.", { n: flip.flipped }) : "") + ` (${ms.toFixed(0)} ms)`)); // #1119
}

// TASKS.csv #5720 — a volume withheld on the surface's row is not given by the sculpt messages either
const noVolume = (c, id) => volumeWithheld((c.surfaces || []).find((s) => s.id === id));

export function cancelAnchor(c) {
  const { anchorRef, setOffsetState, setAnchorInfo } = c;
  if (!anchorRef.current) return;
  revertPreview(c);
  anchorRef.current = null;
  setAnchorInfo(null);
  setOffsetState(0);
  clearMarker(c);
}

// ---- undo -------------------------------------------------------------------------------------
// A LOCAL stack, not store.jsx's global undo. That is deliberate and documented in TASKS.csv #145:
// `generatedSurfaces` was explicitly excluded from the store's undo snapshot for measured
// performance reasons (that snapshot JSON.stringify-compares every tracked field on every change,
// and a surface mesh is tens of thousands of coordinates), so putting sculpt undo there would
// re-introduce exactly the cost that exclusion was measured to avoid. A sparse per-edit delta here
// costs a few KB per step and restores bit-exactly.
//
// The trade-off, stated honestly rather than hidden: this history is SESSION-LOCAL. It does not
// persist, so after a save/reload the edits are permanent (and, having gone through the project
// file's 1 cm coordinate rounding, would not restore bit-exactly anyway).
export function undo(c, surfaceId) {
  const { anchorRef, historyRef, meshesRef, setImplicitSurfaces, onGeometryEdited, notify, setHistoryDepth } = c;
  const stack = historyRef.current[surfaceId];
  if (!stack?.length) return;
  if (anchorRef.current?.surfaceId === surfaceId) cancelAnchor(c);
  const mesh = meshesRef.current[surfaceId];
  const geo = mesh?.geometry;
  if (!geo) return;
  const record = stack[stack.length - 1];
  historyRef.current[surfaceId] = stack.slice(0, -1);
  setHistoryDepth(historyRef.current[surfaceId].length);
  const pos = geo.attributes.position.array;
  atOrigin(c, record, [record.before]);
  restoreUndo(pos, record);
  geo.computeVertexNormals(); // full recompute: an undo is rare and correctness beats 3 ms here
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  const vol = Math.abs(signedVolume(pos, geo.index.array));
  setImplicitSurfaces((p) => p.map((s) => {
    if (s.id !== surfaceId) return s;
    const edits = (s.edits || []).slice(0, -1);
    const count = Math.max(0, (s.editCount || 0) - 1);
    return {
      ...s,
      edited: count > 0,
      editCount: count,
      edits,
      params: s.params ? { ...s.params, manuallyEdited: count > 0, manualEditCount: count } : s.params,
    };
  }));
  onGeometryEdited?.(surfaceId);
  notify(appendNotice(notice("Undid the last sculpt ({count} vertices restored).", { count: record.indices.length.toLocaleString() }), noVolume(c, surfaceId) ? "" : tr(" Enclosed volume is now {vol} m³.", { vol: fig(vol.toLocaleString(undefined, { maximumFractionDigits: 0 })) })));
}

export function begin(c, id) {
  const { anchorRef, historyRef, notify, setTargetId, setHistoryDepth } = c;
  if (metresBlock()) { notify(errorNotice(metresBlock())); return; } // TASKS.csv #5340: the brush is a 3D distance
  if (anchorRef.current) cancelAnchor(c);
  setTargetId(id);
  setHistoryDepth((historyRef.current[id] || []).length);
  notify(notice("Sculpt mode: click on the surface in the 3D view to place the brush, then set the radius and offset. Nothing changes until you press Apply."));
}

export function end(c) {
  const { anchorRef, notify, setTargetId } = c;
  if (anchorRef.current) { cancelAnchor(c); notify(notice("Sculpt mode off — the un-applied preview was discarded.")); }
  setTargetId(null);
}

// the surface being sculpted is gone (removed, or another project opened): sculpt mode ends, with nothing to put back
export function dropTarget(c) {
  c.anchorRef.current = null;
  c.setAnchorInfo(null);
  c.setOffsetState(0);
  c.setTargetId(null);
  clearMarker(c);
}
