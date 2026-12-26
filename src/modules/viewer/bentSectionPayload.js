// TASKS.csv #3678 — what the section window is sent for a section along a bent line (docs/bent-section.md, slice 1: view only). The straight section's
// own builder draws it: it is given the traces unrolled (x = distance along the line, y = offset) and the line from (0, 0) to (length, 0). What is not
// sampled along the line yet (models, surfaces, block models, planned holes, point surveys) is left out, and the window says so.
import { sectionPath, atDistance, locate, unrollTrace } from "../../lib/sectionPath.js";
import { selectSectionTraces } from "../../lib/sectionHoles.js";
import { terrainGroundAt } from "../../lib/viewer/geomath.js";

// runs cut where the trace is lifted, GAP each side: the section window reads a depth with 1 cm of slack (interpTrace), so nearer than that the piece
// after a bend was drawn from the leg before it
const GAP = 0.011; // m
const splitRuns = (runs, breaks) => breaks.reduce((list, b) => list.flatMap(([f, t]) => [[f, Math.min(t, b - GAP)], [Math.max(f, b + GAP), t]].filter(([x, y]) => y - x > 1e-6)), runs);

export function unrolledState(c, path) {
  const breaks = new Map();
  const world = new Map();
  const traces = (c.tracesRef.current || []).map((t) => {
    const pts = t.pts.map((p, i) => ({ md: p.md, x: t.wx[i], y: t.wy[i], z: t.wz[i] }));
    world.set(t.hole_id, pts);
    const u = unrollTrace(path, pts);
    breaks.set(t.hole_id, u.breaks);
    return { ...t, pts: u.points.map((p) => ({ md: p.md })), wx: u.points.map((p) => p.x), wy: u.points.map((p) => p.y), wz: u.points.map((p) => p.z) };
  });
  // a structure pick's apparent dip is its own leg's: its dip azimuth is turned by the angle between that leg and the drawn line (090°). Picks with no
  // dip azimuth (alpha only) are left out: their likely dip is read from the other picks, which would be turned by different legs
  const legAzimuth = (holeId, md) => {
    const pts = world.get(holeId);
    if (!pts?.length) return null;
    const k = Math.max(1, pts.findIndex((p) => p.md >= md)), p = pts[k - 1], q = pts[k] || p, f = q.md === p.md ? 0 : Math.max(0, Math.min(1, (md - p.md) / (q.md - p.md)));
    return path.legs[locate(path, p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f).leg].azimuth;
  };
  const picks = (c.structurePicksWithHoleAttitude || []).flatMap((s) => {
    const az = s.dip != null && Number.isFinite(s.azimuth) ? legAzimuth(s.hole_id, s.depth) : null;
    return az == null ? [] : [{ ...s, azimuth: (s.azimuth + 90 - az + 360) % 360 }];
  });
  return {
    breaks, world,
    state: {
      ...c, tracesRef: { current: traces }, structurePicksWithHoleAttitude: picks, terrain: null, plannedHoles: [],
      // the models are cut and read on the line itself (sectionPayload.js): leg by leg
      sectionLegs: path.legs, sectionAt: (l) => atDistance(path, l), sectionTerrain: c.terrain, layers: { ...c.layers, geophys_pts: [] },
      selectTraces: (list, a, b, corridor, opts) => {
        const picked = selectSectionTraces(list, a, b, corridor, opts);
        return { ...picked, inRange: picked.inRange.map((h) => ({ ...h, cr: { ...h.cr, runs: splitRuns(h.cr.runs, breaks.get(h.t.hole_id) || []) } })) };
      },
    },
  };
}

// the ground along the line, at the terrain's own cell size (as the straight section samples it)
function groundAlong(terrain, path) {
  const [x0, y0, x1, y1] = terrain.bbox;
  const cell = Math.min((x1 - x0) / Math.max(1, terrain.gridW - 1), (y1 - y0) / Math.max(1, terrain.gridH - 1));
  const steps = Math.max(100, Math.min(2000, Math.ceil(path.length / Math.max(cell, 1e-6))));
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const d = (path.length * i) / steps, { x, y } = atDistance(path, d);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const z = terrainGroundAt(terrain, x, y);
    if (Number.isFinite(z)) out.push({ d, z });
  }
  return out;
}

// make: viewer/sectionPayload.js makeSectionPayload; s: the saved bent section
export function buildBentPayload(make, c, s, scope = {}) {
  const path = sectionPath(s.vertices);
  if (!path) return null;
  const { state, breaks, world } = unrolledState(c, path);
  const out = make(state)({ x: 0, y: 0 }, { x: path.length, y: 0 }, s.corridor, scope);
  const showTerrain = scope.showTerrain !== false;
  return {
    ...out, compare: null,
    holes: out.holes.map((h) => ({ ...h, breaks: breaks.get(h.hole_id) || [], world: world.get(h.hole_id) /* #5807: the hole in the ground, for true widths */ })),
    elevationProfile: c.terrain && showTerrain ? groundAlong(c.terrain, path) : null, elevationProfileWide: null,
    section: { ax: 0, ay: 0, bx: path.length, by: 0, azimuth: 90, corridor: s.corridor },
    bent: { bends: path.bends, azimuths: path.legs.map((l) => l.azimuth), points: path.points },
  };
}
