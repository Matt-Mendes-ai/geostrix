// TASKS.csv #3494 (#3437, #3082) — Undo / Redo for the model surfaces. The meshes live in ViewerModule (three.js objects and component state), so
// the undo history keeps only their IDS (store.jsx's undoSnapshot.surfaceIds); when an Undo / Redo changes that list, ViewerModule takes the
// surfaces that are no longer wanted out of the scene, keeping their entry and mesh in a small "grave", and puts back the ones that are wanted again
// from it. A surface the grave no longer holds (dropped to cap it) cannot come back: its id is left out, and Undo says how many. Pure logic here, the
// scene work there.
import { capSteps } from "../../lib/undoKeep.js";
import { notice } from "../../lib/notices.js";
// TASKS.csv #5321 — capped by memory, whole steps at a time (lib/undoKeep.js): a count of 12 lost 8 of 20 surfaces deleted together
export const GRAVE_BYTES = 200e6;
const meshBytes = (m) => { const g = m?.geometry; let n = g?.index?.array?.byteLength || 0; for (const k in g?.attributes) n += g.attributes[k].array?.byteLength || 0; return n; };

export const sameIds = (a, b) => a === b || (a?.length === b?.length && (a || []).every((v, i) => v === b[i]));

// have: the ids of the surfaces now; want: the ids the history asks for; grave: Map id -> { entry, mesh }
// -> { remove: [ids to take out], restore: [ids to bring back], order: the ids in the order `want` gives }
export function reconcileSurfaces(have, want, grave) {
  const h = new Set(have || []), w = new Set(want || []);
  const remove = (have || []).filter((id) => !w.has(id));
  const restore = (want || []).filter((id) => !h.has(id) && grave?.has(id));
  return { remove, restore, order: (want || []).filter((id) => h.has(id) || restore.includes(id)) };
}

// the surfaces in `list` ({ id }) re-ordered as `order` says (an id not in `order` keeps its place at the end)
export function inOrder(list, order) {
  const at = new Map((order || []).map((id, i) => [id, i]));
  return [...list].sort((a, b) => (at.has(a.id) ? at.get(a.id) : 1e9) - (at.has(b.id) ? at.get(b.id) : 1e9));
}

// put an item in the grave (newest last), in the step under way (grave.step); past `max` bytes the oldest steps are returned to be disposed
export function bury(grave, id, item, max = GRAVE_BYTES) {
  grave.delete(id); grave.set(id, { ...item, step: grave.step || 0, bytes: meshBytes(item.mesh) });
  return capSteps(grave, max);
}

// TASKS.csv #5358 — a merged ground hid the old terrain (params.hidTerrain): true when an Undo takes it away (show the terrain), false when a
// Redo brings it back (hide it), null when the terrain is not theirs to change
export const terrainAfter = (removed, restored) => (restored.some((s) => s?.params?.hidTerrain) ? false : removed.some((s) => s?.params?.hidTerrain) ? true : null);

// ---- the scene work (ViewerModule gives the refs) ---------------------------------------------------------------------------------------
import { useEffect, useRef } from "react";
import { dropDrawLod } from "../../lib/viewer/drawLod.js";

export function disposeItem(item) {
  const m = item?.mesh; if (!m) return;
  try { dropDrawLod(m); m.geometry?.dispose?.(); m.material?.dispose?.(); } catch { /* already gone */ }
}
// take a surface out of the scene, keeping its entry and mesh in the grave. -> true when a mesh was kept
export function stashSurface({ grave, meshes, group, surfaces }, id) {
  const mesh = meshes[id], entry = (surfaces || []).find((s) => s.id === id);
  if (mesh) { try { dropDrawLod(mesh); } catch { /* no LOD */ } group?.remove(mesh); delete meshes[id]; }
  if (!entry && !mesh) return false;
  for (const d of bury(grave, id, { entry, mesh })) disposeItem(d);
  return !!mesh;
}

// the two effects: the ids follow the surfaces (each add / remove its own undo step), and an Undo / Redo that changes the ids takes surfaces away / back
export function useSurfaceUndo({ implicitSurfaces, setImplicitSurfaces, implicitMeshesRef, implicitGroupRef, grave, hydrationRef, viewerUiStateSeq, surfaceIds, setSurfaceIds, undoCheckpoint, setNotices, updateTerrain }) {
  const now = useRef(implicitSurfaces); now.current = implicitSurfaces;
  const ids = useRef(surfaceIds); ids.current = surfaceIds;
  const own = useRef([]); // #6143 — the lists this hook wrote itself and has not seen come back: not an Undo
  const ready = () => hydrationRef.current.seq === viewerUiStateSeq && !hydrationRef.current.pending;
  useEffect(() => { // surfaces -> ids
    grave.current.step = (grave.current.step || 0) + 1; // #5321 — what was removed in one go is one step
    if (!ready()) return;
    const have = implicitSurfaces.map((s) => s.id);
    if (sameIds(ids.current, have)) return;
    undoCheckpoint?.(); // the step before this one ends here: an add / remove is an undo step of its own
    own.current.push(have); setSurfaceIds(have);
  }, [implicitSurfaces]);
  const asked = useRef(surfaceIds);
  useEffect(() => { // ids -> surfaces (an Undo / Redo)
    const before = new Set(asked.current); asked.current = surfaceIds;
    const mine = own.current.indexOf(surfaceIds); own.current.splice(0, mine + 1);
    if (mine >= 0) return; // #6143 — more surfaces may have come in with it: taking those for an Undo put them out and back without end
    if (!ready()) return;
    const cur = now.current, have = cur.map((s) => s.id);
    const { remove, restore, order } = reconcileSurfaces(have, surfaceIds, grave.current);
    const lost = surfaceIds.filter((id) => !before.has(id) && !have.includes(id) && !grave.current.has(id)).length; // #5321
    if (lost) setNotices?.((p) => [...p, notice("{n} deleted item(s) can't come back: Undo ran out of memory for them.", { n: lost })]);
    if (!remove.length && !restore.length) return;
    const ctx = { grave: grave.current, meshes: implicitMeshesRef.current, group: implicitGroupRef.current, surfaces: cur };
    const back = restore.map((id) => grave.current.get(id));
    restore.forEach((id) => grave.current.delete(id));
    remove.forEach((id) => stashSurface(ctx, id));
    for (const g of back) if (g?.mesh) { implicitGroupRef.current?.add(g.mesh); implicitMeshesRef.current[g.entry.id] = g.mesh; }
    const gone = new Set(remove);
    const shown = terrainAfter(cur.filter((s) => gone.has(s.id)), back.map((g) => g?.entry));
    if (shown !== null) updateTerrain?.({ visible: shown });
    setImplicitSurfaces((p) => inOrder([...p.filter((s) => !gone.has(s.id)), ...back.filter((g) => g?.entry).map((g) => g.entry)], order));
    // TASKS.csv #5253 — what a Strat. stack run hid comes back with its Undo and hides again with its Redo. Only a surface marked hiddenByRun needs
    // it, and none is until a stack run (which loads lib/viewer/stackRerun.js) has hidden one: startup does not load it
    if (cur.some((s) => s?.hiddenByRun)) import("../../lib/viewer/stackRerun.js").then((m) => m.followUndo({ cur, gone, back, setImplicitSurfaces, meshesRef: implicitMeshesRef }));
  }, [surfaceIds]);
  useEffect(() => () => { for (const g of grave.current.values()) disposeItem(g); grave.current.clear(); }, [viewerUiStateSeq]); // another project: the grave goes
}
