import React, { useMemo, useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { toExportCsv, crsCell } from "../lib/tabular.js"; // TASKS.csv #444; crsCell: #1053
import { boundaryInterceptRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1053 — the project CRS for the CSV
import { saveFile } from "../lib/desktop.js";
import { feetHolesNote } from "../lib/metresBlock.js"; // TASKS.csv #5753
import { backdropProps } from "../lib/modalStyles.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { usePrompt } from "./usePrompt.jsx"; // TASKS.csv #1779
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { useVirtualRows } from "../lib/useVirtualRows.js";
import { Field, MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import { openHelp } from "../lib/help.js"; // TASKS.csv #4611 — the "?" card links to the Contact picks page

// TASKS.csv #84 — geological architecture layer 3 (drillhole -> geological-boundary intercepts as
// explicit control points). `intercepts` is computed fresh by ViewerModule's computeIntercepts() every
// time this modal opens (derived from layers.litho/layers.alt + the current desurveyed traces, not its
// own stored table — see interceptId's comment in ViewerModule.jsx). Excluding an intercept here doesn't
// touch the underlying imported interval data at all; it only keeps that one row's position from being
// sent to the implicit-modelling tools as a control point (gatherLithoSurfaceSpec / runAlterationModel
// both check excludedIntercepts before adding a point) — the same review-then-exclude workflow #52's
// own follow-up note asked for.
// TASKS.csv #88 — the "soft constraint" toggle: a point marked soft still feeds the run, but with a
// real GemPy nugget value instead of the default near-zero one, so the fitted surface is only
// APPROXIMATELY pulled toward it rather than forced exactly through it — useful for a pick you trust
// less (ambiguous logging, a suspect assay) without excluding it outright.
// TASKS.csv #52 (c) — NAMED INTERCEPT SETS. Exclusion (the first column) is a project-wide statement
// about a pick: "this log is wrong, never use it". A SET is a per-run statement: "these picks are the
// UPPER basalt, those are the lower one". The repeated-unit case #61 flagged needs the second, because
// one logged code appearing at several levels in the pile is one code and several surfaces, and without
// sets every pick of it anywhere on the property is forced onto a single surface.
// The set column only appears once a set has been created and selected for editing, so the table is
// unchanged for anyone not using the feature.
// TASKS.csv #2209 (review #2174, WA gold) — 13,759 intercepts: the 3D view passed computeIntercepts() as a prop, so every viewer change
// (a layer eye, a hover) recomputed them and re-rendered every row: 1.2-2.1 s per toggle and a 670 MB heap while open. Now the modal takes
// one snapshot when it opens (getIntercepts) and draws only the rows in sight (#5779: all of them by scrolling, no pages), so a viewer change costs some 40 rows.
const ROW_H = 25;
export default function BoundaryInterceptsModal({ intercepts: interceptsProp = null, getIntercepts = null, excludedIntercepts, softIntercepts, onToggle, onToggleSoft, onCancel,
  interceptSets = [], onAddSet, onRenameSet, onDeleteSet, onToggleInSet, onSetMembership }) {
  const [snapshot] = useState(() => (getIntercepts ? getIntercepts() || [] : null)); // #2209 — computed once, when the modal opens
  const intercepts = snapshot || interceptsProp || [];
  const [askPrompt, promptEl] = usePrompt(); // TASKS.csv #1779 — window.prompt throws in Electron
  const { project, collars, survey } = useStore(); // #1053; collars, survey: #5753
  const [layerFilter, setLayerFilter] = useState("all");
  const [unitFilter, setUnitFilter] = useState("all");
  const [holeFilter, setHoleFilter] = useState("");
  const [editingSetId, setEditingSetId] = useState("");
  const editingSet = interceptSets.find((x) => x.id === editingSetId) || null;
  const memberSet = useMemo(() => new Set(editingSet ? editingSet.ids || [] : []), [editingSet]);

  // TASKS.csv #1271 — the codes of the chosen layer, with their counts: an alteration code under Vein / dyke gave an empty table
  const units = useMemo(() => {
    const n = new Map();
    for (const i of intercepts) if (layerFilter === "all" || i.layerKey === layerFilter) n.set(i.unit, (n.get(i.unit) || 0) + 1);
    return [...n.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  }, [intercepts, layerFilter]);
  const excludedSet = useMemo(() => new Set(excludedIntercepts), [excludedIntercepts]);
  const softSet = useMemo(() => new Set(softIntercepts), [softIntercepts]);

  const shown = useMemo(() => intercepts.filter((i) =>
    (layerFilter === "all" || i.layerKey === layerFilter) &&
    (unitFilter === "all" || i.unit === unitFilter) &&
    (!holeFilter || i.hole_id.toLowerCase().includes(holeFilter.toLowerCase()))
  ), [intercepts, layerFilter, unitFilter, holeFilter]);

  const excludedCount = intercepts.filter((i) => excludedSet.has(i.id)).length;
  const softCount = intercepts.filter((i) => softSet.has(i.id)).length;

  // TASKS.csv #444 — was a hand-built join(","): a unit or hole name containing a comma or quote shifted
  // every column after it. Now quoted properly (toCsv) and saved through the normal Save dialog.
  const exportCsv = () => {
    const rows = boundaryInterceptRows(intercepts, { crs: crsCell(project) /* #1053 — the CRS of x / y, as a column (#1064) */, excluded: excludedSet, soft: softSet }); // #1083 — rows in lib, tested
    saveFile({ suggestedName: "boundary_intercepts.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(rows), note: feetHolesNote([...(collars || []), ...(survey || [])], project) /* #5753 */ });
  };

  // TASKS.csv #4073 (Matt: "similar for all pop up windows"; "too wordy … cut, don't just cap") — a StepDialog of ONE step (a table to review, not a
  // sequence of questions): Export CSV the gold primary and Close the way out; what the picks are, what unticking and soft do, and what a set is are in the Help card.
  // TASKS.csv #5779 (group 13, as Matt approved) — the filters and the set in one row, the counts as chips, and named tick columns in place of a square and a circle to click.
  const heading = tr("Contact picks"); // the dialog's name, seen (a JSX title= would count it as a tooltip)
  const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 };
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{heading}</summary>
      <div style={note}>{tr("Each lithology/alteration interval's top, placed in 3D along its hole's desurveyed trace: the control points the implicit-modelling tools read on the Modelling tab.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Untick Use to keep a pick out of a surface without changing the imported data. Tick Soft and the run honours it only approximately (a GemPy nugget tolerance) instead of exactly.")}</div>
      <div style={{ ...note, marginTop: 6 }}><b>{tr("Intercept sets")}</b>{" "}{tr("A named subset of these picks, so a unit that repeats in the pile can be modelled as the separate surfaces it is, not as one.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Build a set here, then choose it on the Modelling tab to restrict a run to it. Sets are saved with the project and exclude nothing: a pick left out of the active set is just not used by that run.")}</div>
      <button type="button" data-btn-own="" data-dialog-help-page="contact-picks" onClick={() => openHelp("contact-picks")} style={{ background: "none", border: "none", padding: 0, marginTop: 6, color: "var(--color-link)", cursor: "pointer", font: "inherit", fontSize: "var(--font-size-sm)" }}>{tr("More")}</button>
    </details>
  );
  const addSet = () => askPrompt(tr("New set name…"), "", (n) => { const id = n && n.trim() && onAddSet ? onAddSet(n.trim()) : null; if (id) setEditingSetId(id); });
  const stat = (name, value) => <span className="ge-stat">{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const steps = [
    { key: "intercepts", label: tr("Intercepts"), primary: { label: tr("Export CSV"), onClick: exportCsv, disabled: !intercepts.length }, render: () => (
      <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 11 }}>
        {promptEl}
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <Field label={tr("Layer")}><select aria-label={tr("Filter by layer")} value={layerFilter} onChange={(e) => { setLayerFilter(e.target.value); setUnitFilter("all"); }} style={{ ...sel, width: 130 }}>
            <option value="all">{tr("All layers")}</option>
            <option value="litho">{tr("Lithology")}</option>
            <option value="alt">{tr("Alteration")}</option>
            <option value="vein">{tr("Vein / dyke")}</option>
          </select></Field>
          <Field label={tr("Unit")}><select aria-label={tr("Filter by unit")} value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)} style={{ ...sel, width: 130 }}>
            <option value="all">{tr("All units")}</option>
            {units.map(([u, n]) => <option key={u} value={u}>{`${u} (${n})`}</option>)}
          </select></Field>
          <Field label={tr("Hole")}><input value={holeFilter} onChange={(e) => setHoleFilter(e.target.value)} placeholder={tr("Hole ID…")} style={{ ...sel, width: 120 }} /></Field>
          <span style={{ flex: 1 }} />
          {/* TASKS.csv #52 (c) — set editor. */}
          <Field label={tr("Set")}><select aria-label={tr("Intercept set being edited")} value={editingSetId} onChange={(e) => setEditingSetId(e.target.value)} style={{ ...sel, width: 170 }}>
            <option value="">{tr("— no set being edited —")}</option>
            {interceptSets.map((x) => <option key={x.id} value={x.id}>{x.name} ({(x.ids || []).length})</option>)}
          </select></Field>
          <button type="button" className="gs-btn" onClick={addSet}>{tr("New…")}</button>
          {editingSet && <MoreMenu down title={tr("Options")}>
            <button type="button" className="gs-btn" onClick={() => askPrompt(tr("Rename set"), editingSet.name, (n) => { if (n && n.trim()) onRenameSet?.(editingSet.id, n.trim()); })}>{tr("Rename")}</button>
            <button type="button" className="gs-btn" style={{ color: "var(--color-danger-icon)" }} onClick={async () => { if (await askConfirm(tr("Delete the set \"{name}\"? The intercepts themselves are untouched.", { name: editingSet.name }))) { onDeleteSet?.(editingSet.id); setEditingSetId(""); } }}>{tr("Delete")}</button>
          </MoreMenu>}
        </div>
        <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
          {stat(tr("Picks"), shown.length < intercepts.length ? `${shown.length.toLocaleString()} / ${intercepts.length.toLocaleString()}` : intercepts.length.toLocaleString())}{stat(tr("Left out"), excludedCount.toLocaleString())}{stat(tr("Soft"), softCount.toLocaleString())}
          {editingSet && <><span style={{ flex: 1 }} />{stat(tr("In the set"), (editingSet.ids || []).length.toLocaleString())}
            <button type="button" onClick={() => onSetMembership?.(editingSet.id, shown.map((i) => i.id), true)} className="gs-btn gs-btn--sm">{tr("Add the {shown} shown", { shown: shown.length.toLocaleString() })}</button>
            <button type="button" onClick={() => onSetMembership?.(editingSet.id, shown.map((i) => i.id), false)} className="gs-btn gs-btn--sm">{tr("Remove the {shown} shown", { shown: shown.length.toLocaleString() })}</button></>}
        </div>
        {shown.length === 0 ? (
          <div style={{ padding: "16px 10px", textAlign: "center", color: "var(--color-text-muted)", fontSize: "var(--font-size-base)" }}>
            {intercepts.length === 0 ? tr("No litho/alteration intervals loaded yet.") : tr("No intercepts match the current filters.")}
          </div>
        ) : <PickRows rows={shown} excluded={excludedSet} soft={softSet} members={editingSet ? memberSet : null} onToggle={onToggle} onToggleSoft={onToggleSoft} onToggleInSet={(id) => onToggleInSet?.(editingSet.id, id)} />}
      </div>
    ) },
  ];

  return <StepDialog title={heading} onClose={onCancel} steps={steps} at={0} onAt={() => {}} inlineHint help={help} cancelLabel={tr("Close")} width="min(1120px, 95vw)" panelStyle={{ height: "min(90vh, 900px)" }} overlayProps={backdropProps(onCancel)} />;
}

// the picks, the rows in sight only. members: the ids of the set being edited; null: no set, no column
function PickRows({ rows, excluded, soft, members, onToggle, onToggleSoft, onToggleInSet }) {
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(rows.length, ROW_H);
  const pad = (h) => h > 0 && <tr style={{ height: h }}><td colSpan={members ? 10 : 9} style={{ padding: 0, border: "none" }} /></tr>;
  const tick = (i, name, title, checked, onChange, disabled = false) => <td style={td} title={title}><input type="checkbox" aria-label={`${name}: ${i.hole_id} ${i.unit} ${i.from.toFixed(1)}`} checked={checked} disabled={disabled} onChange={() => onChange(i.id)} style={{ margin: 0, verticalAlign: "middle" }} /></td>;
  return (
    <div ref={scrollRef} onScroll={onScroll} style={{ flex: "1 1 0", minHeight: 160, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <table data-contact-picks="" style={{ width: "100%", tableLayout: "fixed", borderCollapse: "separate", borderSpacing: 0, fontSize: "var(--font-size-sm)" }}>
        <thead><tr>
          <th style={{ ...th, width: 62 }}>{tr("Use")}</th><th style={{ ...th, width: 66 }} title={tr("Soft constraint — feeds the model but only approximately honoured")}>{tr("Soft")}</th>{members && <th style={{ ...th, width: 104 }}>{tr("In the set")}</th>}
          <th style={th}>{tr("Layer")}</th><th style={th}>{tr("Hole")}</th><th style={th}>{tr("Unit")}</th><th style={{ ...th, ...end, width: "10%" }}>{tr("From (m)")}</th><th style={{ ...th, ...end }}>X</th><th style={{ ...th, ...end }}>Y</th><th style={{ ...th, ...end }}>Z</th>
        </tr></thead>
        <tbody>
          {pad(topPad)}
          {rows.slice(startIndex, endIndex).map((i) => { const out = excluded.has(i.id), s = soft.has(i.id); return (
            <tr key={i.id} style={{ height: ROW_H, opacity: out ? 0.45 : 1 }}>
              {tick(i, tr("Use"), out ? tr("Excluded — click to include") : tr("Included — click to exclude"), !out, onToggle)}
              {tick(i, tr("Soft"), s ? tr("Soft (approximate) — click to make hard again") : tr("Hard (exact) — click to make soft"), s, onToggleSoft, out)}
              {members && tick(i, tr("In the set"), members.has(i.id) ? tr("In the set being edited — click to remove") : tr("Not in the set being edited — click to add"), members.has(i.id), onToggleInSet)}
              <td style={td}>{i.layerLabel}</td><td style={td}>{i.hole_id}</td><td style={td}>{i.unit}</td><td style={{ ...td, ...end }}>{i.from.toFixed(1)}</td>
              <td style={{ ...td, ...end }}>{i.x.toFixed(0)}</td><td style={{ ...td, ...end }}>{i.y.toFixed(0)}</td><td style={{ ...td, ...end }}>{i.z.toFixed(0)}</td>
            </tr>); })}
          {pad(bottomPad)}
        </tbody>
      </table>
    </div>
  );
}

const sel = { minHeight: 34, boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "7px 9px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const th = { textAlign: "start", padding: "5px 9px", color: "var(--color-text-secondary)", fontWeight: 600, position: "sticky", top: 0, zIndex: 1, background: "var(--color-bg)", borderBottom: "1px solid var(--color-border)", whiteSpace: "nowrap" };
const td = { padding: "0 9px", overflow: "hidden", textOverflow: "ellipsis", color: "var(--color-text-strong)", whiteSpace: "nowrap", borderBottom: "1px solid var(--color-border-subtle)" };
const end = { textAlign: "end" };
