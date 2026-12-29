// TASKS.csv #3809 (Scottie Gold) — a conductivity model seen as resistivity (or back): the model at 1 / x, with its own log colours; blocks at 0 or below are left
// out. Pure. -> { prop, dropped, model (null: no value above 0), min, max } (min, max: every block's)
import { logStops, SEQUENTIAL_ANCHORS } from "./inversion.js";
import { cellValueRange } from "./voxel.js";
import { isLogProperty, propertyRamp } from "./voxelProperty.js";

export function reciprocalModel(model) {
  const prop = /^Conductivity/.test(model.property || "") ? "Resistivity (ohm·m)" : "Conductivity (S/m)", cells = [];
  let dropped = 0;
  for (const c of model.cells || []) { const v = Number(c.value); if (Number.isFinite(v) && v > 0) cells.push({ ...c, value: 1 / v }); else dropped++; }
  if (!cells.length) return { prop, dropped, model: null };
  // TASKS.csv #5909 — the colours run over the measured blocks, as the source model's do (dcip3d.js): the extrapolated ones reach much further
  const seen = cells.filter((c) => !c.unmeasured), { min, max } = cellValueRange(seen.length ? seen : cells), ramp = propertyRamp(prop);
  const { id: _id, readings3d: _rd /* #5984: the readings are the source model's */, rockUnits: _ru /* #5516: so are its rock units */, stops: _s, colorMode: _c, logScale: _l, palette: _p, threshold: _t, rangeMax: _r, stretch: _st, ...rest } = model; // the shown band and stretch are in the source's units, not 1 / x
  return { prop, dropped, ...cellValueRange(cells), model: { ...rest, cells, min, max, property: prop, propertyChosen: true, params: { ...(model.params || {}), reciprocalOf: model.name },
    ...(isLogProperty(prop, min, max) ? { stops: logStops(min, max, ramp?.anchors || SEQUENTIAL_ANCHORS), colorMode: "continuous", logScale: true, ...(ramp?.palette ? { palette: ramp.palette } : {}) } : {}) } };
}
