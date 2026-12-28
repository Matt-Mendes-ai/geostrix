// TASKS.csv #5671 — split from modelHelpers.js: the first screen uses that file, and with this it loaded all of meshQuery.js at startup. Import it only
// from code loaded on use; ViewerModule's own domain helpers are handed pointInDomain by their callers.
import { buildMeshQuery, closestPointOnMesh } from "../meshQuery.js"; // TASKS.csv #518

// TASKS.csv #89 — faults as first-class objects that PARTITION the modelling domain, so an
// interpolation run never averages control points from opposite sides of a fault into one
// unrealistic surface. A fault surface (any implicitSurfaces entry with type "fault" — #83) is
// treated as a real dividing surface, not just a plane: classifies a query point's side by finding
// the NEAREST vertex on the fault's already-built three.js mesh and taking the sign of the dot
// product between (point - nearestVertex) and that vertex's normal (computeVertexNormals() already
// runs when the mesh is built in runSurfaceStack, so normals are ready to use here). Brute-force
// nearest-vertex search, not a spatial index — fault meshes are a few thousand vertices at most
// (36^3 GemPy resolution) and this only runs once per control point when a domain-scoped modelling
// tool is actually invoked, not on every frame.
export function classifyPointAgainstFault(point, faultMesh) {
  const geo = faultMesh?.geometry;
  const pos = geo?.attributes?.position, norm = geo?.attributes?.normal;
  // Bug-hunt pass: this used to return 1 ("side A") here, which silently classified every point as
  // side A instead of "fail open" — a domain constraint checking for side B would then wrongly exclude
  // ALL data whenever a fault mesh happened to be missing normals, contradicting the documented
  // fail-open contract (matches pointInDomain's own handling of a missing mesh entirely). Returning
  // null and having pointInDomain treat null as "can't classify, don't exclude" makes the two
  // defensive branches actually agree.
  if (!pos || !norm) return null;
  // TASKS.csv #518 — the side comes from the nearest TRIANGLE and its face normal (as crosscut.js's splitter does),
  // not the nearest VERTEX's normal: GemPy meshes carry orphan vertices that no face uses, whose normal
  // computeVertexNormals leaves at (0,0,0) — a point near one got dot = 0 -> side +1 whatever its real side (a test
  // point 40 m on the -x side of a fault came out +1 because of an orphan 2 m from it). The triangle search uses a
  // BVH (meshQuery.js) built once per fault geometry instead of scanning every vertex per point. A consistently
  // wound mesh's face normals point the same way as its vertex normals, so saved domain sides keep their meaning.
  const q = faultQuery(geo);
  if (!q) return null;
  const near = closestPointOnMesh(q, point);
  if (!near) return null;
  const P = q.positions, I = q.indices, t = near.triangle;
  const ia = I[t * 3] * 3, ib = I[t * 3 + 1] * 3, ic = I[t * 3 + 2] * 3;
  const e1x = P[ib] - P[ia], e1y = P[ib + 1] - P[ia + 1], e1z = P[ib + 2] - P[ia + 2];
  const e2x = P[ic] - P[ia], e2y = P[ic + 1] - P[ia + 1], e2z = P[ic + 2] - P[ia + 2];
  const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
  const dot = (point.x - near.point.x) * nx + (point.y - near.point.y) * ny + (point.z - near.point.z) * nz;
  return dot >= 0 ? 1 : -1;
}
const faultQueries = new WeakMap(); // geometry -> { version, q }: its meshQuery BVH, of where the fault was then (#5928: the origin moves it in place)
function faultQuery(geo) {
  const pos = geo.attributes.position, kept = faultQueries.get(geo);
  if (kept && kept.version === pos.version) return kept.q;
  const positions = pos.array instanceof Float32Array || pos.array instanceof Float64Array ? pos.array : Float32Array.from(pos.array);
  const indices = geo.index ? geo.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
  const q = indices.length >= 3 ? buildMeshQuery(positions, indices) : null;
  faultQueries.set(geo, { version: pos.version, q });
  return q;
}

// A domain is an AND of fault-side constraints: [{faultId, side: 1 | -1}, ...] — a point belongs to
// the domain only if it's on the declared side of EVERY constraint (supports the "domain bounded by
// two faults" case the user's design doc mentions, not just a single fault splitting the property in
// two). `meshesRef` is implicitMeshesRef.current — passed explicitly rather than closed over so this
// stays a plain function usable from anywhere, not tied to component render scope.
export function pointInDomain(point, domain, meshesRef) {
  if (!domain || !domain.constraints?.length) return true; // no constraints = unconstrained ("whole property")
  return domain.constraints.every((c) => {
    const mesh = meshesRef[c.faultId];
    if (!mesh) return true; // referenced fault surface was removed — don't silently exclude everything
    const side = classifyPointAgainstFault(point, mesh);
    if (side == null) return true; // couldn't classify (e.g. mesh missing normals) — fail open, not side A
    return side === c.side;
  });
}
