// TASKS.csv #3342 (Galore Creek review) — a table of points had no way onto the Maps plan: the IP receiver positions dropped on the plan opened
// the drillhole import on 'Collars' (no hole id: nothing to import), and once imported as a Geophysics point survey they were not drawn on the
// plan; no survey outline could be made. Pure: the point surveys as plan dots (thinned), a survey's outline (its convex hull) for a boundary,
// and whether a dropped table is a points table (X / Y and no hole id) to put on the map as a point layer.
import { surveyKey } from "./geophysSurveys.js";
import { surveyLabel } from "./rasterMethod.js";
import { guessGeophysColumns } from "./geophysColumns.js";

// -> [{ key, name, n, xy: Float64Array [x0, y0 ...] (every point), v: Float32Array (each point's value, NaN when none), li: Int32Array (each point's line, an
// index into lines, -1 when none), lines: [line labels], box }] per survey (its _src), by size.
// TASKS.csv #4276 (Kendal review) — a survey was thinned once to 5,000 dots (the 188,200-reading magnetic survey drawn as 1 in 38 at every zoom, with no
// word, no value and no line): every point is kept here and the plan thins what is in view (surveyViewPoints).
export function surveysOnPlan(rows) {
  const by = new Map();
  for (const r of rows || []) {
    if (!Number.isFinite(r?.x) || !Number.isFinite(r?.y)) continue;
    const k = surveyKey(r);
    (by.get(k) || by.set(k, []).get(k)).push(r);
  }
  const out = [];
  for (const [key, pts] of by) {
    const m = pts.length, xy = new Float64Array(m * 2), v = new Float32Array(m), li = new Int32Array(m), lineIx = new Map(), lines = [];
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < m; i++) {
      const p = pts[i];
      if (p.x < box[0]) box[0] = p.x; if (p.x > box[2]) box[2] = p.x; if (p.y < box[1]) box[1] = p.y; if (p.y > box[3]) box[3] = p.y;
      xy[2 * i] = p.x; xy[2 * i + 1] = p.y;
      v[i] = Number.isFinite(p.value) ? p.value : NaN;
      const L = p.line ?? p.label;
      if (L == null || L === "") li[i] = -1;
      else { const k2 = String(L); let ix = lineIx.get(k2); if (ix === undefined) { ix = lines.length; lineIx.set(k2, ix); lines.push(k2); } li[i] = ix; }
    }
    out.push({ key, name: surveyLabel(key), n: m, xy, v, li, lines, box });
  }
  return out.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

// TASKS.csv #4276 — the points of a survey inside a view box [xmin, ymin, xmax, ymax], evenly thinned to at most `cap`: zoomed in, every reading.
// -> { idx: Int32Array (point indices to draw), inView, step } (step 1: all of them)
export const SURVEY_VIEW_CAP = 20000;
export function surveyViewPoints(s, viewBox, cap = SURVEY_VIEW_CAP) {
  const { xy } = s, n = xy.length / 2, [x0, y0, x1, y1] = viewBox;
  const inIdx = new Int32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) { const x = xy[2 * i], y = xy[2 * i + 1]; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) inIdx[k++] = i; }
  const step = Math.max(1, Math.ceil(k / cap));
  if (step === 1) return { idx: inIdx.subarray(0, k), inView: k, step };
  const idx = new Int32Array(Math.ceil(k / step));
  for (let i = 0, j = 0; i < k; i += step, j++) idx[j] = inIdx[i];
  return { idx, inView: k, step };
}

// TASKS.csv #4276 — the drawn reading nearest a world point within maxM: { name, line, value } or null. drawn: [{ s, idx }] (what the plan drew)
export function nearestSurveyReading(drawn, wx, wy, maxM) {
  let best = null, bd = maxM * maxM;
  for (const { s, idx } of drawn || []) for (let j = 0; j < idx.length; j++) {
    const i = idx[j], dx = s.xy[2 * i] - wx, dy = s.xy[2 * i + 1] - wy, d = dx * dx + dy * dy;
    if (d <= bd) { bd = d; best = { key: s.key, name: s.name, line: s.li[i] >= 0 ? s.lines[s.li[i]] : null, value: s.v[i] }; }
  }
  return best;
}

// TASKS.csv #4276 — where to write each line's name on the plan: its first drawn point, one label per line. -> [{ line, x, y }]
export function lineLabelPoints(s, idx) {
  const seen = new Set(), out = [];
  for (let j = 0; j < idx.length; j++) { const i = idx[j], L = s.li[i]; if (L < 0 || seen.has(L)) continue; seen.add(L); out.push({ line: s.lines[L], x: s.xy[2 * i], y: s.xy[2 * i + 1] }); }
  return out;
}

// a closed convex hull [{ x, y }] (first point repeated last) of the points (monotone chain); null under three distinct points or all on a line
export function convexHull(points) {
  const p = [];
  const seen = new Set();
  for (const q of points || []) { if (!Number.isFinite(q?.x) || !Number.isFinite(q?.y)) continue; const k = `${q.x},${q.y}`; if (!seen.has(k)) { seen.add(k); p.push({ x: q.x, y: q.y }); } }
  if (p.length < 3) return null;
  p.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  const ring = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  if (ring.length < 3) return null;
  return [...ring, ring[0]];
}

// the area (m²) of a closed ring
export function ringArea(ring) {
  let a = 0;
  for (let i = 1; i < (ring || []).length; i++) a += ring[i - 1].x * ring[i].y - ring[i].x * ring[i - 1].y;
  return Math.abs(a) / 2;
}

// a survey's outline as a boundary: { name, polylines: [ring], closedFlags: [true], color } or null
export function surveyOutlineBoundary(rows, key) {
  const ring = convexHull((rows || []).filter((r) => surveyKey(r) === key));
  return ring ? { name: `${surveyLabel(key)} outline`, polylines: [ring], closedFlags: [true], color: "#7c3aed", source: { kind: "survey outline", survey: key } } : null;
}

// a hole id column, as the drillhole import reads one
const HOLE_ID = /^(hole|hole[ _-]?id|holeid|bhid|dhid|drill[ _-]?hole([ _-]?id)?|hole[ _-]?(name|number|no))$/i;
// -> { x, y, geographic } when the headers have X / Y (or longitude / latitude) and no hole id: a table of points (stations, electrodes,
// pads, sample sites), else null
export function pointTableColumns(headers) {
  const hs = (headers || []).map((h) => String(h ?? "").trim()).filter(Boolean);
  if (hs.some((h) => HOLE_ID.test(h))) return null;
  const g = guessGeophysColumns(hs);
  if (!g.x || !g.y) return null;
  return { x: g.x, y: g.y, geographic: !!g.geographic };
}

// rows -> a parsed point layer for lib/mapLayerBuild.js buildLayer: { name, geomType: "point", epsg, features: [{ parts: [[[x, y]]], attributes }] }
export function pointTableLayer(name, rows, cols) {
  const num = (v) => (v === "" || v == null ? NaN : typeof v === "number" ? v : Number(String(v).trim().replace(",", ".")));
  const features = [];
  let skipped = 0;
  for (const r of rows || []) {
    const x = num(r[cols.x]), y = num(r[cols.y]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { skipped++; continue; }
    const attributes = {};
    for (const [k, v] of Object.entries(r)) if (k !== cols.x && k !== cols.y && (v == null || typeof v !== "object")) attributes[k] = v ?? "";
    features.push({ parts: [[[x, y]]], attributes });
  }
  return { name, geomType: "point", epsg: cols.geographic ? 4326 : null, features, skippedCount: skipped };
}
