// TASKS.csv #5301 — the interpretation row at the top of the Strat. stack pane: which interpretation is active, and Duplicate / Rename / Compare / Delete
// (lib/interpretations.js). Before the first Duplicate it is one choice in the "⋯" (#5779), and the project is as it always was. A switch is one Undo step: the field,
// the live stack and the trend change together; the 3D view follows (InterpretationSync), never re-running a model.
import { useMemo, useState } from "react";
import { useStore } from "../../lib/store.jsx";
import { askConfirm } from "../../lib/confirmDialog.js";
import { t as tr } from "../../lib/i18n.js";
import { Field, MoreMenu } from "../../components/toolParts.jsx"; // TASKS.csv #5779
import { amber, box, menuItem } from "./panes/paneParts.jsx";
import { layerStamp, isStaleStamp } from "../../lib/layerStamp.js";
import { unitSourceRows } from "../../lib/unitSource.js";
import { useCompare, setCompare } from "./compareState.js"; // TASKS.csv #5302
import CompareTable from "./CompareTable.jsx";
import { interpretationsFromFile, duplicateInterpretation, switchInterpretation, renameInterpretation, deleteInterpretation, keepModels } from "../../lib/interpretations.js";

// surfaces: the model surfaces (ViewerModule's implicitSurfaces); removeSurface(id): the view's own remove (kept for Undo, #3494); unitField: the layer
// the units are read from (#5278), for the #5301b mark on a block solved from logs that have changed since (as the last model's, #2388)
export default function InterpretationBar({ surfaces, removeSurface, unitField }) {
  const { layers, interpretations: raw, setInterpretations, stratStack, setStratStack, structuralTrends, setStructuralTrends, voxelModels, removeVoxelModel, undoCheckpoint } = useStore();
  const I = interpretationsFromFile(raw) || (raw?.list?.length === 1 ? raw : null);
  const [renaming, setRenaming] = useState(null);
  const cmp = useCompare(); // TASKS.csv #5302 — Compare: two at a time, the active one and the next by default
  const compare = () => setCompare(cmp.on ? { on: false, diff: false } : { on: true, diff: false, a: I.active, b: I.list.find((r) => r.id !== I.active).id });
  const act = I?.list.find((r) => r.id === I.active);
  const rows = unitSourceRows(layers, unitField), now = useMemo(() => layerStamp(rows), [rows]);
  const live = { stack: stratStack, settings: act?.settings ?? null, trend: structuralTrends?.use?.implicit ?? null, surfaces, voxels: voxelModels };
  const step = () => { try { undoCheckpoint?.(); } catch { /* no history */ } };
  const takeTrend = (trend) => { if ((structuralTrends?.use?.implicit ?? null) !== trend) setStructuralTrends((t) => ({ ...t, use: { ...t?.use, implicit: trend ?? undefined } })); };

  const duplicate = () => {
    import("./InterpretationSync.jsx"); // the 3D view's half, fetched now
    step();
    const next = duplicateInterpretation(I, live);
    setInterpretations(I ? next : { ...next, fresh: true });
  };
  const switchTo = (id) => {
    const s = switchInterpretation(I, id, live);
    if (!s) return;
    step();
    setInterpretations(s.next); setStratStack(s.stack); takeTrend(s.trend);
  };
  const remove = async () => {
    if (!await askConfirm(tr("Delete \"{name}\" and its model outputs?", { name: act.name }), { okLabel: tr("Delete"), destructive: true })) return;
    const r = deleteInterpretation(I, act.id, live);
    if (!r) return;
    step();
    // a removed model surface opens an Undo step of its own (surfaceUndo.js): the surfaces go first and the rest joins their step, so one Ctrl+Z
    // brings back the interpretation, its stack, its surfaces and its block models together
    const sIds = new Set((surfaces || []).map((s) => s.id)), gone = r.drop.filter((id) => sIds.has(id));
    keepModels(voxelModels.filter((v) => r.drop.includes(v.id)), act.id); // #5322 — for Undo: InterpretationSync puts them back
    for (const id of r.drop) if (!sIds.has(id)) removeVoxelModel(id);
    if (gone.length && removeSurface) { gone.forEach((id) => removeSurface(id)); await new Promise((ok) => setTimeout(ok, 100)); }
    setInterpretations(r.next);
    if (r.stack) { setStratStack(r.stack); takeTrend(r.trend); }
  };
  const commitName = () => { if (renaming != null) { step(); setInterpretations(renameInterpretation(I, act.id, renaming)); } setRenaming(null); };

  return (<>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", justifyContent: "flex-end", gap: 6, marginBottom: 8 }}>
      {I && <div style={{ flex: "1 1 112px", minWidth: 0 }}><Field label={tr("Interpretation")}>{renaming != null
        ? <input aria-label={tr("Name")} autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} onBlur={commitName}
            onKeyDown={(e) => { if (e.key === "Enter") commitName(); else if (e.key === "Escape") setRenaming(null); }} style={box} />
        : <select aria-label={tr("Interpretation")} value={I.active} onChange={(e) => switchTo(e.target.value)} style={box}>
            {I.list.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>}</Field></div>}
      {act?.rerun && <span style={amber}>{tr("Run the model again")}</span>}{/* #5311 */}
      {isStaleStamp(act?.block?.built, now) && <span style={amber}>{tr("source changed")}</span>}
      <MoreMenu title={tr("Interpretation")} down fit data-interpretation-more="">
        <button type="button" className="gs-btn gs-btn--sm" onClick={menuItem(duplicate)}>{tr("Duplicate")}</button>
        {I && <button type="button" className="gs-btn gs-btn--sm" onClick={menuItem(() => setRenaming(act.name))}>{tr("Rename")}</button>}
        {I?.list.length > 1 && <button type="button" className="gs-btn gs-btn--sm" aria-pressed={cmp.on} onClick={menuItem(compare)}>{tr("Compare")}</button>}
        {I?.list.length > 1 && <button type="button" className="gs-btn gs-btn--sm" onClick={menuItem(remove)}>{tr("Delete")}</button>}
      </MoreMenu>
    </div>
    {cmp.on && I && <CompareTable r={cmp.result} nameA={I.list.find((r) => r.id === cmp.a)?.name} nameB={I.list.find((r) => r.id === cmp.b)?.name} />}
  </>);
}
