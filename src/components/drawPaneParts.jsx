// TASKS.csv #5779 (Matt, 2026-12-26: style A for every tool panel, #5853) — what the two drawing panes, Interpretation lines and Unit polygons, have in common
// beside tileParts.jsx: a named box, a switch, Undo and Cancel, and the row of something drawn.
import React from "react";
import { t as tr } from "../lib/i18n.js";

// a list or a text box in a white box, its name over it
export const Boxed = ({ label, children }) => <label className="tl-field"><span>{label}</span><div className="tl-box">{children}</div></label>;
export const Switch = ({ label, title, checked, onChange }) => <label className="tl-switch" title={title}><span>{label}</span><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>;

export const UndoCancel = ({ n, onUndo, onCancel }) => (
  <div className="tl-pair">
    <button className="gs-btn tl-btn" type="button" onClick={onUndo} disabled={!n}>{tr("Undo point")}</button>
    <button className="gs-btn tl-btn" type="button" onClick={onCancel}>{tr("Cancel")}</button>
  </div>
);

// TASKS.csv #2522 — a removed row comes back; outside the list, so it stays when the last one went
export const Restore = ({ name, onClick }) => <button className="gs-btn gs-btn--block" style={{ marginBottom: 0 }} type="button" onClick={onClick}>{tr("Restore \"{name}\"", { name: name || "" })}</button>;

// what is drawn, one white row each: a mark in its colour, the name, a figure, then its buttons [Icon, name, onClick, colour]
export const DrawnRows = ({ title, rows }) => (
  <div>
    <div className="tl-lab" style={{ marginBottom: 5 }}>{title} <b style={{ color: "var(--color-text)" }}>{rows.length}</b></div>
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      {rows.map(({ mark, name, tip, figure, on, acts }, i) => (
        <div key={i} className="sp-row" style={on ? { boxShadow: "0 0 0 1.5px var(--color-accent)" } : undefined}>
          <span className="sp-row-name" style={{ cursor: "default" }} title={tip}>{mark}<span><bdi>{name}</bdi></span></span>
          <span style={{ flexShrink: 0, fontSize: "var(--font-size-sm)", lineHeight: 1.25, textAlign: "end", color: "var(--color-text-muted)" }}>{figure}</span>
          <span style={{ display: "flex", flexShrink: 0 }}>{acts.filter(Boolean).map(([Icon, label, onClick, color]) => <button key={label} type="button" data-btn-own="" className="sp-row-icon" style={{ width: 24, color }} aria-label={label} onClick={onClick}><Icon size={14} /></button>)}</span>
        </div>
      ))}
    </div>
  </div>
);
