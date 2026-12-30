// TASKS.csv #5301 (docs/model-interpretations.md; Matt's answers 2026-12-21) — named interpretations of the same holes: "With F2" / "Without F2",
// two strat orders, Erode / Conformable. Pure; loaded with the Strat. stack pane and with the 3D view's sync (modules/viewer/InterpretationSync.jsx),
// never at startup. The project field `interpretations` (projectFields.js, v35) is null until the first Duplicate, so an older project opens and
// saves exactly as before.
//
// { active: id, list: [{ id, name, stack, settings, trend, outputs: [ids], hidden: [ids], block }] }
//   stack     the Strat. stack (lib/stratStack.js). For the ACTIVE one the live `stratStack` field is the truth; this copy is written when it is left.
//   settings  the run settings (resolution, surface detail, range multiplier, thin picks, search ellipsoid, model box), kept in step with the
//             3D view while it is active (InterpretationSync), so a change is saved and is one Undo step like any edit.
//   trend     the structural trend the implicit model uses (structuralTrends.use.implicit), or null.
//   outputs   the ids of its model outputs: the stack's surfaces and the unit / ensemble block models. An output made while an interpretation is
//             active and not yet listed belongs to it (written when it is left). Faults, veins, imported and hand-made surfaces are shared.
//   hidden    those of its outputs the geologist had hidden, so leaving and coming back shows them as they were.
//   block     #5301b — the last solved unit block, compact (packBlock), for comparing interpretations (#5302) and the deciding hole (#5303).
//   rerun     true once a reprojection had to drop the block (#5311, reprojectKept.js), until its model is run again.
import { stackFromFile } from "./stratStack.js";
import { bytesToB64, b64ToBytes } from "./base64.js"; // TASKS.csv #1114 — the one encoder
import { capSteps } from "./undoKeep.js"; // TASKS.csv #5322

export const OWN_SURFACE_TYPES = new Set(["stratigraphic_contact", "unit_volume", "sensitivity"]);
export const OWN_VOXEL_SOURCES = new Set(["gempy", "surfaces", "gempy-ensemble"]);
export const SETTING_KEYS = ["modelResolution", "surfaceDetail", "rangeMultiplier", "thinPicks", "searchEllipsoid", "modelArea"];

export const newInterpretationId = () => `interp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
// a default name (project data: English, as page and planned-hole names): the first "Interpretation n" not taken
export function nextName(list) {
  const taken = new Set((list || []).map((r) => r.name));
  let n = (list || []).length + 1;
  while (taken.has(`Interpretation ${n}`)) n++;
  return `Interpretation ${n}`;
}

const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && x))] : []);
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
// the stored field as the app holds it: null for none, a damaged one, or a list of fewer than two (one interpretation is just the project)
export function interpretationsFromFile(v) {
  if (!plain(v) || !Array.isArray(v.list)) return null;
  const seen = new Set(), list = [];
  for (const r of v.list) {
    if (!plain(r) || typeof r.id !== "string" || !r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    list.push({ id: r.id, name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : r.id, stack: stackFromFile(r.stack), settings: plain(r.settings),
      trend: typeof r.trend === "string" ? r.trend : null, outputs: ids(r.outputs), hidden: ids(r.hidden), block: plain(r.block) && typeof r.block.ids === "string" ? r.block : null, ...(r.rerun === true ? { rerun: true } : {}) });
  }
  if (list.length < 2) return null;
  return { active: list.some((r) => r.id === v.active) ? v.active : list[0].id, list };
}

// live: what the project holds now — { stack, settings, trend, surfaces: [{ id, type, visible }], voxels: [{ id, source, visible }] }
const outputsOf = (live) => [...(live.surfaces || []).filter((s) => OWN_SURFACE_TYPES.has(s.type)).map((s) => s.id),
  ...(live.voxels || []).filter((v) => OWN_VOXEL_SOURCES.has(v.source)).map((v) => v.id)];
const visibleOf = (live) => new Map([...(live.surfaces || []), ...(live.voxels || [])].map((o) => [o.id, o.visible !== false]));
// output id -> the id of the interpretation it belongs to
export function owners(I) {
  const m = new Map();
  for (const r of I?.list || []) for (const id of r.outputs) if (!m.has(id)) m.set(id, r.id);
  return m;
}

// the active interpretation as it stands now: its stack, settings and trend from the live project, and the outputs made while it was active
function captured(I, live) {
  const own = owners(I), vis = visibleOf(live), exists = new Set(outputsOf(live));
  return I.list.map((r) => {
    if (r.id !== I.active) return r;
    const outputs = [...new Set([...r.outputs.filter((id) => exists.has(id)), ...outputsOf(live).filter((id) => !own.has(id))])];
    return { ...r, stack: live.stack, settings: live.settings ?? r.settings, trend: live.trend ?? null, outputs, hidden: outputs.filter((id) => vis.get(id) === false) };
  });
}

// TASKS.csv #5322 — the interpretation a model run belongs to: the one active when it STARTED, whatever is active when it lands (its surfaces, block and
// stamp went to the active one). A run started before the first Duplicate belongs to the original, whose id did not exist yet: `originals` holds
// those of this session. now(): the field at the call; started: the id active at the click, or null.
//   id()    its interpretation (null when the project has none)
//   away()  its record when it is not the active one: what lands is filed there (landAway), and hidden
//   gone()  it was deleted, or its Duplicate undone: nothing lands
const originals = new Set();
export function runOwner(now, started = null) {
  const rec = () => { const I = now?.(); return I?.list.find((r) => (started ? r.id === started : originals.has(r.id))) || null; };
  return {
    id: () => rec()?.id ?? null,
    away: () => { const r = rec(); return r && r.id !== now().active ? r : null; },
    gone: () => (now?.() ? !rec() : !!started && !originals.has(started)),
  };
}
// A run landing in `to`, not the active one: its own outputs (surfaceIds, voxelIds) listed there and not drawn; hidden: that interpretation's earlier
// outputs the run replaces, so going back shows the new ones alone
export function landAway({ to, surfaceIds = [], voxelIds = [], hidden = [], setImplicitSurfaces, meshes, setInterpretations }) {
  const k = new Set(surfaceIds);
  for (const id of k) if (meshes?.[id]) meshes[id].visible = false;
  if (k.size) setImplicitSurfaces((p) => p.map((s) => (k.has(s.id) ? { ...s, visible: false } : s)));
  const put = (f) => setInterpretations((I) => I && { ...I, list: I.list.map((r) => (r.id === to.id ? { ...r, ...f(r) } : r)) });
  put((r) => ({ outputs: ids([...r.outputs, ...surfaceIds, ...voxelIds]) }));
  // a new surface opens an Undo step of its own (surfaceUndo.js) and what changes with it is in the step before: the hiding waits, to be undone with it
  if (hidden.length) setTimeout(() => put((r) => ({ hidden: ids([...r.hidden, ...hidden]) })), 100);
}
// its surfaces as they would be drawn were it active (for what a rerun of the same stack hides, stackRerun.js)
export const asShown = (to, surfaces) => { const own = new Set(to.outputs), off = new Set(to.hidden); return (surfaces || []).filter((s) => own.has(s.id)).map((s) => ({ ...s, visible: !off.has(s.id) })); };

// Duplicate: the first time, the project becomes "Interpretation 1" (its outputs, its last block) and the copy "Interpretation 2"; later, a copy
// of the active one. The copy is a stack and settings, never outputs: it is about to change, and copies would double the file (Matt, Q6). The copy
// becomes active. -> the new field value
export function duplicateInterpretation(I, live, block = null) {
  if (!I) {
    const first = { id: newInterpretationId(), name: "Interpretation 1", stack: live.stack, settings: live.settings ?? null, trend: live.trend ?? null, outputs: outputsOf(live), hidden: [], block };
    first.hidden = first.outputs.filter((id) => visibleOf(live).get(id) === false);
    originals.add(first.id);
    const copy = { ...first, id: newInterpretationId(), name: "Interpretation 2", outputs: [], hidden: [], block: null };
    return { active: copy.id, list: [first, copy] };
  }
  const list = captured(I, live), from = list.find((r) => r.id === I.active);
  const { rerun: _r, ...own } = from; // #5311: a copy was never solved
  const copy = { ...own, id: newInterpretationId(), name: nextName(list), outputs: [], hidden: [], block: null };
  return { active: copy.id, list: [...list, copy] };
}

// Switch to `id`: the active one written back, then the other's stack and trend made live (the caller sets them in the same burst: one Undo step).
// -> { next, stack, trend } or null (already active / unknown)
export function switchInterpretation(I, id, live) {
  if (!I || id === I.active || !I.list.some((r) => r.id === id)) return null;
  const list = captured(I, live), to = list.find((r) => r.id === id);
  return { next: { active: id, list }, stack: to.stack, trend: to.trend };
}

export function renameInterpretation(I, id, name) {
  const n = String(name ?? "").trim();
  if (!I || !n || I.list.some((r) => r.id !== id && r.name === n)) return I;
  return { ...I, list: I.list.map((r) => (r.id === id ? { ...r, name: n } : r)) };
}

// Delete `id` and its outputs. The active one is left first (its outputs then known). The last one cannot be deleted; with one left the list stays
// (the 3D view keeps its outputs shown), and a saved file with one reads as none (interpretationsFromFile).
// -> { next, drop: [output ids], stack, trend } (stack / trend: what becomes live when the active one went; undefined otherwise)
export function deleteInterpretation(I, id, live) {
  if (!I || I.list.length < 2 || !I.list.some((r) => r.id === id)) return null;
  let cur = I, out = {};
  if (id === I.active) {
    const to = I.list.find((r) => r.id !== id);
    const s = switchInterpretation(I, to.id, live);
    cur = s.next; out = { stack: s.stack, trend: s.trend };
  }
  const gone = cur.list.find((r) => r.id === id), list = cur.list.filter((r) => r.id !== id);
  return { ...out, drop: gone.outputs, next: { active: cur.active, list } };
}

// What to show and hide so only the active interpretation's outputs are drawn: its own and any not yet listed (made while it is active), less those
// it had hidden; every other interpretation's hidden. live as above. -> { show: [ids], hide: [ids] } (only the ones that change)
export function visibilityPlan(I, live) {
  const show = [], hide = [];
  if (!I) return { show, hide };
  const own = owners(I), act = I.list.find((r) => r.id === I.active), off = new Set(act?.hidden || []), mine = new Set(outputsOf(live));
  for (const [id, vis] of visibleOf(live)) {
    const o = own.get(id);
    if (o === undefined && !mine.has(id)) continue; // shared: left alone
    const want = (o === undefined || o === I.active) && !off.has(id);
    if (want && !vis) show.push(id); else if (!want && vis) hide.push(id);
  }
  return { show, hide };
}

// TASKS.csv #5302 — what one side of Compare shows: id -> shown, for every output an interpretation owns (one made while the active one is active and
// not yet listed is the active one's); shared outputs are not in the map (drawn as they are). The active side keeps its outputs as they are now;
// another side shows its own less those it had hidden. live as above.
export function sideVisibility(I, id, live) {
  const out = new Map();
  if (!I) return out;
  const own = owners(I), mine = new Set(outputsOf(live)), rec = I.list.find((r) => r.id === id), off = new Set(rec?.hidden || []);
  for (const [oid, v] of visibleOf(live)) {
    const o = own.get(oid) ?? (mine.has(oid) ? I.active : undefined);
    if (o !== undefined) out.set(oid, o === id && (id === I.active ? v : !off.has(oid)));
  }
  return out;
}

// the active record's settings brought in step with the live ones (the 3D view's) -> the field, or I itself when nothing changed
export function withActiveSettings(I, settings) {
  const act = I?.list.find((r) => r.id === I.active);
  if (!act || sameSettings(act.settings, settings)) return I;
  return { ...I, list: I.list.map((r) => (r === act ? { ...r, settings } : r)) };
}
export const sameSettings = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ---- #5301b: the solved unit block, compact. A block is { extent: [x0, x1, y0, y1, z0, z1] (about origin), resolution: [nx, ny, nz], ids (1-based
// unit ids, 0 none), labels }; ids are packed as runs (unit id, then the run length as a base-128 varint), base64: a layer cake at 36 (about 47,000
// cells) packs to a few kB.
export function packIds(arr) {
  const bytes = [];
  for (let i = 0; i < arr.length;) {
    const v = arr[i] | 0;
    if (v < 0 || v > 255) return null;
    let j = i + 1;
    while (j < arr.length && (arr[j] | 0) === v) j++;
    bytes.push(v);
    for (let n = j - i; ; n >>>= 7) { if (n < 128) { bytes.push(n); break; } bytes.push((n & 127) | 128); }
    i = j;
  }
  return bytesToB64(Uint8Array.from(bytes));
}
export function unpackIds(text, n) {
  const s = b64ToBytes(text), out = new Uint8Array(n);
  let k = 0;
  for (let i = 0; i < s.length && k < n;) {
    const v = s[i++];
    let len = 0, shift = 0, b;
    do { b = s[i++]; len += (b & 127) * 2 ** shift; shift += 7; } while (b & 128 && i < s.length);
    out.fill(v, k, Math.min(n, k + len)); k += len;
  }
  return out;
}
// The block's ids are x, then y, then z fastest (modelCheck.js blockToCells); packed plane by plane (z slowest), so flat-lying units are long runs.
const zFirst = (ids, [nx, ny, nz], back) => {
  const out = new Uint8Array(nx * ny * nz);
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    const a = ix * ny * nz + iy * nz + iz, z = iz * nx * ny + ix * ny + iy;
    if (back) out[a] = ids[z]; else out[z] = ids[a];
  }
  return out;
};
// lb: the 3D view's last solved model (lastLithBlock) -> the stored block, or null when it has none
export function packBlock(lb) {
  const b = lb?.block, r = b?.resolution;
  if (!b?.ids?.length || !Array.isArray(r) || r.length !== 3 || r[0] * r[1] * r[2] !== b.ids.length || !Array.isArray(b.extent)) return null;
  const ids = packIds(zFirst(b.ids, r, false));
  if (!ids) return null;
  const upper = [lb.youngest?.unit, lb.aboveUnit].find((u) => u && !(b.labels || []).includes(u));
  return { extent: [...b.extent], resolution: [...r], labels: [...(b.labels || [])], origin: { x: lb.origin?.x ?? 0, y: lb.origin?.y ?? 0, z: lb.origin?.z ?? 0 },
    ids, title: lb.title || "", built: lb.lithoStamp ?? null,
    // TASKS.csv #6105 — the cells with no label: the youngest unit's name where the run knew it (it has no top of its own: #5524, and the map's youngest, #817), and on which side of the units they are (#5498)
    ...(upper ? { upper } : {}), rest: lb.belowBase ? "below" : lb.someBases ? "either" : "above" };
}
export function unpackBlock(stored) {
  const r = stored?.resolution;
  if (!stored?.ids || !Array.isArray(r)) return null;
  return { extent: stored.extent, resolution: r, labels: stored.labels, ids: zFirst(unpackIds(stored.ids, r[0] * r[1] * r[2]), r, true), origin: stored.origin, upper: stored.upper, rest: stored.rest };
}

// TASKS.csv #5302 / #5303 — the one reader of an interpretation's solved block, for the comparison and the deciding-hole score.
// interp: a record of the field (or its block alone). -> null when it has none, else
//   { dims: [nx, ny, nz], origin: { x, y, z } world E / N / elevation of the grid's low corner, cell: [dx, dy, dz] in metres,
//     units: unit labels (null: none of the model's units, see unitStates.js), codes: Uint8Array of nx * ny * nz, code k = units[k - 1], 0 = nothing (cut at the ground, or outside);
//     upper: the name of the cells under a first label of null, where the run knew it; rest: "above" | "below" | "either", null in a model kept before #6105;
//     cell (ix, iy, iz) is codes[(ix * ny + iy) * nz + iz], its centre at origin + (i + 0.5) * cell, as modelCheck.js blockToCells }
export function unitBlockOf(interp) {
  const b = unpackBlock(interp?.block && "ids" in interp.block ? interp.block : interp);
  if (!b || !Array.isArray(b.extent) || b.resolution.length !== 3) return null;
  const [nx, ny, nz] = b.resolution, [x0, x1, y0, y1, z0, z1] = b.extent, o = b.origin || { x: 0, y: 0, z: 0 };
  return { dims: [nx, ny, nz], origin: { x: o.x + x0, y: o.y + y0, z: o.z + z0 }, cell: [(x1 - x0) / nx, (y1 - y0) / ny, (z1 - z0) / nz], units: [...(b.labels || [])], codes: b.ids, upper: b.upper || null, rest: b.rest || null };
}

// the session's full solved models per interpretation (a switch brings back its "last model" while the app is open; the file keeps the compact block)
export const lastModels = new Map();

// TASKS.csv #5322 — the block models a Delete removed, kept for its Undo (they are in no undo step): capped by memory, whole Deletes at a time. A copy
// of each: the store lets a removed model's big fields go (mapLayerRelease.js), in the removed object itself, so its own objects are copied and its big
// lists shared.
export const KEPT_BYTES = 300e6;
const kept = new Map(), backAgain = new Map(), deleted = new Map(); // id -> { model, of, step, bytes }; the ids Undo brought back -> of; of -> how many it had
let keptStep = 0;
const shell = (v) => (!v || typeof v !== "object" || ArrayBuffer.isView(v) ? v : Array.isArray(v) ? (v.length >= 1000 ? v : v.map(shell))
  : Object.getPrototypeOf(v) !== Object.prototype ? v : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shell(x)])));
// of: the interpretation deleted. By its id, not by its list of outputs: those made since it was last left are in no list, and Undo brings the list back as it was
export function keepModels(models, of, max = KEPT_BYTES) {
  keptStep++; deleted.set(of, models.length);
  for (const m of models) { kept.delete(m.id); kept.set(m.id, { model: shell(m), of, step: keptStep, bytes: 200 * (m.cells?.length || 0) }); backAgain.delete(m.id); }
  capSteps(kept, max);
}
// After the list changed: what an Undo or Redo of a Delete does to the block models
// -> { add: [models to put back], remove: [ids], lost: how many a returned interpretation had that are not kept any more }
export function modelsPlan(I, voxels) {
  const here = new Set((I?.list || []).map((r) => r.id)), add = [], remove = [];
  let lost = 0;
  for (const [of, n] of [...deleted]) if (here.has(of)) {
    const mine = [...kept].filter(([, k]) => k.of === of);
    for (const [id, k] of mine) { add.push(k.model); kept.delete(id); backAgain.set(id, of); }
    lost += n - mine.length; deleted.delete(of);
  }
  for (const of of new Set(backAgain.values())) if (!here.has(of)) {
    const gone = (voxels || []).filter((v) => backAgain.get(v.id) === of);
    for (const v of gone) remove.push(v.id);
    for (const [id, o] of [...backAgain]) if (o === of) backAgain.delete(id);
    keepModels(gone, of);
  }
  return { add, remove, lost };
}
// TASKS.csv #5311 — they belong to one load of the project, as the view's last model does (#4036): a reprojection reloads it in new coordinates, and
// a copy of a project has the same ids. load: the store's viewerUiStateSeq -> true when it is another load (the models are then dropped)
let modelsLoad;
export function modelsOfLoad(load) {
  if (load === modelsLoad) return false;
  modelsLoad = load; lastModels.clear(); kept.clear(); backAgain.clear(); deleted.clear();
  return true;
}
