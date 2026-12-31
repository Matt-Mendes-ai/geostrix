// TASKS.csv #323 (part 2) — evaluate a block / voxel model back onto the drillholes.
// Walks each hole's desurveyed trace from cell face to cell face and gives one downhole interval
// {hole_id, from, to, value} per cell crossed. The result is a
// downhole layer: shown beside the logs in the strip log (a recovered susceptibility next to the logged
// one, a grade estimate next to the assays) and exportable like any other interval table. Stretches outside
// every cell leave a gap — nothing is extrapolated.
import { desurveyHole } from "./desurvey.js";
import { median } from "./arrayStats.js"; // TASKS.csv #1114 — the true median (mean of the middle two)


// Uniform bucket grid over the cells; a cell is registered in every bucket its box overlaps.
export function buildVoxelLookup(cells) {
  // TASKS.csv #3811 (Scottie Gold) — evaluating a 778,822-cell IP model onto 84 holes froze the window 4.5 s, nearly all of it here: a filter that built an
  // array per cell, three medians sorting every cell and a Map keyed by a string 'i,j,k'. Now: the medians from a stride sample of at most 20,000 cells (a
  // mesh's sizes repeat), and the buckets a counted index over the model's own extent (typed arrays; a Map of numbers past 16 million buckets). The
  // lookup is the same: half-open cell boxes, the first cell of the bucket that holds the point.
  const valid = [];
  for (const c of cells || []) if (Number.isFinite(c?.x) && Number.isFinite(c.y) && Number.isFinite(c.z) && c.dx > 0 && c.dy > 0 && c.dz > 0 && Number.isFinite(c.dx) && Number.isFinite(c.dy) && Number.isFinite(c.dz)) valid.push(c);
  if (!valid.length) return { find: () => null, between: () => [], minCell: NaN, smallest: NaN };
  const step = Math.max(1, Math.ceil(valid.length / 20000)), smp = [];
  for (let i = 0; i < valid.length; i += step) smp.push(valid[i]);
  const b = median(smp.map((c) => Math.max(c.dx, c.dy, c.dz)));
  const minCell = Math.min(median(smp.map((c) => c.dx)), median(smp.map((c) => c.dy)), median(smp.map((c) => c.dz)));
  let smallest = Infinity; // #5495: of every cell, for a thin one among many big ones (minCell is the usual size)
  for (const c of valid) { const m = Math.min(c.dx, c.dy, c.dz); if (m < smallest) smallest = m; }
  // the cells whose buckets the box around p and q touches (every cell a straight line p-q crosses is one of them), each once
  const betweenBy = (each) => (p, q) => {
    const out = new Set();
    const [i0, i1] = span(p.x, q.x), [j0, j1] = span(p.y, q.y), [k0, k1] = span(p.z, q.z);
    for (let i = Math.max(i0, I0); i <= Math.min(i1, I1); i++) for (let j = Math.max(j0, J0); j <= Math.min(j1, J1); j++) for (let k = Math.max(k0, K0); k <= Math.min(k1, K1); k++) each(key(i, j, k), out);
    return out;
  };
  const span = (a, c) => [Math.floor((Math.min(a, c) - 1e-9) / b), Math.floor((Math.max(a, c) + 1e-9) / b)];
  const n = valid.length, lo = new Int32Array(n * 3), hi = new Int32Array(n * 3);
  let I0 = Infinity, J0 = Infinity, K0 = Infinity, I1 = -Infinity, J1 = -Infinity, K1 = -Infinity;
  for (let q = 0; q < n; q++) {
    const c = valid[q];
    const i0 = Math.floor((c.x - c.dx / 2) / b), i1 = Math.floor((c.x + c.dx / 2 - 1e-9) / b);
    const j0 = Math.floor((c.y - c.dy / 2) / b), j1 = Math.floor((c.y + c.dy / 2 - 1e-9) / b);
    const k0 = Math.floor((c.z - c.dz / 2) / b), k1 = Math.floor((c.z + c.dz / 2 - 1e-9) / b);
    lo[q * 3] = i0; lo[q * 3 + 1] = j0; lo[q * 3 + 2] = k0; hi[q * 3] = i1; hi[q * 3 + 1] = j1; hi[q * 3 + 2] = k1;
    if (i0 < I0) I0 = i0; if (j0 < J0) J0 = j0; if (k0 < K0) K0 = k0; if (i1 > I1) I1 = i1; if (j1 > J1) J1 = j1; if (k1 > K1) K1 = k1;
  }
  const NI = I1 - I0 + 1, NJ = J1 - J0 + 1, NK = K1 - K0 + 1, NB = NI * NJ * NK;
  const key = (i, j, k) => (i < I0 || i > I1 || j < J0 || j > J1 || k < K0 || k > K1 ? -1 : ((i - I0) * NJ + (j - J0)) * NK + (k - K0));
  const inBox = (c, x, y, z) => x >= c.x - c.dx / 2 && x < c.x + c.dx / 2 && y >= c.y - c.dy / 2 && y < c.y + c.dy / 2 && z >= c.z - c.dz / 2 && z < c.z + c.dz / 2;
  if (NB <= 16e6) {
    const count = new Int32Array(NB + 1);
    for (let q = 0; q < n; q++) for (let i = lo[q * 3]; i <= hi[q * 3]; i++) for (let j = lo[q * 3 + 1]; j <= hi[q * 3 + 1]; j++) for (let k = lo[q * 3 + 2]; k <= hi[q * 3 + 2]; k++) count[key(i, j, k) + 1]++;
    for (let t = 0; t < NB; t++) count[t + 1] += count[t];
    const fill = count.slice(0, NB), list = new Int32Array(count[NB]);
    for (let q = 0; q < n; q++) for (let i = lo[q * 3]; i <= hi[q * 3]; i++) for (let j = lo[q * 3 + 1]; j <= hi[q * 3 + 1]; j++) for (let k = lo[q * 3 + 2]; k <= hi[q * 3 + 2]; k++) list[fill[key(i, j, k)]++] = q;
    const find = (x, y, z) => {
      const kk = key(Math.floor(x / b), Math.floor(y / b), Math.floor(z / b));
      if (kk < 0) return null;
      for (let s = count[kk]; s < count[kk + 1]; s++) { const c = valid[list[s]]; if (inBox(c, x, y, z)) return c; }
      return null;
    };
    const between = betweenBy((kk, out) => { for (let s = count[kk]; s < count[kk + 1]; s++) out.add(valid[list[s]]); });
    return { find, between, minCell, smallest };
  }
  const buckets = new Map();
  for (let q = 0; q < n; q++) for (let i = lo[q * 3]; i <= hi[q * 3]; i++) for (let j = lo[q * 3 + 1]; j <= hi[q * 3 + 1]; j++) for (let k = lo[q * 3 + 2]; k <= hi[q * 3 + 2]; k++) {
    const kk = key(i, j, k), l = buckets.get(kk);
    if (l) l.push(valid[q]); else buckets.set(kk, [valid[q]]);
  }
  const find = (x, y, z) => {
    const kk = key(Math.floor(x / b), Math.floor(y / b), Math.floor(z / b));
    const l = kk < 0 ? null : buckets.get(kk);
    if (l) for (const c of l) if (inBox(c, x, y, z)) return c;
    return null;
  };
  const between = betweenBy((kk, out) => { for (const c of buckets.get(kk) || []) out.add(c); });
  return { find, between, minCell, smallest };
}

// TASKS.csv #2727 (split from #1846) — Surface query's block-model rows: per hole, the metres inside the model and those at or above a
// cutoff (from sampleModelOnHoles' intervals), with their length-weighted mean. -> [{ hole_id, inM, aboveM, meanAbove }] by aboveM, then inM
export function holesInBlockModel(rows, cutoff = null) {
  const by = new Map();
  for (const r of rows || []) {
    const L = Number(r.to) - Number(r.from), v = Number(r.value);
    if (!(L > 0)) continue;
    const h = by.get(r.hole_id) || by.set(r.hole_id, { hole_id: r.hole_id, inM: 0, aboveM: 0, sumAbove: 0 }).get(r.hole_id);
    h.inM += L;
    if (cutoff != null && Number.isFinite(v) && v >= cutoff) { h.aboveM += L; h.sumAbove += v * L; }
  }
  return [...by.values()].map((h) => ({ hole_id: h.hole_id, inM: h.inM, aboveM: cutoff != null ? h.aboveM : null, meanAbove: h.aboveM > 0 ? h.sumAbove / h.aboveM : null }))
    .sort((a, b) => (b.aboveM ?? 0) - (a.aboveM ?? 0) || b.inM - a.inM);
}

// where the straight line p-q enters and leaves each of these cells, as fractions of it, sorted (0 and 1 included)
function crossings(cells, p, q) {
  const at = [0, 1];
  for (const c of cells) {
    let t0 = 0, t1 = 1;
    for (const [a, s] of AXES) {
      const lo = c[a] - c[s] / 2, hi = c[a] + c[s] / 2, d = q[a] - p[a];
      if (Math.abs(d) < 1e-12) { if (p[a] < lo || p[a] > hi) t1 = -1; continue; }
      const u = (lo - p[a]) / d, v = (hi - p[a]) / d;
      if (u < v) { if (u > t0) t0 = u; if (v < t1) t1 = v; } else { if (v > t0) t0 = v; if (u < t1) t1 = u; }
    }
    if (t1 > t0) at.push(t0, t1);
  }
  return at.sort((a, b) => a - b);
}
const AXES = [["x", "dx"], ["y", "dy"], ["z", "dz"]];

// model: { cells: [{x,y,z,dx,dy,dz,value}] } in project coordinates. Returns { rows, holes, unmeasured }: rows are intervals, unmeasured the blocks with no
// measurement the holes cross, each once however many intervals it has (TASKS.csv #5908).
// TASKS.csv #5495 — from face to face, exactly. It took steps of a quarter of the usual cell: 1 m sub-blocks among 20 m ones read as 0 or 10 m in a hole that has
// 2 to 4 m of them, and every contact was up to half a step off (2.5 m in 20 m blocks).
// lookup: the model's, when it is made already (#6117)
export function sampleModelOnHoles({ model, collars, survey, desurveyMethod, lookup = null }) {
  const { find, between } = lookup || buildVoxelLookup(model.cells || []);
  const surveyBy = new Map();
  (survey || []).forEach((s) => { if (!surveyBy.has(s.hole_id)) surveyBy.set(s.hole_id, []); surveyBy.get(s.hole_id).push(s); });
  const rows = [], beyond = new Set();
  let holes = 0;
  for (const c of collars || []) {
    if (![c.x, c.y, c.z].every(Number.isFinite)) continue;
    const t = desurveyHole(c, surveyBy.get(c.hole_id) || [], desurveyMethod);
    if (!t.length) continue;
    let cur = null; // open interval
    let hit = false;
    const close = () => {
      if (!cur) return;
      const from = +cur.from.toFixed(2), to = +cur.to.toFixed(2);
      if (to > from) { rows.push({ hole_id: c.hole_id, from, to, value: cur.cell.value, ...(cur.cell.unmeasured ? { unmeasured: true } : {}) }); hit = true; if (cur.cell.unmeasured) beyond.add(cur.cell); } // a corner cut by under a centimetre is no interval
      cur = null;
    };
    for (let i = 1; i < t.length; i++) {
      const p = t[i - 1], q = t[i], L = q.md - p.md;
      if (!(L > 0)) continue;
      const at = crossings(between(p, q), p, q);
      for (let k = 1; k < at.length; k++) {
        if ((at[k] - at[k - 1]) * L < 1e-6) continue;
        const m = (at[k - 1] + at[k]) / 2;
        const cell = find(p.x + (q.x - p.x) * m, p.y + (q.y - p.y) * m, p.z + (q.z - p.z) * m), end = p.md + L * at[k];
        if (cell && cur && cur.cell === cell) { cur.to = end; continue; }
        close();
        if (cell && Number.isFinite(cell.value)) cur = { cell, from: p.md + L * at[k - 1], to: end };
      }
    }
    close();
    if (hit) holes++;
  }
  return { rows, holes, unmeasured: beyond.size };
}
