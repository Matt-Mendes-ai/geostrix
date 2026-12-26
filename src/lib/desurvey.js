import { planInDegrees } from "./planFrame.js"; // TASKS.csv #5623
const toRad = (d) => (d * Math.PI) / 180;
const toDeg = (r) => (r * 180) / Math.PI;
const clamp1 = (v) => Math.min(1, Math.max(-1, v));

// TASKS.csv #135 — selectable desurvey method. Older/legacy datasets and some drilling contractors
// deliver a survey file alongside coordinates that were desurveyed with a SPECIFIC method, and the
// only way to reproduce those reported collar-to-toe coordinates exactly is to run the same method.
// Minimum curvature stays the default (what this app has always named its method, and what
// essentially every commercial package uses); the other three are opt-in per project via
// project.desurveyMethod (store.jsx).
//
// !! EXISTING PROJECTS' HOLE COORDINATES DO MOVE SLIGHTLY. Read this before assuming otherwise. !!
// The pre-#135 code was labelled minimum curvature but was NOT textbook minimum curvature: it
// interpolated the survey angles LINEARLY onto a fixed 3 m grid and applied the MC step to each 3 m
// piece. Sub-stepping with linearly-interpolated angles converges to the RADIUS-OF-CURVATURE model,
// not to the station-to-station circular arc — measured, the old output sat closer to this file's
// `radiusOfCurvature` than to its `minimumCurvature` on every hole tested. This version applies the
// method once per REAL station pair, which is the actual textbook definition and the only way to
// reproduce a contractor's reported coordinates.
// Measured change (see #135's TASKS.csv notes for the full table):
//   - sample_data (6 holes, stations every 50 m): max 0.040 m, mean ~0.016 m
//   - sample_data/harry_property (37 real collars, no survey rows -> straight holes): 9.3e-10 m
//   - a deliberately sparse synthetic (one 500 m interval turning 60 deg): 56.5 m
// So: nil for straight holes, centimetres for normally-surveyed holes (far below survey accuracy),
// but potentially large for a hole with very sparse, strongly-deviated stations. This is a
// correction, not a regression — but it is a real change and must not be described as a no-op.
//
// All four operate on the same station list and the same internal frame: I = inclination measured
// FROM VERTICAL (deg, so 0 = straight down), Az = compass bearing (deg), and the returned deltas are
// (dN north, dE east, dTVD depth-below-collar, positive down).
export const DESURVEY_METHODS = [
  { id: "minimumCurvature", label: "Minimum curvature", hint: "Circular-arc between stations. Industry standard and this app's default — matches Leapfrog/Micromine/Datamine." },
  { id: "balancedTangential", label: "Balanced tangential", hint: "Half the interval along the upper station's direction, half along the lower's. Minimum curvature without the ratio factor." },
  { id: "radiusOfCurvature", label: "Radius of curvature", hint: "Assumes inclination and azimuth both vary linearly with depth along the interval." },
  { id: "tangential", label: "Tangential", hint: "Whole interval along the LOWER station's direction. Oldest and least accurate — only pick it to reproduce legacy coordinates computed this way." },
];
export const DEFAULT_DESURVEY_METHOD = "minimumCurvature";
export const normalizeDesurveyMethod = (m) => (DESURVEY_METHODS.some((x) => x.id === m) ? m : DEFAULT_DESURVEY_METHOD);

// Unit tangent vector for a station attitude, in the same (N, E, TVD-down) frame the step functions
// accumulate in.
function dirNET(I, Az) {
  const i = toRad(I), a = toRad(Az);
  return { n: Math.sin(i) * Math.cos(a), e: Math.sin(i) * Math.sin(a), d: Math.cos(i) };
}

// Shortest signed azimuth delta in (-180, 180] — see the #218 note on interpAtStation below for why
// raw degree subtraction is wrong for a compass bearing (355 -> 5 must be +10, not -350). Every
// method below consumes an UNWRAPPED lower-station azimuth (Az1 + shortAzDelta) so this only has to
// be got right in one place.
const shortAzDelta = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

// TASKS.csv #4730 (Codex audit 13, GS-102) — the dogleg from atan2(|t1 x t2|, t1 . t2): acos of the cosine loses about 1e-8 rad next to 0 and
// 180 degrees. Two OPPOSITE directions (within REVERSED_RAD of 180) have no unique turn plane: the ratio factor (2 / dl) tan(dl / 2) and the
// slerp's 1 / sin(dl) blew up there (horizontal 0 -> 180 over 120 m drew one 3 m step 115 m long). Such an interval is drawn as balanced
// tangential (half out along the upper direction, half along the lower: every step within its measured depth); Data QC's dogleg check already
// rates a 180-degree bend an error and names both depths. A NEAR reversal still has its plane and keeps its arc.
const REVERSED_RAD = 1e-12;
function doglegOf(t1, t2) {
  const cx = t1.e * t2.d - t1.d * t2.e, cy = t1.d * t2.n - t1.n * t2.d, cz = t1.n * t2.e - t1.e * t2.n;
  return Math.atan2(Math.hypot(cx, cy, cz), t1.n * t2.n + t1.e * t2.e + t1.d * t2.d);
}
const reversed = (dl) => Math.PI - dl < REVERSED_RAD;

function mcStep(md1, I1, Az1, md2, I2, Az2) {
  const dMD = md2 - md1;
  if (dMD <= 0) return { dN: 0, dE: 0, dTVD: 0 };
  const i1 = toRad(I1), i2 = toRad(I2), a1 = toRad(Az1), a2 = toRad(Az2);
  const dogleg = doglegOf(dirNET(I1, Az1), dirNET(I2, Az2)); // #4730
  if (reversed(dogleg)) return methodStep("balancedTangential", dMD, I1, Az1, I2, Az2);
  const RF = dogleg < 1e-9 ? 1 : (2 / dogleg) * Math.tan(dogleg / 2);
  const dN = (dMD / 2) * (Math.sin(i1) * Math.cos(a1) + Math.sin(i2) * Math.cos(a2)) * RF;
  const dE = (dMD / 2) * (Math.sin(i1) * Math.sin(a1) + Math.sin(i2) * Math.sin(a2)) * RF;
  const dTVD = (dMD / 2) * (Math.cos(i1) + Math.cos(i2)) * RF;
  return { dN, dE, dTVD };
}

// Radius of curvature: integrates the tangent assuming I and Az each vary LINEARLY with measured
// depth over the interval, which gives closed-form ratios of trig differences. Each ratio is a
// 0/0 removable singularity when the angle doesn't change over the interval, so each one falls back
// to its own analytic limit (the derivative) rather than dividing by ~0 — without that, a perfectly
// straight hole (by far the most common case in this dataset) would produce NaN.
function rcStep(dMD, I1, Az1, I2, Az2) {
  if (dMD <= 0) return { dN: 0, dE: 0, dTVD: 0 };
  const i1 = toRad(I1), i2 = toRad(I2), a1 = toRad(Az1), a2 = toRad(Az2);
  const dI = i2 - i1, dA = a2 - a1;
  const EPS = 1e-9;
  const fTVD = Math.abs(dI) < EPS ? Math.cos(i1) : (Math.sin(i2) - Math.sin(i1)) / dI;   // -> cos I
  const fHor = Math.abs(dI) < EPS ? Math.sin(i1) : (Math.cos(i1) - Math.cos(i2)) / dI;   // -> sin I
  const fN = Math.abs(dA) < EPS ? Math.cos(a1) : (Math.sin(a2) - Math.sin(a1)) / dA;     // -> cos Az
  const fE = Math.abs(dA) < EPS ? Math.sin(a1) : (Math.cos(a1) - Math.cos(a2)) / dA;     // -> sin Az
  return { dN: dMD * fHor * fN, dE: dMD * fHor * fE, dTVD: dMD * fTVD };
}

// Exact station-to-station delta for one interval, for whichever method is selected. `Az2` must
// already be unwrapped relative to `Az1` (see shortAzDelta).
function methodStep(method, dMD, I1, Az1, I2, Az2) {
  if (dMD <= 0) return { dN: 0, dE: 0, dTVD: 0 };
  if (method === "tangential") {
    const d = dirNET(I2, Az2);
    return { dN: d.n * dMD, dE: d.e * dMD, dTVD: d.d * dMD };
  }
  if (method === "balancedTangential") {
    const d1 = dirNET(I1, Az1), d2 = dirNET(I2, Az2), h = dMD / 2;
    return { dN: (d1.n + d2.n) * h, dE: (d1.e + d2.e) * h, dTVD: (d1.d + d2.d) * h };
  }
  if (method === "radiusOfCurvature") return rcStep(dMD, I1, Az1, I2, Az2);
  return mcStep(0, I1, Az1, dMD, I2, Az2);
}

// Render/sample spacing along the trace. Intermediate points exist purely so the 3D view (and the
// interval-tube / point-on-trace consumers) have a reasonably dense polyline; they are NOT extra
// desurvey stations. Each method therefore generates its intermediates from its OWN trajectory model
// so that the point at the end of every interval is bit-for-bit the exact station-to-station answer:
//  - tangential        : a straight line along the lower station's direction — interpolate linearly.
//  - balancedTangential: literally two straight half-intervals — exact by construction.
//  - radiusOfCurvature : the model already assumes linear-in-MD angles, so sub-stepping with linearly
//                        interpolated angles reproduces the same curve exactly.
//  - minimumCurvature  : the model is a circular arc, so the tangent is SLERPed (not linearly
//                        interpolated) — a sub-step of fraction f sweeps exactly f x the dogleg and
//                        so lands exactly on the same arc.
// (Before #135 this file interpolated angles linearly on a fixed 3 m grid and applied the minimum-
// curvature step to each 3 m piece. That is NOT a close approximation of the station-to-station arc —
// it converges to the radius-of-curvature model instead. See this file's header and #135's TASKS.csv
// notes for the measured difference.)
const SAMPLE_SPACING = 3;

function segmentSamples(method, dMD, I1, Az1, I2, Az2) {
  const nSub = Math.max(1, Math.ceil(dMD / SAMPLE_SPACING));
  const out = [];
  if (method === "tangential" || method === "balancedTangential") {
    const d1 = dirNET(I1, Az1), d2 = dirNET(I2, Az2), h = dMD / 2;
    const at = (s) => {
      // tangential: all of it along d2. balanced: first half along d1, second half along d2.
      const s1 = method === "tangential" ? 0 : Math.min(s, h);
      const s2 = method === "tangential" ? s : Math.max(0, s - h);
      out.push({ md: s, dN: d1.n * s1 + d2.n * s2, dE: d1.e * s1 + d2.e * s2, dTVD: d1.d * s1 + d2.d * s2 });
    };
    // TASKS.csv #4731 (Codex audit 13, GS-103) — balanced tangential bends at half depth; with an odd step count no sample fell there, so a 9 m
    // north -> east interval read (0.75, 3.75) at 4.5 m instead of (0, 4.5). The half-depth vertex is always a sample (once, depths increasing).
    const bend = method === "balancedTangential" && nSub % 2 === 1;
    for (let k = 1; k <= nSub; k++) {
      if (bend && 2 * k === nSub + 1) at(h);
      at((dMD * k) / nSub);
    }
    return out;
  }
  if (method === "radiusOfCurvature") {
    for (let k = 1; k <= nSub; k++) {
      const f = k / nSub;
      out.push({ md: dMD * f, ...rcStep(dMD * f, I1, Az1, I1 + (I2 - I1) * f, Az1 + (Az2 - Az1) * f) });
    }
    return out;
  }
  const t1 = dirNET(I1, Az1), t2 = dirNET(I2, Az2);
  const phi = doglegOf(t1, t2); // the dogleg angle (#4730: atan2, not acos)
  if (reversed(phi)) return segmentSamples("balancedTangential", dMD, I1, Az1, I2, Az2); // #4730 — no unique arc
  for (let k = 1; k <= nSub; k++) {
    const f = k / nSub;
    let I = I1, Az = Az1;
    if (phi >= 1e-9) {
      const w1 = Math.sin((1 - f) * phi) / Math.sin(phi), w2 = Math.sin(f * phi) / Math.sin(phi);
      const n = t1.n * w1 + t2.n * w2, e = t1.e * w1 + t2.e * w2, d = t1.d * w1 + t2.d * w2;
      I = toDeg(Math.acos(clamp1(d)));
      Az = toDeg(Math.atan2(e, n)); // may be negative; mcStep only ever uses azimuth differences/trig
    }
    out.push({ md: dMD * f, ...mcStep(0, I1, Az1, dMD * f, I, Az) });
  }
  return out;
}

// TASKS.csv #2014 (review #2013, Woodjam) — true when the hole has no survey rows and no collar azimuth / dip, so its
// trace is an ASSUMED vertical hole (below). The viewer draws such a hole dashed and says so in its tip, the collar
// import notice counts them, and Data QC rates each one a warning. The attitude itself stays unknown: surveyAzimuthDipAt
// still returns null for it, so nothing structural (core-orientation maths, alpha / beta picks) is computed from a guess.
export function holeAttitudeAssumed(collar, survey) {
  if (survey && survey.some((s) => !stationLeftOut(s))) return false; // #4727 — rows with no usable attitude are not a survey
  return collar.azimuth == null || collar.dip == null || isNaN(collar.azimuth) || isNaN(collar.dip);
}

// TASKS.csv #5811 — true when a hole's direction is not known at all, for a true width: no usable station, and a collar with no dip, or with a dip that
// is not straight down and no azimuth. A vertical hole needs no azimuth.
export const noHoleDirection = (collar, survey) => !(survey || []).some((s) => !stationLeftOut(s)) && stationLeftOut({ depth: 0, azimuth: collar.azimuth, dip: collar.dip });

// Builds the {md, I (inclination from vertical), Az} station list desurveyHole/surveyAzimuthDipAt both
// interpolate against — the "collar-only, no survey rows" straight-hole fallback lives here once so
// both callers see the exact same effective survey.
// #2014 — `assumeVertical`: a collar with neither survey rows nor an azimuth / dip used to have NO trace at all, so the 534
// collars of a district compilation (x / y / z / depth only) were imported, counted in the status bar and then never drawn
// (nor fitted, nor found by Targeting's nearest-hole checks). Leapfrog and Micromine draw such a hole vertical; so does
// GeoStrix now, for the trace only (holeAttitudeAssumed above tells everything else to say so).
// TASKS.csv #4727 (Codex audit 13, GS-99) — I = 90 - dip read a station with no dip (null, and "" through Number) as dip 0, horizontal: a hole
// surveyed 0 / 60 with a blank dip at 120 m bent flat and ended 46 m too high. A station with no dip, or no azimuth where the hole is not
// vertical, is left out (the trace runs between its neighbours, or carries the last attitude to the end of hole); Data QC names each one
// (dataQC.js stationLeftOut). A vertical station with no azimuth takes the previous station's (any azimuth is the same straight down). 0 is a dip.
const surveyNum = (v) => (v == null || (typeof v === "string" && !v.trim()) ? NaN : Number(v));
export function stationLeftOut(s) {
  const dip = surveyNum(s?.dip), depth = surveyNum(s?.depth);
  // TASKS.csv #5560 — a negative depth too: the trace started there, so depth 0 sat that far down the hole
  return !(Number.isFinite(depth) && depth >= 0) || !Number.isFinite(dip) || (Math.abs(dip) !== 90 && !Number.isFinite(surveyNum(s?.azimuth)));
}
// TASKS.csv #5561 (Codex drillholes review DH02) — two stations at one depth: the path followed the order of the rows. Equal attitudes are
// one station; of different ones, the closest in direction to the station at the nearest other depth that has one attitude (deeper first,
// else shallower), else to the collar; a tie: the steeper dip, then the smaller azimuth. stations: usable, sorted by depth
// -> { stations (one per depth), picks: [{ depth, used, others }] for the depths that held different ones }
export function oneStationPerDepth(stations, collar) {
  const depth = (s) => surveyNum(s.depth);
  if (!stations.some((s, i) => i && depth(s) === depth(stations[i - 1]))) return { stations, picks: [] };
  const az = (s) => { const a = surveyNum(s.azimuth); return Number.isFinite(a) ? ((a % 360) + 360) % 360 : Infinity; };
  const dir = (s) => dirNET(90 - surveyNum(s.dip), Number.isFinite(az(s)) ? az(s) : 0);
  const steeper = (p, q) => Math.abs(surveyNum(q.dip)) - Math.abs(surveyNum(p.dip)) || surveyNum(q.dip) - surveyNum(p.dip) || az(p) - az(q) || 0;
  const groups = [];
  for (const s of stations) {
    if (groups.length && depth(groups.at(-1)[0]) === depth(s)) groups.at(-1).push(s);
    else groups.push([s]);
  }
  // each depth's different attitudes, in an order that does not follow the rows'
  const kinds = groups.map((g) => [...g].sort(steeper).filter((s, i, all) => !all.slice(0, i).some((t) => sameAttitude(t, s))));
  const collarDir = collar && !stationLeftOut({ depth: 0, dip: collar.dip, azimuth: collar.azimuth }) ? dir(collar) : null;
  const picks = [];
  const out = kinds.map((k, i) => {
    if (k.length === 1) return k[0];
    let ref = null;
    for (let j = i + 1; j < kinds.length && !ref; j++) if (kinds[j].length === 1) ref = dir(kinds[j][0]);
    for (let j = i - 1; j >= 0 && !ref; j--) if (kinds[j].length === 1) ref = dir(kinds[j][0]);
    ref ||= collarDir;
    const near = (s) => { const v = dir(s); return v.n * ref.n + v.e * ref.e + v.d * ref.d; };
    const used = ref ? k.reduce((best, s) => (near(s) > near(best) + 1e-9 ? s : best)) : k[0];
    picks.push({ depth: depth(used), used, others: k.filter((s) => s !== used) });
    return used;
  });
  return { stations: out, picks };
}
function usableStations(survey, collar) {
  const out = [];
  let az = 0;
  const sorted = [...(survey || [])].filter((r) => !stationLeftOut(r)).sort((p, q) => surveyNum(p.depth) - surveyNum(q.depth));
  for (const s of oneStationPerDepth(sorted, collar).stations) {
    const a = surveyNum(s.azimuth);
    if (Number.isFinite(a)) az = a;
    out.push(Number.isFinite(a) && s.depth === surveyNum(s.depth) && s.dip === surveyNum(s.dip) ? s : { ...s, depth: surveyNum(s.depth), azimuth: az, dip: surveyNum(s.dip) });
  }
  return out;
}

function stationsWithInclination(collar, survey, assumeVertical = false) {
  let stations = usableStations(survey, collar); // #4727 — stations with a usable attitude only
  if (!stations.length) {
    const assumed = holeAttitudeAssumed(collar, stations);
    if (assumed && !assumeVertical) return [];
    const azimuth = assumed ? 0 : collar.azimuth, dip = assumed ? 90 : collar.dip;
    const md = collar.length && !isNaN(collar.length) ? collar.length : 300;
    stations = [{ depth: 0, azimuth, dip }, { depth: md, azimuth, dip }];
  }
  if (stations[0].depth > 0) stations.unshift({ depth: 0, azimuth: stations[0].azimuth, dip: stations[0].dip });
  // TASKS.csv #338 — carry the trace on to end of hole with the last surveyed attitude (Leapfrog/Micromine
  // behaviour). Surveys usually stop 10-30 m short of EOH; the trace used to end at the last shot, so every
  // interval below it collapsed onto one point (tubes vanished, labels showed the wrong depth).
  const last = stations[stations.length - 1];
  const eoh = Number(collar.length);
  if (Number.isFinite(eoh) && eoh > last.depth + 1e-6) stations.push({ depth: eoh, azimuth: last.azimuth, dip: last.dip });
  return stations.map((s) => ({ md: s.depth, I: 90 - s.dip, Az: s.azimuth }));
}

// TASKS.csv #2371 (review #2325, WA uranium: 430 holes, one station each at depth 0, dip -90) — every method gives the same straight trace
// when each hole keeps one attitude down its survey (a hole with no survey is straight too), so switching the method changes nothing.
// -> true when some hole's survey has two stations of different attitude (a vertical station's azimuth does not count)
// TASKS.csv #4299 — the test as two exports: two stations hold one attitude, and a hole's survey bends (a station of another attitude than its first)
export const sameAttitude = (a, b) => Number(a.dip) === Number(b.dip) && (Math.abs(Number(a.dip)) === 90 || Number(a.azimuth) === Number(b.azimuth));
export const stationsBend = (stations) => (stations || []).length > 1 && stations.some((s) => !sameAttitude(stations[0], s));
export function desurveyMatters(collars, survey) {
  if (!survey?.length) return false;
  const holes = new Set((collars || []).map((c) => String(c.hole_id))), first = new Map();
  const same = sameAttitude;
  for (const r of survey) {
    const id = String(r.hole_id);
    if (!holes.has(id)) continue;
    const f = first.get(id);
    if (!f) first.set(id, r);
    else if (!same(f, r)) return true;
  }
  return false;
}

// Interpolates {md, I, Az} at an arbitrary MD along a stationsWithInclination() list.
function interpAtStation(withI, md) {
  // TASKS.csv #526 — outside the surveyed range, hold the nearest station's attitude. Past the last station the
  // bracket search used to fall back to first..last with t > 1: a straight-line extrapolation along the whole-hole
  // chord (a pick 100 m below a 200 m survey on a hole steepening from 50° to 70° came out at 80°).
  const first = withI[0], last = withI[withI.length - 1];
  if (md >= last.md) return { md, I: last.I, Az: last.Az };
  if (md <= first.md) return { md, I: first.I, Az: first.Az };
  let lo = first, hi = last;
  for (let i = 0; i < withI.length - 1; i++) if (md >= withI[i].md && md <= withI[i + 1].md) { lo = withI[i]; hi = withI[i + 1]; break; }
  const span = hi.md - lo.md, t = span <= 0 ? 0 : (md - lo.md) / span;
  // TASKS.csv #218 — azimuth is a compass bearing, not a plain number: interpolating the raw degree
  // values (e.g. 355 -> 5) took the LONG way around through 180 instead of the short way through
  // 0/360, producing large positional errors on any north-trending hole. Unwrap to the shortest
  // signed delta in (-180, 180] before interpolating, then normalize the result back to [0, 360).
  const rawDelta = hi.Az - lo.Az;
  const shortDelta = ((rawDelta % 360) + 540) % 360 - 180;
  let az = lo.Az + shortDelta * t;
  az = ((az % 360) + 360) % 360;
  return { md, I: lo.I + (hi.I - lo.I) * t, Az: az };
}

// Hole azimuth/dip (deg below horizontal, same convention as a survey row's own `dip`) interpolated at
// an arbitrary depth — used by the core-orientation calculator to auto-fill a hole's true attitude at
// the depth of a structural pick, instead of requiring it typed in by hand. Returns null for a hole
// with no usable survey/collar dip data (mirrors desurveyHole's own empty-array case).
// TASKS.csv #4725 (Codex audit 13, GS-97) — `method`: the project's desurvey method (DESURVEY_METHODS; anything else is minimum curvature, the
// default). The direction is the tangent of that method's own trajectory: angle-by-angle interpolation (interpAtStation) is radius of curvature's
// model only. For the others it let a VERTICAL station's arbitrary azimuth change the answer (vertical at 0 m, 90 / 60 at 120 m: 45 or 135 at
// 60 m, though the minimum-curvature trace is the same either way; now 90 / 75). Minimum curvature: the tangent swept along the arc (slerp);
// tangential: the lower station's direction over the whole interval; balanced tangential: the upper station's over the first half, the lower's
// over the second, their bisector at the very middle. At a station depth, every method gives that station's own attitude.
function directionAt(withI, md, method) {
  const m = normalizeDesurveyMethod(method);
  const first = withI[0], last = withI[withI.length - 1];
  if (m === "radiusOfCurvature" || md >= last.md || md <= first.md) return interpAtStation(withI, md);
  let k = 1;
  while (k < withI.length - 1 && !(md > withI[k - 1].md && md <= withI[k].md)) k++;
  const lo = withI[k - 1], hi = withI[k], span = hi.md - lo.md, t = span > 0 ? (md - lo.md) / span : 1;
  const d1 = dirNET(lo.I, lo.Az), d2 = dirNET(hi.I, hi.Az);
  let v;
  if (m === "tangential") v = d2;
  else if (m === "balancedTangential") v = t < 0.5 ? d1 : t > 0.5 ? d2 : { n: d1.n + d2.n, e: d1.e + d2.e, d: d1.d + d2.d };
  else {
    const phi = doglegOf(d1, d2);
    if (phi < 1e-9) v = d2;
    else if (reversed(phi)) v = t < 0.5 ? d1 : t > 0.5 ? d2 : { n: 0, e: 0, d: 0 }; // opposite directions: drawn as balanced tangential (#4730)
    else { const w1 = Math.sin((1 - t) * phi) / Math.sin(phi), w2 = Math.sin(t * phi) / Math.sin(phi); v = { n: d1.n * w1 + d2.n * w2, e: d1.e * w1 + d2.e * w2, d: d1.d * w1 + d2.d * w2 }; }
  }
  const len = Math.hypot(v.n, v.e, v.d), h = Math.hypot(v.n, v.e);
  if (!(len > 0)) return interpAtStation(withI, md);
  const I = toDeg(Math.acos(clamp1(v.d / len)));
  // straight down (or up) has no azimuth of its own: the angle-by-angle one, as before
  const Az = h / len < 1e-12 ? interpAtStation(withI, md).Az : ((toDeg(Math.atan2(v.e, v.n)) % 360) + 360) % 360;
  return { md, I, Az };
}

export function surveyAzimuthDipAt(collar, survey, depth, method) {
  const withI = stationsWithInclination(collar, survey);
  if (!withI.length) return null;
  const { I, Az } = directionAt(withI, depth, method);
  return { azimuth: Az, dip: 90 - I };
}

// survey: [{depth, azimuth, dip}] dip = deg below horizontal. Returns world {md,x,y,z} polyline.
// `method` is one of DESURVEY_METHODS' ids (TASKS.csv #135); anything else (including the undefined
// every pre-#135 call site passes) falls back to minimum curvature, i.e. exactly the old behaviour.
//
// The accumulation now walks the REAL survey stations, not a fixed 3 m grid, so the position at each
// station is precisely what the chosen method's textbook formula gives for that station — which is
// the whole point of the feature (reproducing a client's reported coordinates). Intermediate points
// are generated inside each interval by segmentSamples() and always land on the chosen method's own
// trajectory, so they can be sampled freely without pulling the result off-method.
// TASKS.csv #5623 — in latitude / longitude x and y are degrees and depths metres (a 100 m step drew 100 degrees long): there is no path to give,
// only the collar (planInDegrees: the open project's CRS, kept by store.jsx, #5569).
export function desurveyHole(collar, survey, method) {
  if (planInDegrees()) return [];
  const m = normalizeDesurveyMethod(method);
  const withI = stationsWithInclination(collar, survey, true);
  if (!withI.length) return [];
  let N = 0, E = 0, TVD = 0;
  const pts = [{ md: withI[0].md, N: 0, E: 0, TVD: 0 }];
  for (let i = 1; i < withI.length; i++) {
    const a = withI[i - 1], b = withI[i];
    const dMD = b.md - a.md;
    if (!(dMD > 0)) continue;
    const az2 = a.Az + shortAzDelta(a.Az, b.Az);
    const samples = segmentSamples(m, dMD, a.I, a.Az, b.I, az2);
    for (const s of samples) pts.push({ md: a.md + s.md, N: N + s.dN, E: E + s.dE, TVD: TVD + s.dTVD });
    const last = samples[samples.length - 1];
    N += last.dN; E += last.dE; TVD += last.dTVD;
  }
  return pts.map((p) => ({ md: p.md, x: collar.x + p.E, y: collar.y + p.N, z: collar.z - p.TVD }));
}

// Station-to-station positions only (no render subdivision): exactly one point per real survey
// station, each the chosen method's textbook formula applied straight across that interval with no
// intermediate sampling in the way.
//
// Nothing in the UI calls this yet — it exists as the method's *reference* answer, and that is its
// point: #135's Node verification uses it to check desurveyHole's sampled trace lands bit-for-bit on
// the station-to-station result for every method (worst observed mismatch 2.3e-13 m), which is what
// makes it safe for the rest of the app to sample desurveyHole's dense polyline freely. Keep them
// agreeing — if a future change makes desurveyHole's intermediate points drift off the chosen
// method's own trajectory, this is the function that will catch it.
export function desurveyStations(collar, survey, method) {
  const m = normalizeDesurveyMethod(method);
  const withI = stationsWithInclination(collar, survey, true);
  if (!withI.length) return [];
  let N = 0, E = 0, TVD = 0;
  const out = [{ md: withI[0].md, x: collar.x, y: collar.y, z: collar.z }];
  for (let i = 1; i < withI.length; i++) {
    const a = withI[i - 1], b = withI[i];
    const az2 = a.Az + shortAzDelta(a.Az, b.Az);
    const { dN, dE, dTVD } = methodStep(m, b.md - a.md, a.I, a.Az, b.I, az2);
    N += dN; E += dE; TVD += dTVD;
    out.push({ md: b.md, x: collar.x + E, y: collar.y + N, z: collar.z - TVD });
  }
  return out;
}

// Interpolate a world-space {x,y,z} position at an arbitrary MD along an already-desurveyed trace
// (the array desurveyHole() returns). Pulled out as its own export — several callers (section views,
// the strip-log/3D-view rendering in ViewerModule, and now the grade-estimation sample-point builder
// in estimation.js) all need "where is the hole at depth D" and previously each grew its own inline
// copy of this same interpolation; sharing one here keeps the (deliberately simple, linear-between-
// stations) interpolation behavior consistent everywhere it's used.
export function pointOnTrace(pts, md) {
  if (!pts || !pts.length) return null;
  for (let i = 0; i < pts.length - 1; i++) {
    // TASKS.csv #5426 — the 1 cm allowance is for the two ends only: at a station, the segment that holds the depth
    if (md >= pts[i].md - (i === 0 ? 0.01 : 0) && md <= pts[i + 1].md + (i === pts.length - 2 ? 0.01 : 0)) {
      const span = pts[i + 1].md - pts[i].md, t = span <= 0 ? 0 : (md - pts[i].md) / span;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t, z: pts[i].z + (pts[i + 1].z - pts[i].z) * t };
    }
  }
  const edge = md <= pts[0].md ? pts[0] : pts[pts.length - 1];
  return { x: edge.x, y: edge.y, z: edge.z };
}

// TASKS.csv #411 — from / to / mid-point coordinates of a downhole interval, for exports that feed
// estimation software (which needs XYZ, not just hole + depth). null when the hole has no trace.
// TASKS.csv #4631 (audit GS-11) — a depth outside the trace (past the end of hole, beyond the 1 cm pointOnTrace allows) has no position in a
// file: that point is null, with past: true and endMd, where the trace ends. pointOnTrace itself keeps holding the end point, for drawing.
export function intervalXYZ(pts, from, to) {
  if (!pts || !pts.length) return null;
  const endMd = pts[pts.length - 1].md;
  const at = (md) => (md >= pts[0].md - 0.01 && md <= endMd + 0.01 ? pointOnTrace(pts, md) : null);
  const p = { from: at(from), to: at(to), mid: at((from + to) / 2) };
  return p.from && p.to && p.mid ? p : { ...p, past: true, endMd };
}

// what an export's xyz_note column says of a blank left by the above
export const outsideTraceNote = (endMd) => `outside the hole's trace (0 to ${+endMd.toFixed(2)} m): no XYZ there`;
