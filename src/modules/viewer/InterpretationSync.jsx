// TASKS.csv #5301 — keeps the 3D view in step with the active interpretation (lib/interpretations.js). Mounted by ViewerModule only while the project
// has interpretations, and loaded then, so a project without them loads none of this. Draws nothing.
//  - When the active one changes (a switch, a delete, Undo / Redo of either, a project opened): its run settings go into the view, only its outputs
//    are shown, and its last solved model of this session comes back as the "last model". Never a GemPy run.
//  - While it is active, the view's run settings are written into it (saved with the project; each change is an Undo step like any edit).
//  - #5301b: a new solved model is kept, compact, as its block.
import { retryLazy } from "../../lib/lazyRetry.js";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useCompare } from "./compareState.js"; // TASKS.csv #5302
const CompareOverlay = retryLazy(() => import("./CompareOverlay.jsx"));
import { useStore } from "../../lib/store.jsx";
import { notice } from "../../lib/notices.js";
import { interpretationsFromFile, visibilityPlan, withActiveSettings, sameSettings, packBlock, lastModels, modelsOfLoad, modelsPlan, SETTING_KEYS } from "../../lib/interpretations.js";

// run: [value, setter, ...] in the order of SETTING_KEYS; show(ids, visible) (the view's showSurfaces); surfaces: the model surfaces; last / setLast: the view's
// last solved model and its plain setter (it keeps its own logs stamp)
export default function InterpretationSync({ run, show: showSurfaces, surfaces, last, setLast, setNotices }) {
  const { interpretations: raw, setInterpretations, voxelModels, addVoxelModel, updateVoxelModel, removeVoxelModel, viewerUiStateSeq } = useStore();
  const I = useMemo(() => interpretationsFromFile(raw) || (raw?.list?.length === 1 ? raw : null), [raw]);
  const fresh = !!raw?.fresh, act = I?.list.find((r) => r.id === I.active);
  const settings = Object.fromEntries(SETTING_KEYS.map((k, i) => [k, run[2 * i]]));
  const sKey = JSON.stringify(settings), aKey = JSON.stringify(act?.settings ?? null);
  const shownActive = useRef(undefined), skipOnce = useRef(false), seenLast = useRef(last);

  // #5311 — another load (a reprojection, another tab): the models kept in the old coordinates go, before the effects below read or write them
  const reloaded = useRef(false);
  useEffect(() => { reloaded.current = modelsOfLoad(viewerUiStateSeq); }, [viewerUiStateSeq]);

  // the first Duplicate: both get the view's settings, and the original keeps the model solved before it (the copy has none yet)
  useEffect(() => {
    if (!fresh) return;
    const lb = last, first = raw.list[0].id;
    setInterpretations((cur) => {
      if (!cur?.fresh) return cur;
      const { fresh: _f, ...rest } = cur; // the mark of the first Duplicate, dropped
      return { ...rest, list: rest.list.map((r) => ({ ...r, settings: r.settings ?? settings, ...(r.id === first && lb ? { block: packBlock(lb) } : {}) })) };
    });
    if (lb) { lastModels.set(first, lb); seenLast.current = null; setLast(null); }
  }, [fresh]);

  // gone while this project is open: the first Duplicate undone, so the original is the project again — its outputs shown, its last model back
  const latest = useRef(null);
  latest.current = { I, surfaces, voxels: voxelModels, updateVoxelModel }; // updateVoxelModel: #5487, the project shown at the unmount
  useEffect(() => () => {
    const { I: L, surfaces: S = [], voxels: V = [] } = latest.current || {};
    const first = L?.list[0], sIds = new Set(S.map((x) => x.id)), all = [...S, ...V];
    if (!first || !first.outputs.some((id) => all.some((o) => o.id === id))) return; // another project
    const off = new Set(first.hidden), hiddenNow = new Set(all.filter((o) => o.visible === false).map((o) => o.id));
    const sh = first.outputs.filter((id) => !off.has(id) && hiddenNow.has(id));
    if (sh.some((id) => sIds.has(id))) showSurfaces(sh.filter((id) => sIds.has(id)), true);
    for (const id of sh) if (!sIds.has(id)) latest.current.updateVoxelModel(id, { visible: true });
    if (lastModels.has(first.id)) setLast(lastModels.get(first.id));
  }, []);

  // the active one's settings into the view: after a switch, and after Undo / Redo of a settings change
  useEffect(() => {
    if (!I || fresh || !act?.settings || sameSettings(act.settings, settings)) return;
    skipOnce.current = true;
    SETTING_KEYS.forEach((k, i) => { if (k in act.settings) run[2 * i + 1](act.settings[k]); });
  }, [I?.active, aKey, fresh]);

  // the view's settings into the active one (not in the render that is bringing the active one's own in)
  useEffect(() => {
    if (!I || fresh) return;
    if (skipOnce.current) { skipOnce.current = false; return; }
    setInterpretations((cur) => (cur?.fresh ? cur : withActiveSettings(cur, settings)));
  }, [sKey, fresh]);

  // the active one changed: only its outputs shown, and its last model of this session back
  useEffect(() => {
    if (!I || fresh) return;
    const was = shownActive.current;
    if (was === I.active) return;
    shownActive.current = I.active;
    if (was !== undefined && !reloaded.current) { // #5311: after another load `last` is still the old one's here
      if (last) lastModels.set(last.interp ?? was, last); // interp: #5322, the one its run started in
      const lb = lastModels.get(I.active) ?? null;
      seenLast.current = lb; setLast(lb);
    }
    const sIds = new Set((surfaces || []).map((s) => s.id));
    const { show, hide } = visibilityPlan(I, { surfaces, voxels: voxelModels });
    if (show.some((id) => sIds.has(id))) showSurfaces(show.filter((id) => sIds.has(id)), true);
    if (hide.some((id) => sIds.has(id))) showSurfaces(hide.filter((id) => sIds.has(id)), false);
    for (const id of show) if (!sIds.has(id)) updateVoxelModel(id, { visible: true });
    for (const id of hide) if (!sIds.has(id)) updateVoxelModel(id, { visible: false });
  }, [I?.active, fresh]);

  useEffect(() => { reloaded.current = false; }); // #5311: only for the effects of the load's own render

  // #5322 — Undo of a Delete brings its block models back, Redo takes them away again (its surfaces: surfaceUndo.js)
  useEffect(() => {
    const { add, remove, lost } = modelsPlan(I, voxelModels);
    for (const m of add) addVoxelModel(m, m.id);
    for (const id of remove) removeVoxelModel(id);
    if (lost) setNotices?.((p) => [...p, notice("{n} deleted item(s) can't come back: Undo ran out of memory for them.", { n: lost })]);
  }, [I?.list.map((r) => r.id).join()]);

  // #5301b — a new solved model: its interpretation's block, the active one's unless its run started in another (#5322), whose last model it then is
  useEffect(() => {
    if (!I || fresh || last === seenLast.current) return;
    seenLast.current = last;
    if (!last) return;
    const to = last.interp ?? I.active;
    lastModels.set(to, last);
    if (to !== I.active) { const own = lastModels.get(I.active) ?? null; seenLast.current = own; setLast(own); }
    const block = packBlock(last);
    if (block) setInterpretations((cur) => cur && { ...cur, list: cur.list.map((r) => (r.id === to ? { ...r, block, rerun: undefined /* #5311 */ } : r)) });
  }, [last]);

  const cmp = useCompare(); // TASKS.csv #5302 — Compare's view, while it is open
  return cmp.on ? <Suspense fallback={null}><CompareOverlay surfaces={surfaces} /></Suspense> : null;
}
