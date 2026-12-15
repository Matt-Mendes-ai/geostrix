// TASKS.csv #499 — which parts of a drill hole are actually IN a cross-section's corridor. The section used to
// take a hole when any vertex came within the corridor and then draw the whole trace, and every interval,
// assay and structure on it, as if on the section: a hole collared 200 m off a ±25 m E-W section and drilled
// toward it was drawn over its full 400 m, with intercepts from 200 m away beside the ones in the section and
// nothing saying so. Here each trace is split into the depth runs inside the corridor (same distance test as
// the section's hole selection: distance to the section SEGMENT), and the hole's offset from the line is
// reported. Pure; tested in test/core.test.mjs.

export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / l2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Signed perpendicular offset from the section line a -> b (+ = left of the line looking from a to b).
export function signedOffset(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  return ((x - a.x) * -dy + (y - a.y) * dx) / len;
}

// TASKS.csv #4726 (Codex audit 13, GS-98) — the part t0..t1 (0..1) of the straight piece p -> q inside the corridor: within `r` of the section
// SEGMENT a -> b, a band along the line with round ends. The corridor is convex, so this is one interval: the union of the line's pieces in
// the band and in the two end discs. Returns null when the piece misses it. (Before, vertices were tested and the unsigned distance interpolated
// between them: a 3 m piece crossing a 1 m corridor between its ends was dropped.)
function clipPiece(p, q, a, b, r) {
  const ux = b.x - a.x, uy = b.y - a.y, L = Math.hypot(ux, uy);
  const dx = q.x - p.x, dy = q.y - p.y;
  let lo = Infinity, hi = -Infinity;
  const take = (t0, t1) => { if (t0 <= t1) { lo = Math.min(lo, t0); hi = Math.max(hi, t1); } };
  const disc = (cx, cy) => { // |p + t d - c| <= r
    const fx = p.x - cx, fy = p.y - cy, A2 = dx * dx + dy * dy, B2 = fx * dx + fy * dy, C2 = fx * fx + fy * fy - r * r;
    if (A2 === 0) { if (C2 <= 0) take(0, 1); return; }
    const disc2 = B2 * B2 - A2 * C2;
    if (disc2 < 0) return;
    const sq = Math.sqrt(disc2);
    take(Math.max(0, (-B2 - sq) / A2), Math.min(1, (-B2 + sq) / A2));
  };
  disc(a.x, a.y);
  if (L > 0) {
    disc(b.x, b.y);
    // the band: along in [0, L] and |offset| <= r, both linear in t
    const ex = ux / L, ey = uy / L;
    let t0 = 0, t1 = 1;
    const slab = (v0, dv, min, max) => { // min <= v0 + t dv <= max
      if (dv === 0) { if (v0 < min || v0 > max) t1 = -1; return; }
      let s0 = (min - v0) / dv, s1 = (max - v0) / dv;
      if (s0 > s1) [s0, s1] = [s1, s0];
      t0 = Math.max(t0, s0); t1 = Math.min(t1, s1);
    };
    slab((p.x - a.x) * ex + (p.y - a.y) * ey, dx * ex + dy * ey, 0, L);
    slab(-(p.x - a.x) * ey + (p.y - a.y) * ex, -dx * ey + dy * ex, -r, r);
    take(t0, t1);
  }
  return lo <= hi ? [lo, hi] : null;
}

// trace: [{ md, x, y }] (world x / y), in depth order. Returns the measured-depth runs inside the corridor (each straight piece clipped
// against the corridor, #4726) and the signed offset range of the in-corridor part.
export function corridorRuns(trace, a, b, corridor) {
  const runs = [];
  let minOff = Infinity, maxOff = -Infinity;
  const seeOffset = (x, y) => { const o = signedOffset(x, y, a, b); minOff = Math.min(minOff, o); maxOff = Math.max(maxOff, o); };
  const add = (f, t) => { const last = runs[runs.length - 1]; if (last && f <= last[1] + 1e-9) last[1] = Math.max(last[1], t); else runs.push([f, t]); };
  if (trace.length === 1) {
    const p = trace[0];
    if (distToSegment(p.x, p.y, a.x, a.y, b.x, b.y) <= corridor) { runs.push([p.md, p.md]); seeOffset(p.x, p.y); }
  }
  for (let i = 1; i < trace.length; i++) {
    const p = trace[i - 1], q = trace[i];
    const c = clipPiece(p, q, a, b, corridor);
    if (!c) continue;
    const at = (t) => ({ md: p.md + t * (q.md - p.md), x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
    const s = c[0] === 0 ? p : at(c[0]), e = c[1] === 1 ? q : at(c[1]);
    add(s.md, e.md);
    seeOffset(s.x, s.y); seeOffset(e.x, e.y); // the offset is linear along the piece: its extremes are at the clipped ends
  }
  return { runs, minOffset: Number.isFinite(minOff) ? minOff : null, maxOffset: Number.isFinite(maxOff) ? maxOff : null };
}

export const mdInRuns = (md, runs) => (runs || []).some(([a, b]) => md >= a - 1e-6 && md <= b + 1e-6);

// an assay point or hidden result ({ hole_id, md, assay: { from, to } }) kept to the runs of its hole inside the corridor: one piece per run it
// crosses, centred in it (#5022); run: which run, on a hole that has more than one, so the intercepts do not join them
export function clipAssayToRuns(pt, runs) {
  return (runs || []).flatMap(([r0, r1], run) => {
    const from = Math.max(pt.assay.from, r0), to = Math.min(pt.assay.to, r1);
    return to - from > 1e-6 ? [{ ...pt, md: (from + to) / 2, assay: { ...pt.assay, from, to, ...(runs.length > 1 ? { run } : {}) } }] : [];
  });
}
