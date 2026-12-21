// TASKS.csv #5280 — a surface cut AT the ground: the part above the terrain removed along the ground line inside each triangle (the crossing point on each
// straddling edge found by bisection, lib/clipMesh.js #568), not by dropping every cell whose centre is above it, which left a sheet standing up to a cell
// (50-100 m on a box-wide fault sheet) above the relief. Used by the Faults pane's sheets and order 2 / 3 surfaces; a stack run cuts its own surfaces
// with the same clipMesh (modellingRuns, clipToTopo). Pure.
import { clipMesh } from "./clipMesh.js";
import { terrainGroundAt } from "./viewer/geomath.js"; // TASKS.csv #5292

// TASKS.csv #5292 — a fault runs through the whole box, and a box can reach past the terrain (a stack pads it past the drilling, a structural trend more):
// there was no ground to cut against, so the sheet stood up to the box top. For a fault, the ground past the terrain is its nearest edge (as #2410 takes a flat
// ground there). terrain -> (x, y) -> z (NaN over filled nodes, which are never cut against: #927), or null with no terrain.
export function groundOrEdge(terrain) {
  const b = terrain?.bbox;
  if (!b) return null;
  return (x, y) => terrainGroundAt(terrain, Math.min(b[2], Math.max(b[0], x)), Math.min(b[3], Math.max(b[1], y)));
}

// TASKS.csv #5295 — every cut of a stack run on a terrain (its faults, #5292; its unit tops and its block) takes the nearest edge's ground past the
// terrain, where a top or the block stood up to the box top (air drawn as rock, and counted in the volumes). modelGround's { kind, bbox, at } -> the same
// with no edge. A collar surface still stops at its collars, and #2410's fallback ground (no edge already) is kept.
export function groundPastEdge(ground) {
  const b = ground?.bbox;
  if (ground?.kind !== "terrain" || !b || !b.every(Number.isFinite)) return ground;
  return { ...ground, bbox: [-Infinity, -Infinity, Infinity, Infinity], at: (x, y) => ground.at(Math.min(b[2], Math.max(b[0], x)), Math.min(b[3], Math.max(b[1], y))) };
}

// TASKS.csv #5292 — a stack run's ground cut (#358 / #568), as a test the run's clipMesh calls with a SCENE vertex (x = E - ox, y = elevation - oz,
// z = -(N - oy)). ground: modelGround's { kind, bbox, at } (past its bbox nothing is cut; groundPastEdge has none). memo: the ground per E / N, shared
// by the run's surfaces (#2905).
export function sceneAboveGround(ground, o, { memo = new Map() } = {}) {
  const [txmin, tymin, txmax, tymax] = ground.bbox;
  return (v) => {
    const wx = v.x + o.x, wy = -v.z + o.y;
    if (wx < txmin || wx > txmax || wy < tymin || wy > tymax) return false;
    const k = `${wx}|${wy}`;
    let g = memo.get(k);
    if (g === undefined) memo.set(k, (g = ground.at(wx, wy)));
    return Number.isFinite(g) && v.y + o.z > g; // #927: nothing cut against the fill; #2470: or the collar surface
  };
}

// the terrain's node spacing (m): a surface whose cells are about this size follows the ground line to a few centimetres; null with no terrain
export function terrainStepM(terrain) {
  const b = terrain?.bbox;
  if (!b || !(terrain.gridW > 1) || !(terrain.gridH > 1)) return null;
  return Math.min((b[2] - b[0]) / (terrain.gridW - 1), (b[3] - b[1]) / (terrain.gridH - 1));
}

// cells across a span so that they are about `stepM` (at least `min`, at most `max`), for a sheet that will be cut at the ground
export const cellsFor = (spanM, stepM, min = 40, max = 120) => (stepM > 0 && spanM > 0 ? Math.max(min, Math.min(max, Math.ceil(spanM / stepM))) : min);

// mesh: { positions: flat xyz, indices: flat }; ground(x, y) -> z or NaN (no ground there: that part is kept). -> the same shape, only the vertices still used.
// A null ground changes nothing. tolM: how far above the ground still counts as on it (0: exact). box { x0, x1, y0, y1, z0, z1 }: also cut at the model box's
// faces (#5280 follow-up: the box's bottom edge was every cell whose centre is outside it, a sawtooth), in the same pass, so the two cuts share their crossings.
export function cutMeshAtGround(mesh, ground, { tolM = 0, box = null } = {}) {
  if ((!ground && !box) || !mesh?.indices?.length) return mesh;
  const p = mesh.positions, verts = [];
  for (let i = 0; i < p.length; i += 3) verts.push({ x: p[i], y: p[i + 1], z: p[i + 2] });
  const faces = [];
  for (let i = 0; i < mesh.indices.length; i += 3) faces.push([mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]]);
  const outBox = box ? (v) => v.x < box.x0 || v.x > box.x1 || v.y < box.y0 || v.y > box.y1 || v.z < box.z0 || v.z > box.z1 : null;
  const above = (v) => (outBox && outBox(v)) || (ground && (() => { const g = ground(v.x, v.y); return Number.isFinite(g) && v.z > g + tolM; })());
  const c = clipMesh(verts, faces, above);
  if (!c.split && !c.removed) return mesh;
  const remap = new Int32Array(c.verts.length).fill(-1), positions = [], indices = [];
  for (const f of c.faces) for (const k of f) { if (remap[k] < 0) { remap[k] = positions.length / 3; positions.push(c.verts[k].x, c.verts[k].y, c.verts[k].z); } indices.push(remap[k]); }
  return { positions, indices };
}
