// TASKS.csv #3678 — a section along a bent line (docs/bent-section.md): distance along the line <-> plan position. Pure, plan units only.
import { corridorRuns, signedOffset } from "./sectionCorridor.js";
import { arrMin, arrMax } from "./arrayStats.js";
import { clipSegment as cutToBox } from "./macrostrat.js"; // TASKS.csv #5595 (its own clipSegment, below, cuts along the line only)

// Every point belongs to its nearest leg (a tie: the earlier one); the first and last legs carry on straight past the ends; offset is + left of the line.

export function sectionPath(points) {
  const pts = [];
  for (const p of points || []) if (Number.isFinite(p?.x) && Number.isFinite(p?.y) && !(pts.length && pts.at(-1).x === p.x && pts.at(-1).y === p.y)) pts.push({ x: p.x, y: p.y });
  if (pts.length < 2) return null;
  let start = 0;
  const legs = pts.slice(1).map((b, i) => {
    const a = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    const leg = { a, b, len, start, ux: (b.x - a.x) / len, uy: (b.y - a.y) / len, azimuth: ((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI + 360) % 360 };
    start += len;
    return leg;
  });
  const turns = legs.slice(1).map((n, i) => (Math.atan2(legs[i].ux * n.uy - legs[i].uy * n.ux, legs[i].ux * n.ux + legs[i].uy * n.uy) * 180) / Math.PI); // + left
  return { points: pts, legs, length: start, bends: legs.slice(1).map((l) => l.start), turns };
}

// (x, y) seen from leg i: the distance along the line, the signed offset and the distance from that leg
function onLeg(path, i, x, y) {
  const l = path.legs[i], rx = x - l.a.x, ry = y - l.a.y;
  const t = rx * l.ux + ry * l.uy, side = signedOffset(x, y, l.a, l.b); // the straight section's own arithmetic: one leg gives its numbers
  const c = Math.max(i === 0 ? -Infinity : 0, Math.min(i === path.legs.length - 1 ? Infinity : l.len, t));
  const from = Math.hypot(rx - c * l.ux, ry - c * l.uy);
  return { leg: i, dist: l.start + c, offset: c === t ? side : (side < 0 ? -from : from), from };
}

// { dist, offset } on a line with one leg (a straight section)
export const onStraight = (path, x, y) => { const { dist, offset } = onLeg(path, 0, x, y); return { dist, offset }; };

// { leg, dist, offset, from }. `from` is the distance to the line itself (the buffer test): at the first and last ends it is to the end point.
export function locate(path, x, y) {
  let best = null;
  for (let i = 0; i < path.legs.length; i++) {
    const l = path.legs[i], rx = x - l.a.x, ry = y - l.a.y, c = Math.max(0, Math.min(l.len, rx * l.ux + ry * l.uy));
    const from = Math.hypot(rx - c * l.ux, ry - c * l.uy);
    if (!best || from < best.from - 1e-9) best = { i, from };
  }
  return { ...onLeg(path, best.i, x, y), from: best.from };
}

export function atDistance(path, dist) {
  let i = 0;
  while (i < path.legs.length - 1 && dist > path.legs[i + 1].start) i++;
  const l = path.legs[i], t = dist - l.start;
  return { x: l.a.x + t * l.ux, y: l.a.y + t * l.uy, leg: i, azimuth: l.azimuth };
}

// trace: [{ md, x, y, z }] in depth order -> [{ leg, points: [{ md, x, y, z, dist, offset }] }]. A trace that crosses to another leg ends one run and starts
// the next at the same world point, each at its own leg's distance: the two are never joined.
export function splitTrace(path, trace) {
  const runs = [];
  let run = null;
  const put = (p, leg) => {
    if (run?.leg !== leg) runs.push((run = { leg, points: [] }));
    const { dist, offset } = onLeg(path, leg, p.x, p.y);
    run.points.push({ ...p, leg, dist, offset });
  };
  const shortest = arrMin(path.legs.map((l) => l.len));
  for (let k = 0; k < trace.length; k++) {
    const q = trace[k];
    if (k === 0) { put(q, locate(path, q.x, q.y).leg); continue; }
    const p = trace[k - 1];
    const at = (f) => ({ md: p.md + (q.md - p.md) * f, x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f });
    const legAt = (f) => { const s = at(f); return locate(path, s.x, s.y).leg; };
    // a long straight piece is walked in steps, so that a leg it only passes through is found too
    const steps = Math.max(1, Math.min(64, Math.ceil((4 * Math.hypot(q.x - p.x, q.y - p.y)) / shortest)));
    let lo = 0;
    for (let s = 1; s <= steps; s++) {
      const end = s / steps;
      for (let guard = 0; guard < path.legs.length && legAt(end) !== run.leg; guard++) {
        let a = lo, b = end;
        for (let n = 0; n < 50; n++) { const m = (a + b) / 2; if (legAt(m) === run.leg) a = m; else b = m; }
        const cut = at(b);
        put(cut, run.leg);
        put(cut, legAt(b));
        lo = b;
      }
      lo = end;
    }
    put(q, run.leg);
  }
  return runs;
}

// A drawn line [{ dist, z }] with world x / y, and a marked point wherever a segment passes a bend (without it the segment would cut the corner in 3D).
// Bend points made before are dropped and made again, so this runs after every edit.
export function addBends(path, line) {
  const mine = (line || []).filter((p) => !p.bend);
  const out = [];
  const world = (p) => { const { x, y } = atDistance(path, p.dist); return { ...p, x, y }; };
  mine.forEach((q, k) => {
    if (k) {
      const p = mine[k - 1];
      const between = path.bends.filter((d) => d > Math.min(p.dist, q.dist) + 1e-9 && d < Math.max(p.dist, q.dist) - 1e-9);
      if (q.dist < p.dist) between.reverse();
      for (const d of between) out.push(world({ dist: d, z: p.z + ((q.z - p.z) * (d - p.dist)) / (q.dist - p.dist), bend: true }));
    }
    out.push(world(q));
  });
  return out;
}

// { sharp: [vertex index], short: [leg index] } — a turn over 90 degrees doubles back; a leg shorter than the ground the two bends at its ends take
// (both turning the same way) puts most of its ground on a bend.
export function pathProblems(path, buffer) {
  const sharp = [], short = [];
  path.turns.forEach((t, i) => { if (Math.abs(t) > 90 + 1e-9) sharp.push(i + 1); });
  path.legs.forEach((l, i) => {
    const before = path.turns[i - 1] || 0, after = path.turns[i] || 0;
    if (before * after < 0) return;
    const need = buffer * (Math.tan((Math.abs(before) * Math.PI) / 360) + Math.tan((Math.abs(after) * Math.PI) / 360));
    if (need > 0 && l.len < need) short.push(i);
  });
  return { sharp, short };
}

// [[l, z], [l, z]] kept to l in [lo, hi] -> [l0, z0, l1, z1], or null
export function clipSegment([[l0, z0], [l1, z1]], lo, hi) {
  if (Math.max(l0, l1) < lo || Math.min(l0, l1) > hi) return null;
  const end = (l, z) => { const to = Math.max(lo, Math.min(hi, l)); return [to, l1 === l0 ? z : z0 + ((z1 - z0) * (to - l0)) / (l1 - l0)]; };
  return [...end(l0, z0), ...end(l1, z1)];
}

// a drawn polyline ([x, y] per trace point) in pieces: lifted between the two copies of a point where the trace passes a bend (breaks: their depths)
export function liftedPieces(pts, trace, breaks) {
  const out = [];
  let from = 0;
  for (let i = 1; i < pts.length; i++) if (trace[i].md === trace[i - 1].md && breaks?.includes(trace[i].md)) { out.push(pts.slice(from, i)); from = i; }
  out.push(pts.slice(from));
  return out;
}

// corridorRuns for a bent line: in the buffer means within it of any leg (round ends and all, as a straight section clips)
export function pathRuns(trace, path, buffer) {
  const each = path.legs.map((l) => corridorRuns(trace, l.a, l.b, buffer)).filter((c) => c.runs.length);
  if (path.legs.length === 1 || !each.length) return each[0] || { runs: [], minOffset: null, maxOffset: null };
  const runs = [];
  for (const [f, t] of each.flatMap((c) => c.runs).sort((p, q) => p[0] - q[0])) {
    const last = runs.at(-1);
    if (last && f <= last[1] + 1e-9) last[1] = Math.max(last[1], t); else runs.push([f, t]);
  }
  // the offsets, from the line itself: at the ends of the runs and the trace points inside them
  const at = (md) => { const k = Math.max(1, trace.findIndex((p) => p.md >= md)), p = trace[k - 1], q = trace[k] || p, f = q.md === p.md ? 0 : (md - p.md) / (q.md - p.md); return locate(path, p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f).offset; };
  const offs = runs.flatMap(([f, t]) => [f, ...trace.filter((p) => p.md > f && p.md < t).map((p) => p.md), t]).map(at);
  return { runs, minOffset: arrMin(offs), maxOffset: arrMax(offs) };
}

// The view draws a bent section as a straight one from (0, 0) to (length, 0): x = distance along the line, y = offset.
// -> { points: [{ md, x, y, z }], breaks: [md] } — at a break the same depth comes twice and the trace must not be joined.
export function unrollTrace(path, trace) {
  const runs = splitTrace(path, trace);
  return { points: runs.flatMap((r) => r.points.map((p) => ({ md: p.md, x: p.dist, y: p.offset, z: p.z }))), breaks: runs.slice(1).map((r) => r.points[0].md) };
}

// A line drawn in the unrolled view (x = distance) -> world points, with the bends; and saved world points -> the view.
export function rollLine(path, line) {
  return addBends(path, line.map((p) => ({ ...p, dist: p.x }))).map(({ dist, ...p }) => p);
}
export function unrollLine(path, line) {
  return line.map((p) => ({ ...p, x: locate(path, p.x, p.y).dist, y: 0 }));
}

// a new record from the clicked points (named "<label> n"), or why not: fewer than three distinct points, or a turn over 90 degrees
export function bentSectionFrom(points, corridor, taken, label, epsg) {
  const path = sectionPath(points);
  if (!path || path.legs.length < 2) return { error: "points" };
  const problems = pathProblems(path, corridor);
  if (problems.sharp.length) return { error: "sharp" };
  let n = 1;
  while (taken.some((s) => s.name === `${label} ${n}`)) n++;
  const vertices = path.points, a = vertices[0], b = vertices.at(-1);
  return { section: { id: `bent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name: `${label} ${n}`, ...(epsg ? { epsg } : {}), vertices, ax: a.x, ay: a.y, bx: b.x, by: b.y, corridor }, short: problems.short.length > 0 };
}

// TASKS.csv #5595 — the first and last point of a drawn polyline that show inside a frame [x0, y0, x1, y1], segments cut at its edges; null when none of it does
export function visibleEnds(pts, frame) {
  let first = null, last = null;
  for (let i = pts.length > 1 ? 1 : 0; i < pts.length; i++) {
    const cut = cutToBox(pts[Math.max(0, i - 1)], pts[i], frame);
    if (!cut) continue;
    first ??= cut[0];
    last = cut[1];
  }
  return first && [first, last];
}
