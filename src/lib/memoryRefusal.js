// TASKS.csv #5862 — an inversion the Python engine refuses for its memory, in words: what stopped it (the memory free right now, or this computer), and what would really fit.
// limit: the plan's own (python-sidecar jobs.memory_limits, dcip3d.plan, potential.plan): { what: "run" | "matrix", need, allowed, by: "free" | "computer", total, free, fits?: { step?, core? } }.
// "Close other programs" is said only where the free memory decides. The engine writes the same in English for a caller without this file.
import { t as tr } from "./i18n.js";

// fewer: the next choice of the box that takes half the readings, the size fits.step was tried at: 2 (every 2nd), 4 where every 2nd is on already, 0 where the box
// has none (TASKS.csv #5905)
export function memoryRefusal(limit, { freeBefore = null, stationsRun = false, fewer = 2 } = {}) {
  const digits = Math.abs(limit.need - limit.allowed) < 1e8 ? 2 : 1, gb = (v) => (v / 1e9).toFixed(digits);
  const v = { need: gb(limit.need), limit: gb(limit.allowed), free: (limit.free / 1e9).toFixed(1), total: Math.round(limit.total / 2 ** 30) };
  const free = limit.by === "free", fits = limit.fits || {}, out = [];
  // the estimate passed and the start did not: said only when the free memory did fall in between
  if (free && freeBefore != null && freeBefore - limit.free > 2e8) out.push(tr("Free memory fell from {a} to {b} GB since the estimate.", { a: (freeBefore / 1e9).toFixed(1), b: v.free }));
  out.push(free ? tr("This needs {need} GB of memory; the limit is {limit} GB with {free} GB free now.", v) : tr("This needs {need} GB of memory; the limit is {limit} GB on a computer with {total} GB.", v));
  if (free) out.push(tr("Close other programs."));
  if (stationsRun) out.push(tr("Use a larger core cell or thin the stations."));
  else {
    const half = fits.step && fewer;
    if (half) out.push(half === 4 ? tr("Every 4th current position would fit.") : tr("Every 2nd current position would fit."));
    if (fits.core) out.push(tr("Cells of {m} m would fit.", { m: fits.core }));
    if (!half && !fits.core) out.push(tr("Use fewer lines or a shallower depth."));
  }
  if (limit.halfSpacing) out.push(tr("This cell is finer than half the electrode spacing ({m} m).", { m: limit.halfSpacing }));
  return out.join(" ");
}

// a plan's reasons, or a refused start's: the memory one (the last) in the app's language, the others as the engine wrote them
export const planReasons = (plan, o) => (plan.limit ? [...plan.reasons.slice(0, -1), memoryRefusal(plan.limit, o)] : plan.reasons).join(" ");
// TASKS.csv #5910 — the start's other reasons too (an older engine sends none beside the limit): with the memory one alone, a smaller run was refused again
export const startError = (res, plan, o) => (res.data?.limit ? planReasons({ reasons: res.data.reasons || [""], limit: res.data.limit }, { ...o, freeBefore: plan?.ok ? plan.memory?.free : null }) : res.error);
