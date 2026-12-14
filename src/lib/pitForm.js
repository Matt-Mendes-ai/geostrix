// TASKS.csv #4877 — the Pit shell's typed fields, read without a silent default. Pure.
import { joinAlso, SECTORS, priceUnitsFor } from "./pitShell.js";

// an extra metal's recovery: blank is 100 %, a typed number is itself (a typed 0 was priced at 100)
export const alsoRecovery = (v) => (v == null || v === "" ? 100 : Number(v));
export const recoveryOutOfRange = (v) => !(alsoRecovery(v) > 0 && alsoRecovery(v) <= 100);

// TASKS.csv #4879 — the models a saved shell priced, charged or reported, for running it again: by id, then by name (a shell saved before
// ids). lost: the priced and penalty ones that are gone or (given the shell's model) off its grid; a gone one only reported is left out. -> { also: [{ g, m }], penalty: [model], lost: [name] }
export function seriesModels(params, voxelModels = [], main = null) {
  const find = (id, name) => (id != null && voxelModels.find((m) => (m.id ?? m.name) === id)) || voxelModels.find((m) => m.name === name) || null;
  const grades = (params?.otherGrades || []).map((g) => ({ g, m: find(g.modelId, g.blockModel) }));
  const lines = params?.inputs?.priceBasis === "product" ? params.inputs.penalties || [] : [];
  const penalty = lines.map((l) => find(l.modelId, l.modelName));
  const off = (m) => !!main && !joinAlso(main.cells, [m]).matched[0]; // on another grid since the shell was run
  const lost = [...grades.filter((x) => x.g.pricing && (!x.m || off(x.m))).map((x) => x.g.blockModel), ...lines.filter((l, i) => !penalty[i] || off(penalty[i])).map((l) => l.modelName || l.label)];
  return { also: grades.filter((x) => x.m), penalty: penalty.map((m) => m || { cells: [] }), lost: [...new Set(lost)] };
}

// TASKS.csv #1917 — the by-product's inputs ride in inputs.by; in the form they are flat fields
// TASKS.csv #2597 — the weathered zone's inputs ride in inputs.weathered ({ density, thicknessM } or { density, freshCode }); flat in the form
const weathFields = (inp) => ({ weathMode: inp?.weathered?.thicknessM > 0 ? "thick" : inp?.weathered?.freshCode ? "log" : "", weathThick: inp?.weathered?.thicknessM > 0 ? String(inp.weathered.thicknessM) : "", weathCode: inp?.weathered?.freshCode || "", weathDensity: inp?.weathered?.density > 0 ? String(inp.weathered.density) : "" });
const byFields = (inp) => ({ byModelId: inp?.by?.modelId ?? "", byPrice: inp?.by?.price == null ? "" : String(inp.by.price), byPriceUnit: inp?.by?.priceUnit ?? "", byRecovery: inp?.by?.recovery == null ? "" : String(inp.by.recovery) });

const text = (v) => (v == null ? "" : String(v));
// TASKS.csv #4880 (Codex audit 25, GS-232) — a saved shell's inputs as the form holds them, every field by its own type: the density table read
// '[object Object]', and the upper slope came back blank
export function formFromInputs(inp, EMPTY) {
  if (!inp) return { ...EMPTY };
  const plain = Object.entries(inp).filter(([k, v]) => k in EMPTY && (v == null || typeof v !== "object"));
  return {
    ...EMPTY, ...Object.fromEntries(plain.map(([k, v]) => [k, text(v)])),
    penalties: (inp.penalties || []).map((l) => ({ modelId: l.modelId ?? "", limit: text(l.limit), perUnit: text(l.perUnit) })), // #2986 part 2: rows
    sectorSlopes: Object.fromEntries(SECTORS.map((k) => [k, text(inp.sectorSlopes?.[k])])), // #1881
    densityByCode: Object.fromEntries(Object.entries(inp.densityByCode || {}).map(([code, v]) => [code, text(v)])),
    upperDeg: text(inp.upperSlope?.slopeDeg), upperRL: text(inp.upperSlope?.rl), // #2439
    ...byFields(inp), ...weathFields(inp), // #1917, #2597
  };
}

// TASKS.csv #4880 — the 'report these grades too' ticks and their prices. A shell saved before the ticks were: every other grade it holds but
// a penalty line's own, which is reported without being ticked
export function alsoFromParams(params, voxelModels = []) {
  const inp = params?.inputs || {}, idOf = (m) => m.id ?? m.name, { also, penalty } = seriesModels(params, voxelModels);
  const lines = new Set(penalty.map(idOf));
  const alsoIds = inp.alsoIds ? inp.alsoIds.filter((id) => voxelModels.some((m) => idOf(m) === id)) : also.filter(({ g, m }) => g.pricing || !lines.has(idOf(m))).map(({ m }) => idOf(m));
  const alsoPx = {};
  for (const { g, m } of also) if (g.pricing && alsoIds.includes(idOf(m))) alsoPx[idOf(m)] = { price: text(g.pricing.price), priceUnit: g.pricing.priceUnit || "", recovery: text(g.pricing.recovery) };
  return { alsoIds, alsoPx };
}

// TASKS.csv #4883 (Codex audit 25, GS-235) — what a saved shell's price is per: a product's is per dry metric tonne of it
export const shellPriceLabel = (inputs, metal, element) => (inputs?.priceBasis === "product" ? "$/dmt" : metal && inputs ? ((priceUnitsFor(metal, element) || []).find(([k]) => k === inputs.priceUnit) || [])[1] || "" : "");
