// TASKS.csv #5297 — alpha / beta read beside a core photo. Pure. A pick is a layers.structure row made as the importer makes one (orientFromAlphaBeta on the hole's surveyed
// attitude at the depth, on the project's desurvey method, #4725), with the photo's identity (root + rel, #5296) and abRef so a new survey re-orients it (#548).
// Nothing is guessed : a missing survey or a near-vertical hole keeps the row with no dip (the importer's rule) and says why.
import { orientFromAlphaBeta, betaReferenceCounts } from "../coreOrientation.js";
import { surveyAzimuthDipAt } from "../desurvey.js";

const fin = (v) => v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v));
const cm = (d) => Math.round(d * 100) / 100;

// a position along the picture (0 = the photo's top depth, 1 = its bottom depth) -> depth in metres
export const depthAt = (frac, photo) => cm(photo.from + Math.min(1, Math.max(0, frac)) * (photo.to - photo.from));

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
