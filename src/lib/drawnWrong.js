// TASKS.csv #5393 — in a project in feet a hole path adds metres of depth to feet of easting and northing, so a surface or block model built from
// drilling there stands in the wrong place, and moving the project to metres moves it as it is: it has to be run again. The move writes
// params.holesDrawnWrong on each, saved with the project; a rebuild writes new params, so the mark goes with the old shape. Imported models and
// ones built from a map, a drawn line or a design are not marked. An implicit surface saved before runs recorded whether they were built from
// holes or a map (params.builtFrom) is marked "may". Nothing is removed. Pure.
import { isFootCrs } from "./metreUnits.js";

// params.tool of surfaces no hole went into
const NO_HOLES = /^(imported solid|Bundled sample|surface map dip projection|intrusion body from the geological map|dump \/ stockpile|development opening|vein\/dyke from a traced line)/;
// block model sources made from drilling (inversions and imported grids keep their own)
const DRILLED_MODEL = /^(estimate-|kriging-variance|support-index|gempy|geoml|grade-shell)/;
const modelKey = (m) => m.id ?? m.name;
const NO_SOURCE = /^(implicit surface|stratigraphic stack)/; // from holes or a geology map: the older record does not say which

// what a surface or a model was derived from, by id or name: [] when it was built directly
function parentsOf(o) {
  const p = o?.params || {};
  return [p.sourceId, p.cutterId, p.aId, p.bId, p.from, p.derivedFrom, p.model, p.blockModel, p.inputs?.modelId, ...(p.calc?.inputs || []).map((x) => x.model)].filter((x) => x != null && x !== "");
}

// -> { surfaces: Set of surface objects, models: Set of model objects } that drilling went into
export function builtFromDrilling(surfaces, models) {
  const all = [...(surfaces || []).map((o) => ({ o, surface: true })), ...(models || []).map((o) => ({ o, surface: false }))];
  const byRef = new Map();
  for (const e of all) for (const k of [e.o.id, e.surface ? e.o.name : modelKey(e.o), e.o.name]) if (k != null && !byRef.has(k)) byRef.set(k, e);
  const memo = new Map();
  const drilled = (e) => {
    if (memo.has(e)) return memo.get(e);
    memo.set(e, false); // a loop of references counts as nothing
    const p = e.o.params || {};
    const parents = parentsOf(e.o).map((k) => byRef.get(k)).filter((x) => x && x !== e);
    let yes;
    if (parents.length) yes = parents.some(drilled);
    else if (!e.surface) yes = DRILLED_MODEL.test(String(e.o.source || ""));
    else {
      const kinds = p.faultEvidence?.kinds;
      yes = e.o.type !== "imported" && !NO_HOLES.test(String(p.tool || "")) && p.builtFrom !== "map" && !(kinds && !kinds.pick && !kinds.logged);
    }
    memo.set(e, yes);
    return yes;
  };
  const sureMemo = new Map();
  const sure = (e) => {
    if (sureMemo.has(e)) return sureMemo.get(e);
    sureMemo.set(e, true);
    const parents = parentsOf(e.o).map((k) => byRef.get(k)).filter((x) => x && x !== e && drilled(x));
    const yes = parents.length ? parents.some(sure) : !(e.surface && NO_SOURCE.test(String(e.o.params?.tool || "")) && !e.o.params?.builtFrom);
    sureMemo.set(e, yes);
    return yes;
  };
  const found = all.filter(drilled);
  return { surfaces: new Set(found.filter((e) => e.surface).map((e) => e.o)), models: new Set(found.filter((e) => !e.surface).map((e) => e.o)), unsure: new Set(found.filter((e) => !sure(e)).map((e) => e.o)) };
}

// the move out of a CRS in feet: -> { generatedSurfaces?, voxelModels?, names } with the mark written. moved: the lists after the move, in the
// same order as `surfaces` and `models`, which are read for what each was built from.
export function markDrawnWrong(fromEpsg, { surfaces = [], models = [] }, moved = {}) {
  const out = { names: [] };
  if (!isFootCrs(fromEpsg)) return out;
  const drilled = builtFromDrilling(surfaces, models);
  const mark = (before, after, set) => {
    let changed = false;
    const list = (after || before).map((o, i) => {
      if (!set.has(before[i])) return o;
      changed = true;
      out.names.push(o.name);
      return { ...o, params: { ...o.params, holesDrawnWrong: drilled.unsure.has(before[i]) ? "may" : true } };
    });
    return changed ? list : null;
  };
  const s = mark(surfaces, moved.generatedSurfaces, drilled.surfaces), m = mark(models, moved.voxelModels, drilled.models);
  if (s) out.generatedSurfaces = s;
  if (m) out.voxelModels = m;
  return out;
}
