// TASKS.csv #3159 — a planned hole's trace (lift / drift), moved verbatim out of holePlanning.js: the 3D view and the planned-hole
// checks draw planned holes at startup, and importing plannedTrace from holePlanning.js put the targeting solvers in the startup
// bundle. holePlanning.js re-exports these.
import { desurveyHole } from "./desurvey.js"; // TASKS.csv #524 — the deviated planned trace

const norm360 = (a) => ((a % 360) + 360) % 360;

// ---------------------------------------------------------------------------------------------
// TASKS.csv #524 — expected LIFT and DRIFT. A planned hole was a straight line, so pierce points on targets
// at depth were optimistic: Golden Triangle diamond holes commonly lift / drift 1-3°/100 m, and 2°/100 m of
// lift moves the toe of a 600 m -60° hole tens of metres. Per planned hole (user convention, ° per 100 m):
//   lift  > 0 : the hole FLATTENS with depth (dip -60 -> -58 over 100 m at lift 2)
//   drift > 0 : the azimuth turns CLOCKWISE with depth (right-hand drift)
// The trace is built from synthetic survey stations every `step` m through the same minimum-curvature desurvey
// a real hole uses.
// ---------------------------------------------------------------------------------------------
export const hasDeviation = (h) => (Number(h?.lift) || 0) !== 0 || (Number(h?.drift) || 0) !== 0 || h?.sections?.length > 0;

// survey rows in desurvey.js's INTERNAL convention (dip positive down) for a planned hole with lift / drift
export function deviationStations(hole, step = 10) {
  const L = Number(hole.length) > 0 ? Number(hole.length) : 300;
  if (hole.sections?.length) return sectionStations(hole, L, step);
  const lift = Number(hole.lift) || 0, drift = Number(hole.drift) || 0;
  const out = [];
  for (let md = 0; md < L + 1e-9; md = Math.min(L, md + step)) {
    const dipUser = Math.min(90, Math.max(-90, hole.dip + (lift * md) / 100)); // flattening = less negative
    out.push({ depth: md, azimuth: norm360(hole.azimuth + (drift * md) / 100), dip: -dipUser });
    if (md >= L) break;
  }
  return out;
}

// TASKS.csv #5232 phase 3 — `sections` [{ len m, dls deg/30 m, tf deg }]: each a circular arc of that dogleg toward the toolface it STARTS at (0 high side, 90 right, 180 low, 270 left;
// the bend stays in that plane), then straight to the hole's length. lib/sectionPlan.js (lazy) builds them for a target.
function sectionStations(hole, L, step) {
  const R = Math.PI / 180, dip = -hole.dip * R, az = hole.azimuth * R, out = [{ depth: 0, azimuth: norm360(hole.azimuth), dip: -hole.dip }];
  let t = [Math.sin(az) * Math.cos(dip), Math.cos(az) * Math.cos(dip), -Math.sin(dip)], md = 0;
  for (const s of hole.sections) {
    const len = Math.min(Number(s.len) || 0, L - md); if (len <= 0) continue;
    const up = Math.abs(t[2]) < 0.9987 ? [0, 0, 1] : [0, 1, 0], k = up[0] * t[0] + up[1] * t[1] + up[2] * t[2], h = up.map((v, i) => v - k * t[i]), hl = Math.hypot(...h);
    const hs = h.map((v) => v / hl), r = [t[1] * hs[2] - t[2] * hs[1], t[2] * hs[0] - t[0] * hs[2], t[0] * hs[1] - t[1] * hs[0]], tf = (Number(s.tf) || 0) * R;
    let u = hs.map((v, i) => Math.cos(tf) * v + Math.sin(tf) * r[i]); // the bend direction, turning with the hole
    const n = Math.max(1, Math.ceil(len / step)), ds = len / n, phi = ((Number(s.dls) || 0) * ds * R) / 30, c = Math.cos(phi), sn = Math.sin(phi);
    for (let i = 0; i < n; i++) {
      [t, u] = [t.map((v, j) => v * c + u[j] * sn), u.map((v, j) => v * c - t[j] * sn)];
      md += ds; out.push({ depth: md, azimuth: norm360(Math.atan2(t[0], t[1]) / R), dip: Math.asin(Math.max(-1, Math.min(1, -t[2]))) / R });
    }
  }
  if (md < L - 1e-9) out.push({ depth: L, azimuth: out[out.length - 1].azimuth, dip: out[out.length - 1].dip });
  return out;
}

// The one trace builder for a planned hole (3D view, exports, the targeting tools): straight without deviation —
// exactly the old behaviour — or minimum curvature through the deviation stations.
export function plannedTrace(hole) {
  if (!hasDeviation(hole)) return desurveyHole({ ...hole, dip: -hole.dip }, []);
  return desurveyHole({ ...hole, dip: -hole.dip }, deviationStations(hole), "minimumCurvature");
}
