// TASKS.csv #2419 (review #2325, WA uranium; Matt's decision 2026-11-11: every deposit style) — grade x thickness, the number a thin flat
// body is resourced on: per hole, the mineralized thickness and GT (metres x grade, over the sampled metres) from Best intercepts' own
// rules (lib/geochem.js computeBestIntercepts: cut-off, minimum length, internal dilution), its top and base RL; then a 2D estimate of GT
// and thickness on a plan grid (inverse distance), a contour at a GT cut-off the user types, and area x GT x density = metal. Lighter than
// a block model, so it suits modest hardware. Pure: no DOM.
import { hullOf, hullDistance } from "./thicknessCap.js"; // TASKS.csv #5540
import { interceptSampledM, interceptGradeLength, unitBasis, LOI } from "./geochem.js";
import { CALC_PRESETS } from "./calcElement.js";
import { metalOf } from "./gradeTonnage.js";
import { planeFromNormal } from "./trend.js";

// intercepts: computeBestIntercepts rows; positionAt(hole_id, md) -> { x, y, z } (world: east, north, elevation) | null
// -> [{ hole_id, thicknessM, sampledM, gt, meanGrade, intercepts, from, to, x, y, z, dir, parts, topRL, baseRL }], best GT first. parts
// (TASKS.csv #5038): each intercept's { thicknessM, sampledM, share of the hole's GT, dir: its own top-to-base step per drilled metre }. z: the intercepts'
// mid-point elevation (length-weighted, with x and y: the pierce point of a long section, #3089); dir: the hole's unit direction from the
// first intercept's top to the last one's base (null when they share a place), for a true thickness across a plane
// TASKS.csv #5313 — thicknessM and gt are downhole. vertThicknessM and vertGt are each intercept's vertical extent (its length x |dir.z|), which a
// plan needs: area x thickness is a volume only with a vertical thickness. An intercept with no direction keeps its downhole length and is counted
// in noDirection. Without positions they are null.
// TASKS.csv #5025 — each intercept's density in a hole mean of density-weighted grades: its own, or the hole's mean where it has none; 1 (by
// length) on a hole with no density at all. -> (row) => { rho, known }
function interceptDensities(intercepts) {
  const by = new Map(), own = (r) => (r.weighting === "density" && r.meanDensity > 0 ? r.meanDensity : null);
  for (const r of intercepts || []) {
    const rho = own(r), s = interceptSampledM(r);
    if (rho == null || !(s > 0)) continue;
    const h = by.get(r.hole_id) || by.set(r.hole_id, { m: 0, mass: 0 }).get(r.hole_id);
    h.m += s; h.mass += s * rho;
  }
  return (r) => { const h = by.get(r.hole_id); return { rho: own(r) ?? (h ? h.mass / h.m : 1), known: !!h }; };
}

export function holeTotals(intercepts, positionAt = null) {
  const by = new Map(), densityOf = interceptDensities(intercepts);
  for (const r of intercepts || []) {
    const h = by.get(r.hole_id) || { hole_id: r.hole_id, thicknessM: 0, sampledM: 0, gt: 0, intercepts: 0, from: Infinity, to: -Infinity, sx: 0, sy: 0, sz: 0, sw: 0, gm: 0, mass: 0, byDensity: false, parts: [], vt: 0, vg: 0, noDirection: 0 };
    const len = Number(r.length) || 0, s = interceptSampledM(r);
    h.thicknessM += len; h.sampledM += s; h.gt += interceptGradeLength(r); h.intercepts++;
    const d = densityOf(r); h.gm += interceptGradeLength(r) * d.rho; h.mass += s * d.rho; if (d.known) h.byDensity = true; // #5025
    h.from = Math.min(h.from, r.from); h.to = Math.max(h.to, r.to);
    if (positionAt) { // #5038 — across this intercept only: the path between intercepts is not the ore's
      const a = positionAt(r.hole_id, r.from), b = positionAt(r.hole_id, r.to), m = r.to - r.from;
      const v = a && b && m > 0 ? [(b.x - a.x) / m, (b.y - a.y) / m, (b.z - a.z) / m] : null;
      const directed = !!v && Math.hypot(...v) > 1e-9, up = directed ? Math.min(1, Math.abs(v[2])) : 1; // #5313
      h.vt += len * up; h.vg += interceptGradeLength(r) * up; if (!directed) h.noDirection++;
      h.parts.push({ thicknessM: len, sampledM: s, gt: interceptGradeLength(r), dir: directed ? { x: v[0], y: v[1], z: v[2] } : null });
    }
    const p = positionAt ? positionAt(r.hole_id, (r.from + r.to) / 2) : null;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { h.sx += p.x * len; h.sy += p.y * len; h.sz += (Number.isFinite(p.z) ? p.z : 0) * len; h.sw += len; }
    by.set(r.hole_id, h);
  }
  const out = [];
  for (const h of by.values()) {
    const top = positionAt ? positionAt(h.hole_id, h.from) : null, base = positionAt ? positionAt(h.hole_id, h.to) : null;
    const d = top && base ? [base.x - top.x, base.y - top.y, base.z - top.z] : null, dl = d ? Math.hypot(...d) : 0;
    out.push({ hole_id: h.hole_id, thicknessM: h.thicknessM, sampledM: h.sampledM, gt: h.gt, meanGrade: h.mass > 0 ? h.gm / h.mass : null, weighting: h.byDensity ? "density" : "length", intercepts: h.intercepts,
      from: h.from, to: h.to, parts: h.parts.map(({ gt, ...p }) => ({ ...p, share: h.gt ? gt / h.gt : 0 })), x: h.sw > 0 ? h.sx / h.sw : null, y: h.sw > 0 ? h.sy / h.sw : null, z: h.sw > 0 ? h.sz / h.sw : null, dir: dl > 1e-9 ? { x: d[0] / dl, y: d[1] / dl, z: d[2] / dl } : null, // #3089
      topRL: top ? top.z : null, baseRL: base ? base.z : null, vertThicknessM: positionAt ? h.vt : null, vertGt: positionAt ? h.vg : null, noDirection: h.noDirection });
  }
  return out.sort((a, b) => b.gt - a.gt);
}

// TASKS.csv #5341 — a DIPPING body: its vertical thickness is length x |hole direction . body normal| / |normal z|, which the intercept's own
// vertical extent (#5313) equals only for a flat body or a vertical hole. body: { dip, dipDir } in degrees (dipDir: the azimuth it dips towards);
// null or dip 0 = flat. -> the upward unit normal [east, north, up]
const RAD = Math.PI / 180;
export function bodyNormal(body) {
  const dip = Number(body?.dip), az = (Number(body?.dipDir) || 0) * RAD;
  if (!(dip > 0 && dip < 90)) return [0, 0, 1];
  return [Math.sin(dip * RAD) * Math.sin(az), Math.sin(dip * RAD) * Math.cos(az), Math.cos(dip * RAD)];
}
// a hole meeting the body at less than this is left out of the plan: a few degrees of error in either direction changes its thickness by a third or more
export const NEAR_PARALLEL_DEG = 10;
export const SENSITIVE_DEG = 20; // below this a 2-degree error in the dip still moves the thickness by some 10 to 20 %: used, and marked
// holeTotals' rows with vertThicknessM and vertGt taken through the body, parallel: true where an intercept runs nearly along it, and
// sensitive: true where one meets it between NEAR_PARALLEL_DEG and SENSITIVE_DEG
export function orientHoles(holes, body = null) {
  const n = bodyNormal(body), least = Math.sin(NEAR_PARALLEL_DEG * RAD), touchy = Math.sin(SENSITIVE_DEG * RAD);
  return (holes || []).map((h) => {
    if (!h.parts?.length) return h;
    let t = 0, g = 0, parallel = false, sensitive = false;
    for (const p of h.parts) {
      let k = 1; // no direction: the downhole length, as #5313
      if (p.dir) {
        const across = Math.abs(p.dir.x * n[0] + p.dir.y * n[1] + p.dir.z * n[2]);
        const len = Math.hypot(p.dir.x, p.dir.y, p.dir.z);
        if (across < least * len) parallel = true; else if (across < touchy * len) sensitive = true;
        k = across / n[2];
      }
      t += p.thicknessM * k; g += p.share * k;
    }
    return { ...h, vertThicknessM: t, vertGt: h.gt * g, parallel, sensitive: sensitive && !parallel };
  });
}
export const parallelHoles = (holes, body = null) => orientHoles(holes, body).filter((h) => h.parallel).map((h) => h.hole_id);
// whether any intercept is more than 5 degrees off vertical (with no dip given, the plan then rests on the body being flat)
export const inclinedHoles = (holes) => (holes || []).some((h) => (h.parts || []).some((p) => p.dir && Math.abs(p.dir.z) < Math.cos(5 * RAD) * Math.hypot(p.dir.x, p.dir.y, p.dir.z)));

// TASKS.csv #5313 — the holes as the plan estimate takes them: vertical thickness and vertical GT under the names planGrid and the kriging read.
// The per-hole table and the long section keep holeTotals' downhole values.
export const planHoles = (holes, body = null) => orientHoles(holes, body).filter((h) => !h.parallel).map((h) => ({ ...h, gt: h.vertGt ?? h.gt, thicknessM: h.vertThicknessM ?? h.thicknessM }));

// TASKS.csv #5341 — the orientation of a modelled surface, offered for the body's dip: the principal axis of its triangles' normals, weighted by
// area (either sign, so a closed body's two walls agree). vertices: flat world x, y, z. -> { dip, dipDir } | null when it has no clear plane
export function surfaceOrientation(vertices, indices) {
  const T = [0, 0, 0, 0, 0, 0]; // xx, xy, xz, yy, yz, zz
  for (let t = 0; t + 2 < (indices?.length || 0); t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ux = vertices[b] - vertices[a], uy = vertices[b + 1] - vertices[a + 1], uz = vertices[b + 2] - vertices[a + 2];
    const vx = vertices[c] - vertices[a], vy = vertices[c + 1] - vertices[a + 1], vz = vertices[c + 2] - vertices[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, len = Math.hypot(x, y, z);
    if (!(len > 0)) continue;
    T[0] += (x * x) / len; T[1] += (x * y) / len; T[2] += (x * z) / len; T[3] += (y * y) / len; T[4] += (y * z) / len; T[5] += (z * z) / len;
  }
  const trace = T[0] + T[3] + T[5];
  if (!(trace > 0)) return null;
  const times = (v) => [T[0] * v[0] + T[1] * v[1] + T[2] * v[2], T[1] * v[0] + T[3] * v[1] + T[4] * v[2], T[2] * v[0] + T[4] * v[1] + T[5] * v[2]];
  let w = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(times).reduce((best, r) => (Math.hypot(...r) > Math.hypot(...best) ? r : best)), lam = 0;
  for (let k = 0; k < 100; k++) { const q = times(w); lam = Math.hypot(...q) / Math.hypot(...w); const l = Math.hypot(...q); if (!l) return null; w = q.map((x) => x / l); }
  if (lam / trace < 0.8) return null; // a cube or a ball has no plane to offer
  const plane = planeFromNormal({ x: w[0], y: w[1], z: w[2] });
  return plane && { dip: plane.dip, dipDir: plane.dipAzimuth };
}

// TASKS.csv #3218 (review #3195, Galore Creek) — 'Total per hole' with 'Show as %' printed ppm under per-cent headings ('Cu (%) 14,810.997'):
// the totals in the unit the headings say, through the same display conversion as the intercept rows (toDisplay: stored -> shown, e.g.
// ppm -> % is v / 10,000). Thickness and counts are not grades and are unchanged. -> rows of the same shape
export function holeTotalsDisplay(totals, toDisplay = (v) => v) {
  return (totals || []).map((h) => ({ ...h, gt: toDisplay(h.gt), meanGrade: h.meanGrade == null ? null : toDisplay(h.meanGrade) }));
}

// assays restricted to the metres inside one logged unit: rows clipped to the unit's intervals of their hole (the grade is the row's). Touching
// records of the unit are one stretch; on a hole with more than one, each row carries its stretch (runKey), so the rock between them is neither
// internal dilution nor length (TASKS.csv #5026)
// unitRows: [{ hole_id, from, to, value }] of a layer; code: the unit
export function clipAssaysToUnit(assays, unitRows, code) {
  const by = new Map();
  for (const r of unitRows || []) {
    if (String(r.value) !== String(code)) continue;
    const f = Number(r.from), t = Number(r.to);
    if (t > f) (by.get(r.hole_id) || by.set(r.hole_id, []).get(r.hole_id)).push([f, t]);
  }
  for (const [hole, iv] of by) {
    const runs = [];
    for (const [f, t] of iv.sort((x, y) => x[0] - y[0])) { const last = runs[runs.length - 1]; if (last && f <= last[1] + 1e-6) last[1] = Math.max(last[1], t); else runs.push([f, t]); }
    by.set(hole, runs);
  }
  const out = [];
  for (const a of assays || []) {
    const runs = by.get(a.hole_id);
    if (!runs) continue;
    const f = Number(a.from), t = Number(a.to);
    runs.forEach(([u0, u1], k) => { const x0 = Math.max(f, u0), x1 = Math.min(t, u1); if (x1 > x0 + 1e-9) out.push({ ...a, from: x0, to: x1, ...(runs.length > 1 ? { runKey: `${a.hole_id}\u0000${k}` } : {}) }); });
  }
  return out;
}

// the median distance from each hole to its nearest neighbour in plan (the plan grid's scale)
export function planSpacing(points) {
  const P = (points || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (P.length < 2) return null;
  const d = P.map((a) => { let m = Infinity; for (const b of P) if (b !== a) m = Math.min(m, Math.hypot(a.x - b.x, a.y - b.y)); return m; }).filter(Number.isFinite).sort((a, b) => a - b);
  return d.length ? d[d.length >> 1] : null;
}

// TASKS.csv #4861 (Codex audit 23, GS-214) — one rule for a hole's plan value, shared by the gridding here and the kriging fit (planKriging.js),
// which read Number(null) and Number("") as measured zeros: a number, or a numeric string that is not blank; null, blank and text are no value.
// A measured 0 (a barren hole) is a value. -> the number, or null
export const planValue = (v) => (typeof v === "number" ? (Number.isFinite(v) ? v : null) : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
// the points with a plan position and a GT by that rule, the GT as a number
export const planPoints = (points) => (points || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && planValue(p.gt) != null).map((p) => (typeof p.gt === "number" ? p : { ...p, gt: planValue(p.gt) }));

// points [{ x, y, gt, thicknessM }] -> a plan grid of GT and thickness by inverse distance (power 2) within `radius` of the holes, over the
// holes' box padded by `pad`; a node with no hole within the radius is NaN (not estimated, not barren). A hole with no intercept is a 0:
// pass it with gt 0 and thicknessM 0 (drilled, nothing at the cut-off), so the estimate closes against it.
export function planGrid(points, { cell, radius, pad = 0, power = 2, maxNodes = 250000 }) {
  const P = planPoints(points); // #4861
  if (!P.length || !(cell > 0) || !(radius > 0)) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  let c = cell;
  while (Math.ceil((x1 - x0) / c + 1) * Math.ceil((y1 - y0) / c + 1) > maxNodes) c *= 1.25;
  const nx = Math.max(1, Math.ceil((x1 - x0) / c) + 1), ny = Math.max(1, Math.ceil((y1 - y0) / c) + 1);
  const gt = new Float64Array(nx * ny).fill(NaN), th = new Float64Array(nx * ny).fill(NaN);
  // buckets of `radius` for the neighbour search
  const b = radius, key = (i, j) => i * 100003 + j, buckets = new Map();
  for (const p of P) { const k = key(Math.floor((p.x - x0) / b), Math.floor((p.y - y0) / b)); (buckets.get(k) || buckets.set(k, []).get(k)).push(p); }
  let n = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * c, y = y0 + j * c, bi = Math.floor((x - x0) / b), bj = Math.floor((y - y0) / b);
    let sw = 0, sg = 0, st = 0, exactN = 0, exactG = 0, exactT = 0; // #5028 — holes at the node: their mean, not the last one read
    for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) {
      const l = buckets.get(key(bi + a, bj + d)); if (!l) continue;
      for (const p of l) {
        const r = Math.hypot(p.x - x, p.y - y);
        if (r > radius) continue;
        if (r < 1e-6) { exactN++; exactG += p.gt; exactT += p.thicknessM || 0; continue; }
        const w = 1 / r ** power; sw += w; sg += w * p.gt; st += w * (p.thicknessM || 0);
      }
    }
    if (exactN) { gt[i + nx * j] = exactG / exactN; th[i + nx * j] = exactT / exactN; n++; }
    else if (sw > 0) { gt[i + nx * j] = sg / sw; th[i + nx * j] = st / sw; n++; }
  }
  return { nx, ny, x0, y0, cell: c, cellAsked: cell, gt, thickness: th, estimated: n, radius };
}

// the nodes at or above a GT cut-off: area (each node stands for cell^2), tonnes (thickness x area x density), metal (GT x area x density,
// in metalOf(unit)'s unit: g for ppm / g/t, t for %), the mean grade (metal / tonnes, back in the grade unit)
export function planSummary(grid, cutoffGT, density, unit) {
  if (!grid) return null;
  const A = grid.cell * grid.cell, rho = Number(density) > 0 ? Number(density) : null, m = metalOf(unit);
  let nodes = 0, area = 0, vol = 0, gtArea = 0;
  for (let k = 0; k < grid.gt.length; k++) {
    const g = grid.gt[k];
    if (!Number.isFinite(g) || g < cutoffGT) continue;
    nodes++; area += A; vol += (grid.thickness[k] || 0) * A; gtArea += g * A;
  }
  const tonnes = rho ? vol * rho : null;
  return { nodes, areaM2: area, volumeM3: vol, tonnes, meanGrade: vol > 0 ? gtArea / vol : null, metal: rho && m ? gtArea * rho * m.factor : null, metalUnit: m ? m.unit : null, meanThicknessM: area > 0 ? vol / area : null };
}

// TASKS.csv #5540 — the grid runs half a search past the outer holes: on holes 50 m apart a third of the tonnes were out there and nothing said so. The share
// of the volume at or above the cut-off that lies outside the outline (convex hull) of `holes` [{ x, y }], and how far out it goes -> { share, farM } | null
export function outsideHoles(grid, cutoffGT, holes) {
  const H = hullOf([...new Map((holes || []).map((p) => [`${p.x},${p.y}`, [p.x, p.y]])).values()]);
  if (!grid || !H.length) return null;
  let all = 0, out = 0, farM = 0;
  for (let k = 0; k < grid.gt.length; k++) {
    const g = grid.gt[k], t = grid.thickness[k] || 0;
    if (!Number.isFinite(g) || g < cutoffGT || !(t > 0)) continue;
    const d = hullDistance(H, grid.x0 + (k % grid.nx) * grid.cell, grid.y0 + Math.floor(k / grid.nx) * grid.cell);
    all += t;
    if (d > 0) { out += t; farM = Math.max(farM, d); }
  }
  return all > 0 ? { share: out / all, farM } : null;
}
// the metal as it is read: tonnes from a million grams, kilograms from a thousand, three figures (2.04 t of Pt read '2 t', beside gold in grams) -> { v, u }
export function metalAmount(metal, unit) {
  if (metal == null || !Number.isFinite(metal)) return null;
  const [v, u] = unit !== "g" ? [metal, unit || ""] : metal >= 1e6 ? [metal / 1e6, "t"] : metal >= 1e3 ? [metal / 1e3, "kg"] : [metal, "g"];
  return { v: Math.abs(v) >= 1000 ? Math.round(v) : Number(v.toPrecision(3)), u };
}

// marching squares: the segments where the grid's `values` cross `level` (no segment through a NaN cell) -> [[x1, y1, x2, y2]]
export function contourSegments(grid, values, level) {
  if (!grid) return [];
  const { nx, ny, x0, y0, cell } = grid, out = [];
  const v = (i, j) => values[i + nx * j];
  const lerp = (a, b, va, vb) => a + ((level - va) / (vb - va)) * (b - a);
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
    if (![a, b, c, d].every(Number.isFinite)) continue;
    const X = x0 + i * cell, Y = y0 + j * cell, X1 = X + cell, Y1 = Y + cell;
    const pts = [];
    if ((a >= level) !== (b >= level)) pts.push([lerp(X, X1, a, b), Y]);
    if ((b >= level) !== (c >= level)) pts.push([X1, lerp(Y, Y1, b, c)]);
    if ((c >= level) !== (d >= level)) pts.push([lerp(X1, X, c, d), Y1]);
    if ((d >= level) !== (a >= level)) pts.push([X, lerp(Y1, Y, d, a)]);
    if (pts.length === 2) out.push([...pts[0], ...pts[1]]);
    else if (pts.length === 4) { out.push([...pts[0], ...pts[1]]); out.push([...pts[2], ...pts[3]]); }
  }
  return out;
}

// the element's oxide as Calc. element offers it (#2357): { oxide, factor, unit } when one preset converts this element alone
export function oxideOffer(symbol, unit) {
  if (unitBasis(unit).oxide) return null; // already reported as an oxide (#2487): its numbers are the oxide's
  for (const p of CALC_PRESETS) {
    const m = /^([A-Z][a-z]?)\*([\d.]+)$/.exec(String(p.expr || "").replace(/\s+/g, ""));
    if (m && m[1] === symbol && p.needs?.length === 1 && (!p.units?.[symbol] || p.units[symbol] === unit)) return { oxide: p.name, factor: Number(m[2]) };
  }
  return null;
}
// 'm·ppm', 'm% U3O8', 'm·g/t': the unit of a GT number
export function gtUnitLabel(gradeLabel, oxide = null) {
  const g = String(gradeLabel || "");
  const base = g === "%" ? "m%" : `m·${g}`;
  return oxide ? `${base} ${oxide}` : base;
}

// TASKS.csv #3566 (Fireweed / Macpass rehearsal) — 'Total per hole' left out the 'Also show' elements that were ticked. Each element's mean over a hole's intercepts,
// weighted by the metres of each intercept assayed for it (extraM; its length where none is given), times its density (#5025); an intercept with no value for the
// element is left out. TASKS.csv #5032: weighted by the whole length, one assayed metre of a 10 m intercept counted ten times. -> Map(hole_id -> { symbol: mean | null })
const assayedMetres = (r, s) => { const v = r.extras?.[s]; return v != null && Number.isFinite(Number(v)) ? Math.max(0, Number(r.extraM?.[s] ?? r.length) || 0) : 0; };
const perHoleElement = (intercepts, symbols, add, result) => {
  const acc = new Map();
  for (const r of intercepts || []) {
    let h = acc.get(r.hole_id);
    if (!h) acc.set(r.hole_id, (h = Object.fromEntries((symbols || []).map((s) => [s, { n: 0, w: 0, m: 0 }]))));
    for (const s of symbols || []) { const m = assayedMetres(r, s); if (m > 0) add(h[s], r, s, m); }
  }
  return new Map([...acc].map(([id, h]) => [id, Object.fromEntries(Object.entries(h).map(([s, a]) => [s, result(a)]))]));
};
export function holeExtraMeans(intercepts, symbols) {
  const densityOf = interceptDensities(intercepts);
  return perHoleElement(intercepts, symbols, (a, r, s, m) => { const w = m * densityOf(r).rho; a.n += Number(r.extras[s]) * w; a.w += w; }, (a) => (a.w > 0 ? a.n / a.w : null));
}
// the metres each of those means rests on -> Map(hole_id -> { symbol: metres })
export const holeExtraCoverage = (intercepts, symbols) => perHoleElement(intercepts, symbols, (a, r, s, m) => { a.m += m; }, (a) => a.m);

// the holes drilled and assayed for the element with no intercept (hit: the holes with one), each with the middle of its first and last assayed
// sample -> Map(hole_id -> [mdFirst, mdLast]); they are the plan estimate's zeros. #5027 — a negative number is a lab code (as in the intercepts,
// except LOI), not a result: a hole with only -999 is unknown, not barren
export function zeroControlHoles(assays, symbol, hit) {
  const out = new Map();
  for (const a of assays || []) {
    const v = a.values?.[symbol];
    if (hit.has(a.hole_id) || !Number.isFinite(v) || (v < 0 && symbol !== LOI)) continue;
    const m = (Number(a.from) + Number(a.to)) / 2, cur = out.get(a.hole_id);
    if (!cur) out.set(a.hole_id, [m, m]); else { cur[0] = Math.min(cur[0], m); cur[1] = Math.max(cur[1], m); }
  }
  return out;
}
