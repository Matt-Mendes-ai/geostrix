// TASKS.csv #3898 (Matt, 2026-11-17: "a setting for tools that need to input parameters ... that will 'do it for the user'") — the
// "Build it for me" engine's shared pieces. Each tool's auto file (autoBlockModel.js, autoGradeShell.js, autoSurface.js) reads the
// project's own data and returns { ok, values, reasons, notes, verdict }: every value comes from the data (extent, drill spacing, sample
// length, the grade distribution), never from a fixed default that would read as a fact (#264), and never from an assumed deposit style.
// Each reason and verdict is a plain sentence through tr(). Pure and cheap: large inputs are thinned to SAMPLE_MAX evenly spaced items
// first, so a choice takes well under a second. No screens here (the guided tools, batch P7, show the result and "Change these").
import { siteYardstick } from "../siteYardstick.js"; // TASKS.csv #4293
import { t as tr, fmtNum } from "../i18n.js";
import { median } from "../arrayStats.js";

export const SAMPLE_MAX = 20000;

// every k-th item, evenly over the list, so a large project costs the same as a small one
export function thin(list, max = SAMPLE_MAX) {
  if (!Array.isArray(list) || list.length <= max) return list || [];
  const step = list.length / max, out = new Array(max);
  for (let i = 0; i < max; i++) out[i] = list[Math.floor(i * step)];
  return out;
}

export const fin = (v) => typeof v === "number" && Number.isFinite(v);

export { median }; // TASKS.csv #1114 — the one median of lib/arrayStats.js

// a round number near v (1, 2, 2.5 or 5 times a power of ten), so a block or a radius reads as chosen, not computed to the centimetre
export function niceNumber(v) {
  if (!fin(v) || v <= 0) return null;
  const e = 10 ** Math.floor(Math.log10(v)), f = v / e;
  const n = f < 1.5 ? 1 : f < 2.25 ? 2 : f < 3.5 ? 2.5 : f < 7.5 ? 5 : 10;
  return +(n * e).toPrecision(3);
}
// two significant figures, for a grade: 0.4237 -> 0.42, 1374 -> 1400
export const twoFigures = (v) => (fin(v) && v > 0 ? +v.toPrecision(2) : null);

export const metres = (v) => fmtNum(v, { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 });

// the drill sites and their median spacing (a fan from one pad counts once). TASKS.csv #4293 — by the one pad rule (lib/siteYardstick.js; this took collars within 2 m as a site, so a 2 m fan at each pad read 2 m); spacing stays null under 3 sites
// TASKS.csv #5082 (audit 37) — a null or blank coordinate is missing, not 0 (Number(null) is 0: a site at 0, 0 that stretched the spacing)
const coord = (v) => (v == null || (typeof v === "string" && !v.trim()) ? NaN : Number(v));
export function siteSpacing(collars) {
  const pts = (collars || []).filter((c) => fin(coord(c?.x)) && fin(coord(c?.y))).map((c) => ({ x: Number(c.x), y: Number(c.y) }));
  const r = siteYardstick(pts);
  return { sites: r?.sites ?? new Set(pts.map((p) => `${Math.round(p.x / 2)},${Math.round(p.y / 2)}`)).size, spacing: r && r.sites >= 3 ? r.spacingM : null };
}

// TASKS.csv #4037 (the guide's walk-through, Silvertip: holes fanned from five pads read 3 m apart at the collars, so 19 m cells were 'too coarse') —
// each hole at half its length, along its sorted survey (#5083, below): spacing measured here is the spacing where the contacts are, the same for parallel holes.
// holes: [{ hole_id, x, y, length, azimuth?, dip? }] -> [{ hole_id, x, y }]
// the horizontal part (east, north) of a unit step down a hole at this attitude; a vertical hole has none
const across = (az, dip) => { const c = Math.cos((dip * Math.PI) / 180), a = (az * Math.PI) / 180; return [c * Math.sin(a), c * Math.cos(a)]; };
export function depthSites(holes, survey) {
  // TASKS.csv #5083 (audit 37) — walked down the hole's own stations sorted by depth (balanced tangent: each interval half at each end's attitude; the last
  // attitude carried on), not along the station NEAREST the midpoint: two stations equally near were picked by row order (+70.71 or -70.71 m), and null
  // collar angles read as 0 sent a hole with no stations 100 m north. A station is read as the desurvey reads it (a dip, and an azimuth unless vertical:
  // desurvey.js stationLeftOut; not imported, the guide's facts stay clear of the desurvey, #4031). Missing angles and no stations: the collar; 0 is an angle
  const rowsOf = new Map();
  for (const r of survey || []) {
    if (r?.hole_id == null) continue;
    const depth = coord(r.depth), dip = coord(r.dip), az = coord(r.azimuth);
    if (!(fin(depth) && depth >= 0) /* #5560 */ || !fin(dip) || (!fin(az) && Math.abs(dip) !== 90)) continue;
    let l = rowsOf.get(r.hole_id); if (!l) rowsOf.set(r.hole_id, (l = []));
    l.push({ depth, d: across(fin(az) ? az : 0, dip) });
  }
  return (holes || []).map((h) => {
    const x = coord(h.x), y = coord(h.y), len = coord(h.length); // #5082 — null + reach was a position
    const keep = { hole_id: h.hole_id, x: h.x, y: h.y };
    if (!fin(x) || !fin(y) || !fin(len) || len <= 0) return keep;
    let st = [...(rowsOf.get(h.hole_id) || [])].sort((a, b) => a.depth - b.depth);
    if (!st.length) { const az = coord(h.azimuth), dip = coord(h.dip); if (!fin(az) || !fin(dip)) return { hole_id: h.hole_id, x, y }; st = [{ depth: 0, d: across(az, dip) }]; }
    if (st[0].depth > 0) st = [{ depth: 0, d: st[0].d }, ...st];
    const half = len / 2;
    let e = x, n = y;
    for (let i = 0; i < st.length && st[i].depth < half; i++) {
      const a = st[i], b = st[i + 1], end = b ? b.depth : Infinity, span = end - a.depth;
      if (!(span > 0)) continue;
      const t = Math.min(half, end) - a.depth, de = b ? (a.d[0] + b.d[0]) / 2 : a.d[0], dn = b ? (a.d[1] + b.d[1]) / 2 : a.d[1];
      e += t * de; n += t * dn;
    }
    return { hole_id: h.hole_id, x: e, y: n };
  });
}

// the median length of the sampled intervals (to - from), from intervals that have both
export const sampleLength = (samples) => median((samples || []).map((s) => Number(s.to) - Number(s.from)).filter((l) => l > 0));

export function extentOf(points) {
  const e = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const p of points) {
    if (!fin(p.x) || !fin(p.y) || !fin(p.z)) continue;
    if (p.x < e.minX) e.minX = p.x; if (p.x > e.maxX) e.maxX = p.x;
    if (p.y < e.minY) e.minY = p.y; if (p.y > e.maxY) e.maxY = p.y;
    if (p.z < e.minZ) e.minZ = p.z; if (p.z > e.maxZ) e.maxZ = p.z;
  }
  return fin(e.minX) ? e : null;
}

export const holesOf = (points) => new Set(points.map((p) => p.hole_id).filter((h) => h != null && h !== "")).size;

// the result every auto file returns. problems: what the data cannot support (the tool then draws nothing confident-looking)
export function autoResult(values, reasons, notes, problems) {
  return problems.length
    ? { ok: false, values: null, reasons: [], notes, verdict: problems }
    : { ok: true, values, reasons, notes, verdict: null };
}
// a reason for one value: { field, text }
export const because = (field, key, vars) => ({ field, text: tr(key, vars) });
export const say = (key, vars) => tr(key, vars);
