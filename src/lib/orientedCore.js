// Moved out of coreOrientation.js, which re-exports it: oriented core's alpha / beta to a dip and dip direction, all layerPickOrientation.js needs at the start.
// The frame, the angles and how each formula was checked are described at the top of coreOrientation.js.
export const D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l]; };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

// Downhole unit vector from hole azimuth (deg from North, clockwise) and dip-below-horizontal (0-90).
export function holeDirection(az, dip) {
  const a = az * D2R, d = dip * D2R;
  return [Math.sin(a) * Math.cos(d), Math.cos(a) * Math.cos(d), -Math.sin(d)];
}

// Dip/dip-direction (deg) from a pole (unit vector, either sign — a plane's pole has no fixed sign).
export function dipDDFromPole(poleIn) {
  let n = poleIn;
  if (n[2] < 0) n = scale(n, -1); // canonical: pole's Up component >= 0
  const dipDeg = Math.acos(Math.min(1, Math.max(-1, n[2]))) * R2D;
  if (dipDeg < 1e-6) return { dipDeg: 0, dipDirDeg: 0 }; // flat — dip-direction is genuinely undefined
  let dd = Math.atan2(n[0], n[1]) * R2D;
  if (dd < 0) dd += 360;
  return { dipDeg, dipDirDeg: dd };
}

// The reference line scribed on non-oriented core, perpendicular to the hole axis, pointing toward the
// core's "low side" (bottom-of-hole, the default — the line that naturally stays in contact with the
// core tray) or "high side" (top-of-hole) if useTop is true. Undefined (returns null) for a hole within
// ~2.56deg of vertical (the actual threshold below, 1 - |v.d| < 1e-3): with no meaningful horizontal
// component, gravity can't define this line any more
// than a real core-orientation tool could on such a hole — a genuine physical limitation to surface in
// the UI, not an edge case to paper over with an arbitrary direction.
export function referenceLine(holeDir, useTop = false) {
  const vertical = [0, 0, useTop ? 1 : -1];
  const vDotD = dot(vertical, holeDir);
  if (1 - Math.abs(vDotD) < 1e-3) return null; // ~ within 2.5 deg of vertical
  return norm(sub(vertical, scale(holeDir, vDotD)));
}

// Inverse: alpha/beta (measured against the TRUE refLine) -> true pole.
export function poleFromAlphaBeta(alphaDeg, betaDeg, holeDir, refLine) {
  const t = cross(holeDir, refLine);
  const a = alphaDeg * D2R, b = betaDeg * D2R;
  const m = add(scale(refLine, Math.cos(b)), scale(t, Math.sin(b)));
  return sub(scale(holeDir, Math.sin(a)), scale(m, Math.cos(a)));
}

// TASKS.csv #427 — bulk conversion of ORIENTED-core alpha/beta (Reflex ACT/ORI-style logging: beta
// measured clockwise looking down-hole from the orientation line) to a true dip / dip direction, using the
// hole's own surveyed direction at the pick's depth. holeDipDeg is below-horizontal, positive down (the
// app's internal convention). Returns { dipDeg, dipDirDeg } or { error } — never a guess: a hole within
// ~2.5 deg of vertical has no defined reference line (see referenceLine), and alpha/beta must be in range.
export function orientFromAlphaBeta({ alphaDeg, betaDeg, holeAzDeg, holeDipDeg, useTop = false }) {
  if (![alphaDeg, betaDeg, holeAzDeg, holeDipDeg].every(Number.isFinite)) return { error: "missing value" };
  if (alphaDeg < 0 || alphaDeg > 90) return { error: "alpha outside 0-90" };
  if (betaDeg < 0 || betaDeg > 360) return { error: "beta outside 0-360" };
  const holeDir = holeDirection(holeAzDeg, holeDipDeg);
  const refLine = referenceLine(holeDir, useTop);
  if (!refLine) return { error: "hole too close to vertical for an orientation line" };
  return dipDDFromPole(poleFromAlphaBeta(alphaDeg, betaDeg, holeDir, refLine));
}

// TASKS.csv #2055 (review #2013, Woodjam) — how many picks rest on which beta reference line (the import card's choice: a structure file
// names none), so the Stereonet and the Structures pane can say it. -> { top, bottom } counts of picks oriented from alpha / beta
export function betaReferenceCounts(picks) {
  let top = 0, bottom = 0;
  for (const p of picks || []) { if (!Number.isFinite(Number(p?.dip)) || !Number.isFinite(Number(p?.azimuth)) || p?.dip === null) continue; if (p.abRef === "top") top++; else if (p.abRef === "bottom") bottom++; }
  return { top, bottom };
}
