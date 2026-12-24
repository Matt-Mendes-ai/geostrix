// TASKS.csv #230 — true (structure-corrected) width for reported intercepts. Raised independently by
// three of the five specialist audits, and the last substantive open piece of that row: intercept
// reports have always quoted DOWNHOLE length, which overstates real thickness by 1/|cos θ| whenever
// the hole isn't drilled perpendicular to the mineralized structure. That's not a rounding detail —
// a hole cutting a vein at 30° off-perpendicular reports ~15% too thick; at 60° off it reports
// DOUBLE. Quoting downhole width as if it were true width is one of the classic ways a resource
// estimate gets inflated, so this matters for exactly the reporting GeoStrix is used for.
//
// THE FORMULA, and why it's this one:
//   trueWidth = downholeLength × |ĥ · n̂|   (on a curved hole ĥ is the step per drilled metre, #5023)
// where ĥ is the unit vector along the drillhole through the intercept and n̂ is the unit NORMAL
// (pole) to the mineralized structure. Sanity-checked at both limits before being written:
//   - hole drilled exactly perpendicular to the structure → ĥ is parallel to n̂ → |ĥ·n̂| = 1 →
//     trueWidth == downholeLength (the best case: the hole measures the structure's real thickness).
//   - hole lying exactly IN the plane of the structure → ĥ ⊥ n̂ → |ĥ·n̂| = 0 → trueWidth = 0
//     (a grazing hole "sees" enormous apparent width across essentially no true thickness).
// Equivalently this is downholeLength × sin(acute angle between hole and plane), the form some
// textbooks quote — identical, since the angle to the plane is the complement of the angle to its
// normal. The absolute value is required because ĥ and n̂ each have an arbitrary sign (a hole can be
// traversed either way, and a plane's pole points to either hemisphere); only the ACUTE angle between
// the hole and the structure is physically meaningful here.
//
// Both vectors are built in the same east/north/up frame: desurveyHole returns world
// {x = easting, y = northing, z = elevation}, and stereonet.js's trendPlungeToVec uses that identical
// convention, so the dot product is directly meaningful with no frame conversion.
import { poleTrendPlunge, trendPlungeToVec } from "./stereonet.js";
import { desurveyHole, pointOnTrace, stationLeftOut } from "./desurvey.js";
import { t } from "./i18n.js";

// The hole's advance per drilled metre ACROSS a specific intercept: the straight step from its top to its bottom (not a tangent at one point),
// divided by the metres drilled between them. TASKS.csv #5023: not the unit chord — on a curved hole the chord is shorter than the drilled
// length, and |unit chord . n| x drilled gave 5.6 m for two contacts 4 m apart. So |this . n| x drilled length is the distance between the
// contacts along the normal; its length is 1 on a straight stretch and less on a bend. Past the trace's ends only the part on it is read.
export function holeDirectionOverInterval(trace, fromMD, toMD) {
  if (!trace || trace.length < 2 || !(toMD > fromMD)) return null;
  const t0 = Math.max(fromMD, trace[0].md), t1 = Math.min(toMD, trace[trace.length - 1].md);
  if (!(t1 - t0 > 1e-9)) return null;
  const a = pointOnTrace(trace, t0);
  const b = pointOnTrace(trace, t1);
  if (!a || !b) return null;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  if (!(Math.hypot(dx, dy, dz) > 1e-9)) return null;
  return { x: dx / (t1 - t0), y: dy / (t1 - t0), z: dz / (t1 - t0) };
}

// The dimensionless correction factor |ĥ · n̂| in [0,1]. Returned separately from the width itself so
// callers can surface it directly — a geologist reading a report wants to see HOW oblique the
// intersection was, not just the corrected number (a factor near 1 means a well-oriented hole; a
// factor near 0 means the reported width is nearly meaningless and the hole barely clipped the
// structure).
export function trueWidthFactor(holeDir, structureDipDirDeg, structureDipDeg) {
  if (!holeDir) return null;
  if (!Number.isFinite(structureDipDirDeg) || !Number.isFinite(structureDipDeg)) return null;
  const { trend, plunge } = poleTrendPlunge(structureDipDirDeg, structureDipDeg);
  const n = trendPlungeToVec(trend, plunge);
  const dot = holeDir.x * n.x + holeDir.y * n.y + holeDir.z * n.z;
  return Math.min(1, Math.abs(dot));
}

// TASKS.csv #5563 / #5566 — the traces as the width tools read them, one rule for Best intercepts and the Mining width table. A trace is marked
// when its hole has no direction (no survey, and no usable azimuth / dip on the collar: it is only drawn vertical) or no length.
export function widthTraces(collars, survey, method) {
  const byHole = new Map();
  for (const s of survey || []) { if (!byHole.has(s.hole_id)) byHole.set(s.hole_id, []); byHole.get(s.hole_id).push(s); }
  const out = new Map();
  for (const c of collars || []) {
    const stations = byHole.get(c.hole_id) || [];
    let trace;
    try { trace = desurveyHole(c, stations, method); } catch (_) { continue; } // no trace for it
    if (!trace.length) continue;
    if (!stations.some((s) => !stationLeftOut(s)) && stationLeftOut({ depth: 0, azimuth: c.azimuth, dip: c.dip })) trace.noDirection = true;
    if (!(Number(c.length) > 0)) trace.noLength = true;
    out.set(c.hole_id, trace);
  }
  return out;
}

// why no true width can be given down to toMD: "direction", "past" (past the end of the hole, by more than the half metre Data QC allows),
// "end" (the same for a hole with no length: its trace ends at the last station, or at the length assumed), else null
export function noTrueWidth(trace, toMD) {
  if (!trace?.length) return null;
  if (trace.noDirection) return "direction";
  if (!(toMD > trace[trace.length - 1].md + 0.5)) return null;
  return trace.noLength ? "end" : "past";
}

// the reason as the cell's tooltip, or undefined
export function noTrueWidthText(trace, toMD) {
  const why = noTrueWidth(trace, toMD);
  if (why === "direction") return t("No survey, azimuth or dip");
  if (why === "past") return t("Past the end of the hole");
  return why === "end" ? t("No hole length: the trace ends at {m} m", { m: Math.round(trace[trace.length - 1].md * 10) / 10 }) : undefined;
}

// Convenience for the reporting path: returns { factor, trueWidth } or null when the geometry can't
// be resolved (hole not found / past its end / degenerate interval). Deliberately returns null rather
// than silently falling back to the downhole length — a report column showing the UNCORRECTED number
// under a "True width" heading would be worse than showing nothing.
export function trueWidthForIntercept(trace, fromMD, toMD, structureDipDirDeg, structureDipDeg) {
  if (noTrueWidth(trace, toMD)) return null;
  const dir = holeDirectionOverInterval(trace, fromMD, toMD);
  const factor = trueWidthFactor(dir, structureDipDirDeg, structureDipDeg);
  if (factor == null) return null;
  return { factor, trueWidth: (toMD - fromMD) * factor };
}
