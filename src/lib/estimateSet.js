// TASKS.csv #3014 (part a; design: docs/ideas/multi-element-estimation.md) — several elements estimated in one run: one block model per
// element, on one lattice, with one search and one domain rule, recorded as a set (params.set on each member). A model with no params.set is
// a single-element model, as before; each member is still an ordinary model on its own. Pure: no React, no store.
import { blockModelLattice } from "./estimationMeta.js";
import { sameLattice, latticeKeyer } from "./densityFromModel.js"; // latticeKeyer: TASKS.csv #4863
import { valueColumnName } from "./blockModelExport.js"; // #3014 part c

export const MAX_SET_ELEMENTS = 8; // the primary and up to seven others: each is a run of its own

// the elements that may join the primary: the dialog's elements, in its order, less the primary
export const setChoices = (symbols, primary) => (symbols || []).filter((s) => s !== primary);
// the others picked, kept to those still offered, in the dialog's order, at most MAX_SET_ELEMENTS - 1
export function setOthers(picked, symbols, primary) {
  const want = new Set(picked || []);
  return setChoices(symbols, primary).filter((s) => want.has(s)).slice(0, MAX_SET_ELEMENTS - 1);
}

export const newSetId = (now = Date.now(), rnd = Math.random()) => `set-${now.toString(36)}-${Math.floor(rnd * 1e8).toString(36)}`;
// what each member records (project data: English)
export const setRecord = (id, primary, others) => ({ id, elements: [primary, ...others], primary });

// the name a hard-boundary estimate carries: "…, by Lithology" (#2876's review: it did not say it)
export const domainNameSuffix = (p) => (p?.restrictToDomain && p.domain ? `, by ${p.domain}` : "");
// a member's name from the primary's: the element swapped at the front ("Fe estimate (…)" -> "SiO2 estimate (…)"), the set said after it.
// A name typed in the dialog keeps its text and takes the element after it. #3164: a member estimated by its own method says that method in
// place of the primary's ("LOI estimate (ok, …)"), or after its element in a typed name.
export function memberName(primaryName, primary, element, set, typed = false, method = null, primaryMethod = null) {
  const list = set.elements.join(", ");
  const own = element !== primary && method && primaryMethod && method !== primaryMethod;
  if (typed) return element === primary ? `${primaryName} (set: ${list})` : `${primaryName} — ${element}${own ? `, ${method}` : ""} (set: ${list})`;
  const lead = `${primary} estimate`;
  let base = element !== primary && primaryName.startsWith(lead) ? `${element} estimate${primaryName.slice(lead.length)}` : primaryName;
  if (own && base.startsWith(`${element} estimate (${primaryMethod},`)) base = `${element} estimate (${method},${base.slice(`${element} estimate (${primaryMethod},`.length)}`;
  return `${base} (set: ${list})`;
}

// the blocks kept after the primary's trims, for a member: inside the restricting solid, inside the design-string area, not above the ground
// (the same tests, so a member's blocks are a subset of the same lattice cut the same way). -> { cells, dropped }
// TASKS.csv #5728 — a block whose centre is above the ground. A micrometre over is not: between collars all at one level the ground is that level to its last digits
// only, and a layer of blocks centred on it was kept for 297 of its 625
export const isAir = (z, ground) => Number.isFinite(ground) && z - ground > 1e-6;
export function trimLike(cells, { inShell = null, inArea = null, groundAt = null } = {}) {
  const kept = cells.filter((c) => (!inShell || inShell(c)) && (!inArea || inArea(c.x, c.y)) && !(groundAt && isAir(c.z, groundAt(c.x, c.y))));
  return { cells: kept, dropped: cells.length - kept.length };
}

// TASKS.csv #3791 (Scottie Gold review) — a restricted estimate froze the window ~0.8 s at the end: the blocks outside the restricting solid were dropped in one
// pass of the solid's inside test (a ray cast per block). The same filter in slices of about `ms` milliseconds, the window painting between them (a pause that
// answers null when it is not due, as compactTable's budgetPause). The one-pass answer exactly. -> the kept elements
export async function filterSliced(items, keep, { ms = 12, pause = null, signal = null } = {}) {
  const out = [], p = pause || (() => { const t0 = performance.now(); let last = t0; return () => (performance.now() - last < ms ? null : new Promise((r) => setTimeout(r, 0)).then(() => { last = performance.now(); })); })();
  for (let i = 0; i < items.length; i++) {
    if (keep(items[i], i)) out.push(items[i]);
    if ((i & 63) === 63) { const w = p(); if (w) { await w; if (signal?.aborted) { const e = new Error("cancelled"); e.cancelled = true; throw e; } } }
  }
  return out;
}
// trimLike in slices (the member's trims after the primary's)
export async function trimLikeSliced(cells, { inShell = null, inArea = null, groundAt = null } = {}, opts = {}) {
  const kept = await filterSliced(cells, (c) => (!inShell || inShell(c)) && (!inArea || inArea(c.x, c.y)) && !(groundAt && isAir(c.z, groundAt(c.x, c.y))), opts);
  return { cells: kept, dropped: cells.length - kept.length };
}

// a member's summary for the result: blocks, composites and the volume-weighted mean of its blocks
export function memberSummary(element, unit, cells, points) {
  let v = 0, m = 0;
  for (const c of cells) { if (!Number.isFinite(c.value)) continue; const w = c.dx * c.dy * c.dz; v += w; m += w * c.value; }
  return { element, unit, blocks: cells.length, composites: points, mean: v > 0 ? m / v : null };
}

// TASKS.csv #5304 — the lattice a set's members are joined on. A turned model's blocks lie on none, but its members were turned with it, block for block: they meet
// on a lattice of single points (a centimetre)
export const joinLattice = (model) => blockModelLattice(model) || (model?.turnedDeg > 0 && model.cells?.length ? { dx: 0.01, dy: 0.01, dz: 0.01, ox: 0, oy: 0, oz: 0 } : null);

// the other members of a model's set present in `models`, on its lattice (a member removed, or a model replaced on another grid, drops out)
export function setMembersOf(model, models) {
  const id = model?.params?.set?.id;
  if (!id) return [];
  const lat = joinLattice(model);
  return (models || []).filter((m) => m !== model && m.params?.set?.id === id && sameLattice(lat, joinLattice(m)));
}

// the primary's params that belong to its element, not to the set's shared grid and search: a member drops them and records its own
// TASKS.csv #3164 — a method per element. A member's method is its own choice when that is one of the methods offered, else the primary's (the
// default, "as the primary"). It shares the primary's neighbour search (#3163) only with the primary's method, never under kriging (each member
// fits its own variogram) or in a log10 run.
export const memberMethodFor = (chosen, primary, offered) => (chosen && (offered || []).includes(chosen) ? chosen : primary);
export const sharesPrimarySearch = (memberMethod, primary, logRun = false) => memberMethod === primary && primary !== "ok" && !logRun;
export const MEMBER_OWN_KEYS = ["capValue", "capUnit", "capAudit", "capByDomain", "unsampledMetres", "sampledShareOfHoles", "unsampledValue", "unsampledUnit", "unsampledFilledM", "unsampledHolesFilled", "unsampledUnassayedHoles", "unsampledUnassayedM", "unsampledLog", "unsampledLogUnit", "unsampledLogFactor", "unsampledLogFilledM", "unsampledLogNoReadingM", "unsampledLeftOutM", "unsampledDrillPoints", "mlsBlocks", "variogram", "krigingBlocks", "effectivelyOneHoleBlocks", "highGradeSearch" /* #4858 */, "cutAtTerrain", "restrictedToVolume", "samplePoints", "estimateCheck", "drilledBlocks", "farShare" /* #6077 */, "compositeGrades", "metalCarriers", "holeIds", "readingsUnderCoverage", "compositingSkipped", "varianceScale", "krigingDrift", "keptAboveCollarSurface" /* #6096 */, "set", "resultsBelowLimit", "resultsBelowLimitUsedAt", "resultsAboveLimit", "resultsAboveLimitUsedAt" /* #5582 */];

// TASKS.csv #3014 part c — a set member exported "with the other elements of its set": the same model, with exportExtra (one value column per other
// member present on its lattice: SiO2_pct, Al2O3_pct; null where that member has no block) and a provenance line naming them. Not saved: a copy
// for the export only. A model with no set, or whose members are gone, is returned as it is.
export function withSetColumns(model, models) {
  const others = setMembersOf(model, models);
  if (!others.length) return model;
  const lat = joinLattice(model);
  const key = latticeKeyer(lat); // #4863 — the packed key overflowed 2,300 blocks from the origin
  const own = valueColumnName(model), used = new Set([own]);
  const extra = others.map((m) => {
    const by = new Map();
    for (const c of m.cells || []) if (Number.isFinite(c.value)) by.set(key(c), c.value);
    let name = valueColumnName(m);
    for (let n = 2; used.has(name); n++) name = `${valueColumnName(m)}_${n}`; // two members of one element: kept apart
    used.add(name);
    return { name, element: m.params?.element || null, model: m.name, get: (c) => { const v = by.get(key(c)); return v === undefined ? null : v; } };
  });
  const note = `Set: ${model.params.set.elements.join(", ")} (one estimate, the same blocks): ${extra.map((e) => `${e.name} from "${e.model}"`).join("; ")}; empty where that element's estimate has no block`;
  return { ...model, exportExtra: extra, exportExtraNote: note };
}

// TASKS.csv #6096 — a model's params without the figures of another metal. Until #6096 every element of a set after the first was saved with the first one's composites'
// grades and metal carriers (compositeGrades.element says whose they are since), and until #6077 with its mean check and hole counts (ownChecks since). `notRecorded`: some were
// left out. Not holeIds: also the first one's before #6096, but the density mean needs a list, and the set's elements mostly share their holes
export function ownRecord(params) {
  const P = params || {};
  if (!P.set?.primary || P.set.primary === P.element) return { params: P, notRecorded: false };
  const lost = [...["compositeGrades", "metalCarriers"].filter((k) => P[k] && P[k].element !== P.element), ...(P.ownChecks ? [] : ["estimateCheck", "drilledBlocks"].filter((k) => P[k]))];
  return lost.length ? { params: Object.fromEntries(Object.entries(P).filter(([k]) => !lost.includes(k))), notRecorded: true } : { params: P, notRecorded: false };
}

// TASKS.csv #6077 — two checks as a model keeps them (params.drilledBlocks, #3255; params.estimateCheck, #3784), for the first element and for the others of its set
export const drilledRecord = (pb) => ({ blocks: pb.blocks, estimated: pb.estimated, holes: pb.holes, holesWithNone: pb.holesEmpty.length });
export const meanRecord = (ck) => (ck?.estimate?.mean != null && ck.nn?.mean != null ? { estimateMean: +ck.estimate.mean.toPrecision(4), nearestNeighbourMean: +ck.nn.mean.toPrecision(4), departPct: ck.departPct != null ? +ck.departPct.toFixed(1) : null, blocks: ck.estimate.n } : null);
