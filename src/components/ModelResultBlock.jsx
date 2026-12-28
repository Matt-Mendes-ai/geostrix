// TASKS.csv #3988 (Matt, 2026-11-21: "the add as block model menu and build blocks should be close to each other. Perhaps have them pinned at the top of the side panel.") —
// one Result block at the top of the 3D Modelling side panel, stuck there while the rest scrolls under it: the last model's line, Build the blocks (its settings folded
// under it, the block count in one line), then the three Add buttons, in the order a user takes them. No behaviour of its own: the buttons are the ones that were in the
// "Last model" card, the build panel is SurfaceSolidsPanel in its inline form, and every setting is still there. Shown once a model exists, or while the build panel is open.
import React, { useState } from "react";
import { Box, Layers3, ChevronDown, ChevronUp, X } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { matchLines } from "../lib/matchLines.js"; // #5958, #5977

export default function ModelResultBlock({ last, stale, buildPanel, onClose, onUnitVolumes, onBlockModel, onModelledLayer, pBtn }) {
  // a short panel starts folded to its heading line; the chevron opens it
  const [open, setOpen] = useState(() => (typeof window === "undefined" ? true : window.innerHeight >= 700));
  const line = last
    ? (stale ? tr("Built from a lithology log that has changed since:") + " " : "") + tr("Last model ({title}, {when}).", { title: last.title, when: last.when })
    : tr("No model yet.");
  const short = last && !stale ? last.title : line; // #5779: the time is in the tooltip
  const match = matchLines(last);
  const [byUnit, setByUnit] = useState(false);
  const can = !!last && !last.structural; // a structural model has no litho block to add (#1554)
  const why = !last ? tr("Build the blocks first.") : null;
  const addBtn = (onClick, Icon, label, title, tail) => <button onClick={onClick} disabled={!can && !!why} title={why || title} className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: tail ? 0 : 5, opacity: !can && why ? 0.5 : 1, cursor: !can && why ? "default" : "pointer" }}><Icon size={14} />{" "}{label}</button>;
  return (
    <>
    <div style={{ height: 8 }} aria-hidden="true" />{/* the gap above is not part of the pinned block: nothing peeks over it while it is pinned */}
    <div data-result-block="" style={{ position: "sticky", top: 0, zIndex: 4, margin: "0 0 8px", padding: "8px 10px", borderRadius: 12, background: "var(--color-bg)", boxShadow: "0 1px 3px rgba(26,32,40,0.14), 0 2px 8px rgba(26,32,40,0.08)", fontSize: "var(--font-size-sm)", maxHeight: "calc(100vh - 200px)", overflowY: "auto" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: open ? 6 : 0 }}>
        <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", opacity: stale ? 0.55 : 1, ...(open ? { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }) }} title={line}><b>{tr("Result")}</b>{" "}<span style={{ color: stale ? "var(--color-warn-text)" : "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>{short}</span></div>
        <button data-btn-own="" type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? tr("Fold the result block") : tr("Open the result block")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)", padding: 0, flexShrink: 0 }}>{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</button>
        {!last && onClose && <button data-btn-own="" type="button" onClick={onClose} aria-label={tr("Close")} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-text-secondary)", padding: 0, flexShrink: 0 }}><X size={14} /></button>}
      </div>
      {match.lines.length > 0 && <div style={{ margin: open ? "-2px 0 8px" : "4px 0 0", fontSize: "var(--font-size-xs)", lineHeight: 1.4, color: "var(--color-text-secondary)", opacity: stale ? 0.55 : 1, userSelect: "text" }}>
        {match.lines.map((l, i) => <div key={i} data-match={i ? "modelled" : "logged"}>{l.text}</div>)}
        {match.units.length > 0 && <button type="button" data-btn-own="" className="sp-link" aria-expanded={byUnit} title={match.units.join("\n")} style={{ fontSize: "inherit" }} onClick={() => setByUnit((v) => !v)}>{tr("By unit")}</button>}
        {byUnit && match.units.length > 0 && <div tabIndex={0} style={{ whiteSpace: "pre-line", maxHeight: 140, overflowY: "auto" }}>{match.units.join("\n")}</div>}
      </div>}
      {open && (<div data-tiles="">
        {buildPanel}
        <div style={{ marginTop: 8 }}>
          {last?.structural ? null : (<>
            {addBtn(onUnitVolumes, Box, tr("Add unit volumes (closed)"), tr("Each modelled unit as a solid, closed at the model box: for export (DXF / OBJ), volume, tonnage, sections, plans and as an estimation domain"))}
            {addBtn(onBlockModel, Box, tr("Add as block model"), tr("The model's units as a block model, with every block-model tool. The space above every modelled top is left out."))}
            {addBtn(onModelledLayer, Layers3, tr("Add \"modelled unit\" layer to holes"), tr("The modelled unit at each logged litho interval, as a layer beside the logged litho: strip log, 3D and sections."), true)}
          </>)}
          {why && <div style={{ marginTop: 4, fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{why}</div>}
        </div>
      </div>)}
    </div>
    </>
  );
}
