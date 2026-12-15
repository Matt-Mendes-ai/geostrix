// TASKS.csv #3962 (P3) — the adaptive loop (Review data\Drill planner\design.md 1.6, 3.5, 4.1). Pure.
//  - asDrilledOffers: a drilled collar with a planned hole's name, or within 10 m of its collar (Matt, 2026-11-22), is offered as that hole's
//    as-drilled hole; linking stays the geologist's click.
//  - compareToActual: a drilled hole's real composites against the prediction frozen on its plan: its best intercept by the same rules
//    (seriesIntercepts), and where its grade x metres fell against the predicted low / high (P10 / P90).
//  - calibration: the share of drilled holes whose result fell inside their P10-P90 (about 80 % when the model is honest).
//  - whatChanged: a program re-run on the new data against the planned holes still to drill: kept, consider dropping, consider adding.
import { seriesIntercepts } from "./seriesIntercepts.js";

export const LINK_M = 10;
const norm = (s) => String(s ?? "").trim().toLowerCase();

// plannedHoles: the store's; collars: the drilled ones [{ hole_id, x, y, z?, azimuth?, dip? }]; survey (optional): its first station gives a drilled
// hole's direction. By distance, the drilled hole must also point the way the plan does (azimuth within 20°, dip within 10°; the azimuth is not
// compared for holes steeper than -80°): a fan hole on the same pad is another hole (live, P3: every suggested hole from a drilled pad was
// offered its pad's drilled hole, 0 m away). -> [{ holeId, holeName, collarId, distance, by: "name" | "distance", tied? }]
// TASKS.csv #5132 (GS-469): an exact name is reserved across ALL the plans before any is matched by distance (listing the plans the other way round
// offered the collar to the wrong one); a tie (two collars the same distance from a plan, or two plans with one name) is marked `tied`. #5133 (GS-470): the two dip conventions are read
// separately (a plan's dip is negative down, as the app's planned holes are; a drilled hole's stored dip is positive down, as desurvey reads it),
// and the separation is 3D where both collars have an elevation, so a hole 500 m above is not the same hole.
export const LINK_AZ = 20, LINK_DIP = 10;
export function asDrilledOffers(plannedHoles, collars, within = LINK_M, survey = null) {
  const first = new Map();
  for (const s of survey || []) { const d = Number(s.depth); const f = first.get(s.hole_id); if (Number.isFinite(d) && (!f || d < f.depth)) first.set(s.hole_id, { depth: d, azimuth: Number(s.azimuth), dip: Number(s.dip) }); }
  const dirOf = (c) => { const f = first.get(c.hole_id); const az = f ? f.azimuth : Number(c.azimuth), dip = f ? f.dip : Number(c.dip); return Number.isFinite(dip) ? { az, dip: -dip } : null; }; // -> the plan's convention: negative down
  const sameWay = (h, c) => {
    const dc = dirOf(c); if (!dc) return true; // no direction recorded: the distance alone
    const dp = Number(h.dip);
    if (Number.isFinite(dp)) {
      if (Math.abs(dc.dip - dp) > LINK_DIP) return false;
      if (Math.abs(dp) > 80 && Math.abs(dc.dip) > 80) return true;
    }
    return Number.isFinite(dc.az) && Math.abs(((dc.az - Number(h.azimuth)) % 360 + 540) % 360 - 180) <= LINK_AZ;
  };
  const sep = (h, c) => { const dx = Number(c.x) - Number(h.x), dy = Number(c.y) - Number(h.y), dz = Number(c.z ?? c.elevation) - Number(h.z); return Number.isFinite(dz) ? Math.hypot(dx, dy, dz) : Math.hypot(dx, dy); };
  const taken = new Set((plannedHoles || []).map((h) => h.asDrilledHoleId).filter(Boolean));
  const byName = new Map((collars || []).map((c) => [norm(c.hole_id), c]));
  const open = (plannedHoles || []).filter((h) => !h.asDrilledHoleId), order = new Map(open.map((h, i) => [h.id, i]));
  const sameName = new Map(); for (const h of open) sameName.set(norm(h.name), (sameName.get(norm(h.name)) || 0) + 1);
  const out = [], done = new Set(), tiedNames = new Set();
  for (const h of open) { // pass 1: an exact name, unless two plans share it
    const named = byName.get(norm(h.name));
    if (!named || taken.has(named.hole_id)) continue;
    if (sameName.get(norm(h.name)) > 1) { tiedNames.add(h.id); continue; }
    out.push({ holeId: h.id, holeName: h.name, collarId: named.hole_id, distance: sep(h, named), by: "name" }); taken.add(named.hole_id); done.add(h.id);
  }
  for (const h of open) { // pass 2: by distance, each plan its nearest collar not yet offered, in the plans' order
    if (done.has(h.id)) continue;
    let best = null, tied = tiedNames.has(h.id);
    for (const c of collars || []) {
      if (taken.has(c.hole_id)) continue;
      const d = sep(h, c);
      if (d <= within && sameWay(h, c)) { if (best && Math.abs(d - best.distance) < 1e-9) tied = true; if (!best || d < best.distance - 1e-9) best = { holeId: h.id, holeName: h.name, collarId: c.hole_id, distance: d, by: "distance" }; }
    }
    if (best) { out.push(tied ? { ...best, tied: true } : best); taken.add(best.collarId); }
  }
  return out.sort((a, b) => order.get(a.holeId) - order.get(b.holeId));
}

// prediction: a hole's frozen record (predictionInputs.js predictionRecord); composites: the drilled hole's [{ from, to, value }], the composites
// at their true boundaries. -> { gt, best, where: "inside" | "below" | "above" | "none", values: [[md, value]], extension, short, covered } | null
// TASKS.csv #5125 (GS-462): the intercept is read from the composites' own boundaries and lengths (a 1 m composite at grade 6 is 6 whether it
// starts at 0, 1 or 1.5 m, and was 12, 0 or a 2-4 m stretch when rounded to a 2 m grid and counted as a full step).
// #5126 (GS-463): only the metres the forecast covers are compared, so a deeper extension or a stretch the forecast could not predict (beyond the
// drilling, or outside its target) cannot set the winning value: `extension` is the metres drilled past the forecast, `short` the metres the hole
// stopped before it, `covered` the metres compared. Nothing to compare, or a hole stopped short of the forecast whose result is not already above it: where "none".
export function compareToActual(prediction, composites) {
  if (!prediction || prediction.beyond || !prediction.gt || !composites?.length) return null;
  const step = prediction.step || 2;
  const rows = composites.map((c) => ({ from: Number(c.from), to: Number(c.to), value: Number(c.value) })).filter((c) => Number.isFinite(c.from) && Number.isFinite(c.to) && c.to > c.from).sort((a, b) => a.from - b.from);
  if (!rows.length) return null;
  const end = rows[rows.length - 1].to, L = Number(prediction.lengthM), md = prediction.band?.md;
  // the forecast's covered spans (each composite it predicted, +/- half a step), and what lies between them: beyond the drilling (soft) or outside the target (hard)
  let spans = null, ext = 0, short = 0;
  if (md?.length && L > 0) {
    spans = [];
    for (const m of md) { const a = m - step / 2, b = m + step / 2, last = spans[spans.length - 1]; if (last && a - last[1] < 1e-6) last[1] = b; else spans.push([a, b]); }
    ext = Math.max(0, end - L); short = Math.max(0, L - end);
    if (short < step - 1e-9) short = 0;
  }
  const inside = prediction.inside;
  const isTarget = (a, b) => !inside?.length || inside.some(([lo, hi]) => a >= lo - 1e-6 && b <= hi + 1e-6); // the whole gap lies in the target
  const tops = [], lens = [], vals = [], brk = [];
  let covered = 0;
  const push = (a, b, v, hard) => { tops.push(a); lens.push(b - a); vals.push(v); brk.push(hard ? 1 : 0); };
  if (!spans) for (const r of rows) { push(r.from, r.to, Number.isFinite(r.value) ? r.value : NaN, false); covered += r.to - r.from; }
  else spans.forEach(([a, b], k) => {
    if (k > 0 && !isTarget(spans[k - 1][1], a)) push(spans[k - 1][1], a, NaN, true); // outside the target: an intercept cannot run across it
    for (const r of rows) { const lo = Math.max(r.from, a), hi = Math.min(r.to, b); if (hi - lo > 1e-9) { push(lo, hi, Number.isFinite(r.value) ? r.value : NaN, false); covered += hi - lo; } }
  });
  const it = covered > 0 ? seriesIntercepts(Float64Array.from(tops), step, Float64Array.from(vals), prediction.rules, Uint8Array.from(brk), Float64Array.from(lens)) : { best: null };
  const gt = it.best ? it.best.gt : 0;
  let where = covered <= 0 ? "none" : gt < prediction.gt[0] - 1e-9 ? "below" : gt > prediction.gt[2] + 1e-9 ? "above" : "inside";
  if (short > 0 && where !== "above") where = "none"; // a hole stopped before the forecast ended: its result is not the forecast's
  return { gt, best: it.best, where, extension: ext, short, covered, values: rows.filter((c) => Number.isFinite(c.value)).map((c) => [(c.from + c.to) / 2, c.value]) };
}

// results: compareToActual outputs. -> { n, inside, share, below, above, overconfident }
// TASKS.csv #5180 (GS-515): the unit is the drilled hole, not the forecast: two plans linked to one collar are one hole (the later result stands)
export function calibration(results) {
  const byHole = new Map(), r = [];
  for (const x of results || []) {
    if (!x || x.where === "none") continue;
    if (x.hole == null) { r.push(x); continue; }
    const k = String(x.hole), prev = byHole.get(k);
    if (!prev || String(x.date || "") > String(prev.date || "")) byHole.set(k, x);
  }
  r.push(...byHole.values());
  const inside = r.filter((x) => x.where === "inside").length;
  const share = r.length ? inside / r.length : null;
  return { n: r.length, inside, below: r.filter((x) => x.where === "below").length, above: r.filter((x) => x.where === "above").length, share, overconfident: r.length >= 5 && share < 0.6 };
}

// a program's data stamp: the assays and the collars it was made from (assayStamp + the collar count)
export const dataStamp = (assayStampValue, collars) => `${assayStampValue}|${(collars || []).length}`;

// the same hole design (TASKS.csv #5124, GS-461): the same collar (within 1 m in plan and in elevation), azimuth and dip (within 0.5°), length (within
// 2 m: the planner's lengths are whole metres) and bend (lift and drift within 0.05° per 100 m). A design the program never gave an elevation, length
// or bend is compared on what both have. Elevation, length and bend were not compared: a 100 m design made 300 m, moved 500 m vertically or given 15°
// of drift per 100 m was "still suggested".
export const DESIGN_TOL = { xy: 1, z: 1, angle: 0.5, length: 2, bend: 0.05 };
const both = (a, b) => Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && a != null && b != null;
const sameDesign = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= DESIGN_TOL.xy && Math.abs(((a.azimuth - b.azimuth + 540) % 360) - 180) < DESIGN_TOL.angle && Math.abs(a.dip - b.dip) < DESIGN_TOL.angle
  && (!both(a.z, b.z) || Math.abs(a.z - b.z) <= DESIGN_TOL.z) && (!both(a.length, b.length) || Math.abs(a.length - b.length) <= DESIGN_TOL.length)
  && Math.abs((Number(a.lift) || 0) - (Number(b.lift) || 0)) <= DESIGN_TOL.bend && Math.abs((Number(a.drift) || 0) - (Number(b.drift) || 0)) <= DESIGN_TOL.bend;

// remaining: the program's planned holes not yet drilled [{ id, name, x, y, azimuth, dip }]; rerun: selectProgram's chosen on the new data.
// -> { keep: [{ hole, order }], drop: [hole], add: [chosen] }
export function whatChanged(remaining, rerun) {
  const keep = [], drop = [], used = new Set();
  for (const h of remaining || []) {
    const m = (rerun || []).find((c) => !used.has(c.id) && sameDesign(h, c));
    if (m) { used.add(m.id); keep.push({ hole: h, order: m.order }); } else drop.push(h);
  }
  const add = (rerun || []).filter((c) => !used.has(c.id));
  return { keep, drop, add };
}
