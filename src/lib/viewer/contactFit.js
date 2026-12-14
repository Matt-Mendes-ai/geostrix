// TASKS.csv #1170 — which structure picks steer a surface. All picks of the chosen types used to orient every surface: on Woodjam the
// same 38 bedding picks, 4.7 km apart and up to 800 m deep, oriented the top of the overburden, a monzonite and a one-point dyke
// alike. A pick now counts only within `reach` of that unit's own contact points.
// TASKS.csv #1171 — how far the drawn mesh misses those contact points. GemPy's octree cells follow the model box (extent / 2^level:
// about 360 m at Standard on a 5.8 km box), so a mesh can pass 45 m from the point it was fitted through, and the model check,
// measured on the scalar field, cannot see it. Pure: no three.js, no React.
import { pointsToMeshDistance } from "../surfaceSpread.js";
import { median, arrMax } from "../arrayStats.js";

export const REACH_MIN_M = 100;
export const REACH_MAX_M = 1500;

// Twice the median collar spacing, 100 m to 1.5 km; 300 m with no spacing to go on (one hole). Collars, not contact points: a
// deviated hole's own contacts sit tens of metres apart in plan, which read as "hole spacing" pinned Woodjam's reach to the floor.
export function autoReachM(collarSpacingM) {
  if (!(collarSpacingM > 0)) return 300;
  return Math.round(Math.max(REACH_MIN_M, Math.min(REACH_MAX_M, 2 * collarSpacingM)));
}

// orientations and points in one frame ({ x, y, z }): those within reachM (3D) of a contact point
export function orientationsNearContacts(orientations, points, reachM) {
  const r2 = reachM * reachM;
  const kept = (orientations || []).filter((o) => (points || []).some((p) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 + (o.z - p.z) ** 2 <= r2));
  return { kept, total: (orientations || []).length };
}

// TASKS.csv #1189 — fewer than three contacts, or all of them in a line: they do not fix a surface, its shape is only the dips.
export function tooFewContacts(points, toleranceM = 1) {
  if (!points || points.length < 3) return true;
  const a = points[0];
  let b = null, far = 0;
  for (const p of points) { const d = Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z); if (d > far) { far = d; b = p; } }
  if (far <= toleranceM) return true;
  const u = [(b.x - a.x) / far, (b.y - a.y) / far, (b.z - a.z) / far];
  return points.every((p) => {
    const v = [p.x - a.x, p.y - a.y, p.z - a.z], t = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
    return Math.hypot(v[0] - t * u[0], v[1] - t * u[1], v[2] - t * u[2]) <= toleranceM;
  });
}

// The typical length of a mesh edge: the mesh's cell size, in the mesh's units
export function meshCellSize(verts, faces) {
  if (!faces?.length) return NaN;
  const edges = [];
  for (let i = 0; i < faces.length; i += Math.max(1, Math.floor(faces.length / 500))) {
    const a = verts[faces[i][0]], b = verts[faces[i][1]];
    edges.push(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  }
  return median(edges);
}

// points: [[x, y, z]], verts: [[x, y, z]], faces: [[a, b, c]] in one frame -> { n, typical, worst, cell } in metres (n: the contacts
// measured, typical: their median miss, worst: the largest), or null with nothing to measure
// TASKS.csv #4622 (audit of 5dd0fc2) — past 2,000 contacts only every step-th was measured (the distance search was slow on the main
// thread), and the worst of that sample was reported as the worst of all, with n counting all: 2,001 contacts with one 50 m miss at
// index 1 said "worst 0 m". Every contact is measured now (the search is a tree since #4626), and n is the number measured.
export function contactFit(points, verts, faces) {
  if (!points?.length || !faces?.length) return null;
  const d = pointsToMeshDistance(points, verts, faces).filter(Number.isFinite);
  if (!d.length) return null;
  return { n: d.length, typical: median(d), worst: arrMax(d), cell: meshCellSize(verts, faces) }; // arrMax: no spread into Math.max (#371)
}

// The octree's cell for a model box: extent = [xmin, xmax, ymin, ymax, zmin, zmax], level 4 Standard, 5 Fine, 6 Very fine
export const octreeCellM = (extent, level) => Math.max(extent[1] - extent[0], extent[3] - extent[2], extent[5] - extent[4]) / 2 ** level;
