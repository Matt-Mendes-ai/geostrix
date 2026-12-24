// TASKS.csv #5232 (phase 1) — tracking a drilled hole against a target. Lazy: the Targeting panel, the 3D view and the section payload load it on demand (import("./dirTrack.js")),
// only when a planned hole has a target radius or a linked drilled hole; nothing here is in the startup bundle (test/dirTrack5232 pins it).
//
// From the last survey station of the linked drilled hole (minimum curvature, desurvey.js):
//   - project the hole ahead, either HOLD (the last attitude carried straight on) or TREND (the recent build and turn carried on, as constant rates);
//   - the miss at the target (holePlanning.missDistanceToTarget, the closest approach of the projected trace);
//   - the bend that still hits it: ONE circular arc from the bit, tangent to the hole, through the target. Closed form: with d = target - bit, L = |d| and
//     theta the angle between the hole's direction t and d, the arc turns beta = 2 theta, its length is s = L beta / (2 sin(beta / 2)) and the dogleg is
//     DLS = 30 beta / s (degrees per 30 m). The toolface is where the part of d across t points, measured from the high side (0 = up, 90 = right looking down hole,
//     180 = down, 270 = left); a near-vertical hole is referenced to north. One arc reaches only targets less than 90 deg off the hole's direction;
//   - the latest start: waiting along the projection makes the bend sharper, so the last 3 m step where the bend is still within the run's maximum.
// World coordinates throughout (x east, y north, z up); dip is positive down on the way in, as desurvey.js has it (the planned hole's own dip is negative down).
import { desurveyHole, desurveyStations, surveyAzimuthDipAt } from "./desurvey.js";
import { missDistanceToTarget } from "./holePlanning.js";

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
export const STEP_M = 3; // the projection's station spacing, and the latest start's resolution
const TREND_WINDOW_M = 60, TREND_MIN_SPAN_M = 5, STEEP_DIP = 85;
const fin = (v) => v !== null && v !== "" && Number.isFinite(Number(v));
const dirOf = (az, dip) => ({ x: Math.sin(az * RAD) * Math.cos(dip * RAD), y: Math.cos(az * RAD) * Math.cos(dip * RAD), z: -Math.sin(dip * RAD) });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a) => Math.hypot(a.x, a.y, a.z);
const scale = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a) => { const l = len(a); return l > 1e-12 ? scale(a, 1 / l) : null; };
const azDelta = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;
const norm360 = (a) => ((a % 360) + 360) % 360;

// The one arc from point P (direction t, a unit vector) to the target T -> { dls (deg/30 m), toolface (deg 0-360), arcLen (m), beta (deg), feasible }
export function bendTo(P, t, T) {
  const d = sub(T, P), L = len(d);
  if (L < 1e-9) return { dls: 0, toolface: 0, arcLen: 0, beta: 0, feasible: true };
  const theta = Math.acos(Math.max(-1, Math.min(1, dot(t, d) / L)));
  if (theta >= Math.PI / 2 - 1e-9) return { dls: Infinity, toolface: null, arcLen: null, beta: 2 * theta * DEG, feasible: false };
  const beta = 2 * theta;
  const arcLen = beta < 1e-9 ? L : (L * beta) / (2 * Math.sin(beta / 2));
  const dls = beta < 1e-9 ? 0 : (beta * DEG * 30) / arcLen;
  const across = sub(d, scale(t, dot(d, t)));
  let toolface = 0;
  if (len(across) > 1e-9) {
    const upSide = sub({ x: 0, y: 0, z: 1 }, scale(t, t.z)), vertical = len(upSide) < 0.05; // a hole within ~3 deg of vertical: the high side is not defined
    const high = unit(vertical ? sub({ x: 0, y: 1, z: 0 }, scale(t, t.y)) : upSide);
    const right = cross(t, high); // east for a hole heading north
    toolface = norm360(Math.atan2(dot(across, right), dot(across, high)) * DEG);
  }
  return { dls, toolface, arcLen, beta: beta * DEG, feasible: true };
}

// a circle of radius r about `center`, in the plane across `normal` (the hole's direction there), closed (n + 1 points)
export function ringPoints(center, normal, r, n = 48) {
  const nn = unit(normal) || { x: 0, y: 0, z: 1 };
  const seed = Math.abs(nn.z) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
  const u = unit(cross(nn, seed)), v = cross(nn, u);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return { x: center.x + r * (Math.cos(a) * u.x + Math.sin(a) * v.x), y: center.y + r * (Math.cos(a) * u.y + Math.sin(a) * v.y), z: center.z + r * (Math.cos(a) * u.z + Math.sin(a) * v.z) };
  });
}

// collar: the drilled hole's collar row; survey: its stations [{ depth, azimuth, dip (positive down) }]; target { x, y, z }; tol: radius (m, 0 = none); maxDls: deg per 30 m or null;
// hold: carry the last attitude (default carries the recent trend); method: the project's desurvey method for the drilled trace
// -> null, or { state: "ok" | "amber" | "red" | "passed" | "none", miss, missMd, tol, maxDls, mode, lastDepth, now, atLatest, correctBy, proj, target, normal }
//    now: the bend needed if it starts at the next run (the last survey); atLatest: at the last start still inside maxDls; correctBy: that start's depth, or null
export function trackDrilled({ collar, survey, target, tol = 0, maxDls = null, hold = false, method } = {}) {
  if (!collar || !target || !fin(target.x) || !fin(target.y) || !fin(target.z)) return null;
  const rows = (survey || []).map((s) => ({ depth: Number(s.depth), azimuth: Number(s.azimuth), dip: Number(s.dip) })).filter((s) => fin(s.depth) && s.depth >= 0 /* #5560 */ && fin(s.azimuth) && fin(s.dip)).sort((a, b) => a.depth - b.depth);
  const last = rows[rows.length - 1];
  if (!last || !(last.depth > 0)) return null; // the row at 0 m is the set-up attitude, not a measurement (#4284)
  const col = { ...collar, length: undefined }; // the trace ends at the last station, not at a length typed for the hole
  const actual = desurveyHole(col, rows, method);
  if (actual.length < 2) return null;
  const P0 = actual[actual.length - 1];
  const tolM = Number(tol) > 0 ? Number(tol) : 0, limit = Number(maxDls) > 0 ? Number(maxDls) : null;
  const base = { tol: tolM, maxDls: limit, lastDepth: last.depth, target: { x: target.x, y: target.y, z: target.z } };

  // the target is behind the bit: the hole went by it (or through it)
  const back = missDistanceToTarget(actual, target);
  if (back && back.md < last.depth - 1e-6) {
    const a = actual.findIndex((p) => p.md >= back.md), b = Math.max(1, a), dirv = unit(sub(actual[b], actual[b - 1]));
    return { ...base, state: tolM && back.distance <= tolM ? "ok" : "passed", miss: back.distance, missMd: back.md, mode: "actual", now: null, atLatest: null, correctBy: null, proj: [], normal: dirv };
  }

  const at = surveyAzimuthDipAt(col, rows, last.depth, method);
  if (!at) return null;
  // the recent trend: the change in dip and azimuth per metre over the last stretch of real stations (the set-up row left out when deeper stations exist)
  let rDip = 0, rAz = 0, mode = "hold";
  if (!hold) {
    const win = rows.filter((s) => s.depth > 0 && s.depth >= last.depth - TREND_WINDOW_M);
    const first = win[0], span = first ? last.depth - first.depth : 0;
    if (win.length >= 2 && span >= TREND_MIN_SPAN_M) {
      rDip = (last.dip - first.dip) / span;
      rAz = Math.abs(last.dip) > STEEP_DIP ? 0 : azDelta(first.azimuth, last.azimuth) / span; // a near-vertical hole has no azimuth to turn
      mode = "trend";
    }
  }
  const dist = len(sub(target, P0));
  const n = Math.min(1500, Math.ceil((1.3 * dist + 30) / STEP_M));
  const stations = Array.from({ length: n + 1 }, (_, k) => ({ depth: k * STEP_M, azimuth: norm360(at.azimuth + rAz * k * STEP_M), dip: Math.max(-90, Math.min(90, at.dip + rDip * k * STEP_M)) }));
  const fromBit = { x: P0.x, y: P0.y, z: P0.z, azimuth: at.azimuth, dip: at.dip };
  const proj = desurveyHole(fromBit, stations, "minimumCurvature").map((p) => ({ md: last.depth + p.md, x: p.x, y: p.y, z: p.z }));
  const pos = desurveyStations(fromBit, stations, "minimumCurvature"); // one point per 3 m station: where a correction could start
  const miss = missDistanceToTarget(proj, target);
  if (!miss) return null;
  const dirAt = (k) => dirOf(stations[k].azimuth, stations[k].dip);
  const now = bendTo(pos[0], dirAt(0), target);
  const closest = Math.min(n, Math.ceil((miss.md - last.depth) / STEP_M));
  let k = -1;
  if (limit && now.dls <= limit) for (k = 0; k + 1 <= closest && bendTo(pos[k + 1], dirAt(k + 1), target).dls <= limit; k++);
  const atLatest = k >= 0 ? bendTo(pos[k], dirAt(k), target) : null;
  const nearest = Math.min(proj.length - 1, Math.max(1, proj.findIndex((p) => p.md >= miss.md)));
  const normal = unit(sub(proj[nearest], proj[nearest - 1])) || dirOf(at.azimuth, at.dip);
  let state = "none";
  if (tolM) state = miss.distance <= tolM ? "ok" : !now.feasible ? "red" : limit && now.dls > limit ? "red" : "amber";
  return { ...base, state, miss: miss.distance, missMd: miss.md, mode, now, atLatest, correctBy: k >= 0 ? last.depth + k * STEP_M : null, proj, normal };
}

// A planned hole (target, tol, maxDls, asDrilledHoleId as the panel saves them) with the project's collars and survey rows.
// -> null (nothing to show: the hole has no target, or neither a radius nor a linked drilled hole), or the track plus `ring` (when a radius is set)
// With a radius but no drilled trace the result is { state: "plan", ring, ... } for the ring alone; plannedPts gives the hole's direction at the target.
export function trackPlannedHole(hole, { collars, survey, method, plannedPts } = {}) {
  const T = hole?.target;
  if (!T || !fin(T.x) || !fin(T.y) || !fin(T.z)) return null;
  const target = { x: Number(T.x), y: Number(T.y), z: Number(T.z) };
  const tol = Number(hole.tol) > 0 ? Number(hole.tol) : 0, maxDls = Number(hole.maxDls) > 0 ? Number(hole.maxDls) : null;
  const id = hole.asDrilledHoleId || "";
  const drilled = id ? (collars || []).find((c) => c.hole_id === id) : null;
  if (!tol && !drilled) return null;
  let res = null;
  if (drilled) res = trackDrilled({ collar: drilled, survey: (survey || []).filter((s) => s.hole_id === id), target, tol, maxDls, hold: !!hole.trackHold, method });
  if (!res) {
    if (!tol) return null;
    let normal = null;
    if (plannedPts?.length > 1) { const m = missDistanceToTarget(plannedPts, target); const i = Math.max(1, plannedPts.findIndex((p) => p.md >= (m?.md ?? 0))); normal = unit(sub(plannedPts[i], plannedPts[i - 1])); }
    res = { state: "plan", tol, maxDls, target, normal, proj: [], now: null, atLatest: null, correctBy: null, miss: null };
  }
  return tol ? { ...res, ring: ringPoints(target, res.normal || { x: 0, y: 0, z: 1 }, tol) } : res;
}

// every planned hole in `holes` that has a track -> { [id]: track }. traceOf(hole): the planned hole's trace (the 3D view's plannedHoleTrace)
// #5232 phase 4: a hole's track is kept (keyed on the hole object, which the store replaces only when that hole changes) while the collars, survey, method and trace function are the same ones,
// so editing one hole's tolerance or max bend recomputes that hole alone, and the 3D view can keep every other hole's lines.
const kept = new WeakMap();
export function trackAll(holes, { collars, survey, method, traceOf }) {
  const out = {};
  for (const h of holes) {
    let k = kept.get(h);
    if (!k || k.collars !== collars || k.survey !== survey || k.method !== method || k.traceOf !== traceOf) {
      k = { collars, survey, method, traceOf, trk: trackPlannedHole(h, { collars, survey, method, plannedPts: traceOf ? traceOf(h) : null }) };
      kept.set(h, k);
    }
    if (k.trk) out[h.id] = k.trk;
  }
  return out;
}

// the 3D view's two lines for one track (the THREE classes passed in, not the namespace: passing `THREE` whole made the bundler keep all of three in the startup chunk): the target ring and the projected trace, dotted, in the status colour
// toScene({x, y, z}) -> THREE.Vector3; planned: the planned-hole colour (the ring of a hole with no drilled trace)
const TINT = { ok: 0x3f8f5f, amber: 0xc08a3c, red: 0xc0392b, passed: 0xc0392b };
export function trackObjects(T, trk, planned, toScene) {
  const tint = TINT[trk.state] ?? planned, out = [];
  if (trk.ring) out.push(new T.Line(new T.BufferGeometry().setFromPoints(trk.ring.map(toScene)), new T.LineBasicMaterial({ color: tint })));
  if (trk.proj?.length > 1) {
    const line = new T.Line(new T.BufferGeometry().setFromPoints(trk.proj.map(toScene)), new T.LineDashedMaterial({ color: tint, dashSize: 1.5, gapSize: 1.5 }));
    line.computeLineDistances();
    out.push(line);
  }
  return out;
}
