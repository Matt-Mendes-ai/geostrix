// TASKS.csv #5303 (Adnan Afa, via LinkedIn: when two interpretations fit the same sparse drillhole data, where would the next hole best tell them apart;
// docs/model-interpretations.md section 6; Matt's decisions 2026-12-21: score = disagreement per metre drilled, per dollar when drilling rates are set, equal
// weights and no payoff inputs, two interpretations at a time). Pure; run in the drill planner's worker (drillPlanner.worker.js, kind "decide"), never at startup.
//
// For a candidate hole (the planner's own, unchanged: program.js padsFromCollars / candidateHoles) sample both interpretations every STEP_M down the trace:
//   d(s) = 1/2 * sum over units k of |P_A(k, s) - P_B(k, s)|          (the total variation distance)
// With one solved model each (the compact unit block of #5301b) P is 1 for the model's unit and 0 for the rest, so d is 1 where they disagree and 0 where they agree;
// with a sensitivity ensemble each (#757: the P(unit) block models) d is the real chance that a log at that depth tells them apart. Units are matched BY NAME.
//   A sample disagrees when d >= DISAGREE (0.5). Only runs of disagreeing samples at least max(10 m, 2 cells) long count: a shorter one is a contact shift logging precision
//   would not settle.
//   score = (the sum of d x step over the counted runs) / the hole's cost: per metre drilled, or per dollar when rates are set (holeCost, as the planner's rules).
//   decidesBy = the end of the first counted run: a hole can stop a little past it.
// One interpretation (#5303b): entropyScoreHole sums the ensemble's entropy H (bits) x step down the trace over the same cost: drill where the geology is most uncertain.
import { holeCost } from "./program.js";
import { buildVoxelLookup } from "../voxelSample.js"; // #5495

export const STEP_M = 2; // the probable-grade prediction's step (holePrediction.js)
export const MIN_RUN_M = 10;
export const DISAGREE = 0.5;

// ---- samplers: at(x, y, z) -> a unit name or null; dist(x, y, z) -> [[name, p]] or null (null: no information there, e.g. outside the model's box)
// an interpretation's block as interpretations.js unitBlockOf gives it (#5302, the one reader): { dims, origin (world low corner), cell: [dx, dy, dz], units, codes (x slowest, z fastest; 0 = no unit) }.
// Each interpretation keeps its own grid: both are sampled at the trace's points, neither is resampled onto the other.
export function blockSampler(b) {
  const [nx, ny, nz] = b.dims, [dx, dy, dz] = b.cell, o = b.origin;
  const cellOf = (v, n) => (Math.abs(v - n) < 1e-9 ? n - 1 : Math.floor(v)); // TASKS.csv #6097 — the box's upper faces are in it: a collar right on its top is not "not modelled"
  const at = (x, y, z) => {
    const i = cellOf((x - o.x) / dx, nx), j = cellOf((y - o.y) / dy, ny), k = cellOf((z - o.z) / dz, nz);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return null;
    const id = b.codes[(i * ny + j) * nz + k];
    return id > 0 ? b.units?.[id - 1] ?? null : null;
  };
  return { at, dist: (x, y, z) => { const n = at(x, y, z); return n == null ? null : [[n, 1]]; }, cell: Math.max(dx, dy, dz) };
}

// block-model cells [{ x, y, z, dx, dy, dz, value }] (world centres, sparse: an absent cell is 0) -> a lookup of the value at a point. The grid is the first cell's.
function cellIndex(cells, origin) {
  const c0 = cells[0], o = origin || { x: 0, y: 0, z: 0 };
  if (cells.some((c) => c.dx !== c0.dx || c.dy !== c0.dy || c.dz !== c0.dz)) { // TASKS.csv #5495 — sub-blocks: the block that holds the point, not the first block's grid
    const { find } = buildVoxelLookup(cells);
    return { get: (x, y, z) => find(x - o.x, y - o.y, z - o.z)?.value, cell: cells.reduce((m, c) => Math.max(m, c.dx, c.dy, c.dz), 0) };
  }
  const g = { x: o.x + c0.x - c0.dx / 2, y: o.y + c0.y - c0.dy / 2, z: o.z + c0.z - c0.dz / 2, dx: c0.dx, dy: c0.dy, dz: c0.dz };
  const key = (i, j, k) => i + 4096 + 8192 * (j + 4096 + 8192 * (k + 4096));
  const map = new Map();
  for (const c of cells) map.set(key(Math.round((o.x + c.x - g.x) / g.dx - 0.5), Math.round((o.y + c.y - g.y) / g.dy - 0.5), Math.round((o.z + c.z - g.z) / g.dz - 0.5)), c.value);
  return { get: (x, y, z) => map.get(key(Math.floor((x - g.x) / g.dx), Math.floor((y - g.y) / g.dy), Math.floor((z - g.z) / g.dz))), cell: Math.max(g.dx, g.dy, g.dz) };
}
// the ensemble's entropy block model (#757): value(x, y, z) in bits (0 where the cell is absent)
export function cellsSampler(cells, origin) {
  if (!cells?.length) return { value: () => 0, cell: 0 };
  const ix = cellIndex(cells, origin);
  return { value: (x, y, z) => ix.get(x, y, z) ?? 0, cell: ix.cell };
}
// the ensemble's P(unit) block models: [{ label, cells }] -> dist(x, y, z) over the labels (null where no model has a cell: outside the box)
export function ensembleSampler(models, origin) {
  const ixs = models.filter((m) => m.cells?.length).map((m) => ({ label: m.label, ix: cellIndex(m.cells, origin) }));
  return {
    dist: (x, y, z) => {
      const out = []; let any = false;
      for (const { label, ix } of ixs) { const p = ix.get(x, y, z); if (p != null) any = true; if (p > 0) out.push([label, p]); }
      return any ? out : null;
    },
    cell: ixs.reduce((c, m) => Math.max(c, m.ix.cell), 0),
  };
}

// 1/2 * sum |P_A - P_B| over the units of either; null (no information) on either side is 0
export function tvDistance(a, b) {
  if (!a || !b) return 0;
  const m = new Map();
  for (const [k, p] of a) m.set(k, p);
  let d = 0;
  for (const [k, p] of b) { d += Math.abs((m.get(k) || 0) - p); m.delete(k); }
  for (const p of m.values()) d += p;
  return d / 2;
}

// the point `md` m down a trace [{ md, x, y, z }] (linear between stations; a trace is dense, about 3 m)
function pointAt(trace, md, hint) {
  let i = hint.i;
  while (i < trace.length - 2 && trace[i + 1].md < md) i++;
  hint.i = i;
  const p = trace[i], q = trace[Math.min(i + 1, trace.length - 1)], span = q.md - p.md, t = span > 0 ? Math.min(1, Math.max(0, (md - p.md) / span)) : 0;
  return [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t];
}
const lengthOf = (hole) => Number(hole.length) > 0 ? Number(hole.length) : hole.trace?.[hole.trace.length - 1]?.md || 0;

// TASKS.csv #6098, #6099 — a sample stands for the step below it, and at the toe only for what is left of the hole
const metresAt = (md, step, length) => Math.max(0, Math.min(step, length - md));

// every `step` m down the hole: { md, d, a, b } (a, b: the unit each interpretation has there, the likeliest one for an ensemble)
export function profileHole(hole, A, B, { step = STEP_M } = {}) {
  const L = lengthOf(hole), hint = { i: 0 }, samples = [];
  const top = (dist) => (dist && dist.length ? dist.reduce((m, e) => (e[1] > m[1] ? e : m))[0] : null);
  for (let md = 0; md <= L + 1e-9; md += step) {
    const [x, y, z] = pointAt(hole.trace, md, hint), da = A.dist(x, y, z), db = B.dist(x, y, z);
    samples.push({ md, d: tvDistance(da, db), a: top(da), b: top(db) });
  }
  return { samples, length: L, step };
}

// runs of disagreeing samples at least minRun long -> [{ from, to }] (md; `to` is the end of the last sample's step)
export function countedRuns(prof, minRun) {
  const runs = []; let from = null, last = null;
  const close = () => { // cut to the hole first, then held to the limit: 8 m at the toe passed as 10
    const to = from == null ? 0 : last + metresAt(last, prof.step, prof.length);
    if (from != null && to - from >= minRun - 1e-9) runs.push({ from, to });
    from = null;
  };
  for (const s of prof.samples) {
    if (s.d >= DISAGREE) { if (from == null) from = s.md; last = s.md; } else close();
  }
  close();
  return runs;
}

const minRunOf = (A, B) => Math.max(MIN_RUN_M, 2 * Math.max(A.cell || 0, B.cell || 0));
// -> { id, score, metres, cost, money, runs, decidesBy (null when nothing counts), length }
export function scoreHole(hole, A, B, { step = STEP_M, rates = null, type = "" } = {}) {
  const prof = profileHole(hole, A, B, { step }), runs = countedRuns(prof, minRunOf(A, B));
  const inRun = (md) => runs.some((r) => md >= r.from - 1e-9 && md < r.to - 1e-9);
  let metres = 0;
  for (const s of prof.samples) if (inRun(s.md)) metres += s.d * metresAt(s.md, step, prof.length);
  const { cost, money } = holeCost({ length: prof.length }, rates, { type });
  return { id: hole.id, score: cost > 0 ? metres / cost : 0, metres, cost, money, runs, decidesBy: runs.length ? runs[0].to : null, length: prof.length, prof };
}

// the unit column of one side: [{ name, from, to }] from the profile's samples; key "a" or "b". name null: the model has nothing there (outside its box, or a
// cell with no unit). TASKS.csv #6097 — such a stretch was left out, so the unit above it was written down to the next one, or to the hole's end
export function unitColumn(prof, key) {
  const out = [];
  for (const s of prof.samples) {
    const name = s[key] ?? null;
    if (s.md >= prof.length - 1e-9 && out.length) break; // the toe itself: no metre of the hole is below it
    const last = out[out.length - 1];
    if (last && last.name === name) continue;
    if (last) last.to = s.md;
    out.push({ name, from: s.md, to: prof.length });
  }
  return out;
}
export const NOT_MODELLED = "not modelled"; // the notes' English; the card says it in the page's language
export const columnText = (col, none = NOT_MODELLED) => col.map((r) => `${r.name ?? none} ${Math.round(r.from)}-${Math.round(r.to)}`).join(", ");

// the best holes: scored, only those that decide something, best first -> [{ id, score, metres, decidesBy, runs, length, money, a: text, b: text, columns: { a, b } }]
export function rankHoles(candidates, A, B, { top = 5, step = STEP_M, rates = null, type = "" } = {}) {
  const rows = [];
  for (const c of candidates) {
    const r = scoreHole(c, A, B, { step, rates, type });
    if (r.score > 0) rows.push(r);
  }
  rows.sort((p, q) => q.score - p.score || p.id.localeCompare(q.id));
  return rows.slice(0, top).map((r) => { const { prof, ...rest } = r, a = unitColumn(prof, "a"), b = unitColumn(prof, "b"); return { ...rest, a: columnText(a), b: columnText(b), columns: { a, b } }; });
}

// ---- #5303b: one interpretation. H: cellsSampler of the entropy block model. -> { id, score (bits x m per cost), metres (bits x m), peakMd (the most uncertain depth), cost, money, length }
export function entropyScoreHole(hole, H, { step = STEP_M, rates = null, type = "" } = {}) {
  const L = lengthOf(hole), hint = { i: 0 };
  let sum = 0, peak = 0, peakMd = null;
  for (let md = 0; md <= L + 1e-9; md += step) {
    const [x, y, z] = pointAt(hole.trace, md, hint), h = H.value(x, y, z);
    sum += h * metresAt(md, step, L); // one step too many made 1 bit everywhere 1.02 bits per metre
    if (h > peak) { peak = h; peakMd = md; }
  }
  const { cost, money } = holeCost({ length: L }, rates, { type });
  return { id: hole.id, score: cost > 0 ? sum / cost : 0, metres: sum, peakMd, cost, money, length: L };
}
export function rankEntropy(candidates, H, { top = 5, step = STEP_M, rates = null, type = "" } = {}) {
  const rows = candidates.map((c) => entropyScoreHole(c, H, { step, rates, type })).filter((r) => r.score > 0);
  rows.sort((p, q) => q.score - p.score || p.id.localeCompare(q.id));
  return rows.slice(0, top);
}

// the worker's job { kind: "decide", mode: "pair" | "entropy", a, b, candidates, opts: { top, step, rates, type } }; a and b are sampler specs (plain data):
//   { type: "block", block }  a stored unit block, unpacked      { type: "ensemble", models: [{ label, cells }] }  the P(unit) block models      { type: "cells", cells }  the entropy model
const samplerOf = (s) => (s.type === "block" ? blockSampler(s.block) : s.type === "ensemble" ? ensembleSampler(s.models, s.origin) : cellsSampler(s.cells, s.origin));
// nothing found: "same" (the models agree wherever both reach), "uncovered" (no hole has a run long enough to count where both reach, so nothing was compared) or,
// for one model, "certain" (its cells at 0 bits are not stored, so a hole outside its box looks the same). TASKS.csv #6100 — "None decides." read as if the ground were known.
export function decideJob(job) {
  const rows = decide(job);
  if (rows.length) return { rows, none: null };
  if (job.mode === "entropy") return { rows, none: "certain" };
  const A = samplerOf(job.a), B = samplerOf(job.b), step = job.opts?.step || STEP_M, both = { cell: 0, dist: (x, y, z) => (A.dist(x, y, z)?.length && B.dist(x, y, z)?.length ? [["both", 1]] : null) }, any = { cell: 0, dist: () => [["any", 1]] };
  const reached = job.candidates.some((c) => countedRuns(profileHole(c, both, any, { step }), minRunOf(A, B)).length > 0);
  return { rows, none: reached ? "same" : "uncovered" };
}
export function decide(job) {
  const o = job.opts || {};
  if (job.mode === "entropy") return rankEntropy(job.candidates, samplerOf(job.a), o);
  return rankHoles(job.candidates, samplerOf(job.a), samplerOf(job.b), o);
}
