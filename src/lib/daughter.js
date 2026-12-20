// TASKS.csv #5232 phase 2 — daughter holes. Lazy (import("./daughter.js")): nothing here is in the startup bundle (test/daughter5232 pins it).
// A daughter is a normal planned hole whose collar is the KICK-OFF point on its parent's trace: { parentId, kickoffMd, tol, maxDls } plus the x, y, z, azimuth, dip that
// refreshDaughters() derives. The trace, the 3D line, the sections, the checks, the export and the tracking therefore work on it unchanged. The parent's trace is the
// linked drilled hole's (desurvey, to its last survey) when the parent has one reaching the kick-off depth, otherwise the plan (plannedTrace).
// Planned dip is negative down (the user's convention); the drilled survey's is positive down (desurvey.js).
import { desurveyHole } from "./desurvey.js";
import { plannedTrace } from "./plannedTrace.js";
import { bendTo } from "./dirTrack.js";
import { daughtersOrder } from "./plannedNest.js";
export { daughtersOrder };

const DEG = 180 / Math.PI;
const norm360 = (a) => ((a % 360) + 360) % 360;
const SAME = 1e-6;

// the point and direction on a trace [{md,x,y,z}] at md (clamped to its ends): { x, y, z, azimuth, dip (negative down), dir, md }
function stateAt(pts, md) {
  const n = pts.length;
  if (n < 2) return null;
  const m = Math.min(Math.max(md, pts[0].md), pts[n - 1].md);
  let i = 1;
  while (i < n - 1 && pts[i].md < m) i++;
  const a = pts[i - 1], b = pts[i], span = b.md - a.md, f = span > 0 ? (m - a.md) / span : 0;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1;
  const dir = { x: dx / l, y: dy / l, z: dz / l };
  return { md: m, x: a.x + dx * f, y: a.y + dy * f, z: a.z + dz * f, azimuth: norm360(Math.atan2(dir.x, dir.y) * DEG), dip: Math.asin(Math.max(-1, Math.min(1, dir.z))) * DEG, dir };
}

// the collar a daughter kicking off at `md` has: { x, y, z, azimuth, dip }
export function daughterCollar(pts, md) {
  const s = stateAt(pts, md);
  return s ? { x: s.x, y: s.y, z: s.z, azimuth: s.azimuth, dip: s.dip } : null;
}

// the parent's trace to use for a kick-off at md
function parentTrace(parent, md, ctx = {}) {
  const id = parent.asDrilledHoleId;
  if (id) {
    const collar = (ctx.collars || []).find((c) => c.hole_id === id);
    const rows = (ctx.survey || []).filter((s) => s.hole_id === id).map((s) => ({ depth: Number(s.depth), azimuth: Number(s.azimuth), dip: Number(s.dip) })).filter((s) => [s.depth, s.azimuth, s.dip].every(Number.isFinite)).sort((a, b) => a.depth - b.depth);
    if (collar && rows.length && rows[rows.length - 1].depth > 0) {
      const tr = desurveyHole({ ...collar, length: undefined }, rows, ctx.method);
      if (tr.length > 1 && tr[tr.length - 1].md >= md - 1e-9) return tr;
    }
  }
  return plannedTrace(parent);
}

// patches [[id, { x, y, z, azimuth, dip }]] for the daughters whose collar no longer sits on their parent (the parent was edited, or a survey arrived); [] when settled
export function refreshDaughters(holes, ctx = {}) {
  const work = new Map(holes.map((h) => [h.id, h]));
  const patches = [];
  const reached = new Set();
  for (const h of daughtersOrder(holes)) {
    if (!h.parentId) { reached.add(h.id); continue; }
    const parent = work.get(h.parentId);
    if (!parent || !reached.has(parent.id) || !(Number(h.kickoffMd) >= 0)) continue; // an orphan, or a hole in a loop of parents
    reached.add(h.id);
    const c = daughterCollar(parentTrace(parent, Number(h.kickoffMd), ctx), Number(h.kickoffMd));
    if (!c) continue;
    const cur = work.get(h.id);
    const d = Math.abs(((c.azimuth - norm360(Number(cur.azimuth) || 0) + 540) % 360) - 180);
    if (Math.abs(c.x - cur.x) < SAME && Math.abs(c.y - cur.y) < SAME && Math.abs(c.z - cur.z) < SAME && d < SAME && Math.abs(c.dip - cur.dip) < SAME) continue;
    work.set(h.id, { ...cur, ...c });
    patches.push([h.id, c]);
  }
  return patches;
}

// the new daughter (no id: the store gives it) kicking off at md on `parent`; tol and maxDls default to the parent's
export function branchOff(parent, md, { holes = [], tol, maxDls, length, collars, survey, method } = {}) {
  const at = Math.max(0, Number(md) || 0);
  const c = daughterCollar(parentTrace(parent, at, { collars, survey, method }), at);
  const n = holes.filter((h) => h.parentId === parent.id).length + 1;
  const t = Number(tol) > 0 ? Number(tol) : Number(parent.tol) > 0 ? Number(parent.tol) : undefined;
  const m = Number(maxDls) > 0 ? Number(maxDls) : Number(parent.maxDls) > 0 ? Number(parent.maxDls) : undefined;
  const out = { name: `${parent.name || "Hole"}-${n}`, ...c, length: Number(length) > 0 ? Number(length) : Math.max(50, Math.round((Number(parent.length) || 300) - at)), parentId: parent.id, kickoffMd: at, type: parent.type };
  if (t) out.tol = t;
  if (m) out.maxDls = m;
  if (out.type === undefined) delete out.type;
  return out;
}

// Where on the parent could a daughter kick off and still reach the target with one bend inside maxDls? Scans every `step` m from `from` to the trace's end.
// -> { range: [shallowest, deepest] feasible md or null, first: the shallowest feasible { md, dls, toolface } or null, best: the gentlest bend anywhere { md, dls, toolface } or null }
export function adviseKickoff(pts, target, maxDls, { from = 0, step = 3 } = {}) {
  const limit = Number(maxDls) > 0 ? Number(maxDls) : null;
  const end = pts.length ? pts[pts.length - 1].md : 0;
  let first = null, last = null, best = null;
  for (let md = Math.max(0, from); md <= end + 1e-9; md += step) {
    const s = stateAt(pts, md);
    if (!s) break;
    const b = bendTo(s, s.dir, target);
    if (!b.feasible) continue;
    const r = { md, dls: b.dls, toolface: b.toolface };
    if (!best || r.dls < best.dls - 1e-12) best = r;
    if (!limit || r.dls <= limit) { if (!first) first = r; last = r; }
  }
  return { range: first ? [first.md, last.md] : null, first, best };
}

// the advice for a hole with a target: where on it (its linked drilled trace, else the plan) a daughter could kick off -> adviseKickoff's result, or null without a target
export function adviseFor(parent, ctx = {}) {
  const T = parent?.target;
  if (!T || ![T.x, T.y, T.z].every((v) => v !== null && v !== "" && Number.isFinite(Number(v)))) return null;
  return adviseKickoff(parentTrace(parent, 0, ctx), { x: Number(T.x), y: Number(T.y), z: Number(T.z) }, parent.maxDls);
}
