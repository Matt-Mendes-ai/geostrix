// TASKS.csv #6082 — the ground between the collars for a tool that runs in a worker (Undrilled zones, the pit shell, the nested pits, the pit design).
// Each client used to send { x, y, z } alone, so the worker's own rules (collarGround.js) had nothing to read: a collar at 0 m on a plateau, or one given
// the import's median, was ground there while the pane said it was left out. One hand-off now, with what those rules read, for all the collars: the worker
// runs the same rules on the same facts, so its ground is the page's. A new worker that needs this ground takes both functions from here.
import { collarsLookUnderground, collarBenches, idwGround, surfaceCollars, typedUnderground } from "./collarGround.js";

export const MIN_REAL = 3; // collars: under this many left, once some are left out, there is no surface between them

// one collar, as the rules read it: hole_id (suspect is told per hole), its elevation and what the import said of it, its dip, and its type when that says underground
export const groundRow = (c) => ({ hole_id: c?.hole_id, x: c?.x, y: c?.y, z: c?.z, dip: c?.dip, zAssumed: c?.zAssumed, zSuspect: c?.zSuspect, attrs: typedUnderground(c) ? { "hole type": "UG" } : undefined });

// -> { collars, survey } to post. All the collars go: whether an elevation is suspect is judged against every other one, underground ones too. The survey: each
// hole's first dip (does it start upward?) and one upward dip, not its 100,000 stations.
export function groundForWorker(collars, survey) {
  const first = new Map(), up = new Map();
  for (const s of survey || []) {
    if (!Number.isFinite(s?.dip)) continue;
    const depth = Number.isFinite(s.depth) ? s.depth : 0, f = first.get(s.hole_id);
    if (!f || depth < f.depth) first.set(s.hole_id, { hole_id: s.hole_id, depth, dip: s.dip });
    if (s.dip < 0 && !up.has(s.hole_id)) up.set(s.hole_id, { hole_id: s.hole_id, depth, dip: s.dip });
  }
  for (const [id, f] of first) if (f.dip < 0) up.delete(id);
  return { collars: (collars || []).map(groundRow), survey: [...first.values(), ...up.values()] };
}

// whether the collars make a ground -> { why, underground, used, rows, real, of }. why: null (they do), "none" (no collar has coordinates), "underground" (#2276; the
// counts in `underground`), "few" (under MIN_REAL are left once the collars that are not ground are left out: underground ones, and those whose elevation is
// suspect or assumed). One or two collars with nothing left out are used, as before. used: the collars the ground is made of; rows: those with a real elevation, the higher ones beside a bench too; real of `of`: how many
export function collarVerdict(collars, survey) {
  const all = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z)), of = all.length;
  if (!of) return { why: "none", underground: null, used: [], rows: [], real: 0, of };
  const ug = collarsLookUnderground(collars, survey);
  if (ug.underground) return { why: "underground", underground: ug, used: [], rows: [], real: 0, of };
  const b = collarBenches(surfaceCollars(collars, survey)), real = b.real.length, few = real < MIN_REAL && real < of;
  return { why: few ? "few" : null, underground: null, used: few ? [] : b.kept, rows: b.real, real, of };
}
// -> the verdict and at(x, y) -> elevation, null when they make none
export function collarSurface(collars, survey) {
  const v = collarVerdict(collars, survey);
  return { ...v, at: v.why ? null : idwGround(v.used) };
}
