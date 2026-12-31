// TASKS.csv #6082 — the ground between the collars for a tool that runs in a worker (Undrilled zones, the pit shell, the nested pits, the pit design).
// Each client used to send { x, y, z } alone, so the worker's own rules (collarGround.js) had nothing to read: a collar at 0 m on a plateau, or one given
// the import's median, was ground there while the pane said it was left out. One hand-off now, with what those rules read, for all the collars: the worker
// runs the same rules on the same facts, so its ground is the page's. A new worker that needs this ground takes both functions from here.
import { BENCH_PLAN_M, collarsLookUnderground, collarBenches, idwGround, surfaceCollars, typedUnderground } from "./collarGround.js";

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

// TASKS.csv #6082 (Matt's side, 2026-12-30) — an elevation TYPED at import for a file with none ("fixed", #4085) is the person's word for where the ground is; the
// import's median and 0 m are nobody's. With MIN_REAL real collars the typed ones are left out like those. With fewer, the typed ones are the ground, together with
// the one or two real ones: each real collar rules at its own place (a typed one within BENCH_PLAN_M of it is left out). With no cut instead, the air above the
// ground would come back as undrilled rock. Median, 0 m and suspect elevations never make it.
const isTyped = (c) => c.zAssumed === "fixed" && !c.zSuspect && Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z);

// whether the collars make a ground -> { why, underground, used, rows, real, typed, of, left }. why: null (they do), "none" (no collar has coordinates), "underground" (#2276; the
// counts in `underground`), "few" (under MIN_REAL are left once the collars that are not ground are left out: underground ones, and those whose elevation is
// suspect or assumed, and no typed ones make up for them). One or two collars with nothing left out are used, as before. used: the collars the ground is made of; rows: those it can be made of, the higher ones beside a bench too; real of `of`: how many are real; typed: how many
// of `rows` are typed; left: [{ hole_id, z, why }] left out for their elevation
export function collarVerdict(collars, survey) {
  const all = (collars || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y) && Number.isFinite(c?.z)), of = all.length;
  if (!of) return { why: "none", underground: null, used: [], rows: [], real: 0, typed: 0, of, left: [] };
  const ug = collarsLookUnderground(collars, survey);
  if (ug.underground) return { why: "underground", underground: ug, used: [], rows: [], real: 0, typed: 0, of, left: [] };
  const surf = surfaceCollars(collars, survey), b = collarBenches(surf), real = b.real.length;
  if (real >= MIN_REAL || real === of) return { why: null, underground: null, used: b.kept, rows: b.real, real, typed: 0, of, left: b.untrusted };
  const typed = surf.filter(isTyped), rows = [...b.real, ...typed], left = b.unreal.filter((u) => u.why !== "assumed" || !typed.some((c) => c.hole_id === u.hole_id));
  if (!typed.length || (rows.length < MIN_REAL && rows.length < of)) return { why: "few", underground: null, used: [], rows: [], real: rows.length, typed: 0, of, left };
  const beside = (c) => b.real.some((r) => Math.hypot(r.x - c.x, r.y - c.y) <= BENCH_PLAN_M), alone = typed.filter((c) => !beside(c));
  return { why: null, underground: null, used: [...(real ? b.kept : []), ...collarBenches(alone).kept], rows, real, typed: typed.length, of, left };
}
// -> the verdict and at(x, y) -> elevation, null when they make none
export function collarSurface(collars, survey) {
  const v = collarVerdict(collars, survey);
  return { ...v, at: v.why ? null : idwGround(v.used) };
}

// TASKS.csv #6111 (Matt, 2026-12-30) — which ground a run cut its air with, for the record of what it made (a saved solid did not say). From the run, not from what is loaded
// later: terrain, the terrain it had; verdict, collarVerdict's when it had none; noGround, the share of the unit's blocks (0 to 1) the terrain gives no elevation for.
// -> { from: "terrain", name?, noTerrainPct? } | { from: "collars", real, of, typed? } | { from: "none", real?, of? (too few real ones), why?: "underground" }
export function groundRecord(terrain, verdict, noGround = 0) {
  if (terrain) return { from: "terrain", ...(terrain.name ? { name: terrain.name } : {}), ...(noGround > 0 ? { noTerrainPct: +(100 * noGround).toFixed(1) || 0.1 } : {}) };
  const { why = "none", real = 0, typed = 0, of = 0 } = verdict || {};
  if (!why) return { from: "collars", real, of, ...(typed ? { typed } : {}) };
  return { from: "none", ...(why === "few" ? { real, of } : why === "underground" ? { why } : {}) };
}
