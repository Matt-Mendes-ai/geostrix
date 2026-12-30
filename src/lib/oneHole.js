// TASKS.csv #6055 — Grade-tonnage's one-hole check: at each cut-off, the hole whose samples give the most metal in the blocks counted there, and what is left
// when the estimate is made again without that hole (same blocks, search, variogram and limits). It does not say the hole is wrong: it says how far the figure
// leans on it. Only the holes named were left out, so another may matter more. Runs from an Estimation result, whose samples a saved model does not keep;
// the figures stay with the model (params.oneHoleCheck). runEstimation is handed in: this file is pure.
import { blockVolume, surrounded } from "./gradeTonnage.js";

export const ONE_HOLE_DROP = 20; // % of the metal: a fall of this much is marked

// a block's number in the run's grid: the same blocks, whatever samples made them
export const blockNumber = ({ bounds: b, cellSize: s }, { nx, ny }) => (c) => Math.round((c.x - b.xmin) / s.dx - 0.5) + nx * (Math.round((c.y - b.ymin) / s.dy - 0.5) + ny * Math.round((c.z - b.zmin) / s.dz - 0.5));

// parts: estimateBlockModel's byHole ({ holes, start, hole, part }: per block, in order, the share of its metal from each hole); rowOf: a cell's row in it.
// -> per cut-off { cutoff, hole, share } (hole null: no metal there). A block counts as it does in the table: its volume (its share inside a solid) x density
export function holesWithMost(cells, { cutoffs, parts, rowOf, interpolatedOnly = false, densityOf = null }) {
  const list = cells.filter((c) => Number.isFinite(c.value) && (!interpolatedOnly || surrounded(c))).sort((a, b) => b.value - a.value), sum = new Float64Array(parts.holes.length);
  let k = 0, all = 0;
  return [...cutoffs].sort((a, b) => b - a).map((cutoff) => {
    for (; k < list.length && list[k].value >= cutoff; k++) {
      const c = list[k], rho = densityOf ? densityOf(c) : 1, m = Math.max(0, c.value) * blockVolume(c) * (rho > 0 ? rho : 0), r = rowOf(c);
      if (!(m > 0)) continue;
      all += m;
      if (r != null) for (let i = parts.start[r]; i < parts.start[r + 1]; i++) sum[parts.hole[i]] += m * parts.part[i];
    }
    let top = -1; for (let h = 0; h < sum.length; h++) if (sum[h] > 0 && (top < 0 || sum[h] > sum[top])) top = h;
    return top < 0 ? { cutoff, hole: null, share: null } : { cutoff, hole: parts.holes[top], share: sum[top] / all };
  }).reverse();
}

// a run without one hole, kept small: the blocks the limits leave, as columns
const pack = (cells) => { const f = (k) => Float64Array.from(cells, (c) => c[k]); return { n: cells.length, size: cells[0] ? [cells[0].dx, cells[0].dy, cells[0].dz] : null, x: f("x"), y: f("y"), z: f("z"), value: f("value"), between: Uint8Array.from(cells, (c) => (surrounded(c) ? 1 : 0)), known: cells.some((c) => typeof c.support === "string") }; };
const unpack = (p) => Array.from({ length: p.n }, (_, i) => ({ x: p.x[i], y: p.y[i], z: p.z[i], dx: p.size[0], dy: p.size[1], dz: p.size[2], value: p.value[i], ...(p.known ? { support: p.between[i] ? "interpolated" : "extrapolated" } : {}) }));

const kept = new WeakMap(); // the runs made for one result, while it is open: another cut-off or density needs no new one
// run: { points, opts, grid, trim(cells, signal) -> cells } of the result; cells: its blocks; view: { cells, cutoffs, interpolatedOnly, densityOf, whole: [metal per
// cut-off, lowest first], metal(cells) -> the same of another run's blocks }, as the table counts them. -> [{ cutoff, hole, sharePct, changePct }] | hole null where there is no metal.
// surface: #5990 — only when GeoStrix drew the surface followed through the ore: "again" (drawn without the hole) or "whole" (it could not be: it still knew the hole)
export async function oneHoleRows(run, cells, view, { estimate, signal = null, onProgress = () => {} }) {
  if (!kept.has(run)) kept.set(run, { from: Infinity, parts: null, rows: null, without: new Map() });
  const mem = kept.get(run), cutoffs = [...view.cutoffs].sort((a, b) => a - b), { support: _s, ...plain } = run.opts;
  if (!(mem.from <= cutoffs[0])) { // only the blocks counted: their own estimate again, with each hole's part of it
    const at = blockNumber(run.opts, run.grid), only = Uint32Array.from(cells.filter((c) => c.value >= cutoffs[0]), at);
    const r = await estimate("block", run.points, { ...plain, byHole: true, only }, { signal, checkOnly: true, onProgress: (f) => onProgress(0.2 * f) });
    const c = r.checkColumns, rows = new Map(); for (let i = 0; i < c.n; i++) rows.set(at({ x: c.x[i], y: c.y[i], z: c.z[i] }), i);
    Object.assign(mem, { parts: r.byHole, rows, at, from: cutoffs[0] });
  }
  const top = holesWithMost(view.cells, { ...view, cutoffs, parts: mem.parts, rowOf: (c) => mem.rows.get(mem.at(c)) }), names = [...new Set(top.map((t) => t.hole).filter((h) => h != null))], todo = names.filter((h) => !mem.without.has(h));
  for (let i = 0; i < todo.length; i++) {
    const made = !!run.opts.surface?.made, r = await estimate("block", made ? run.points : run.points.filter((p) => p.hole_id !== todo[i]), made ? { ...run.opts, leaveOut: todo[i] } : run.opts, { signal, onProgress: (f) => onProgress(0.2 + (0.8 * (i + f)) / todo.length) });
    mem.without.set(todo[i], { ...pack(await run.trim(r.cells, signal)), ...(made ? { surface: r.surfaceMade } : {}) });
  }
  const whole = view.whole, left = new Map(names.map((h) => [h, view.metal(unpack(mem.without.get(h)))]));
  return top.map((t, i) => ({ cutoff: t.cutoff, hole: t.hole, sharePct: t.hole == null ? null : +(100 * t.share).toFixed(1), changePct: t.hole == null || !(whole[i] > 0) ? null : +(100 * (left.get(t.hole)[i] / whole[i] - 1)).toFixed(1), ...(t.hole != null && mem.without.get(t.hole).surface ? { surface: mem.without.get(t.hole).surface } : {}) }));
}
// #5990 — a surface that still knew a hole left out
export const surfaceKnew = (rows) => rows.some((r) => r.surface === "whole");

// what stays with the model; basis: what the table counted, in words (another solid, limit or density by block is another check)
export const oneHoleRecord = (rows, { element = null, unit = null, basis }) => ({ element, unit, basis, rows });
export const oneHoleRow = (record, basis, cutoff) => (record?.basis === basis ? record.rows.find((r) => r.cutoff === cutoff) || null : null);
export const oneHoleLine = (k) => `One-hole check${k.element ? ` (${k.element})` : ""}: ${k.basis} | ${k.rows.filter((r) => r.hole != null).map((r) => `at ${r.cutoff}${k.unit ? ` ${k.unit}` : ""}, ${r.hole} gives ${r.sharePct} % of the metal${r.changePct == null ? "" : `; estimated again without it, ${r.changePct > 0 ? "+" : ""}${r.changePct} %`}`).join(" | ") || "no metal at these cut-offs"} | only the holes named were left out, one at a time, with the run's own search and variogram${surfaceKnew(k.rows) ? "; the surface followed used every hole" : k.rows.some((r) => r.surface) ? "; the surface followed was drawn again without it" : ""}; another hole may matter more`;
