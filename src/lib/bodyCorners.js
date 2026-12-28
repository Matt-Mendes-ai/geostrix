// TASKS.csv #5928 — where a model body's corners stand in the 3D view. The view draws in 32-bit numbers relative to its origin, and a body placed while the origin
// is far off (0, 0, 0 until the drillhole build has run: a project just opened, a language change, a solid imported into an empty project) has its corners rounded:
// 0.5 m at northing 6,562,000. Moving those corners to the right origin (#407) kept them rounded, and a 0.4 m vein lost or gained up to a third of its volume.
// So a body nobody has edited is put back from its world corners instead: the ones saved with the project, or the importer's own.
import { sceneVertsToWorldFlat, TYPED_MIN_VERTICES } from "./meshFlat.js";

const FAR_M = 10000; // a move shorter than this keeps under 1 mm in 32-bit numbers: the body is shifted, finer than corners saved to 1 cm
const r2 = (v) => Math.round(v * 100) / 100; // 1 cm: see store.jsx's size note
const given = new WeakMap(); // drawn position array -> { vertices, version }: the exact corners of a body not saved yet

// world (easting, northing, elevation) -> scene (east, up, south), into `out`
export function placeCorners(out, w, o) {
  for (let i = 0; i < w.length; i += 3) { out[i] = w[i] - o.x; out[i + 1] = w[i + 2] - o.z; out[i + 2] = o.y - w[i + 1]; }
  return out;
}
// a new body's drawn corners; its world ones are kept until savedCorners has read them
export function drawnCorners(w, o) {
  const a = placeCorners(new Float32Array(w.length), w, o);
  given.set(a, { vertices: w, version: 0 });
  return a;
}
// what the project keeps of a body, with what says it is still that body: { uuid, version, vertices, indices }. An edit in place raises the attribute's version.
export function savedCorners(geo, o) {
  const pos = geo.attributes.position, g = given.get(pos.array), out = sceneVertsToWorldFlat(geo, o, r2, pos.count >= TYPED_MIN_VERTICES /* #5277 */);
  if (g?.version === pos.version) for (let i = 0; i < g.vertices.length; i++) out.vertices[i] = r2(g.vertices[i]);
  given.delete(pos.array);
  return { uuid: geo.uuid, version: pos.version, ...out };
}
// scene coordinates kept at the origin `from`, in place, to the origin `to`
export function shiftCorners(a, from, to) {
  const dx = from.x - to.x, dy = from.z - to.z, dz = to.y - from.y;
  for (let i = 0; i < a.length; i += 3) { a[i] += dx; a[i + 1] += dy; a[i + 2] += dz; }
}
// TASKS.csv #407 — the origin moved: every body moves with it. meshes: id -> THREE.Mesh; saved: id -> savedCorners' entry. -> how many were put back from their corners
export function rebaseBodies(meshes, saved, from, to) {
  const far = Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y), Math.abs(from.z - to.z)) > FAR_M;
  let placed = 0;
  for (const id in meshes) {
    const m = meshes[id], geo = m?.geometry, pos = geo?.attributes?.position;
    if (!pos) continue;
    const s = saved[id], own = [given.get(pos.array), s?.uuid === geo.uuid ? s : null].find((k) => k?.version === pos.version && k.vertices.length === pos.array.length);
    if (far && own) { placeCorners(pos.array, own.vertices, to); placed++; } else shiftCorners(pos.array, from, to);
    pos.needsUpdate = true;
    if (own) own.version = pos.version; // moved, not edited
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    m.userData?.lod?.child.geometry.boundingSphere?.copy(geo.boundingSphere); // the drawing copy (#795) is culled by its own
  }
  return placed;
}
// the normals three's computeVertexNormals gives, from the world corners: right whatever the origin, so nothing is worked out twice
export function cornerNormals(w, idx) {
  const n = new Float32Array(w.length);
  for (let t = 0; t + 2 < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = w[b] - w[a], uy = w[b + 2] - w[a + 2], uz = w[a + 1] - w[b + 1], vx = w[c] - w[a], vy = w[c + 2] - w[a + 2], vz = w[a + 1] - w[c + 1];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

export const NOWHERE = { x: 0, y: 0, z: 0 };
// A project that holds only solids (Matt, 2026-12-27): nothing gave its view an origin, so they stayed rounded. Their own centre is the origin then.
// opened: the project's first time in this view; later only a centre more than FAR_M away moves it. The camera (scene coordinates, saved so with the project) goes
// with it: cam.frame ({ o, t }: savedCamera.js) says which origin its saved target t was measured from; without it (an earlier version: 0, 0, 0) it is the origin that puts it
// nearest the solids. One that looks at nothing frames them.
// moveTo(origin) sets the origin and moves the bodies. -> true when it moved
export function anchorOnBodies({ meshes, origin: o, cam, opened, moveTo, fit }) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const id in meshes) {
    const g = meshes[id]?.geometry; if (!g?.attributes?.position?.count) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    ["x", "y", "z"].forEach((k, i) => { lo[i] = Math.min(lo[i], g.boundingBox.min[k]); hi[i] = Math.max(hi[i], g.boundingBox.max[k]); });
  }
  const c = lo.map((v, i) => (v + hi[i]) / 2); // scene: east, up, south
  if (!c.every(Number.isFinite) || !c.some((v) => Math.abs(v) > (opened ? 1 : FAR_M))) return false;
  const to = { x: c[0] + o.x, y: o.y - c[2], z: c[1] + o.z }, t = cam.target, size = Math.hypot(...hi.map((v, i) => v - lo[i]));
  const off = (f) => Math.hypot(t.x + f.x - to.x, t.y + f.z - to.z, t.z + to.y - f.y), f = cam.frame,
    from = !opened ? o : f && f.t.x === t.x && f.t.y === t.y && f.t.z === t.z ? f.o : [o, NOWHERE, to].sort((a, b) => off(a) - off(b))[0];
  const lost = opened && ((cam.radius === 600 && !t.x && !t.y && !t.z) || off(from) > 2 * cam.radius + size); // 600 at 0, 0, 0: the camera of a project with none saved
  const p = [t.x, t.y, t.z]; shiftCorners(p, from, to); [t.x, t.y, t.z] = p;
  moveTo(to);
  if (lost) fit?.();
  return true;
}
// the target of a saved view (a theme's, a Layout viewport's), kept in scene coordinates, at the origin of now. origin: what it was measured from, kept since
// #5928 when the project held only solids. Without it: the scene's own frame, as always, unless it was 0, 0, 0 (such a project in an earlier version)
export function viewTarget(t, origin, now, solidsOnly) {
  const here = Math.hypot(t.x, t.y, t.z), plain = Math.hypot(t.x - now.x, t.y - now.z, t.z + now.y);
  const p = [t.x, t.y, t.z]; shiftCorners(p, origin || (plain < here && (solidsOnly || here > 10 * FAR_M) ? NOWHERE : now), now);
  return { x: p[0], y: p[1], z: p[2] };
}
