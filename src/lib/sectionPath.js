// TASKS.csv #3678 — a section along a bent line (docs/bent-section.md): distance along the line <-> plan position. Pure, plan units only.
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
  const t = rx * l.ux + ry * l.uy, side = l.ux * ry - l.uy * rx;
  const c = Math.max(i === 0 ? -Infinity : 0, Math.min(i === path.legs.length - 1 ? Infinity : l.len, t));
  const from = Math.hypot(rx - c * l.ux, ry - c * l.uy);
  return { leg: i, dist: l.start + c, offset: c === t ? side : (side < 0 ? -from : from), from };
}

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
  const shortest = Math.min(...path.legs.map((l) => l.len));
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
