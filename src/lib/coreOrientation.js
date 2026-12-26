import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { D2R, R2D, dot, cross, norm, sub, scale, poleFromAlphaBeta, dipDDFromPole, referenceLine, orientFromAlphaBeta } from "./orientedCore.js";
export { holeDirection, dipDDFromPole, referenceLine, poleFromAlphaBeta, orientFromAlphaBeta, betaReferenceCounts } from "./orientedCore.js";
// TASKS.csv — "we need to find a way to calculate the beta angle for non-oriented drilling based on
// field structural measurements." Implements the standard "alpha-beta method" for recovering a
// structural pick's TRUE dip/dip-direction from non-oriented core: alpha (the acute angle between the
// core axis and the structure) is directly measurable on core regardless of rotation, but beta (the
// structure's rotational position around the core) is only measurable relative to an arbitrary scribed
// line, not a true reference. If a SECOND structure with an independently-known true attitude (a
// field/outcrop measurement) is ALSO measured (alpha+beta, against that same arbitrary line) on the same
// core run, that pair lets you solve for the core's unknown rotational offset, which then recovers the
// unknown structure's true attitude too. Every formula here was derived and numerically verified first
// (round-trip forward/inverse across several oblique cases, degenerate vertical-hole and lies-in-plane
// cases, and a full simulated non-oriented calibration workflow that exactly recovers a planted "true"
// attitude) before this file was written — see CoreOrientationCalculator.jsx's own verification notes.
//
// Coordinate frame throughout: East (x), North (y), Up (z) — right-handed (E x N = Up). All angles in
// degrees. "Dip" (both a hole's inclination and a plane's dip) is degrees BELOW horizontal, 0-90 — the
// same convention `survey` rows already use (see desurvey.js), so nothing here needs sign-flipping
// against the rest of the app's own drillhole data.

// Plane pole (unit UPWARD normal) from dip-direction (deg from North, clockwise) and dip (0-90).
// BUG FIX (structural-geology specialist review, 2026-09-03): the horizontal terms here were
// negated, which put the pole's horizontal component in the DD+180 direction (opposite the dip
// direction) instead of DD itself. Verified independently two ways before fixing: (1) a from-scratch
// cross-product construction of a real 3-point plane from the dip-direction/dip definition (walking
// in the dip direction descends the plane; the strike direction is level), normalized to the upward
// (Z>=0) normal; (2) a rigid-body-rotation derivation (tilt a flat plane's pole by rotating it about
// the strike axis by the dip angle) — both independently agree the upward pole leans TOWARD the dip
// direction, not away from it. The original (buggy) forward/inverse round-trip verification in
// TASKS.csv #256 didn't catch this because dipDDFromPole below had the SAME negation, so the pair
// was internally self-consistent (forward-then-inverse cancels a shared sign error) even though each
// function alone disagreed with the true physical convention — confirmed this really did propagate to
// wrong real output in solveUnoriented(), not just a relabeling, before applying this fix.
export function poleFromDipDD(dipDirDeg, dipDeg) {
  const a = dipDirDeg * D2R, d = dipDeg * D2R;
  return [Math.sin(a) * Math.sin(d), Math.cos(a) * Math.sin(d), Math.cos(d)];
}

// TASKS.csv #497 — the line beta is measured from, for the NON-ORIENTED core calculator (solveUnoriented).
// There the scribed line is arbitrary: the rotation gamma, solved from the reference structure, absorbs
// whichever perpendicular is used, so the answer does not depend on it — bottom-of-hole, top-of-hole or any
// other (checked over random holes in test/core.test.mjs). So unlike oriented core (orientFromAlphaBeta,
// which really needs gravity's line and still refuses near-vertical holes), a near-vertical hole is fine
// here: it falls back to a fixed perpendicular. Vertical holes are exactly where orientation tools fail, so
// this is where the calibration method is needed most.
export function calculatorReferenceLine(holeDir) {
  const r = referenceLine(holeDir, false);
  if (r) return r;
  const axis = Math.abs(holeDir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return norm(cross(holeDir, axis));
}

// TASKS.csv #429 — the range rules for the alpha-beta calculator; returns a plain-language reason or null.
export function checkAlphaBetaInputs({ knownDipDeg, refAlphaDeg, refBetaDeg, unkAlphaDeg, unkBetaDeg, knownDipDirDeg }) {
  const all = { knownDipDeg, refAlphaDeg, refBetaDeg, unkAlphaDeg, unkBetaDeg, knownDipDirDeg };
  if (!Object.values(all).every(Number.isFinite)) return "Every angle must be a number.";
  if (refAlphaDeg < 0 || refAlphaDeg > 90 || unkAlphaDeg < 0 || unkAlphaDeg > 90) return "Alpha is the acute angle between the core axis and the structure, so it must be 0–90°.";
  if (refBetaDeg < 0 || refBetaDeg > 360 || unkBetaDeg < 0 || unkBetaDeg > 360) return "Beta is measured around the core, 0–360°.";
  if (knownDipDeg < 0 || knownDipDeg > 90) return "The reference structure's dip must be 0–90° (give the direction it dips toward as the dip-direction).";
  return null;
}

// TASKS.csv #429 — round a dip-direction for display/storage without ever producing 360 (359.999 -> 0).
export function roundAzimuth(deg, dp = 2) {
  const r = Number(Number(deg).toFixed(dp));
  return r >= 360 ? r - 360 : r < 0 ? r + 360 : r;
}

// Forward: true pole -> {alphaDeg (0-90), betaDeg (0-360, clockwise looking down-hole from refLine)}.
// betaDeg is null when alpha is ~90 (core-perpendicular plane => circular intersection, no defined beta).
export function alphaBetaFromPole(pole, holeDir, refLine) {
  const t = cross(holeDir, refLine);
  let n = pole;
  if (dot(n, holeDir) < 0) n = scale(n, -1); // canonical sign so alpha lands in [0,90]
  const sinA = Math.max(-1, Math.min(1, dot(n, holeDir)));
  const alphaDeg = Math.asin(sinA) * R2D;
  const cosA = Math.cos(alphaDeg * D2R);
  if (cosA < 1e-6) return { alphaDeg, betaDeg: null };
  const m = scale(sub(scale(holeDir, sinA), n), 1 / cosA);
  let betaDeg = Math.atan2(dot(m, t), dot(m, refLine)) * R2D;
  if (betaDeg < 0) betaDeg += 360;
  return { alphaDeg, betaDeg };
}

// The actual calculator: given the hole's true direction/reference line, a reference structure's
// INDEPENDENTLY KNOWN true attitude (knownDipDirDeg/knownDipDeg, from a field/outcrop measurement) plus
// its alpha/beta AS MEASURED ON THIS NON-ORIENTED CORE (refAlphaDeg/refBetaDeg, against whatever
// arbitrary scribed line the geologist used), and an unknown structure's alpha/beta measured against
// that SAME arbitrary line, solves for the core's unknown rotational offset and returns the unknown
// structure's true dip/dip-direction.
export function solveUnoriented({ holeDir, refLine, knownDipDirDeg, knownDipDeg, refAlphaDeg, refBetaDeg, unkAlphaDeg, unkBetaDeg }) {
  // TASKS.csv #429 — out-of-range inputs used to be solved anyway (alpha 95 or a known dip of 120 gave a
  // confident, meaningless answer). Beta 360 is the same line as 0; dip-direction wraps freely.
  const bad = checkAlphaBetaInputs({ knownDipDeg, refAlphaDeg, refBetaDeg, unkAlphaDeg, unkBetaDeg, knownDipDirDeg });
  if (bad) return { ok: false, reason: bad };
  const knownPole = poleFromDipDD(knownDipDirDeg, knownDipDeg);
  const calcRef = alphaBetaFromPole(knownPole, holeDir, refLine);
  const alphaDiscrepancyDeg = Math.abs(calcRef.alphaDeg - refAlphaDeg);
  const refNearPerpendicular = calcRef.alphaDeg > 85 || refAlphaDeg > 85;
  const unkNearPerpendicular = unkAlphaDeg > 85;
  if (calcRef.betaDeg == null || refBetaDeg == null || unkBetaDeg == null) {
    return { ok: false, reason: tr("A reference or unknown structure is ~perpendicular to the hole axis: it cuts the core in a circle, so beta (and the true orientation) cannot be found from it.") };
  }
  let gammaDeg = calcRef.betaDeg - refBetaDeg;
  gammaDeg = ((gammaDeg % 360) + 360) % 360;
  let unkBetaTrueDeg = unkBetaDeg + gammaDeg;
  unkBetaTrueDeg = ((unkBetaTrueDeg % 360) + 360) % 360;
  const unkPole = poleFromAlphaBeta(unkAlphaDeg, unkBetaTrueDeg, holeDir, refLine);
  const { dipDeg, dipDirDeg } = dipDDFromPole(unkPole);
  return { ok: true, dipDeg, dipDirDeg, alphaDiscrepancyDeg, gammaDeg, refNearPerpendicular, unkNearPerpendicular };
}

// TASKS.csv #548 — alpha/beta-derived orientations depend on the hole's survey at the pick, but were computed
// once at import and never again: replacing a hole's survey (a gyro re-survey, a corrected azimuth reference)
// left every pick oriented from the OLD hole direction. A pick is "derived" when it carries `abRef` ("top" /
// "bottom", stored from now on) or an orientedFrom written by the importer ("alpha/beta, top-of-hole line");
// picks with their own logged dip / dip direction, or calibrated by the core-orientation calculator, are not
// touched. A pick that could NOT be oriented at import (its survey or collar came later) carries `abRef` and no
// dip, and is oriented here once its hole's direction is known — the import order no longer matters. `holeIds` limits the work to holes whose survey / collar changed (null = all).
// Returns { rows, changed (newly oriented included), newlyOriented, failed: ["DDH-1@123.4 (reason)"], maxChangeDeg, derived } — rows unchanged when nothing moved.
const AB_FROM = /^alpha\/beta, (top|bottom)-of-hole line$/;
export function alphaBetaRef(r) {
  if (r.abRef === "top" || r.abRef === "bottom") return r.abRef;
  const m = AB_FROM.exec(String(r.orientedFrom || ""));
  return m ? m[1] : null;
}
function poleOf(dip, dipDir) {
  const d = (dip * Math.PI) / 180, a = (dipDir * Math.PI) / 180;
  return [Math.sin(d) * Math.sin(a), Math.sin(d) * Math.cos(a), Math.cos(d)];
}
export function reorientAlphaBetaPicks(structure, collarAt, surveyByHole, holeIds = null, attitudeAt) {
  let changed = 0, derived = 0, maxChangeDeg = 0, newlyOriented = 0;
  const failed = [];
  const rows = (structure || []).map((r) => {
    const ref = alphaBetaRef(r);
    if (!ref || (holeIds && !holeIds.has(r.hole_id)) || !Number.isFinite(r.alpha) || !Number.isFinite(r.beta)) return r;
    derived++;
    const collar = collarAt(r.hole_id);
    const att = collar ? attitudeAt(collar, surveyByHole.get(r.hole_id) || [], r.depth) : null;
    const o = att ? orientFromAlphaBeta({ alphaDeg: r.alpha, betaDeg: r.beta, holeAzDeg: att.azimuth, holeDipDeg: att.dip, useTop: ref === "top" }) : { error: "no collar/survey for this hole" };
    if (o.error) { failed.push(`${r.hole_id}@${r.depth} (${o.error})`); return r; }
    if (Number.isFinite(r.dip) && Number.isFinite(r.azimuth)) {
      const p = poleOf(r.dip, r.azimuth), q = poleOf(o.dipDeg, o.dipDirDeg);
      const ang = (Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
      if (ang < 0.05) return r.abRef ? r : { ...r, abRef: ref };
      if (ang > maxChangeDeg) maxChangeDeg = ang;
    } else newlyOriented++;
    changed++;
    return { ...r, dip: o.dipDeg, azimuth: o.dipDirDeg, abRef: ref, orientedFrom: `alpha/beta, ${ref}-of-hole line` };
  });
  return { rows: changed ? rows : structure, changed, newlyOriented, failed, maxChangeDeg, derived };
}

// TASKS.csv #2051 (review #2013, 3D Modelling) — the calculator's hole list held all 544 Woodjam collars, 534 of them district collars with
// no survey and no azimuth / dip: picking one left the previous hole's attitude in the fields. -> the collars whose attitude is known:
// survey stations, or a collar azimuth and dip.
export function holesWithAttitude(collars, survey) {
  const surveyed = new Set((survey || []).filter((s) => Number.isFinite(Number(s.azimuth)) && Number.isFinite(Number(s.dip))).map((s) => s.hole_id));
  const has = (v) => v != null && v !== "" && Number.isFinite(Number(v));
  return (collars || []).filter((c) => surveyed.has(c.hole_id) || (has(c.azimuth) && has(c.dip)));
}
