// TASKS.csv #3994 (Matt, v0.2.6, Century) — "Sort by the holes" above the stratigraphic stack's list, at any time (the run's own question offers it too): a preview of the moves
// (lib/holesOrder.js: the fewest moves, units the holes never show together keep their place, contradictions listed and not forced), then Apply (TASKS.csv #4025: one Ctrl+Z step; the in-pane Undo went). A marked unconformity is kept by its
// unit, so it goes with it. The plan is the parent's (computed from the logs and the stack); this only draws it and sets the order.
import React, { useEffect } from "react";
import { t as tr } from "../../lib/i18n.js";
import { movesText } from "../../lib/holesOrder.js";
import { amberBox } from "./panes/paneParts.jsx";

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4, marginTop: 4 };

// plan: holesOrderPlan(...) of the stack as it is now; label(unit) -> the name shown; setStackUnits(order); open, setOpen: the preview, opened from the pane's "⋯" (#5779);
// children: what the pane says when the holes disagree with the stack (#2926), first in the amber box
export function contradictionText(c, label) {
  return c.kind === "loop"
    ? tr("{units}: each pair is clear in the holes, but together they go round in a circle", { units: [...new Set(c.units)].map(label).join(", ") })
    : tr("{a} / {b}: {x} holes one way, {y} the other", { a: label(c.units[0]), b: label(c.units[1]), x: c.aAbove, y: c.bAbove });
}

// the pairs the holes do not settle, in one line: the counts are explained once
const notSettled = (plan, label) => tr("Not settled by the holes: {list}.", { list: plan.contradictions.slice(0, 4).map((c, i) => (c.kind !== "loop" && i && plan.contradictions[0].kind !== "loop" ? `${label(c.units[0])} / ${label(c.units[1])}: ${c.aAbove}, ${c.bAbove}`
  : contradictionText(c, label))).join("; ") });

export default function SortByHoles({ stackUnits, plan, label, setStackUnits, open: preview = false, setOpen: setPreview, children = null }) {
  useEffect(() => { if (stackUnits.length < 2) setPreview?.(false); }, [stackUnits.length]);
  if (stackUnits.length < 2) return null;
  const apply = () => { setStackUnits([...plan.order]); setPreview(false); };
  const open = !!plan && preview;
  return (
    <div data-sort-by-holes="" style={{ display: "contents" }}>
      {(children || (!open && plan?.contradictions.length > 0)) && <div role="note" style={{ ...amberBox, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
        {children}
        {!open && plan?.contradictions.length > 0 && <div>{notSettled(plan, label)}</div>}
      </div>}
      {open && (
        <div role="group" aria-label={tr("Sort by the holes")} style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", background: "var(--color-bg-subtle)", fontSize: "var(--font-size-xs)", lineHeight: 1.45 }}>
          {plan.same
            ? <div>{tr("The holes give no reason to move a unit: the order already follows them where they speak.")}</div>
            : <div>{tr("Moves: {moves}.", { moves: movesText(plan, label, { up: (u, n) => tr("{unit} up {n}", { unit: u, n }), down: (u, n) => tr("{unit} down {n}", { unit: u, n }), more: (n) => tr("and {n} more", { n }) }).join(", ") })}</div>}
          {plan.kept.length > 0 && <div style={note}>{plan.kept.length === 1
            ? tr("{n} unit stays where it is: the holes do not place it.", { n: plan.kept.length })
            : tr("{n} units stay where they are: the holes do not place them.", { n: plan.kept.length })}</div>}
          {plan.fewHoles?.length > 0 && <div style={note}>{tr("Placed from 1-2 holes only: {list}.", { list: plan.fewHoles.map(label).join(", ") })}</div> /* TASKS.csv #5204 */}
          {plan.contradictions.length > 0 && <div role="note" style={{ ...note, color: "var(--color-warn-text)" }}>{tr("Not settled by the holes (kept as you set them): {list}.", { list: plan.contradictions.slice(0, 4).map((c) => contradictionText(c, label)).join("; ") })}</div>}
          {!plan.same && <div style={note}>{tr("A marked unconformity goes with its unit.")}</div>}
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            {!plan.same && <button type="button" className="gs-btn gs-btn--sm" style={{ fontWeight: 600 }} onClick={apply}>{tr("Apply")}</button>}
            <button type="button" className="gs-btn gs-btn--sm" onClick={() => setPreview(false)}>{plan.same ? tr("Close") : tr("Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
