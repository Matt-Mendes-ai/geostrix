// TASKS.csv #4006 — the Faults pane's evidence, placed in the world: oriented fault picks and logged fault intervals on the hole traces
// (their desurveyed paths), outcrop faults and mapped / drawn lines at the terrain, section fault strings as drawn; then the pure items
// (lib/faultEvidence.js). Also the extent of a built fault: the ellipse around its evidence, or the side of another fault the evidence is on.
// Loaded with the Faults pane.
import { findOnTraceWorld, traceOfHole } from "../../lib/viewer/modelHelpers.js";
import { terrainGroundAt } from "../../lib/viewer/geomath.js";
import { faultLikeName } from "../../lib/layers.js";
import { evidenceItems, faultEllipse, inEllipse } from "../../lib/faultEvidence.js";
import { mappedFaultFeatures, drawnFaultLines } from "../../lib/faultInventory.js";
import { buildMeshQuery, closestPointOnMesh } from "../../lib/meshQuery.js";
import { orientedFault } from "../../lib/explicitTrim.js";
import { sheetedPlanes, foldTest, planeMesh, sheetRegion, normalOf, attitudeOf } from "../../lib/sheetedPlanes.js";
import { arrMin, arrMax } from "../../lib/arrayStats.js";
import { cutMeshAtGround, cellsFor } from "../../lib/cutAtGround.js"; // TASKS.csv #5280

// a depth on a hole, in world coordinates; null off the hole (no clamping to its ends)
function onHole(traces, holeId, md) {
  const t = traceOfHole(traces, holeId);
  const pts = t?.pts;
  if (!pts?.length || !Number.isFinite(md) || md < pts[0].md - 0.5 || md > pts[pts.length - 1].md + 0.5) return null;
  const w = findOnTraceWorld(t, md);
  return w && w.every(Number.isFinite) ? w : null;
}

// -> the evidence items (world coordinates)
export function gatherFaultEvidence({ traces = [], layers = {}, surfaceStructures = [], mapLayers = [], sections = [], terrain = null, userDip = {} } = {}) {
  const ground = (x, y) => (terrain ? terrainGroundAt(terrain, x, y) : NaN);
  const picks = [];
  for (const s of layers.structure || []) {
    if (!Number.isFinite(s.dip) || !Number.isFinite(s.azimuth) || !faultLikeName(`${s.value} ${s.structure_id || ""}`)) continue;
    const w = onHole(traces, s.hole_id, s.depth);
    if (w) picks.push({ x: w[0], y: w[1], z: w[2], dip: s.dip, azimuth: s.azimuth, type: String(s.value), id: s.structure_id || "", hole_id: s.hole_id, depth: s.depth });
  }
  const intervals = [];
  for (const [key, rows] of Object.entries(layers || {})) {
    if (key === "structure" || !Array.isArray(rows)) continue;
    for (const r of rows) {
      if (!r || r.from == null || r.to == null) continue;
      const a = onHole(traces, r.hole_id, r.from), b = onHole(traces, r.hole_id, r.to);
      if (a && b) intervals.push({ code: r.value, x0: a[0], y0: a[1], z0: a[2], x1: b[0], y1: b[1], z1: b[2], hole_id: r.hole_id, from: r.from, to: r.to });
    }
  }
  const outcrop = [];
  for (const set of surfaceStructures || []) for (const r of set.rows || []) if (r.cls === "fault") outcrop.push({ x: r.x, y: r.y, z: Number.isFinite(r.z) ? r.z : ground(r.x, r.y), dip: r.dip, dipDir: r.dipDir });
  const strings = [];
  for (const s of sections || []) for (const c of s.contacts || []) if (c.kind === "fault") strings.push({ id: c.id, unit: c.unit, points: c.points || [], section: s.id });
  return evidenceItems({ picks, intervals, outcrop, mapped: mappedFaultFeatures(mapLayers), drawn: drawnFaultLines(mapLayers), strings, ground, userDip });
}

// the part of a fault surface to keep, as a test on a WORLD point: "finite" -> inside the ellipse around the evidence plus `marginM`;
// "until" -> on the side of another fault (world positions / indices) where the evidence's centre is. null: through the model box.
// the deepest point a fault with no hole evidence should reach, for the model box only (never sent to the solver): the down-dip end of its
// ellipse (at least half its length along strike). From map traces alone the box would hold only the ground's relief, and the fault would
// stop a few hundred metres down. -> world {x,y,z} or null
export function downDipReach(points, plane, marginM = 0) {
  const e = faultEllipse(points, plane, marginM);
  if (!e) return null;
  const at = (s) => ({ x: e.c.x + s * e.v[0] * e.b, y: e.c.y + s * e.v[1] * e.b, z: e.c.z + s * e.v[2] * e.b });
  const a = at(1), b = at(-1);
  return a.z <= b.z ? a : b;
}

export function keepInsideWorld({ extent, points, plane, marginM = 200, other = null }) {
  if (extent === "finite") {
    const e = faultEllipse(points, plane, marginM);
    return e ? (p) => inEllipse(e, p) : null;
  }
  if (extent === "until" && other?.positions?.length && other?.indices?.length && plane?.centroid) {
    const o = orientedFault({ positions: other.positions, indices: other.indices });
    const q = buildMeshQuery(o.positions, o.indices);
    const side = (p) => {
      const near = closestPointOnMesh(q, p);
      if (!near) return 0;
      const t = near.triangle * 3, P = o.positions, I = o.indices, a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      return Math.sign((p.x - near.point.x) * n[0] + (p.y - near.point.y) * n[1] + (p.z - near.point.z) * n[2]);
    };
    const own = side(plane.centroid);
    return own ? (p) => side(p) !== -own : null; // on the fault itself (0) counts as kept
  }
  return null;
}

// the box a fault is drawn through ("through the model box" / "until another fault" as sheeted planes): the hole traces and the
// evidence (plus `extra`, e.g. a map-only fault's down-dip reach), padded on each axis by 15 % of its span, between 50 and padM metres
export function faultBox({ traces = [], points = [], extra = [], padM = 500 } = {}) {
  const xs = [], ys = [], zs = [];
  for (const t of traces) for (let i = 0; i < (t.wx?.length || 0); i++) if (Number.isFinite(t.wx[i]) && Number.isFinite(t.wy[i]) && Number.isFinite(t.wz[i])) { xs.push(t.wx[i]); ys.push(t.wy[i]); zs.push(t.wz[i]); }
  for (const p of [...points, ...extra]) if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) { xs.push(p.x); ys.push(p.y); zs.push(p.z); }
  if (!xs.length) return null;
  const pad = (a) => { const lo = arrMin(a), hi = arrMax(a), p = Math.min(Math.max(0.15 * (hi - lo), 50), padM); return [lo - p, hi + p]; };
  const [x0, x1] = pad(xs), [y0, y1] = pad(ys), [z0, z1] = pad(zs);
  return { x0, x1, y0, y1, z0, z1 };
}

/**
 * TASKS.csv #4013 (Matt: "it should be straight planes ... sheeted planes") — one fault's evidence as flat, parallel sheets
 * (lib/sheetedPlanes.js), each a mesh cut to the extent: "finite" -> the ellipse around the sheet's points plus the margin; "box" -> the
 * box; "until" -> the box, on the side of `other` (world positions / indices) its points are on. Always cut at the ground when there is one: along the ground line
 * inside each triangle (#5280; it was every cell whose centre is above it, so a box-wide sheet stood up to a cell, 50-100 m, above the relief), on cells about
 * groundStepM (the terrain's node spacing) so the line follows the relief.
 * spec: faultSpec's { points, orientations } (world); normal: the geologist's plane normal, or null; ground(x, y) -> z or NaN.
 * -> { ok, why?, sheets: [{ positions, indices, dip, dipDir, fit: { points, typicalMissM, worstMissM }, fold, inputs }], empty, unassigned, dropped }
 */
export function faultPlaneMeshes({ spec, extent = "box", marginM = 200, other = null, box = null, ground = null, groundStepM = null, gapM = 25, tolDeg = 20, normal = null }) {
  const obs = [...spec.points.map((p) => ({ x: p.x, y: p.y, z: p.z })), ...spec.orientations.map((q) => ({ x: q.x, y: q.y, z: q.z, normal: normalOf(q.dip, q.azimuth) }))];
  const r = sheetedPlanes(obs, { gapM, tolDeg, normal });
  if (!r.ok) return { ok: false, why: r.why, sheets: [] };
  const r2 = (v) => Math.round(v * 100) / 100;
  const inBox = box ? (p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1 && p.z >= box.z0 && p.z <= box.z1 : null;
  const out = [];
  for (const set of r.sets) for (const sh of set.sheets) {
    const all = sh.ids.map((i) => obs[i]), pts = all.filter((p) => !p.normal), use = pts.length ? pts : all;
    const side = extent === "until" ? keepInsideWorld({ extent, plane: { centroid: sh.centroid, normal: sh.normal }, other }) : null;
    const region = sheetRegion(sh, use, extent === "finite" ? "finite" : "box", { marginM, box });
    const keep = (p) => (extent === "finite" || !inBox || inBox(p)) && (!side || side(p));
    const fine = ground && groundStepM > 0 ? region.kind === "ellipse" ? { rings: cellsFor(Math.max(region.a, region.b), groundStepM, 10, 60), sectors: cellsFor(2 * Math.PI * Math.max(region.a, region.b), groundStepM, 48, 160) } : { cells: cellsFor(Math.max(region.u1 - region.u0, region.v1 - region.v0), groundStepM) } : {};
    const mesh = cutMeshAtGround(planeMesh(sh.normal, sh.centroid, region, keep, fine), ground);
    const miss = use.map((p) => Math.abs((p.x - sh.centroid.x) * sh.normal[0] + (p.y - sh.centroid.y) * sh.normal[1] + (p.z - sh.centroid.z) * sh.normal[2])).sort((a, b) => a - b);
    const att = attitudeOf(sh.normal);
    const measured = all.filter((p) => p.normal).map((p) => { const a = attitudeOf(p.normal); return [p.x, p.y, p.z, r2(a.dip), r2(a.dipDir)]; });
    out.push({
      ...mesh, dip: att.dip, dipDir: att.dipDir,
      fit: { points: use.length, typicalMissM: r2(miss[Math.floor(miss.length / 2)]), worstMissM: r2(miss[miss.length - 1]) },
      fold: foldTest(use, sh.normal),
      // what the stack solves it from (gatherFaultSpec "surf|"): its points, its measured orientations and the sheet's own at its centre
      inputs: { points: use.map((p) => [p.x, p.y, p.z, 0]), orientations: [[sh.centroid.x, sh.centroid.y, sh.centroid.z, r2(att.dip), r2(att.dipDir)], ...measured] },
    });
  }
  const sheets = out.filter((s) => s.indices.length);
  return { ok: true, sheets, empty: out.length - sheets.length, unassigned: r.unassigned.length, dropped: r.dropped };
}

/**
 * TASKS.csv #4103 — an order 2 / 3 surface from a line traced over the relief (lib/traceFit.js fitTraceSurface): a grid in the surface's own plane (strike, down dip) lifted to its
 * polynomial height, cut as the sheeted planes are: "finite" -> the ellipse around the evidence plus the margin; "box" -> the model box; "until" -> the box, on the side of `other`
 * (world positions / indices) the evidence is on; always at the ground when there is one. points: the fault's evidence (world). -> { positions, indices } (flat), empty when nothing is inside
 */
export function polynomialSurfaceMesh({ surface, points, extent = "box", marginM = 200, other = null, box = null, ground = null, groundStepM = null, cells = 48 }) {
  const loc = points.map((p) => surface.localOf(p));
  const lo = (i) => arrMin(loc.map((q) => q[i])), hi = (i) => arrMax(loc.map((q) => q[i]));
  let u0 = lo(0) - marginM, u1 = hi(0) + marginM, v0 = lo(1) - Math.max(marginM, (hi(0) - lo(0)) / 4), v1 = hi(1) + Math.max(marginM, (hi(0) - lo(0)) / 4);
  if (extent !== "finite" && box) {
    const corners = []; for (const x of [box.x0, box.x1]) for (const y of [box.y0, box.y1]) for (const z of [box.z0, box.z1]) corners.push(surface.localOf({ x, y, z }));
    u0 = arrMin(corners.map((q) => q[0])); u1 = arrMax(corners.map((q) => q[0])); v0 = arrMin(corners.map((q) => q[1])); v1 = arrMax(corners.map((q) => q[1]));
  }
  if (ground && groundStepM > 0) cells = cellsFor(Math.max(u1 - u0, v1 - v0), groundStepM, cells, 120); // #5280 — cells about the terrain's own, so the cut follows the relief
  const plane = { normal: surface.frame.n, centroid: surface.centre };
  const verts = [], tris = [];
  for (let j = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) verts.push(surface.pointAt(u0 + ((u1 - u0) * i) / cells, v0 + ((v1 - v0) * j) / cells));
  const id = (i, j) => j * (cells + 1) + i;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) tris.push([id(i, j), id(i + 1, j), id(i + 1, j + 1)], [id(i, j), id(i + 1, j + 1), id(i, j + 1)]);
  const inBox = box && extent !== "finite" ? (p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1 && p.z >= box.z0 && p.z <= box.z1 : null;
  const side = extent === "until" ? keepInsideWorld({ extent, plane, other }) : null;
  const inside = extent === "finite" ? keepInsideWorld({ extent, points, plane, marginM }) : null;
  const keep = (p) => (!inBox || inBox(p)) && (!side || side(p)) && (!inside || inside(p));
  const map = new Map(), positions = [], indices = [];
  for (const t of tris) {
    const c = { x: (verts[t[0]].x + verts[t[1]].x + verts[t[2]].x) / 3, y: (verts[t[0]].y + verts[t[1]].y + verts[t[2]].y) / 3, z: (verts[t[0]].z + verts[t[1]].z + verts[t[2]].z) / 3 };
    if (!keep(c)) continue;
    for (const i of t) { if (!map.has(i)) { map.set(i, positions.length / 3); positions.push(verts[i].x, verts[i].y, verts[i].z); } indices.push(map.get(i)); }
  }
  return cutMeshAtGround({ positions, indices }, ground); // #5280 — at the ground line, not by cell
}
