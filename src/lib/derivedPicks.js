// Alpha / beta picks: their dip worked out from the hole's direction, again when that changes, and held when it cannot be. Pure.
import { t as tr } from "./i18n.js";
import { orientFromAlphaBeta } from "./orientedCore.js";
import { surveyAzimuthDipAt } from "./desurvey.js";

// TASKS.csv #548 — alpha/beta-derived orientations depend on the hole's survey at the pick, but were computed
// once at import and never again: replacing a hole's survey (a gyro re-survey, a corrected azimuth reference)
// left every pick oriented from the OLD hole direction. A pick is "derived" when it carries `abRef` ("top" /
// "bottom", stored from now on) or an orientedFrom written by the importer ("alpha/beta, top-of-hole line");
// picks with their own logged dip / dip direction, or calibrated by the core-orientation calculator, are not
// touched. A pick that could NOT be oriented at import (its survey or collar came later) carries `abRef` and no
// dip, and is oriented here once its hole's direction is known — the import order no longer matters. `holeIds` limits the work to holes whose survey / collar changed (null = all).
// Returns { rows, changed (newly oriented included), newlyOriented, held, failed: ["DDH-1@123.4 (reason)"], fails: [{ row, why }], maxChangeDeg, derived } — rows unchanged when nothing moved.
// TASKS.csv #6012 — a pick that had a dip and can no longer be oriented (hole too steep, no survey, no collar) is held: its readings stay, the dip goes to
// _dipWas, and it has none in use, as a pick that could not be oriented at import. It comes back the next time its hole gives a direction. It kept the old
// dip, and every plot, mean and model used it. onlyHeld: a pick that still can be oriented and has a dip is left as it is.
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
export function reorientAlphaBetaPicks(structure, collarAt, surveyByHole, holeIds = null, attitudeAt, { onlyHeld = false } = {}) {
  let changed = 0, derived = 0, maxChangeDeg = 0, newlyOriented = 0, held = 0;
  const failed = [], fails = [];
  const rows = (structure || []).map((r) => {
    const ref = alphaBetaRef(r);
    if (!ref || (holeIds && !holeIds.has(r.hole_id)) || !Number.isFinite(r.alpha) || !Number.isFinite(r.beta)) return r;
    derived++;
    const collar = collarAt(r.hole_id);
    const att = collar ? attitudeAt(collar, surveyByHole.get(r.hole_id) || [], r.depth) : null;
    const o = att ? orientFromAlphaBeta({ alphaDeg: r.alpha, betaDeg: r.beta, holeAzDeg: att.azimuth, holeDipDeg: att.dip, useTop: ref === "top" }) : { error: "no collar/survey for this hole" };
    const has = Number.isFinite(r.dip) && Number.isFinite(r.azimuth), { _dipWas, orientedFrom, ...bare } = r;
    if (o.error) {
      failed.push(`${r.hole_id}@${r.depth} (${o.error})`); fails.push({ row: r, why: o.error });
      if (!has) return r;
      held++;
      return { ...bare, dip: null, azimuth: null, abRef: ref, _dipWas: { dip: r.dip, azimuth: r.azimuth } };
    }
    if (has) {
      if (onlyHeld) return r;
      const p = poleOf(r.dip, r.azimuth), q = poleOf(o.dipDeg, o.dipDirDeg);
      const ang = (Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
      if (ang < 0.05) return r.abRef ? r : { ...r, abRef: ref };
      if (ang > maxChangeDeg) maxChangeDeg = ang;
    } else newlyOriented++;
    changed++;
    return { ...bare, dip: o.dipDeg, azimuth: o.dipDirDeg, abRef: ref, orientedFrom: `alpha/beta, ${ref}-of-hole line` };
  });
  return { rows: changed || held ? rows : structure, changed, newlyOriented, held, failed, fails, maxChangeDeg, derived };
}
// TASKS.csv #6012 — after an edit of the collars or the stations, or another desurvey method: what can no longer be oriented is held, what can again comes back.
// The rest is left (Data QC names a pick its hole has turned from, #4725). -> { rows: the same array when nothing changed, held, says: the notice, or null }
export function noDipText(n, why) { const note = tr("No dip from alpha/beta ({n}): {why}.", { n, why: tr(why) }); return note; }
export function settledPicks(structure, { collars, survey, method }) {
  const by = new Map(), at = new Map((collars || []).map((c) => [c.hole_id, c]));
  for (const s of survey || []) { const l = by.get(s.hole_id); if (l) l.push(s); else by.set(s.hole_id, [s]); }
  const r = reorientAlphaBetaPicks(structure, (h) => at.get(h) || null, by, null, (c, s, d) => surveyAzimuthDipAt(c, s, d, method), { onlyHeld: true });
  return { rows: r.rows, held: r.held, says: r.held ? noDipText(r.held, r.fails.find((f) => Number.isFinite(f.row.dip)).why) : null };
}
