// TASKS.csv #5297 — alpha / beta read beside a core photo. Pure. A pick is a layers.structure row made as the importer makes one (orientFromAlphaBeta on the hole's surveyed
// attitude at the depth, on the project's desurvey method, #4725), with the photo's identity (root + rel, #5296) and abRef so a new survey re-orients it (#548).
// Nothing is guessed : a missing survey or a near-vertical hole keeps the row with no dip (the importer's rule) and says why.
import { orientFromAlphaBeta, betaReferenceCounts } from "../coreOrientation.js";
import { surveyAzimuthDipAt } from "../desurvey.js";

const fin = (v) => v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v));
const cm = (d) => Math.round(d * 100) / 100;

// a position on the picture -> depth in metres. A core-box photo holds `rows` rows of core, each running left to right, the first row on top: row i covers
// from + i*(to-from)/rows to from + (i+1)*(to-from)/rows. frac: 0-1 along the row; yfrac: 0-1 down the picture (picks the row). rows = 1: linear across the picture.
export const rowsOf = (rows) => { const n = Math.floor(Number(rows)); return Number.isFinite(n) && n >= 1 ? Math.min(n, 30) : 1; };
export const rowAt = (yfrac, rows = 1) => Math.min(rowsOf(rows) - 1, Math.max(0, Math.floor(Math.min(1, Math.max(0, Number(yfrac) || 0)) * rowsOf(rows))));
export const depthAt = (frac, photo, rows = 1, yfrac = 0) => {
  const n = rowsOf(rows), f = Math.min(1, Math.max(0, frac));
  return cm(photo.from + ((rowAt(yfrac, n) + f) / n) * (photo.to - photo.from));
};

// the project's reference line: the one most of its alpha / beta picks use, bottom of hole when it has none
export const defaultRef = (structure) => { const b = betaReferenceCounts(structure || []); return b.top > b.bottom ? "top" : "bottom"; };

export const picksOfPhoto = (structure, photo) => (structure || []).filter((r) => r?.photo && r.photo.root === photo.root && r.photo.rel === photo.rel);

// -> { row, pending?, reason? } | { error }
export function photoPick({ photo, depth, alpha, beta, ref, collar, survey, method }) {
  if (!fin(depth) || Number(depth) < photo.from || Number(depth) > photo.to) return { error: "Depth outside the photo" };
  if (!fin(alpha) || Number(alpha) < 0 || Number(alpha) > 90) return { error: "Alpha is 0–90" };
  if (!fin(beta) || Number(beta) < 0 || Number(beta) > 360) return { error: "Beta is 0–360" };
  const abRef = ref === "top" ? "top" : "bottom", d = Number(depth), a = Number(alpha), b = Number(beta);
  const row = { hole_id: photo.hole_id, depth: d, value: "", alpha: a, beta: b, abRef, _src: "Core photo", photo: { root: photo.root, rel: photo.rel } };
  const att = collar ? surveyAzimuthDipAt(collar, survey || [], d, method) : null;
  const o = att ? orientFromAlphaBeta({ alphaDeg: a, betaDeg: b, holeAzDeg: att.azimuth, holeDipDeg: att.dip, useTop: abRef === "top" }) : { error: "no collar/survey for this hole" };
  if (o.error) return { row, pending: true, reason: o.error }; // oriented later, when the hole's survey is there (reorientAlphaBetaPicks)
  return { row: { ...row, dip: o.dipDeg, azimuth: o.dipDirDeg, orientedFrom: `alpha/beta, ${abRef}-of-hole line` } };
}
