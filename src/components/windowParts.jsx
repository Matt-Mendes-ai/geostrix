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

// a count over the result; warn: amber, with no number of its own; words: the value is words, read in the page's direction
export function Stat({ name, value, warn = false, words = false, title }) {
  return <span className="ge-stat" title={title} style={warn ? { color: "var(--color-warn-text)", borderColor: "var(--color-warn-border)" } : undefined}>{name}{value != null && <> <b><bdi dir={words ? undefined : "ltr"}>{value}</bdi></b></>}</span>;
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
// beside a result: its cautions, the worst three in view, each one short line that opens to its reasons ({ short, full }; full left out: the line says it all); then what the run did (did: sentences)
export function Cautions({ list, did = [], show = 3 }) {
  const items = [...list, ...did.map((full) => ({ full }))], rest = items.slice(list.length ? show : 0), first = list.slice(0, show);
  if (!items.length) return null;
  const ul = { margin: 0, paddingInlineStart: 16, display: "flex", flexDirection: "column", gap: 4 }, link = { cursor: "pointer", color: "var(--color-link)", listStyle: "none" };
  const item = (c, k) => <li key={k}>{c.short && c.full ? <details><summary style={{ cursor: "pointer", listStyle: "none" }} title={tr("Why")}>{c.short}</summary><div style={{ marginTop: 2, color: "var(--color-text-secondary)" }}>{c.full}</div></details> : <span style={c.short ? undefined : { color: "var(--color-text-secondary)" }}>{c.short || c.full}</span>}</li>;
  return (
    <div role="note" style={{ padding: "8px 10px", borderRadius: 6, fontSize: "var(--font-size-sm)", lineHeight: 1.5, border: `1px solid var(${list.length ? "--color-warn-border" : "--color-border"})`, background: list.length ? "var(--color-warn-bg)" : "var(--color-bg-subtlest)", color: "var(--color-warn-text)" }}>
      {first.length > 0 && <ul style={ul}>{first.map(item)}</ul>}
      {rest.length > 0 && <details style={{ marginTop: first.length ? 4 : 0 }}><summary style={link}>{first.length ? (rest.length === 1 ? tr("1 more note") : tr("{n} more notes", { n: rest.length })) : tr("Details ({n})", { n: rest.length })}</summary><ul style={{ ...ul, marginTop: 4 }}>{rest.map(item)}</ul></details>}
    </div>
  );
}
