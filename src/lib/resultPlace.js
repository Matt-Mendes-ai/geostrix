// TASKS.csv #5805 — where a result of a section Report lies: its distance from the section at the result's own depth (a hole bends, so its collar may
// stand on the line and its result far from it), and its true width where Best intercepts was given the structure's dip and dip direction.
import { signedOffset } from "./sectionCorridor.js";
import { pointOnTrace } from "./desurvey.js";
import { trueWidthForIntercept } from "./trueWidth.js";

const EDGE = 0.75; // a result in the outer quarter of the corridor is marked

// row: { from, to, shownFrom, shownTo }; hole: { trace: [{ md, x, y, z }], world, noDirection }; plane: { dipDir, dip } | null; bent: a bent line, whose
// traces are unrolled (x along the line, y off it) -> { off (m, + away from the viewer), edge, width (m) | null }, null with no trace
export function resultPlace(row, hole, section, { plane = null, bent = null } = {}) {
  const trace = hole?.trace;
  if (!trace?.length || !section) return null;
  const p = pointOnTrace(trace, ((row.shownFrom ?? row.from) + (row.shownTo ?? row.to)) / 2), k = section.unitM || 1;
  const off = signedOffset(p.x, p.y, { x: section.ax, y: section.ay }, { x: section.bx, y: section.by });
  if (!Number.isFinite(off)) return null;
  // #5807: the width is read on the hole in the ground (`world`), as in Best intercepts. Unrolled, a hole outside a bend is squeezed onto the bend's one
  // distance and its direction is lost: 2.2 m was written for 12.9 m
  const ground = bent ? hole.world : trace;
  const width = !plane || hole.noDirection || !ground ? null : trueWidthForIntercept(ground, row.from, row.to, plane.dipDir, plane.dip)?.trueWidth ?? null;
  return { off: off * k, edge: section.corridor > 0 && Math.abs(off) > EDGE * section.corridor, width };
}
