// TASKS.csv #5251 (Matt's decision, 2026-12-19) — a fold trend. The #5249 study (synthetic open + tight overturned fold, scored against the
// true surfaces): GemPy's range is not what draws a tight fold between the holes (shorter ranges made it worse); a trend whose major axis is
// the fold axis, lying in the axial plane, put every top 3-6x closer. lib/trendCandidates.js leaves a bedding girdle out (a fold has no one
// mean plane), so this is the trend a girdle gives: the axis from the girdle (the stereonet's beta axis), the axial plane's dip and side
// from the geologist. With no plane set it is vertical, and the run then uses range x0.5 (the study's data-only result). Pure.
import { fisherStats, fabricShape, trendPlungeToVec } from "./stereonet.js";
import { cleanTrend } from "./trend.js";

export const FOLD_RATIOS = { max: 5, int: 3, min: 1 }; // 'strong' (trendCandidates' STRENGTH_RATIOS)
export const VERTICAL_RANGE = 0.5;
const rad = Math.PI / 180, deg = 180 / Math.PI;
const n360 = (a) => ((a % 360) + 360) % 360;
const r1 = (v) => Math.round(v * 10) / 10;
// an azimuth to 0.1 degree: 359.96 reads 0, never 360. Rounded last (#5269): n360 after the rounding adds and removes 360, which brings
// back float noise (14.8 read 14.800000000000011 in the trend's name)
const az1 = (v) => { const a = r1(n360(v)); return a >= 360 ? 0 : a; };

// planes: [{ dip, dipDir }] (degrees) -> { trend, plunge, n } of the fold axis when the poles form a girdle (the stereonet's own test), else null
export function foldAxis(planes) {
  const picks = [];
  for (const p of planes || []) { if (p?.dip == null) continue; /* #6012: a bed with no dip is not a flat one */ const dip = Number(p?.dip), dd = Number(p?.dipDir); if (Number.isFinite(dip) && Number.isFinite(dd)) picks.push({ dip, azimuth: dd }); }
  const st = fisherStats(picks);
  if (!st || fabricShape(st.s1, st.s2, st.s3, st.n).shape !== "girdle") return null;
  return { trend: az1(st.betaTrend), plunge: r1(st.betaPlunge), n: st.n };
}

// axis { trend, plunge }; axialDip 0-90 (90 = vertical, the default); side +1 / -1: the plane dips to the right / left of the axis trend.
// The plane holds the axis: its dip direction is beta off the axis trend with cos(beta) = tan(plunge) / tan(dip) (the apparent dip along the
// axis is its plunge), so beta = 90 for a vertical plane. A plane cannot dip less than the axis plunges, so a gentler dip is raised to it.
export function foldTrend(axis, { axialDip = 90, side = 1 } = {}) {
  const trend = n360(Number(axis?.trend) || 0), plunge = Math.min(90, Math.max(0, Number(axis?.plunge) || 0));
  const dip = Math.max(plunge, Math.min(90, Math.max(0, Number.isFinite(Number(axialDip)) ? Number(axialDip) : 90)));
  const beta = dip >= 90 ? 90 : Math.acos(Math.min(1, Math.tan(plunge * rad) / Math.tan(dip * rad))) * deg;
  const dipAzimuth = n360(trend + (side < 0 ? -beta : beta));
  const dd = dipAzimuth * rad, dp = dip * rad, a = trendPlungeToVec(trend, plunge);
  const along = -a.x * Math.cos(dd) + a.y * Math.sin(dd); // on the strike line (dip azimuth - 90), as lib/trend.js
  const down = a.x * Math.sin(dd) * Math.cos(dp) + a.y * Math.cos(dd) * Math.cos(dp) - a.z * Math.sin(dp);
  let pitch = Math.atan2(down, along) * deg;
  if (pitch < 0) pitch += 180; // the axis is a line: either sense
  const vertical = dip >= 90;
  return cleanTrend({ name: `Fold trend (axis ${r1(plunge)}° → ${az1(trend)}°, axial plane ${r1(dip)}°${vertical ? "" : ` → ${az1(dipAzimuth)}°`})`,
    dip: r1(dip), dipAzimuth: az1(dipAzimuth), pitch: r1(Math.min(180, pitch)), ratios: { ...FOLD_RATIOS },
    fold: { axisTrend: az1(trend), axisPlunge: r1(plunge), axialDip: r1(dip), side: side < 0 ? -1 : 1, ...(vertical ? { range: VERTICAL_RANGE } : {}) } });
}
