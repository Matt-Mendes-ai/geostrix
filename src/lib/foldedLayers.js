// TASKS.csv #5244 (Matt's decision, 2026-12-18) — folded layers. On a synthetic folded pile (#5239) every notice misread the fold's
// repeats: a unit coming back down the holes was 'interbeds in a flat pile' or 'a steep body' (Closed body / Veins advised), and the stack
// asked whether to run at all. Repeats down the holes WITH bedding that dips both ways (two limbs), or with bedding marked overturned, are
// a fold: the layers are still layers, and one surface per unit (Conformable) models them.

import { foldAxis } from "./foldTrend.js"; // TASKS.csv #5271

// Bedding dips both ways: the horizontal dip directions of the beds dipping at least `minDip` are split about their main axis (the
// direction-free mean of the dip azimuths); each side needs `minEach` measurements and `minShare` of those that take a side. Beds within
// `sideDeg` of square to the axis take no side. planes: [{ dip, dipDir, overturned? }] (degrees; dipDir clockwise from north).
export function beddingBothWays(planes, { minDip = 15, minEach = 3, minShare = 0.15, sideDeg = 30 } = {}) {
  const az = [];
  let overturned = 0;
  for (const p of planes || []) {
    const dip = Number(p?.dip), dd = Number(p?.dipDir);
    if (p?.overturned) overturned++;
    if (Number.isFinite(dip) && Number.isFinite(dd) && dip >= minDip && dip <= 90) az.push((dd * Math.PI) / 180);
  }
  let s = 0, c = 0;
  for (const a of az) { s += Math.sin(2 * a); c += Math.cos(2 * a); }
  const axis = Math.atan2(s, c) / 2, cut = Math.sin((sideDeg * Math.PI) / 180);
  let a = 0, b = 0;
  for (const t of az) { const k = Math.cos(t - axis); if (k > cut) a++; else if (k < -cut) b++; }
  const both = Math.min(a, b) >= minEach && Math.min(a, b) >= minShare * (a + b);
  return { steep: az.length, a, b, overturned, both };
}

// Structure types that are bedding by their name (BED, BD, S0, Bedding): the geoML panel has no 'types counted as contacts' choice of its own
export const isBeddingType = (v) => /^(bed|bd|s0)$|bedding/i.test(String(v ?? "").trim());
// The project's bedding as planes: logged picks of a bedding type (overturned as the import marks it) and outcrop bedding rows
export function beddingPlanes(structure, outcropRows, isOverturned = () => false) {
  return [
    ...(structure || []).filter((s) => isBeddingType(s.value)).map((s) => ({ dip: s.dip, dipDir: s.azimuth, overturned: s.overturned === true || isOverturned(s.overturned) })),
    ...(outcropRows || []).map((r) => ({ dip: r.dip, dipDir: r.dipDir })),
  ];
}

// TASKS.csv #5271 — a strong girdle is a fold on its own (an open fold drilled mostly vertical repeats in few holes): the poles form a girdle
// (foldAxis), bedding dips both ways with at least `minSteep` beds dipping 15 degrees or more, and the hinge is filled. Rotated about the fold
// axis, the poles take an arc of the girdle; the largest empty stretch inside that arc is at most `maxGap` of it. Fault blocks tilted one way
// and the other are two clusters with nothing between them (0.6-0.8 of the arc on synthetic blocks; an open fold 0.05-0.2).
const rad = Math.PI / 180;
export function strongGirdle(planes, { minSteep = 20, maxGap = 0.4, bed = beddingBothWays(planes) } = {}) {
  if (!bed.both || bed.steep < minSteep) return false;
  const ax = foldAxis(planes);
  if (!ax) return false;
  const ct = Math.cos(ax.trend * rad), st = Math.sin(ax.trend * rad), cp = Math.cos(ax.plunge * rad), sp = Math.sin(ax.plunge * rad);
  const a = [cp * st, cp * ct, -sp], u = [ct, -st, 0]; // the axis (east, north, up) and the horizontal across it
  const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  const ang = [];
  for (const p of planes || []) {
    if (p?.dip == null) continue; // #6012: a bed with no dip is not a flat one
    const dip = Number(p.dip) * rad, dd = Number(p?.dipDir) * rad;
    if (!Number.isFinite(dip) || !Number.isFinite(dd)) continue;
    const n = [Math.sin(dip) * Math.sin(dd), Math.sin(dip) * Math.cos(dd), Math.cos(dip)];
    const t = Math.atan2(n[0] * v[0] + n[1] * v[1] + n[2] * v[2], n[0] * u[0] + n[1] * u[1] + n[2] * u[2]) / rad;
    ang.push(((t % 180) + 180) % 180); // a pole is a line: half the circle
  }
  ang.sort((x, y) => x - y);
  const gaps = ang.map((t, i) => (i + 1 < ang.length ? ang[i + 1] - t : ang[0] + 180 - t)).sort((x, y) => y - x);
  return gaps.length > 2 && gaps[1] <= maxGap * (180 - gaps[0]);
}

// TASKS.csv #6107 (Codex's structural review) — the bedding that says something about ONE stack. It was all the project's: six picks in holes of another target turned a stack that
// repeats down its holes into 'folded layers'. Now: the picks of the holes that log two or more of its units (the holes stackRepeats counts: each has a contact the stack is fitted to),
// at any depth, for the layers under and over the stack fold with it; and the outcrop beds inside the model box of those holes in plan: their traces and the box's own margin (15 % of
// its longer side, 500 m at most). In plan, for an outcrop lies above the contacts.
// rows: the log; kOf: code -> stack unit; picks: [{ hole_id, dip, azimuth, overturned }]; outcrop: [{ x, y, dip, dipDir }]; planOf(hole_id) -> [{ x, y }] or null -> { planes, outcrop: how many of them }
export function stackBedding({ rows, kOf, picks, outcrop, planOf }) {
  const units = new Map();
  for (const r of rows || []) { const k = kOf.get(r.value); if (k !== undefined && Number(r.to) > Number(r.from)) (units.get(r.hole_id) || units.set(r.hole_id, new Set()).get(r.hole_id)).add(k); }
  const holes = new Set([...units].filter(([, u]) => u.size > 1).map(([id]) => id));
  const planes = (picks || []).filter((p) => holes.has(p.hole_id)).map((p) => ({ dip: p.dip, dipDir: p.azimuth, overturned: p.overturned }));
  if (!outcrop?.length) return { planes, outcrop: 0 };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const id of holes) for (const p of planOf(id) || []) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
  const m = Math.min(500, 0.15 * Math.max(x1 - x0, y1 - y0));
  const near = outcrop.filter((r) => r.x >= x0 - m && r.x <= x1 + m && r.y >= y0 - m && r.y <= y1 + m);
  return { planes: [...planes, ...near.map((r) => ({ dip: r.dip, dipDir: r.dipDir }))], outcrop: near.length };
}

// repeats: stackRepeats' { holes, repeating } (holes logging 2+ stack units; holes where one comes back after another).
// -> { folded, by: "dips" | "overturned" | "girdle" | null, ...beddingBothWays }
export function foldedLayers(repeats, planes, opts) {
  const bed = beddingBothWays(planes, opts);
  const repeated = (repeats?.repeating || 0) >= 2 && repeats.repeating >= 0.2 * (repeats.holes || 0);
  const by = repeated && bed.both ? "dips" : repeated && bed.overturned >= 2 ? "overturned" : strongGirdle(planes, { bed }) ? "girdle" : null; // #5271
  return { folded: !!by, by, ...bed };
}
