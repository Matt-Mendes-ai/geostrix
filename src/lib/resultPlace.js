// TASKS.csv #5805 — where a result of a section Report lies: its distance from the section at the result's own depth (a hole bends, so its collar may
// stand on the line and its result far from it), and its true width where Best intercepts was given the structure's dip and dip direction.
import { signedOffset } from "./sectionCorridor.js";
import { pointOnTrace } from "./desurvey.js";
import { trueWidthForIntercept } from "./trueWidth.js";

const EDGE = 0.75; // a result in the outer quarter of the corridor is marked

// row: { from, to, shownFrom, shownTo }; hole: { trace: [{ md, x, y, z }], breaks, noDirection }; plane: { dipDir, dip } | null; bent: { bends, azimuths }
// of a bent line, whose traces are unrolled (x along the line, y off it) -> { off (m, + away from the viewer), edge, width (m) | null }, null with no trace
export function resultPlace(row, hole, section, { plane = null, bent = null } = {}) {
  const trace = hole?.trace;
  if (!trace?.length || !section) return null;
  const p = pointOnTrace(trace, ((row.shownFrom ?? row.from) + (row.shownTo ?? row.to)) / 2), k = section.unitM || 1;
  const off = signedOffset(p.x, p.y, { x: section.ax, y: section.ay }, { x: section.bx, y: section.by });
  if (!Number.isFinite(off)) return null;
  // each leg of a bent line is drawn as if it ran east: the structure is turned with it, and a result across a bend has no one direction
  const leg = bent ? bent.azimuths[bent.bends.filter((d) => d <= p.x).length] : 90;
  const across = (hole.breaks || []).some((md) => md >= row.from && md <= row.to);
  const width = !plane || hole.noDirection || across ? null : trueWidthForIntercept(trace, row.from, row.to, plane.dipDir + 90 - leg, plane.dip)?.trueWidth ?? null;
  return { off: off * k, edge: section.corridor > 0 && Math.abs(off) > EDGE * section.corridor, width };
}
