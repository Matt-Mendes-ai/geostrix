// TASKS.csv #5779 — what the one-window tools (Grade × thickness, Variogram, Grade estimation) share beyond toolParts.jsx: the grouped Fine-tune, the counts over a
// result and the footer's line. Imported only by the lazy tools, so they cost no startup size.
import React from "react";
import { t as tr } from "../lib/i18n.js";

// Fine-tune's groups, side by side while there is room
export function TuneGroups({ min = 230, children }) {
  return <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`, gap: "12px 18px", padding: "10px 12px", border: "1px solid var(--color-border)", borderRadius: 8, background: "var(--color-bg-subtlest)" }}>{children}</div>;
}
export function TuneGroup({ title, children }) {
  return (
    <div role="group" aria-label={title} style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      <div style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, color: "var(--color-text)" }}>{title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "8px", alignItems: "end" }}>{children}</div>
    </div>
  );
}
export const wide = { gridColumn: "1 / -1" }; // a choice or a line across both columns of its group

// a count over the result; warn: amber, with no number of its own
export function Stat({ name, value, warn = false, title }) {
  return <span className="ge-stat" title={title} style={warn ? { color: "var(--color-warn-text)", borderColor: "var(--color-warn-border)" } : undefined}>{name}{value != null && <> <b><bdi dir="ltr">{value}</bdi></b></>}</span>;
}
export const stats = { display: "flex", flexWrap: "wrap", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
export const choiceRow = { display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "flex-end" };
export const choiceBox = { width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 7px", color: "var(--color-text)", fontSize: "var(--font-size-base)" };

// in the footer, always in view
export function NotAnEstimate() {
  return <b style={{ alignSelf: "center", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text-strong)" }}>{tr("Not a resource estimate.")}</b>;
}
// over a result made with other settings
export function StaleLine() {
  return <div role="status" data-stale="" style={{ color: "var(--color-warn-text)", fontSize: "var(--font-size-sm)" }}>{tr("Settings changed since this run. Run again.")}</div>;
}
