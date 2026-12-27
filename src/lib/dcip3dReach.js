// TASKS.csv #5863 — how far the readings of a 3D DC / IP run reach beside and under its lines, how far apart the lines are, and how much of the
// survey's area no reading reaches: the line on the model's card and in the pane. Everything is measured from the electrodes, so bent and unevenly
// spaced lines need no rule of their own. Pure.
import { median, percentile } from "./arrayStats.js";

const END = 0.15; // of a line's length left out at each end: the readings reach less far there

// lines: lib/dcip3d.js lineIn3d results -> per line its electrodes [x, y] in the order they lie along it
export const lineElectrodes = (lines) => lines.map((l) => {
  const at = new Map();
  l.readings.forEach((r, i) => [0, 1, 2, 3].forEach((k) => { if (r[3 * k] != null) at.set(`${r[3 * k]}|${r[3 * k + 1]}`, [r[3 * k], r[3 * k + 1], l.chain[i][k]]); }));
  return [...at.values()].sort((a, b) => a[2] - b[2]).map(([x, y]) => [x, y]);
});

// the nearest point of a line to p -> { d, s: how far along the line it is (0 to 1), k: the nearest electrode }
function nearest(p, line, cum) {
  let d = Infinity, s = 0, k = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], vx = line[i + 1][0] - ax, vy = line[i + 1][1] - ay;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[1] - ay) * vy) / (vx * vx + vy * vy || 1)));
    const e = Math.hypot(p[0] - ax - t * vx, p[1] - ay - t * vy);
    if (e < d) { d = e; s = cum[i] + t * (cum[i + 1] - cum[i]); k = t < 0.5 ? i : i + 1; }
  }
  return { d, s: s / (cum[cum.length - 1] || 1), k };
}
const along = (line) => line.reduce((c, p, i) => { c.push(i ? c[i - 1] + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0); return c; }, []);
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const meet = (p, q) => p.some((_, i) => i && q.some((__, j) => j && side(p[i - 1], p[i], q[j - 1]) * side(p[i - 1], p[i], q[j]) <= 0 && side(q[j - 1], q[j], p[i - 1]) * side(q[j - 1], q[j], p[i]) <= 0));

// from each electrode of a line to the nearest of another line -> the median, or null where that is along the line, not across it (two halves of one line)
function gapOf(line, others) {
  const d = [], across = [];
  line.forEach(([x, y], i) => {
    let best = Infinity, to = null;
    for (const o of others) for (const q of o) { const e = Math.hypot(q[0] - x, q[1] - y); if (e < best) { best = e; to = q; } }
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!to || !(L > 0) || !(best > 0)) return;
    d.push(best); across.push(Math.abs((b[0] - a[0]) * (to[1] - y) - (b[1] - a[1]) * (to[0] - x)) / (L * best));
  });
  return d.length && median(across) > 0.7 ? median(d) : null;
}

// block: dcip3dBlock block3d; depths: its investigationDepth; lines: lineElectrodes, or null for an array that is not laid out in lines
// -> { share: the part of the plan area with nothing measured under it, lines, side, down (m), apart: [least, most] | null } ; side and down are null
// where they say nothing: no lines, or lines that cross
export function surveyReach(block, depths, lines) {
  const share = depths.filter((d) => !(d > 0)).length / (depths.length || 1), own = (lines || []).filter((l) => l.length > 1), none = { share, lines: own.length, side: null, down: null, apart: null };
  if (!own.length || own.some((l, i) => own.some((o, j) => j > i && meet(l, o)))) return none;
  const gaps = own.length > 1 ? own.map((l) => gapOf(l, own.filter((o) => o !== l))) : [];
  if (gaps.some((g) => g == null)) return none;
  const cums = own.map(along), far = own.map(() => new Map()), under = [];
  block.columns.forEach((col, n) => {
    let at = null, line = 0;
    own.forEach((l, i) => { const q = nearest([col.x, col.y], l, cums[i]); if (!at || q.d < at.d) { at = q; line = i; } });
    if (at.d < block.dx) under.push(depths[n]);
    if (at.s < END || at.s > 1 - END) return;
    far[line].set(at.k, Math.max(far[line].get(at.k) ?? 0, depths[n] > 0 ? at.d : 0));
  });
  const sideways = median(far.flatMap((m) => [...m.values()])), down = median(under);
  if (!(sideways > 0) || !(down > 0)) return none;
  return { share, lines: own.length, side: sideways, down, apart: gaps.length ? [percentile(gaps, 0), percentile(gaps, 1)] : null };
}
