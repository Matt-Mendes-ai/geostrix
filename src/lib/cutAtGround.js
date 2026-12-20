// TASKS.csv #5280 — a surface cut AT the ground: the part above the terrain removed along the ground line inside each triangle (the crossing point on each
// straddling edge found by bisection, lib/clipMesh.js #568), not by dropping every cell whose centre is above it, which left a sheet standing up to a cell
// (50-100 m on a box-wide fault sheet) above the relief. Used by the Faults pane's sheets and order 2 / 3 surfaces; a stack run cuts its own surfaces
// with the same clipMesh (modellingRuns, clipToTopo). Pure.
import { clipMesh } from "./clipMesh.js";

// the terrain's node spacing (m): a surface whose cells are about this size follows the ground line to a few centimetres; null with no terrain
export function terrainStepM(terrain) {
  const b = terrain?.bbox;
  if (!b || !(terrain.gridW > 1) || !(terrain.gridH > 1)) return null;
  return Math.min((b[2] - b[0]) / (terrain.gridW - 1), (b[3] - b[1]) / (terrain.gridH - 1));
}

// cells across a span so that they are about `stepM` (at least `min`, at most `max`), for a sheet that will be cut at the ground
export const cellsFor = (spanM, stepM, min = 40, max = 120) => (stepM > 0 && spanM > 0 ? Math.max(min, Math.min(max, Math.ceil(spanM / stepM))) : min);

// mesh: { positions: flat xyz, indices: flat }; ground(x, y) -> z or NaN (no ground there: that part is kept). -> the same shape, only the vertices still used.
// A null ground changes nothing. tolM: how far above the ground still counts as on it (0: exact).
export function cutMeshAtGround(mesh, ground, { tolM = 0 } = {}) {
  if (!ground || !mesh?.indices?.length) return mesh;
  const p = mesh.positions, verts = [];
  for (let i = 0; i < p.length; i += 3) verts.push({ x: p[i], y: p[i + 1], z: p[i + 2] });
  const faces = [];
  for (let i = 0; i < mesh.indices.length; i += 3) faces.push([mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]]);
  const above = (v) => { const g = ground(v.x, v.y); return Number.isFinite(g) && v.z > g + tolM; };
  const c = clipMesh(verts, faces, above);
  if (!c.split && !c.removed) return mesh;
  const remap = new Int32Array(c.verts.length).fill(-1), positions = [], indices = [];
  for (const f of c.faces) for (const k of f) { if (remap[k] < 0) { remap[k] = positions.length / 3; positions.push(c.verts[k].x, c.verts[k].y, c.verts[k].z); } indices.push(remap[k]); }
  return { positions, indices };
}
