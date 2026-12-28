// TASKS.csv #5984 — a 3D DC / IP result in the 3D view: its model alone among the results, the area to look at, and the ends of its colours. Pure but for the request to the view.
import { requestModuleAction } from "./menuRequests.js";
import { is3dResult, readingsOf, rolesOf } from "./dcip3dReadings.js";
import { arrMin, arrMax, percentile } from "./arrayStats.js";

// one result's property at a time, or they draw through each other (#5601); every other block model is left as it is
export function showOnly(models, model, update) {
  for (const m of models) if (is3dResult(m) && (m.visible !== false) !== (m.id === model.id)) update(m.id, { visible: m.id === model.id });
}

// the corners of the ground to look at: the receivers' area, or everything with the remotes. A model without its readings: its blocks
export function areaPoints(run, all) {
  const m = run.dc || run.ip, d = readingsOf(run.dc) || readingsOf(run.ip), zs = m.cells.map((c) => c.z), z = [arrMin(zs), arrMax(zs)], xs = m.cells.map((c) => c.x), ys = m.cells.map((c) => c.y);
  const blocks = [arrMin(xs), arrMax(xs), arrMin(ys), arrMax(ys)], [x0, x1, y0, y1] = d && !all ? rolesOf(d).area : blocks;
  return [[x0, y0, z[0]], [x1, y1, z[1]], ...(d && all ? d.electrodes : [])];
}
// a moment later: the scene has taken in the model, and the place the picture area leaves it
export const lookAt = (run, all) => { const points = areaPoints(run, all); setTimeout(() => requestModuleAction("zoom-points", { points }), 80); };

// ---- the colour range
const logged = (m) => /^dc/.test(m.method || "") && m.min > 0;
// the ends the model had when it was made: 2 to 98 % of the blocks inside the sensitivity limit (dcip3d.js)
export function ownRange(model) {
  const v = model.cells.filter((c) => !c.unmeasured && Number.isFinite(c.value)).map((c) => c.value), all = v.length ? v : model.cells.map((c) => c.value), hi = percentile(all, 0.98);
  return [percentile(all, 0.02), /^dc/.test(model.method || "") || hi > 0 ? hi : 1];
}
// the model's colours moved to other ends, each keeping its place between them: a palette chosen in the legend stays
// foot: where the colours start, when that is not lo
export function withRange(model, lo, hi, foot = lo) {
  if (!(hi > lo) && !(hi === lo && foot < hi)) return null; // the same everywhere: a chargeability from 0 to it
  const a = model.min, b = model.max, log = logged(model) && lo > 0, stops = model.stops || [], first = stops[0]?.value, from = Number.isFinite(first) && !(logged(model)) ? Math.min(a, first) : a;
  const place = (v) => (log ? Math.log(v / a) / Math.log(b / a) : (v - from) / (b - from)), put = (t) => (log ? lo * (hi / lo) ** t : foot + t * (hi - foot));
  const moved = b > from && stops.length ? stops.map((s) => ({ ...s, value: +put(place(s.value)).toPrecision(6) })) : stops;
  return { min: lo, max: hi, ...(stops.length ? { stops: moved } : { stretch: "minmax" }) };
}
// back to its own: a chargeability's colours start at 0, as they were made
export const backToOwn = (model) => { const [lo, hi] = ownRange(model); return withRange(model, lo, hi, logged(model) ? lo : Math.min(0, lo)); };
// as another model has them, its colours too where it has its own
export const rangeLike = (model, other) => (other.stops?.length ? { min: other.min, max: other.max, stops: other.stops.map((s) => ({ ...s })), colorMode: other.colorMode || "continuous", ...(other.palette ? { palette: other.palette } : {}) } : withRange(model, other.min, other.max));
// the models a range can be taken from: the same quantity in the same unit
export const rangeSources = (model, models) => models.filter((m) => m.id !== model.id && m.property && m.property === model.property && m.cells?.length && m.max > m.min);
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b), 1e-12);
// what the range is now -> "own" | the id of the model it is the same as | "typed"
export function rangeNow(model, sources) {
  const own = ownRange(model);
  if (near(model.min, own[0]) && near(model.max, own[1])) return "own";
  return sources.find((m) => near(m.min, model.min) && near(m.max, model.max))?.id ?? "typed";
}
