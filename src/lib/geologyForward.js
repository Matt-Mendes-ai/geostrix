// TASKS.csv #760 — the geophysical check of a geology model: a categorical block model (the units of a GemPy model added
// as a block model, or any classified block model), a density or susceptibility per unit entered by the user, forward
// modelled at the survey stations and compared with the data. Pure (no DOM): the panel builds the request from these.
import { median } from "./arrayStats.js"; // TASKS.csv #1114 — the true median (mean of the middle two)
import { isUnitColumn, unitBlocks } from "./rockUnits.js"; // TASKS.csv #5516

// Block models whose cells carry a unit (discrete colour mode with value labels), the ones a property can be given per unit
export function categoricalModels(voxelModels) {
  return (voxelModels || []).filter((m) => m.colorMode === "discrete" && m.valueLabels && Object.keys(m.valueLabels).length && m.cells?.length);
}

// TASKS.csv #5516 — with them the models imported from a file (CSV, OMF, geoh5): their units are in a column the user chooses
const IMPORTED = new Set(["csv", "omf", "geoh5"]);
export function forwardModels(voxelModels) {
  const own = new Set(categoricalModels(voxelModels));
  return (voxelModels || []).filter((m) => own.has(m) || (IMPORTED.has(m.source) && m.cells?.length));
}
// the columns of an imported model, those with units first -> [{ name, n, kind? }], or null for a model whose cells are units (GeoStrix's own: a file with no grade is one too, but keeps its columns)
export function unitChoices(model) {
  if (!model || (!model.rockUnits && categoricalModels([model]).length)) return null;
  const all = model.rockUnits?.columns || [];
  return [...all.filter((c) => c.kind), ...all.filter((c) => !c.kind)];
}
// a model as cells of units: itself, or its blocks by the chosen column (null: none chosen, or it holds no units). Kept, for a pane asks at every render
const views = new WeakMap();
export function unitModel(model, column) {
  if (!model || unitChoices(model) === null) return model || null;
  const c = model.rockUnits?.columns.find((q) => q.name === column);
  if (!isUnitColumn(c)) return null;
  let by = views.get(model.cells); if (!by || by.of !== model.rockUnits) views.set(model.cells, (by = { of: model.rockUnits, columns: new Map() }));
  if (!by.columns.has(column)) by.columns.set(column, unitBlocks(model, column));
  return by.columns.get(column);
}
// a block of an imported model with an empty unit
const noUnit = (model, c) => model.column != null && c.value === 0;
const volumeOf = (c) => c.dx * c.dy * c.dz * (Number.isFinite(c.coverage) ? c.coverage : 1);
// each unit's share of the model's volume -> { by: { value: 0-1 }, none: { cells, share } }
export function unitShares(model) {
  const by = {}, none = { cells: 0, share: 0 };
  let all = 0;
  for (const c of model?.cells || []) { const v = volumeOf(c); all += v; if (noUnit(model, c)) { none.cells++; none.share += v; } else by[c.value] = (by[c.value] || 0) + v; }
  if (all > 0) { for (const k in by) by[k] /= all; none.share /= all; }
  return { by, none };
}
// a unit whose name says it is no rock: suggested as air, never taken as it
export const saysAir = (label) => /(^|[^\p{L}])(air|aire|voids?|vide|vac[ií]o|vazio|stopes?|هواء)(?![\p{L}])/iu.test(String(label));

// The units of a model: [{value, label, cells}] in label order, counting the cells of each
export function modelUnits(model) {
  const n = new Map();
  (model?.cells || []).forEach((c) => { if (!noUnit(model, c)) n.set(c.value, (n.get(c.value) || 0) + 1); });
  if (model?.column != null) return [...n].sort((a, b) => a[0] - b[0]).map(([value, cells]) => ({ value, label: model.valueLabels[value], cells })); // the column's order: 2 before 10
  return [...n.entries()].map(([value, cells]) => ({ value, label: model.valueLabels?.[value] ?? String(value), cells }))
    .sort((a, b) => String(a.label).localeCompare(String(b.label)));
}

// Index of the cell containing (x, y, z), or -1: a hash on the smallest cell size, each cell entered in every bucket it
// overlaps, so models with mixed cell sizes still work
export function cellLocator(cells) {
  if (!cells?.length) return () => -1;
  const s = Math.max(1e-6, cells.reduce((m, c) => Math.min(m, c.dx || Infinity, c.dy || Infinity, c.dz || Infinity), Infinity)); // reduce: no spread over 100k+ cells
  const key = (i, j, k) => `${i},${j},${k}`;
  const map = new Map();
  cells.forEach((c, n) => {
    const i0 = Math.floor((c.x - c.dx / 2) / s), i1 = Math.floor((c.x + c.dx / 2 - 1e-9) / s);
    const j0 = Math.floor((c.y - c.dy / 2) / s), j1 = Math.floor((c.y + c.dy / 2 - 1e-9) / s);
    const k0 = Math.floor((c.z - c.dz / 2) / s), k1 = Math.floor((c.z + c.dz / 2 - 1e-9) / s);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const kk = key(i, j, k);
      if (!map.has(kk)) map.set(kk, []);
      map.get(kk).push(n);
    }
  });
  return (x, y, z) => {
    const list = map.get(key(Math.floor(x / s), Math.floor(y / s), Math.floor(z / s)));
    if (!list) return -1;
    for (const n of list) {
      const c = cells[n];
      if (Math.abs(x - c.x) <= c.dx / 2 && Math.abs(y - c.y) <= c.dy / 2 && Math.abs(z - c.z) <= c.dz / 2) return n;
    }
    return -1;
  };
}

// TASKS.csv #5516 — the same question for a list of points: the first cell holding each, or -1. The points are put in bins and the cells look among them: cellLocator
// enters a cell in every bin of the SMALLEST cell's size, thousands for each parent block of a sub-blocked file
function cellsHolding(cells, points) {
  const out = new Int32Array(points.length).fill(-1);
  if (!cells.length || !points.length) return out;
  const sizes = cells.map((c) => Math.max(c.dx, c.dy, c.dz)).filter((v) => v > 0).sort((a, b) => a - b), s = Math.max(1e-6, sizes[sizes.length >> 1] || 1);
  const bins = new Map(), key = (i, j, k) => `${i},${j},${k}`, every = points.map((_, i) => i);
  points.forEach(([x, y, z], i) => { const k = key(Math.floor(x / s), Math.floor(y / s), Math.floor(z / s)), b = bins.get(k); if (b) b.push(i); else bins.set(k, [i]); });
  cells.forEach((c, n) => {
    const look = (list) => { for (const i of list) { const p = points[i]; if (out[i] < 0 && Math.abs(p[0] - c.x) <= c.dx / 2 && Math.abs(p[1] - c.y) <= c.dy / 2 && Math.abs(p[2] - c.z) <= c.dz / 2) out[i] = n; } };
    const lo = [c.x - c.dx / 2, c.y - c.dy / 2, c.z - c.dz / 2].map((v) => Math.floor(v / s)), hi = [c.x + c.dx / 2, c.y + c.dy / 2, c.z + c.dz / 2].map((v) => Math.floor(v / s));
    if (!((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) <= bins.size)) { look(every); return; }
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const b = bins.get(key(i, j, k)); if (b) look(b); }
  });
  return out;
}

// The median of downhole measurements ([x, y, z, value], model units) inside each unit's cells (Guduk et al. 2021 took
// per-unit susceptibilities from downhole logs the same way): {value: {median, n}}; units with no sample are absent
export function unitMedians(model, points) {
  const cells = model?.cells || [], at = model?.column == null && cellLocator(cells); // GeoStrix's own units as always
  const where = at ? (points || []).map((p) => at(p[0], p[1], p[2])) : cellsHolding(cells, points || []);
  const by = new Map();
  (points || []).forEach(([, , , v], i) => {
    if (where[i] < 0 || !Number.isFinite(v) || noUnit(model, cells[where[i]])) return;
    const u = cells[where[i]].value;
    if (!by.has(u)) by.set(u, []);
    by.get(u).push(v);
  });
  return Object.fromEntries([...by.entries()].map(([u, vs]) => [u, { median: median(vs), n: vs.length }]));
}

// The request body: one row [x, y, z, dx, dy, dz, contrast] per cell whose unit differs from the background
// (contrast = unit property - background). Every unit needs a number; nothing is defaulted.
// TASKS.csv #5516 — air: the units that are air (values), 0 less the background, only under the ground: groundAt(x, y), the height of the terrain. Above it air is left out
// here, for the engine has no rock there and would call it a part of the model it lost; with no ground no air is sent. A block is above the ground when its centre is, as the
// engine's own cells are: the slice of it below the ground comes from the steps of the blocks and is no hole (a made-up mine: up to 1 mGal in a 12.5 m mesh; lost in a 25 m one, and named so in red). none: the value of blocks without a unit (else the background)
export function modelBody(model, props, background, { air = null, groundAt = null, none = NaN } = {}) {
  const units = modelUnits(model), isAir = (v) => !!air?.has(v);
  const missing = units.filter((u) => !isAir(u.value) && !Number.isFinite(props?.[u.value])).map((u) => u.label);
  if (missing.length) return { problem: `Enter a value for every unit (missing: ${missing.join(", ")}).` };
  if (!Number.isFinite(background)) return { problem: "Enter the background value (the rock around the model, and the space it leaves out)." };
  const cells = [], airSent = new Set();
  model.cells.forEach((c) => {
    if (isAir(c.value) && !noUnit(model, c)) {
      const ground = groundAt ? groundAt(c.x, c.y) : NaN, low = c.z - c.dz / 2, top = Math.min(c.z + c.dz / 2, ground);
      if (c.z < ground && background !== 0) { cells.push([c.x, c.y, (top + low) / 2, c.dx, c.dy, top - low, -background * (Number.isFinite(c.coverage) ? c.coverage : 1)]); airSent.add(c.value); }
      return;
    }
    const contrast = ((noUnit(model, c) ? (Number.isFinite(none) ? none : background) : props[c.value]) - background) * (Number.isFinite(c.coverage) ? c.coverage : 1); // #5767: a partly filled block, the rest of it the rock around
    if (contrast !== 0 && c.dx > 0 && c.dy > 0 && c.dz > 0) cells.push([c.x, c.y, c.z, c.dx, c.dy, c.dz, contrast]);
  });
  if (!cells.length) return { problem: "Every unit has the background value, so the model has no contrast to produce a response." };
  return { cells, units: units.map((u) => { const value = isAir(u.value) ? 0 : props[u.value]; return { label: u.label, cells: u.cells, value, contrast: value - background, ...(isAir(u.value) && !airSent.has(u.value) ? { left: true } : {}) }; }) }; // left: air with no block in the run, so with no contrast to name
}

export const MAX_SENT = 500000; // the engine takes no more blocks (python-sidecar/app/main.py MAX_MODEL_CELLS)

// ---- TASKS.csv #5516: what the user typed, kept in the project (project.forwardValues), a record a model, column and method, the latest first ----
// { id, model, column, method, background, units: { name: "2.74" | "air" }, none }
const isRecord = (r, model, column, method) => r.id === model.id && r.method === method && (r.column ?? null) === (column ?? null);
export const typedValues = (list, model, column, method) => (model && (list || []).find((r) => isRecord(r, model, column, method))) || null;
export function withTyped(list, model, column, method, patch) {
  const was = typedValues(list, model, column, method) || { id: model.id, model: model.name, ...(column != null ? { column } : {}), method, background: "", units: {} };
  const now = { ...was, model: model.name, ...patch, units: { ...was.units, ...patch.units } };
  return [now, ...(list || []).filter((r) => r !== was)].slice(0, 40);
}
// the column last used with a model, else the one a model of units draws
export const typedColumn = (list, model) => (list || []).find((r) => r.id === model?.id && r.column != null)?.column ?? model?.rockUnits?.shown ?? "";
// values typed for ANOTHER model for units of the same names, that would fill or change something here: the one that shares most names -> { model, units, background } or null.
// Air is not handed on: whether this model's block is air is for the user to say
export function typedElsewhere(list, model, column, method, labels, now = {}) {
  let best = null;
  for (const r of list || []) {
    if (r.method !== method || r.id === model.id) continue;
    const units = Object.fromEntries(labels.filter((l) => r.units[l] && r.units[l] !== "air" && now[l] !== "air").map((l) => [l, r.units[l]])), n = Object.keys(units).length;
    if (n && Object.entries(units).some(([l, v]) => now[l] !== v) && n > (best?.n || 0)) best = { n, model: r.model, units, background: r.background };
  }
  return best;
}
