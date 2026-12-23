// TASKS.csv #4688 / #4689 (Codex audit 09, GS-61 / GS-62) — design lines, design strings and explicit-surface inputs move with the project's CRS:
// they stayed in the old grid while collars and meshes moved, so a KMZ export and a surface rebuild read the old coordinates. Heights are kept. Pure.
import { turnGridBearing, bearingTurn } from "./reproject.js";
import { computeLine } from "./designLines.js";
import { desurveyHole, pointOnTrace } from "./desurvey.js";

const fin = Number.isFinite;
const typed = (a) => a != null && a !== "" && fin(Number(a));

// A design line is a start, a heading and segments: the start moves and each grid heading turns where it applies. Lengths, radii and grades stay as
// designed (so do the heights), so a long line ends a little off the moved ground where the two grids' scales differ. off: the most, in plan (m)
export function moveDesignLine(line, T) {
  const s = line?.start;
  if (!fin(s?.x) || !fin(s?.y)) return { line, off: 0 };
  const [x, y] = T(s.x, s.y), old = computeLine(line), segments = line.segments || [];
  const next = { ...line, start: { ...s, x, y }, segments: segments.map((g, i) => (g.type !== "curve" && typed(g.azimuth) ? { ...g, azimuth: turnGridBearing(T, old.segments[i].start[0], old.segments[i].start[1], Number(g.azimuth)) } : g)) };
  // the start heading: also the north a first curve takes when none is given
  const unheaded = segments[0] && (segments[0].type === "curve" || !typed(segments[0].azimuth));
  if (typed(line.azimuth) || unheaded) next.azimuth = turnGridBearing(T, s.x, s.y, typed(line.azimuth) ? Number(line.azimuth) : 0);
  let off = 0;
  const now = computeLine(next).vertices;
  old.vertices.forEach((v, i) => { const [px, py] = T(v[0], v[1]); off = Math.max(off, Math.hypot(now[i][0] - px, now[i][1] - py)); });
  return { line: next, off };
}

export const moveDesignString = (s, T) => ({ ...s, vertices: (s.vertices || []).map((p) => (fin(p?.[0]) && fin(p?.[1]) ? [...T(p[0], p[1]), ...p.slice(2)] : p)) });

// An explicit surface's own inputs. A pick on a hole is a depth on it (#888): it is read from the moved trace at the same md; the rest move by T
export function moveExplicitDef(def, T, traceOf) {
  const xy = (p) => { if (!fin(p?.x) || !fin(p?.y)) return p; const [x, y] = T(p.x, p.y); return { ...p, x, y }; };
  const pick = (p) => { const w = p.hole_id && fin(p.md) ? pointOnTrace(traceOf(p.hole_id), p.md) : null; return w ? { ...p, ...w } : xy(p); };
  return { ...def, ...(Array.isArray(def.picks) ? { picks: def.picks.map(pick) } : {}), ...(Array.isArray(def.lines) ? { lines: def.lines.map((l) => ({ ...l, pts: (l.pts || []).map(xy) })) } : {}) };
}

// the inputs' outline a reopened surface is shaded from (#977, lib/explicitSupport.js): its origin moves, its two axes turn with the grid
export function moveSupportHull(hull, T) {
  if (!hull?.origin || !hull.e1 || !hull.e2) return hull;
  const [ox, oy, oz] = hull.origin, [x, y] = T(ox, oy);
  const a = bearingTurn(0, turnGridBearing(T, ox, oy, 0)) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const turn = ([e, n, z]) => [e * c + n * s, n * c - e * s, z];
  return { ...hull, origin: [x, y, oz], e1: turn(hull.e1), e2: turn(hull.e2) };
}

// live: the project before the move; moved: the fields already moved (collars, survey, generatedSurfaces). -> { fields, counts, worst: { off, name } }
export function moveDesignsAndPicks(live, moved, T, on = () => {}) { // on(name): what the next points belong to (TASKS.csv #5416)
  const fields = {}, counts = [];
  let worst = { off: 0, name: "" };
  if (live.designLines?.length) {
    fields.designLines = live.designLines.map((l) => { on(l.name); const r = moveDesignLine(l, T); if (r.off > worst.off) worst = { off: r.off, name: l.name }; return r.line; });
    counts.push(["design lines", fields.designLines.length]);
  }
  if (live.designStrings?.length) {
    fields.designStrings = live.designStrings.map((s) => (on(s.name), moveDesignString(s, T)));
    counts.push(["design strings", fields.designStrings.length]);
  }
  if (live.explicitSurfaces?.length) {
    const collars = new Map((moved.collars || live.collars || []).map((c) => [c.hole_id, c])), survey = new Map(), traces = new Map();
    for (const r of moved.survey || live.survey || []) (survey.get(r.hole_id) || survey.set(r.hole_id, []).get(r.hole_id)).push(r);
    const traceOf = (id) => {
      if (!traces.has(id)) { const c = collars.get(id); traces.set(id, c ? desurveyHole(c, survey.get(id) || [], live.project?.desurveyMethod) : []); }
      return traces.get(id);
    };
    fields.explicitSurfaces = live.explicitSurfaces.map((d) => (on(d.name), moveExplicitDef(d, T, traceOf)));
    counts.push(["explicit surfaces", fields.explicitSurfaces.length]);
  }
  const surfaces = moved.generatedSurfaces;
  // a pit shell's saved area outline moves too (#4874)
  const movePit = (s) => (on(s.name), s.params?.inputs?.areaRing ? { ...s, params: { ...s.params, inputs: { ...s.params.inputs, areaRing: s.params.inputs.areaRing.map((p) => T(p[0], p[1])) } } } : s);
  const moveHull = (s) => (s.params?.supportHull ? { ...s, params: { ...s.params, supportHull: moveSupportHull(s.params.supportHull, T) } } : s);
  if (surfaces?.some((s) => s.params?.supportHull || s.params?.inputs?.areaRing)) fields.generatedSurfaces = surfaces.map((s) => movePit(moveHull(s)));
  return { fields, counts, worst };
}
