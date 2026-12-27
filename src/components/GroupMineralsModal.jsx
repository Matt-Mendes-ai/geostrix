// TASKS.csv #4012 — "Group these as one Mineralization layer": the custom layers that each hold one mineral's per cent (a mineral database imported as one
// numeric layer per mineral) become the fields of one wide-form Mineralization layer (lib/groupMinerals.js). Opened from the Custom layers heading.
// ctx is the 3D View's own setters, so this lazy file needs nothing of the project itself; the change is one Undo step and says what it did.
import React, { useMemo, useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap)
import { Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import { backdropProps } from "../lib/modalStyles.js";
import { t as tr } from "../lib/i18n.js";
import { infoNotice } from "../lib/notices.js";
import { numericCustomChoices } from "../lib/customBars.js";
import { groupMinerals, groupProblems } from "../lib/groupMinerals.js";
import { rowsOf } from "../lib/rowTable.js";

const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };

// #5892 — where one mineral had two different per cents: said in the window before the press, and by the notice after it
const twoPerCents = (s) => (s?.both ? tr("One mineral, two per cents: the larger kept in {n} intervals.", { n: s.both.toLocaleString() }) : "");
// the window's lines, [action, sentence]: the action is named only when Merge and Replace differ, as the older layer can bring a per cent of its own
export const twoPerCentLines = (merged, fresh) => {
  const a = twoPerCents(merged?.stats), b = twoPerCents(fresh?.stats);
  return !merged || a === b ? (b ? [["", b]] : []) : [[tr("Merge"), a], [tr("Replace"), b]].filter((l) => l[1]);
};
// -> the sentence the notice says; counts are written as 'name: n' so no wording depends on a plural (a group is always 2 or more layers)
export const groupedText = (s) => tr("Grouped {layers} layers: fields {fields}, intervals {intervals}, holes {holes}.", { layers: s.layers, fields: s.fields, intervals: s.intervals.toLocaleString(), holes: s.holes.toLocaleString() })
  + (s.skipped ? " " + tr("Rows left out (several minerals under one per cent): {skipped}.", { skipped: s.skipped }) : "")
  + (s.both ? " " + twoPerCents(s) : "");

// one way to group: its name (the action in bold, the rest of the sentence after it), then its minerals, intervals and holes; "—" while the pick cannot be grouped
function Outcome({ action, sentence = action, res, ...rest }) {
  const s = res?.stats, after = sentence.startsWith(action) ? sentence.slice(action.length) : null;
  return (
    <div role="group" aria-label={sentence} {...rest} style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "9px 12px" }}>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 5 }}>{after == null ? sentence : <><b style={{ fontWeight: 600, color: "var(--color-text)" }}>{action}</b>{after}</>}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>{[[tr("Minerals"), s?.fields], [tr("Intervals"), s?.intervals], [tr("Holes"), s?.holes]].map(([name, n]) => <div key={name} style={{ flex: 1 }}><div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{name}</div><b style={{ fontSize: "var(--font-size-xl)" }}><bdi dir="ltr">{n == null ? "—" : n.toLocaleString()}</bdi></b></div>)}</div>
    </div>
  );
}

export default function GroupMineralsModal({ customLayers, mnlgy, ids, ctx, onClose }) {
  const choices = useMemo(() => numericCustomChoices(customLayers), [customLayers]);
  const [sel, setSel] = useState(() => new Set(ids?.length ? ids : choices.map((c) => c.id)));
  const [remove, setRemove] = useState(false);
  const picked = useMemo(() => (customLayers || []).filter((l) => sel.has(l.id)), [customLayers, sel]);
  const hasOld = useMemo(() => (rowsOf(mnlgy) || []).length > 0, [mnlgy]);
  const problems = useMemo(() => groupProblems(picked), [picked]);
  const fresh = useMemo(() => (problems.length ? null : groupMinerals(picked)), [picked, problems]);
  const merged = useMemo(() => (problems.length || !hasOld ? null : groupMinerals(picked, mnlgy)), [picked, problems, hasOld, mnlgy]);
  const problemText = (p) => (p.kind === "few" ? tr("Tick at least two layers.") : p.kind === "empty" ? tr("No intervals to group in: {names}.", { names: p.names.join(", ") }) : tr("Per cent layers only; not in per cent: {units}.", { units: p.units.join(", ") }));
  const apply = (res) => {
    if (!res?.rows?.length) return;
    ctx.undoCheckpoint?.(); // what you did before stays its own step
    ctx.setLayers((p) => ({ ...p, mnlgy: res.rows }));
    ctx.setLayerVisible((p) => ({ ...p, mnlgy: true }));
    for (const l of picked) { if (remove) ctx.removeCustomLayer(l.id); else ctx.setCustomVisible((p) => ({ ...p, [l.id]: false })); }
    ctx.setNotices((p) => [...p, infoNotice(groupedText(res.stats))]);
    setTimeout(() => ctx.undoCheckpoint?.(), 400); // the change closes as one step
    onClose();
  };
  const oneMineral = (r) => (r?.fields || []).filter((f) => f.names).map((f) => f.names.join(" = ")).join(", "); // #5892
  const toggle = (id) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ok = !problems.length && fresh?.rows?.length;
  // TASKS.csv #5779 group 17 (Matt, 2026-12-27: "build all five as drawn") — one window: the layers at the start, what Merge and Replace each give beside them, and the two actions in the foot. With no
  // Mineralization layer yet there is one box and one action, Group. What a ticked layer becomes and what Merge does are in the Help card. A press on the backdrop still closes it.
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Mineralization")}</summary>
      <div style={note}>{tr("Each ticked layer becomes a mineral field, joined by hole and depth.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Merge adds these minerals to the Mineralization layer; Replace swaps it for them.")}</div>
    </details>
  );
  const amber = { ...note, color: "var(--color-warn-text)", marginTop: 6 }, one = ok && oneMineral(merged || fresh);
  const steps = [
    { key: "group", label: tr("Group"), bodyStyle: { minHeight: 0 }, render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.25fr)", gap: 18 }}>
        <div>
          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("Layers")}</div>
          <div data-group-layers style={{ display: "flex", flexDirection: "column", maxHeight: 260, overflowY: "auto" }}>
            {choices.map((c) => (
              <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>
                <input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} />
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={c.label}><bdi>{c.label}</bdi></span>
                {c.unit && <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>{c.unit}</span>}
              </label>
            ))}
          </div>
          {!choices.length && <div style={amber}>{tr("No numeric interval layers.")}</div>}
          {problems.map((p) => <div key={p.kind} role="alert" style={amber}>{problemText(p)}</div>)}
          {fresh && !fresh.rows.length && <div role="alert" style={amber}>{tr("No mineral above zero.")}</div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {hasOld && <Outcome data-group-preview-merge="" action={tr("Merge")} sentence={tr("Merge with the Mineralization layer")} res={ok && merged} />}
          <Outcome data-group-preview="" action={hasOld ? tr("Replace") : tr("Mineralization")} sentence={hasOld ? tr("Replace the Mineralization layer") : undefined} res={ok && fresh} />
          {one && <div data-one-mineral="" style={note}>{tr("Read as one mineral: {names}.", { names: one })}</div>}
          {ok && twoPerCentLines(merged, fresh).map(([action, line]) => <div key={action} data-two-per-cents="" style={note}>{action && <b style={{ fontWeight: 600 }}>{action} · </b>}{line}</div>)}
          <Segmented fill label={tr("The layers, afterwards")} value={remove} onChange={setRemove} options={[[false, tr("Hide")], [true, tr("Remove")]]} />
        </div>
      </div>
    ), primary: hasOld ? { label: tr("Merge"), onClick: () => apply(merged), disabled: !ok || !merged?.rows?.length } : { label: tr("Group"), onClick: () => apply(fresh), disabled: !ok },
      secondary: hasOld ? { label: tr("Replace"), onClick: () => apply(fresh), disabled: !ok } : null },
  ];
  const heading = tr("Group as Mineralization"); // the dialog's name, seen (a JSX title= would count it as a tooltip)
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint fit help={help} width="min(640px, 95vw)" overlayProps={backdropProps(onClose)} />;
}
