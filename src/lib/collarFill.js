// TASKS.csv #3335 (review #3195, Galore Creek) — a planned collar with no terrain took its Elev from the ground interpolated between the nearest
// collars, to a tenth of a metre, in the same words 190 m from a collar and 3.6 km from one ('1309.6' in ground with 1,140 m of relief).
// Now what it rests on is said (the nearest collar's distance, the elevations of the collars used); past one site spacing it is given to the
// metre only; past FAR_SPACINGS site spacings nothing is offered (type the Elev, or load a terrain). Only for the collar ground: a terrain
// (no .near) is read as before.
import { mapUnitMetres, otherUnit } from "./metreUnits.js"; // TASKS.csv #5592
export const FAR_SPACINGS = 3;
// TASKS.csv #4265 (Kendal review, High) — 'far' and 'near' were judged in site spacings ONLY, and a sparse programme's spacing is large (5 holes on 3 pads: 508 m), so an Elev to a tenth
// of a metre was offered 400 m from the pad ('545.8', the ground 639.8: 94 m low) and one to the metre 1.5 km out (319 m low). The yardstick is now the smaller of the spacing and a fixed
// distance, so it cannot grow with a sparse programme: a tenth of a metre only within NEAR_CAP_M of a collar, the metre to FAR_CAP_M, nothing beyond (type the Elev, or load a terrain).
export const NEAR_CAP_M = 100, FAR_CAP_M = 200;
// #5592 — the caps are metres on the ground; spacing and the limits returned are in the map's unit (feet in a feet project)
export const fillLimits = (spacing) => { const s = Number(spacing) > 0 ? Number(spacing) : null, k = mapUnitMetres(), near = NEAR_CAP_M / k, far = FAR_CAP_M / k; return { near: s != null ? Math.min(s, near) : near, far: s != null ? Math.min(FAR_SPACINGS * s, far) : far }; };
// ground(x, y) -> z, with .near(x, y) for the collar ground; spacing: the drilled site spacing (m) or null
// -> null (no ground) | { z (null when too far), nearestM, zMin, zMax, spacing, far, coarse } (a terrain: { z } only)
export function collarFillAt(ground, spacing, x, y) {
  if (typeof ground !== "function" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const z = ground(x, y);
  if (!Number.isFinite(z)) return null;
  const near = typeof ground.near === "function" ? ground.near(x, y) : null;
  if (!near || !Number.isFinite(near.nearestM)) return { z: Math.round(z * 10) / 10 };
  const s = Number(spacing) > 0 ? Number(spacing) : null, lim = fillLimits(s);
  const far = near.nearestM > lim.far, coarse = near.nearestM > lim.near;
  return { z: far ? null : coarse ? Math.round(z) : Math.round(z * 10) / 10, nearestM: near.nearestM, zMin: near.zMin, zMax: near.zMax, spacing: s, farLimM: lim.far, nearLimM: lim.near, far, coarse };
}
// the ground as the pattern and the CSV import read it: z (rounded as above), or NaN where nothing is offered
export const collarFillGround = (ground, spacing) => (ground ? (x, y) => { const f = collarFillAt(ground, spacing, x, y); return f?.z ?? NaN; } : null);
// TASKS.csv #3818 (Scottie Gold review: 'A vertical hole above the target: collar at 1208.4 m' from ONE pad 371 m away, where the collar boxes for the same E / N
// refused, and 'Solve collar for this dip/azimuth' did the same 256 m out) — every place the planner proposes a collar elevation goes through one rule. terrain: the
// terrain's ground (or null); collarGround: the collars' ground (with .near) or null; spacing: the drilled site spacing.
// -> null (no ground there) | { z (null: too far, nothing offered), source (the z_source words: English, they travel to the rig sheet), far, f (collarFillAt's record) }
export function judgedCollarZ(terrain, collarGround, spacing, x, y) {
  if (typeof terrain === "function") { const z = terrain(x, y); return Number.isFinite(z) ? { z, source: "the terrain", far: false, f: null } : null; }
  const f = collarFillAt(collarGround, spacing, x, y);
  if (!f) return null;
  return { z: f.z, source: collarFillSource(f), far: !!f.far, f };
}
// a distance as it is said: metres under a kilometre, else kilometres to one decimal
export const distanceText = (m) => otherUnit(Math.round(m).toLocaleString()) /* #5592: a feet project's map distances are feet */ || (m < 1000 ? `${Math.round(m).toLocaleString()} m` : `${(m / 1000).toFixed(1)} km`);
// the z_source words (English: they travel in the project file and the rig sheet's CSV)
export function collarFillSource(f) {
  if (!f || f.nearestM == null) return "the ground interpolated between the nearest collars (no terrain)";
  return `the ground interpolated between the nearest collars (no terrain; nearest collar ${distanceText(f.nearestM)} away, collars used ${Math.round(f.zMin)} to ${Math.round(f.zMax)} m${f.coarse ? ", to the metre" : ""})`;
}
// TASKS.csv #4311 / #4312 — whose Elev is in the planned collar's box, from its z_source words: the user's (typed), a collar's own, or one the app read off the
// ground at that E / N. Only a typed one stands for the ground in a solve; a ground one goes when its E / N change.
export const elevKind = (zSource) => (zSource === "typed" || zSource === "solved at the typed elevation" ? "typed" : /^collar /.test(zSource) ? "collar" : "ground");
export const typedElevOf = (z, zSource) => (elevKind(zSource) === "typed" && z !== "" && z != null ? Number(z) : NaN);
