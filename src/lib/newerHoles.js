// TASKS.csv #6117 — a grade block model against newer drillholes, bench by bench (Matt's yes of 2026-12-31: the side panel with the 3D view).
// One hole through one bench is a sample: its assays weighted by length, and the model's value along the SAME metres. Holes that meet in one block are
// averaged first, so close blast holes do not outweigh the rest. A hole the estimate used is never one of the newer ones. Pure: no React.
import { excludeQAQC } from "./qaqc.js";
import { rawSampleIntervals } from "./geochem.js";
import { fillUnsampled } from "./unsampledFill.js";
import { desurveyHole } from "./desurvey.js";
import { buildVoxelLookup, sampleModelOnHoles } from "./voxelSample.js";
import { median } from "./arrayStats.js";

export const MIN_SAMPLES = 5; // fewer in a bench: its means are shown, no difference
export const MIN_SHARE = 0.5; // of a bench's height that a hole's compared metres must reach
export const MIN_GAP_PCT = 10; // a smaller difference has no colour (estimateCheck's rule)
const EPS = 1e-6;

// the metres of `trace` between two elevations of the bench grid -> [{ k, from, to }] in depth order; a hole that turns back enters a bench twice
export function benchSpans(trace, h, datum = 0) {
  const out = [];
  for (let i = 1; i < trace.length; i++) {
    const p = trace[i - 1], q = trace[i], L = q.md - p.md;
    if (!(L > EPS)) continue;
    const a = (p.z - datum) / h, b = (q.z - datum) / h, at = [0, 1];
    if (Math.abs(b - a) > 1e-12) for (let n = Math.ceil(Math.min(a, b)); n <= Math.max(a, b); n++) { const t = (n - a) / (b - a); if (t > 0 && t < 1) at.push(t); }
    at.sort((x, y) => x - y);
    for (let j = 1; j < at.length; j++) {
      if ((at[j] - at[j - 1]) * L < EPS) continue;
      const k = Math.floor(a + (b - a) * (at[j] + at[j - 1]) / 2), from = p.md + L * at[j - 1], to = p.md + L * at[j], last = out[out.length - 1];
      if (last && last.k === k && from - last.to < EPS) last.to = to; else out.push({ k, from, to });
    }
  }
  return out;
}

export function pointAt(trace, md) {
  let i = 1;
  while (i < trace.length - 1 && trace[i].md < md) i++;
  const p = trace[i - 1], q = trace[i], t = q.md > p.md ? Math.min(1, Math.max(0, (md - p.md) / (q.md - p.md))) : 0;
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t };
}

// of intervals in depth order that do not overlap, those that meet from..to
function within(list, from, to) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].to <= from) lo = m + 1; else hi = m; }
  let end = lo;
  while (end < list.length && list[end].from < to) end++;
  return list.slice(lo, end);
}

// the distance from a point to the nearest of these traces, metres
function nearestTo(traces) {
  const boxes = traces.map((t) => t.reduce((b, p) => [Math.min(b[0], p.x), Math.max(b[1], p.x), Math.min(b[2], p.y), Math.max(b[3], p.y), Math.min(b[4], p.z), Math.max(b[5], p.z)], [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]));
  const out = (v, lo, hi) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  return (c) => {
    let best = Infinity;
    traces.forEach((t, n) => {
      const b = boxes[n], far = Math.hypot(out(c.x, b[0], b[1]), out(c.y, b[2], b[3]), out(c.z, b[4], b[5]));
      if (far >= best) return;
      for (let i = 1; i < t.length; i++) {
        const p = t[i - 1], dx = t[i].x - p.x, dy = t[i].y - p.y, dz = t[i].z - p.z, L2 = dx * dx + dy * dy + dz * dz;
        const s = L2 > 0 ? Math.min(1, Math.max(0, ((c.x - p.x) * dx + (c.y - p.y) * dy + (c.z - p.z) * dz) / L2)) : 0;
        const d = Math.hypot(c.x - p.x - s * dx, c.y - p.y - s * dy, c.z - p.z - s * dz);
        if (d < best) best = d;
      }
    });
    return best;
  };
}

// samples: [{ hole, model, holes: [id] }]. The error is of the paired differences, one group per hole: a hole's benches are not independent of each other
export function compareStats(samples, minSamples = MIN_SAMPLES) {
  const n = samples.length;
  if (!n) return { samples: 0, holes: null, model: null, pct: null, se: null, enough: false, clear: false };
  const mean = (f) => samples.reduce((s, x) => s + f(x), 0) / n;
  const holes = mean((s) => s.hole), model = mean((s) => s.model), gap = model - holes, by = new Map();
  for (const s of samples) by.set(s.holes[0], (by.get(s.holes[0]) || 0) + (s.model - s.hole - gap));
  const c = by.size, se = c > 1 ? (Math.sqrt([...by.values()].reduce((t, v) => t + v * v, 0)) / n) * Math.sqrt(c / (c - 1)) : null;
  const enough = n >= minSamples, pct = enough && holes > 0 ? (100 * gap) / holes : null;
  return { samples: n, holes, model, pct, se, enough, clear: pct != null && se != null && Math.abs(pct) >= MIN_GAP_PCT && Math.abs(gap) > 2 * se };
}

// model: a grade block model; newer: Set of the hole ids asked for; used: Set of the holes the estimate used, or null when the model does not say.
// opts: { symbol, unit, elementUnits, benchH, datum, cap (or null), fill (the value of unsampled metres, or null), includeQAQC, leastM (from the used holes, or null) }
// -> { benches: [{ k, floor, samples, holes, model, pct, se, enough, clear }] highest first, all, points, asked, compared, metres, left: { used, noGrade, outside, tooNear }, beside }
export async function compareNewerHoles({ model, assays, collars, survey, desurveyMethod, newer, used = null }, { symbol, unit, elementUnits, benchH, datum = 0, cap = null, fill = null, includeQAQC = false, leastM = null, minSamples = MIN_SAMPLES }, { pause = null, signal = null } = {}) {
  const h = Number(benchH), stop = () => { if (signal?.aborted) throw Object.assign(new Error("Cancelled."), { cancelled: true }); };
  if (!(h > 0)) throw new Error("The bench height must be above 0.");
  const seen = new Set(), chosen = [];
  let wereUsed = 0;
  for (const c of collars || []) { if (!newer.has(c.hole_id) || seen.has(c.hole_id)) continue; seen.add(c.hole_id); if (used?.has(c.hole_id)) wereUsed++; else chosen.push(c); }
  const ids = new Set(chosen.map((c) => c.hole_id)), own = (rows) => (rows || []).filter((r) => ids.has(r.hole_id));
  let rows = own(assays);
  if (!includeQAQC) rows = excludeQAQC(rows);
  if (fill != null) rows = fillUnsampled(rows, chosen, symbol, unit, elementUnits, fill).assays;
  const byHole = new Map(), surveyBy = new Map();
  for (const r of rawSampleIntervals(rows, symbol, unit, elementUnits, { capValue: cap }).intervals) { const g = { hole_id: r.hole_id, from: r.from, to: r.to, value: r.avgGrade }, l = byHole.get(g.hole_id); if (l) l.push(g); else byHole.set(r.hole_id, [g]); }
  for (const s of survey || []) { const l = surveyBy.get(s.hole_id); if (l) l.push(s); else surveyBy.set(s.hole_id, [s]); }
  const traceOf = (c) => ([c.x, c.y, c.z].every(Number.isFinite) ? desurveyHole(c, surveyBy.get(c.hole_id) || [], desurveyMethod) : []);
  await pause?.(); stop();
  const lookup = buildVoxelLookup(model.cells || []), sample = model.cells?.length ? model.cells.slice(0, 2000) : [];
  const blockW = sample.length ? median(sample.map((c) => Math.max(c.dx, c.dy))) : 0;
  const nearest = used?.size ? nearestTo((collars || []).filter((c) => used.has(c.hole_id)).map(traceOf).filter((t) => t.length > 1)) : null;

  const raw = [], left = { used: wereUsed, noGrade: 0, outside: 0, tooNear: 0 }, beside = new Set();
  let done = 0;
  for (const c of chosen) {
    if (++done % 200 === 0) { await pause?.(); stop(); }
    const grades = (byHole.get(c.hole_id) || []).sort((a, b) => a.from - b.from), trace = grades.length ? traceOf(c) : [];
    if (trace.length < 2) { left.noGrade++; continue; }
    const cells = sampleModelOnHoles({ model, collars: [c], survey: surveyBy.get(c.hole_id) || [], desurveyMethod, lookup }).rows.filter((r) => !r.unmeasured && Number.isFinite(r.value));
    const spans = new Map();
    for (const s of benchSpans(trace, h, datum)) { const l = spans.get(s.k); if (l) l.push(s); else spans.set(s.k, [s]); }
    let kept = 0, graded = 0, dropped = 0;
    for (const [k, parts] of spans) {
      let gm = 0, w = 0, sg = 0, sm = 0, sd = 0;
      for (const p of parts) for (const g of within(grades, p.from, p.to)) {
        const a = Math.max(p.from, g.from), b = Math.min(p.to, g.to);
        if (b - a <= EPS) continue;
        gm += b - a;
        for (const r of within(cells, a, b)) { const x = Math.max(a, r.from), y = Math.min(b, r.to); if (y - x <= EPS) continue; w += y - x; sg += (y - x) * g.value; sm += (y - x) * r.value; sd += (y - x) * (x + y) / 2; }
      }
      const inBench = parts.reduce((t, p) => t + p.to - p.from, 0), need = MIN_SHARE * Math.max(h, inBench) - 0.02; // 0.02: the model's metres are to the centimetre
      if (gm < need) continue;
      graded++;
      if (w < need) continue;
      const at = pointAt(trace, sd / w), d = nearest ? nearest(at) : null;
      if (d != null && d < blockW) beside.add(c.hole_id);
      if (d != null && leastM > 0 && d < leastM) { dropped++; continue; }
      kept++;
      raw.push({ k, hole_id: c.hole_id, hole: sg / w, model: sm / w, metres: w, x: at.x, y: at.y, z: at.z, cell: lookup.find(at.x, at.y, at.z) });
    }
    if (!kept) left[dropped ? "tooNear" : graded ? "outside" : "noGrade"]++;
  }
  // the samples of one block in one bench, averaged
  const groups = new Map();
  for (const s of raw) { const key = s.cell || s; let g = groups.get(key); if (!g) groups.set(key, g = new Map()); const l = g.get(s.k); if (l) l.push(s); else g.set(s.k, [s]); }
  const benches = new Map(), every = [];
  for (const g of groups.values()) for (const [k, l] of g) {
    const m = l.reduce((t, s) => t + s.metres, 0), one = { hole: l.reduce((t, s) => t + s.hole * s.metres, 0) / m, model: l.reduce((t, s) => t + s.model * s.metres, 0) / m, holes: l.map((s) => s.hole_id) };
    every.push(one); if (benches.has(k)) benches.get(k).push(one); else benches.set(k, [one]);
  }
  return {
    benches: [...benches].sort((a, b) => b[0] - a[0]).map(([k, l]) => ({ k, floor: +(datum + k * h).toFixed(6), ...compareStats(l, minSamples) })),
    all: compareStats(every, minSamples), points: raw.map(({ cell: _c, ...s }) => s), asked: seen.size, compared: new Set(raw.map((s) => s.hole_id)).size,
    metres: raw.reduce((t, s) => t + s.metres, 0), left, benchH: h, beside: nearest ? beside.size : null, blockW,
  };
}

// a bench height that suits the model: its own block height, at least 2 m
export function benchHeightOf(model) {
  const dz = (model?.cells || []).slice(0, 2000).map((c) => c.dz).filter((v) => v > 0);
  return dz.length ? Math.max(2, +median(dz).toFixed(2)) : 10;
}

// what the model says of its own estimate -> { symbol, unit, used, cap, fill, includeQAQC }; used null: it does not say which holes it used
export function modelBasis(model) {
  const p = model?.params || {}, cap = Number(p.capValue), v = Number(p.unsampledValue);
  return {
    symbol: p.element || null, unit: p.unit || null, used: Array.isArray(p.holeIds) && p.holeIds.length ? new Set(p.holeIds) : null, cap: cap > 0 ? cap : null,
    fill: p.unsampledFilledM != null && p.unsampledValue != null && v >= 0 ? v : null, includeQAQC: !!p.includeQAQC,
  };
}
