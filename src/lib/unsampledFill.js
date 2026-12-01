// TASKS.csv #2417 / #2542 (reviews #2325 WA uranium, #2486 WA lithium) — the metres of a sampled hole that carry no result for
// an element. Estimation, Grade shell and Variogram read them as "not known" (compositing leaves them out), so a selectively
// sampled hole carried ore grade into core nobody assayed: 22 % of a uranium estimate's metal above the highest sample, 117 m of a
// pegmatite hole inside a 0.5 % Li2O shell over 14.4 m of samples. A geologist often leaves core unsampled because it was judged
// barren, so the reading is the user's choice: "not known" (as before) or "barren", at a value the user types (no number here reads
// as a fact, #264). Only holes that carry the element at least once are filled: a hole with no sample of it says nothing.
import { rawSampleIntervals, convertUnit, unitBasis } from "./geochem.js";

export const ASK_BELOW_SHARE = 0.6; // under this share of the sampled holes' metres carrying the element, the dialog asks (no default)
const EPS = 1e-6;

// a value in `unit` -> the element's stored unit (what valueIn reads back; an oxide basis too, #2487)
const toNative = (v, unit, native) => convertUnit(v, unit, native);

// per hole carrying `symbol`: its length (the collar's max_depth, or the deepest sample when longer) and its covered intervals
function coverage(assays, collars, symbol, unit, elementUnits) {
  const { intervals } = rawSampleIntervals(assays || [], symbol, unit, elementUnits);
  const byHole = new Map();
  for (const iv of intervals) { let a = byHole.get(iv.hole_id); if (!a) byHole.set(iv.hole_id, (a = [])); a.push(iv); }
  const depth = new Map();
  for (const c of collars || []) if (c && c.hole_id != null && Number(c.max_depth) > 0) depth.set(c.hole_id, Number(c.max_depth));
  const holes = [];
  byHole.forEach((ivs, hole_id) => {
    ivs.sort((a, b) => a.from - b.from);
    const end = Math.max(depth.get(hole_id) || 0, ivs[ivs.length - 1].to);
    let sampled = 0; for (const iv of ivs) sampled += iv.to - iv.from;
    holes.push({ hole_id, end, ivs, sampled, known: depth.has(hole_id) });
  });
  return holes;
}

// -> { holes, drilledM, sampledM, share, holesNoLength } over the holes that carry the element
export function sampledShare(assays, collars, symbol, unit, elementUnits, holes = null) { // holes: a coverage already made (#3007)
  if (!holes) holes = coverage(assays, collars, symbol, unit, elementUnits);
  let drilledM = 0, sampledM = 0, holesNoLength = 0;
  for (const h of holes) { drilledM += h.end; sampledM += h.sampled; if (!h.known) holesNoLength++; }
  return { holes: holes.length, drilledM, sampledM, share: drilledM > 0 ? sampledM / drilledM : 1, holesNoLength };
}

// TASKS.csv #3007 (WA iron review) — the share and the never-assayed holes from ONE coverage pass: each ran rawSampleIntervals over every
// assay (0.4-0.55 s apiece on 147,000 samples) on every open of the Estimation dialog and on each Element / Samples-from change
export function coverageSummary(assays, collars, symbol, unit, elementUnits, { loggedEnds = null } = {}) {
  const holes = coverage(assays, collars, symbol, unit, elementUnits);
  return { info: sampledShare(assays, collars, symbol, unit, elementUnits, holes), unassayed: unassayedHoles(assays, collars, symbol, unit, elementUnits, { loggedEnds, holes }) };
}

// TASKS.csv #2736 (split from #2596) — holes drilled but never assayed for the element: [{ hole_id, end, endFrom }]. A hole's length is the
// collar's max_depth, else the deepest logged interval in any layer (loggedEnds: Map hole -> metres; WA exports carry no max_depth)
export function unassayedHoles(assays, collars, symbol, unit, elementUnits, { loggedEnds = null, holes = null } = {}) { // holes: #3007
  const carrying = new Set((holes || coverage(assays, collars, symbol, unit, elementUnits)).map((h) => h.hole_id));
  const out = [];
  for (const c of collars || []) {
    if (!c || c.hole_id == null || carrying.has(c.hole_id)) continue;
    const md = Number(c.max_depth), lg = loggedEnds?.get(c.hole_id);
    if (md > 0) out.push({ hole_id: c.hole_id, end: md, endFrom: "collar" });
    else if (lg > 0) out.push({ hole_id: c.hole_id, end: lg, endFrom: "logs" });
  }
  return out;
}
// the deepest logged interval of each hole over interval layers ({ litho: [...], alt: [...] ... }) -> Map
export function loggedEndsOf(layers) {
  const m = new Map();
  for (const rows of Object.values(layers || {})) if (Array.isArray(rows)) for (const r of rows) { const t = Number(r?.to); if (r?.hole_id != null && t > 0 && !(t <= (m.get(r.hole_id) || 0))) m.set(r.hole_id, t); }
  return m;
}

// the gaps (0 .. hole end) of every hole carrying the element, as assay rows holding `value` (in `unit`) for that element only.
// alsoUnassayed (#2736, the user's choice): the holes never assayed for it too, over their whole length.
// -> { assays: the rows plus the fills, filledM, holesFilled, fills, unassayedHoles, unassayedM }
export function fillUnsampled(assays, collars, symbol, unit, elementUnits, value, { alsoUnassayed = false, loggedEnds = null } = {}) {
  const v = Number(value);
  if (!Number.isFinite(v) || v < 0) return { assays, filledM: 0, holesFilled: 0, fills: [] };
  const native = toNative(v, unit, (elementUnits || {})[symbol] || "ppm");
  const fills = [];
  let filledM = 0;
  const holesFilled = new Set();
  // TASKS.csv #4232 (11) (Kendal review) — not above a hole's first sample of ANY element: nothing sampled from the collar down is casing or
  // overburden, not core judged barren (7.8 to 16.8 m at the top of each hole were filled at half the lowest grade). It stays not known. Core
  // sampled there for another element is core, and is filled as before.
  const topOf = new Map();
  for (const a of assays || []) { const f = Number(a?.from); if (a?.hole_id != null && Number.isFinite(f) && !(f >= (topOf.get(a.hole_id) ?? Infinity))) topOf.set(a.hole_id, f); }
  for (const h of coverage(assays, collars, symbol, unit, elementUnits)) {
    let at = Math.max(0, topOf.get(h.hole_id) ?? 0);
    const gap = (from, to) => {
      if (to - from <= EPS) return;
      fills.push({ hole_id: h.hole_id, from, to, values: { [symbol]: native }, unsampledFill: true });
      filledM += to - from; holesFilled.add(h.hole_id);
    };
    for (const iv of h.ivs) { gap(at, iv.from); at = Math.max(at, iv.to); }
    gap(at, h.end);
  }
  let unassayedM = 0, nUnassayed = 0;
  if (alsoUnassayed) for (const h of unassayedHoles(assays, collars, symbol, unit, elementUnits, { loggedEnds })) {
    fills.push({ hole_id: h.hole_id, from: 0, to: h.end, values: { [symbol]: native }, unsampledFill: true, unassayedHole: true });
    unassayedM += h.end; nUnassayed++;
  }
  return { assays: fills.length ? [...(assays || []), ...fills] : assays, filledM, holesFilled: holesFilled.size, fills, ...(alsoUnassayed ? { unassayedHoles: nUnassayed, unassayedM } : {}) };
}

// TASKS.csv #2721 (Matt's decision 2026-11-11) — the gaps of every hole carrying the element filled from a downhole log the user PICKED (never
// matched automatically): each log reading's overlap with a gap becomes a fill row holding reading x factor (the factor maps the log's unit
// to the element's `unit`, stated in the result). Gaps the log does not read stay not known. logRows: assay-shaped rows from
// lib/numericSources.js sourceAssays (values[logSymbol]). -> { assays, filledM, holesFilled, fills (unsampledFill: "log"), gapM, noReadingM }
export function fillFromLog(assays, collars, symbol, unit, elementUnits, logRows, logSymbol, factor) {
  const f = Number(factor);
  if (!(f > 0)) return { assays, filledM: 0, holesFilled: 0, fills: [], gapM: 0, noReadingM: 0 };
  const nativeUnit = (elementUnits || {})[symbol] || "ppm";
  const byHole = new Map();
  for (const r of logRows || []) {
    const v = Number(r?.values?.[logSymbol]), a = Number(r?.from), b = Number(r?.to);
    if (!Number.isFinite(v) || !(b > a)) continue;
    (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push({ from: a, to: b, v });
  }
  for (const l of byHole.values()) l.sort((x, y) => x.from - y.from);
  const fills = [];
  let filledM = 0, gapM = 0;
  const holesFilled = new Set();
  for (const h of coverage(assays, collars, symbol, unit, elementUnits)) {
    const reads = byHole.get(h.hole_id) || [];
    const gap = (from, to) => {
      if (to - from <= EPS) return;
      gapM += to - from;
      for (const r of reads) {
        if (r.to <= from) continue;
        if (r.from >= to) break;
        const a = Math.max(from, r.from), b = Math.min(to, r.to);
        if (b - a <= EPS) continue;
        fills.push({ hole_id: h.hole_id, from: a, to: b, values: { [symbol]: toNative(r.v * f, unit, nativeUnit) }, unsampledFill: "log" });
        filledM += b - a; holesFilled.add(h.hole_id);
      }
    };
    let at = 0;
    for (const iv of h.ivs) { gap(at, iv.from); at = Math.max(at, iv.to); }
    gap(at, h.end);
  }
  return { assays: fills.length ? [...(assays || []), ...fills] : assays, filledM, holesFilled: holesFilled.size, fills, gapM, noReadingM: Math.max(0, gapM - filledM) };
}

// #2721 (b) — the documented factor offered for a log / element pair, or null: an equivalent-uranium log (eU3O8) read as U divides by
// U3O8 / U = 1.1792 (Calc. element's U3O8 preset, #2357); as an element reported as U3O8 (#2487 basis) it is read as is; eU as U as is.
// The user still confirms it (it is typed into the factor box by a button), and the result states it.
export function logFactorOffer(logLabel, symbol, unit) {
  const L = String(logLabel || ""), basis = unitBasis(unit);
  if (symbol !== "U") return null;
  if (/eU3O8/i.test(L)) return basis.oxide === "U3O8" ? { factor: 1, from: "eU3O8", to: "U3O8" } : { factor: +(1 / 1.1792).toFixed(4), from: "eU3O8", to: "U", ratio: 1.1792 };
  if (/\beU\b/i.test(L)) return basis.oxide === "U3O8" ? { factor: 1.1792, from: "eU", to: "U3O8", ratio: 1.1792 } : { factor: 1, from: "eU", to: "U" };
  return null;
}

// mode: "unknown" | "barren" | "log" (#2721) | "" (not chosen). A run may go ahead once the choice is made and, for barren, a value typed.
export function unsampledReady(mode, value, log = null) {
  if (mode === "log") return !!log?.source && Number(log.factor) > 0; // #2721 — a log picked and its factor given
  return mode === "unknown" || (mode === "barren" && value !== "" && value != null && Number.isFinite(Number(value)) && Number(value) >= 0);
}
// TASKS.csv #3920 (Matt, 2026-11-20: "we should have barren as default for unsampled core") — the mode before the user picks one is BARREN,
// whatever share is sampled (this reverses #2417's 'ask under 60 %, none chosen for you'); "not known: left out" stays a choice. The guided
// Grade model on the Macpass sample stopped on the old question.
export const defaultUnsampledMode = () => "barren";
// the default barren value: half the lowest positive grade of the element as stored (the half-detection-limit convention), from the rows given.
// -> { value, lowest } | { value: 0, lowest: null } when no row carries a positive grade
export function barrenDefault(assays, symbol) {
  let low = Infinity;
  for (const a of assays || []) { const v = Number(a?.values?.[symbol]); if (v > 0 && v < low) low = v; }
  return Number.isFinite(low) ? { value: +(low / 2).toPrecision(3), lowest: low } : { value: 0, lowest: null };
}
