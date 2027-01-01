// TASKS.csv #3562 (Fireweed / Macpass rehearsal) — density-weighted grades. A core shack that has bulk densities reports a massive-sulphide
// interval weighted by length x density (NB23-023 70.50-84.20 m: 12.53 % Zn by length, 14.90 % by length x density): a dense sulphide
// sample carries more metal per metre than a light one. Pure functions; the layer is the project's Specific gravity layer ({ hole_id, from, to, value } rows, t/m3).

import { t as tr } from "./i18n.js";
import { DEFAULT_DENSITY_RANGE } from "./densityRange.js"; // TASKS.csv #3682 — the ONE density range (the project's, 1-6 t/m3 by default): this file kept a density range of its own after #3587 and accepted what Data QC flags

// TASKS.csv #5426 — said at both "Weight grades by" boxes: core is measured on a short stick that stands for its sample
export const densityReadingNote = () => tr("A density reading counts for the whole sample it lies in.");

// the project's density rows as a lookup: (hole, from, to) -> the length-weighted mean density over the sg rows overlapping that span, or null
// when none does. Rows with no usable value (blank, <= 0, outside the project's density range) are not readings. range: { min, max } (densityRangeOf(project)).
export function densityLookup(rows, range = DEFAULT_DENSITY_RANGE) {
  const byHole = new Map();
  let n = 0, left = 0;
  for (const r of rows || []) {
    const v = Number(r?.value), f = Number(r?.from), t = Number(r?.to);
    if (r?.value == null || r.value === "" || !Number.isFinite(v) || !(t > f)) continue;
    if (v < range.min || v > range.max) { left++; continue; }
    let a = byHole.get(r.hole_id);
    if (!a) byHole.set(r.hole_id, (a = []));
    a.push({ from: f, to: t, v });
    n++;
  }
  // TASKS.csv #4630 (audit GS-03) — reach: the deepest end of any row up to each one. Overlapping rows are kept (Data QC warns about them), and a
  // long interval can start any number of rows above the span: a scan back of 8 rows missed it behind 8 short ones.
  for (const a of byHole.values()) {
    a.sort((x, y) => x.from - y.from || x.to - y.to);
    let reach = -Infinity;
    for (const r of a) r.reach = reach = Math.max(reach, r.to);
  }
  if (!n) return null;
  const EPS = 1e-6;
  const at = (hole, from, to) => {
    const a = byHole.get(hole);
    if (!a) return null;
    let lo = 0, hi = a.length; // the first row that, or one before it, reaches past `from`: no earlier row can overlap the span
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].reach <= from + EPS) lo = m + 1; else hi = m; }
    let w = 0, s = 0, low = Infinity, top = -Infinity;
    for (let i = lo; i < a.length && a[i].from < to - EPS; i++) {
      const ov = Math.min(a[i].to, to) - Math.max(a[i].from, from);
      if (ov <= EPS) continue;
      w += ov; s += ov * a[i].v; if (a[i].v < low) low = a[i].v; if (a[i].v > top) top = a[i].v;
    }
    return w > EPS ? meanWithin(s / w, low, top) : null;
  };
  // TASKS.csv #6119 — whether the readings cover all of a span, with no gap
  at.covers = (hole, from, to) => {
    let end = from;
    for (const r of byHole.get(hole) || []) { if (r.from > end + EPS) break; if (r.to > end) end = r.to; if (end >= to - EPS) return true; }
    return false;
  };
  at.readings = n; at.left = left; at.holes = byHole.size;
  return at;
}

// TASKS.csv #5480 (Codex review GS-01) — the density of a piece of a sample is the WHOLE sample's: asked for the piece a composite or a range takes, a short stick
// was lost when it lay in the other piece. densityAt: densityLookup's function (or null); src: the piece's assay row, or the rows that overlap there (the mean of
// the densities they have, as their grades are averaged). One reading per row, kept for the life of the function returned: (hole, src, from, to) -> t/m3 | null.
// TASKS.csv #6119 (Codex, metal 1) — but a sample whose readings cover ALL of it has a density for each part: the piece from-to takes its own. A sample across a contact
// between rocks of 2 and 4 t/m3 gave both sides 3, so how the grades were typed moved metal between domains. The sample's mass stays the same (readings that overlap aside).
export function sampleDensity(densityAt) {
  if (!densityAt) return null;
  const seen = new Map(), full = new Map(), num = Number;
  const whole = (hole, r) => { let d = seen.get(r); if (d === undefined) seen.set(r, (d = densityAt(hole, num(r.from), num(r.to)))); return d; };
  const covered = (hole, r) => { let c = full.get(r); if (c === undefined) full.set(r, (c = !!densityAt.covers?.(hole, num(r.from), num(r.to)))); return c; };
  const one = (hole, r, from, to) => { const a = Math.max(from, num(r.from)), b = Math.min(to, num(r.to)); return b > a && (a > num(r.from) || b < num(r.to)) && covered(hole, r) ? densityAt(hole, a, b) ?? whole(hole, r) : whole(hole, r); };
  return (hole, src, from, to) => {
    if (!Array.isArray(src)) return one(hole, src, from, to);
    let s = 0, n = 0, low = Infinity, top = -Infinity;
    for (const r of src) { const d = one(hole, r, from, to); if (d != null) { s += d; n++; if (d < low) low = d; if (d > top) top = d; } }
    return n ? meanWithin(s / n, low, top) : null;
  };
}

// parts [{ v, w, rho }] (a grade, its length in metres and its density or null) -> { grade, weighted, meanRho, noDensityM, noDensityN }.
// A part with no density takes the mean density of the parts that have one (length-weighted), so it counts as an average sample rather than
// being dropped or dragging the grade; with no density anywhere the grade is by length alone (weighted: false).
// TASKS.csv #6137 — a mean lies within what it is made of: samples of one grade (after a top cut) gave 5.517999999999999 for 5.518, under a cut-off at that
// grade. So does a mean density.
export const meanWithin = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export function weightedGrade(parts) {
  let wl = 0, gl = 0, known = 0, knownRho = 0, noM = 0, noN = 0, any = false, lo = Infinity, hi = -Infinity, rLo = Infinity, rHi = -Infinity;
  for (const p of parts) {
    if (!(p.w > 0)) continue;
    wl += p.w; gl += p.v * p.w; if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v;
    if (p.rho != null && p.rho > 0) { any = true; if (p.rho < rLo) rLo = p.rho; if (p.rho > rHi) rHi = p.rho; known += p.w; knownRho += p.w * p.rho; } else { noM += p.w; noN++; }
  }
  if (!(wl > 0)) return { grade: null, weighted: false, meanRho: null, noDensityM: 0, noDensityN: 0 };
  if (!any) return { grade: meanWithin(gl / wl, lo, hi), weighted: false, meanRho: null, noDensityM: noM, noDensityN: noN };
  const mean = meanWithin(knownRho / known, rLo, rHi);
  let num = 0, den = 0;
  for (const p of parts) {
    if (!(p.w > 0)) continue;
    const r = p.rho != null && p.rho > 0 ? p.rho : mean;
    num += p.v * p.w * r; den += p.w * r;
  }
  return { grade: meanWithin(num / den, lo, hi), weighted: true, meanRho: mean, noDensityM: noM, noDensityN: noN };
}
