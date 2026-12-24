// TASKS.csv #3860 (Scottie Gold review) — a section of vein gold on a sheet: its grade bars were a hair wide (each bar's length was its share of the
// section's highest value, so with one 150 g/t sample every other bar was a pixel long), and it labelled single samples ('150 g/t Au') where Best
// intercepts gives '3.70 m @ 12.34 g/t Au' for the same place. Pure functions; the drawing is components/SectionWindow.jsx.
import { computeBestIntercepts, interceptGradeLength, interceptSampledM } from "./geochem.js";
import { p90Cutoff } from "./drillPlan.js";
import { gradeUnitLabel } from "./geochemColumns.js";
import { fmtSig3 } from "./numberFormat.js";
import { t as tr } from "./i18n.js"; // TASKS.csv #4303 — the key's cut-off line

// The axis of an element's grade bars on the section: linear from 0 when its positive values span under two decades (as the strip log's
// assayAxis), else log from its lowest positive value. -> { log, lo, hi }
export function gradeBarAxis(values) {
  let lo = Infinity, hi = 0;
  for (const v of values || []) if (v > 0 && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > 0)) return { log: false, lo: 0, hi: 0 };
  return { log: hi / lo >= 100, lo, hi };
}
// a bar's length as a share of the longest (at least 6 % on a log axis, so the lowest value still shows)
export function gradeBarFrac(v, axis) {
  if (!(v > 0) || !(axis?.hi > 0)) return 0;
  if (!axis.log) return Math.min(1, v / axis.hi);
  return Math.max(0.06, Math.min(1, (Math.log10(v) - Math.log10(axis.lo)) / (Math.log10(axis.hi) - Math.log10(axis.lo))));
}

// TASKS.csv #5691 — the assay rows the intercepts come from: the holes' whole logs. The section's rows are clipped to the buffer (the bars), which
// would give a shorter run and another grade than Best intercepts where a hole leaves it; payload.assayWhole carries the cut holes as logged.
export function sectionAssayRows({ points = [], assayBelow = [], assayWhole = [] } = {}) {
  if (!assayWhole.length) return [...points, ...assayBelow];
  const whole = new Set(assayWhole.map((r) => r.hole_id));
  return [...points.filter((r) => !whole.has(r.hole_id)), ...assayBelow.filter((r) => !whole.has(r.hole_id)), ...assayWhole];
}

// the part of an intercept inside the section (its hole's runs): null when none is; `outside` with the pieces inside when only some is
function insideSection(c, runs) {
  if (!runs) return c;
  const pieces = runs.map(([a, b]) => [Math.max(c.from, a), Math.min(c.to, b)]).filter(([f, t]) => t - f > 1e-6);
  if (!pieces.length) return null;
  if (pieces.reduce((s, [f, t]) => s + t - f, 0) > c.to - c.from - 1e-6) return c;
  const [shownFrom, shownTo] = pieces.reduce((m, p) => (p[1] - p[0] > m[1] - m[0] ? p : m));
  return { ...c, outside: true, pieces, shownFrom, shownTo };
}

// The best intercepts of each element drawn on the section, by Best intercepts' rule (a cut-off, at most `dilution` m of internal dilution, a
// minimum length), from the section's own assay rows (r.assay: { sym, from, to, value, u }). cutoffs: { [sym]: number } (blank: the P90 of the
// section's values for it, rounded to one figure, as Best intercepts suggests). -> [{ hole_id, sym, from, to, length, grade, gt, text, cutoff }],
// the `top` best (grade x length) per element
export function sectionIntercepts(points, { cutoffs = {}, dilution = 2, minLength = 0, top = 8, holes = null } = {}) {
  const bySym = new Map(), runsOf = new Map((holes || []).map((h) => [h.hole_id, h.runs])); // holes: #5691, only those with some part inside
  for (const r of points || []) {
    const a = r?.assay;
    if (!a || a.pxrf || !Number.isFinite(a.value) || !(a.to > a.from)) continue;
    if (!bySym.has(a.sym)) bySym.set(a.sym, { u: a.u || "ppm", rows: [] });
    bySym.get(a.sym).rows.push({ hole_id: r.hole_id, from: a.from, to: a.to, values: { [a.sym]: a.value }, ...(a.run != null ? { runKey: `${r.hole_id}\u0000${a.run}` } : {}) /* #5022 */, ...(a.q ? { qualifiers: { [a.sym]: a.q } } : {}) }); // #5021
  }
  const out = [];
  for (const [sym, { u, rows }] of bySym) {
    const typed = Number(cutoffs?.[sym]);
    const cutoff = cutoffs?.[sym] !== "" && cutoffs?.[sym] != null && Number.isFinite(typed) ? typed : p90Cutoff(rows.map((q) => q.values[sym]));
    if (cutoff == null) continue;
    const comps = computeBestIntercepts(rows, sym, u, { [sym]: u }, { cutoff, maxInternalDilution: dilution, minLength });
    const unit = gradeUnitLabel(sym, u);
    comps.map((c) => ({ hole_id: c.hole_id, sym, from: Number(c.from), to: Number(c.to), length: Number(c.length), sampledM: interceptSampledM(c), grade: Number(c.avgGrade), gt: interceptGradeLength(c) /* #5019 — over the sampled metres */, overRange: c.overRange, cutoff, unit, dilution /* unit, dilution: #4303, for the key */ }))
      .filter((c) => Number.isFinite(c.length) && Number.isFinite(c.grade))
      .map((c) => insideSection(c, runsOf.get(c.hole_id))).filter(Boolean)
      .map((c) => ({ ...c, text: `${c.sampledM < c.length - 0.05 ? tr("{len} ({s} sampled)", { len: `${c.length.toFixed(2)} m`, s: c.sampledM.toFixed(2) }) : `${c.length.toFixed(2)} m`} @ ${c.overRange ? "≥" : ""}${fmtSig3(c.grade)} ${unit} ${sym}` }))
      .sort((p, q) => q.gt - p.gt).slice(0, top).forEach((c) => out.push(c));
  }
  return out;
}

// TASKS.csv #4303 (sheet-fitting R5; Kendal review #4281) — the cut-off of the 'm @ grade' labels was printed nowhere (the box only said
// 'Cu cut-off (P90)'): the key says it, one line per element drawn. intercepts: sectionIntercepts' list -> legend rows (none without one)
export function interceptKeyRows(intercepts) {
  const seen = new Map();
  for (const c of intercepts || []) if (!seen.has(c.sym) && Number.isFinite(c.cutoff)) seen.set(c.sym, c);
  if (!seen.size) return [];
  return [[tr("Intercepts"), null, { heading: true }], ...[...seen.values()].map((c) => [tr("{sym} ≥ {c} {u}, ≤ {d} m dilution", { sym: c.sym, c: fmtSig3(c.cutoff), u: c.unit || "", d: c.dilution ?? 2 }), null, { note: true }])];
}
