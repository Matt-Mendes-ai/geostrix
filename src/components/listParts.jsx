// TASKS.csv #5945 — the rows of StrixViewer's layer list, as 3D Modelling's Model tab has them (#5689): a mark, the name, a word or a count, the eye; a press opens the row's card.
import React, { useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff } from "./icons.js";
import { t as tr } from "../lib/i18n.js";

export function EyeButton({ on, name, title = null, onClick }) {
  const says = title || (on ? tr("Hide") : tr("Show"));
  return <button type="button" data-btn-own="" className="sp-row-icon" aria-pressed={!!on} aria-label={`${on ? tr("Hide") : tr("Show")} ${name}`} title={says} onClick={onClick}>{on ? <Eye size={15} /> : <EyeOff size={15} />}</button>;
}

// before: a tick at the row's start; extra: what stands before the eye (a count, a warning); eye: { on, title, onClick }; onName: a press on the name does this and the arrow alone opens the card
// under: what always stands under the row (a legend, a note); children: the card. Ref'd by data-row for the tests and the walk-throughs.
export function ListRow({ id, mark = null, name, label = null, title, sub = null, before = null, extra = null, eye = null, open = false, onOpen = null, onName = null, onMenu, picked = false, under = null, children }) {
  const shown = open && !!children, whole = title || (typeof name === "string" ? name : undefined), arrow = shown ? <ChevronDown size={14} /> : <ChevronRight size={14} className="sp-flip" />;
  return (
    <div data-row={id} onContextMenu={onMenu}>
      <div className={`sp-row${shown ? " sp-row--open" : ""}${picked ? " sp-row--picked" : ""}`}>
        {before}
        <button type="button" data-btn-own="" className="sp-row-name" aria-expanded={onName || !onOpen ? undefined : shown} title={whole} onClick={onName || onOpen || undefined}>{mark}
          {sub ? <span className="sp-two"><span dir="auto">{label || name}</span><small>{sub}</small></span> : <span dir="auto">{label || name}</span>}</button>
        {extra}{eye && <EyeButton name={name} {...eye} />}
        {onOpen && (onName ? <button type="button" data-btn-own="" className="sp-row-icon" aria-expanded={shown} aria-label={`${tr("More")}: ${name}`} title={tr("More")} onClick={onOpen}>{arrow}</button> : <span className="sp-row-more" aria-hidden="true" onClick={onOpen}>{arrow}</span>)}
      </div>
      {shown && <div className="sp-card"><div className="sp-stack">{children}</div></div>}
      {under}
    </div>
  );
}

export const Count = ({ children, title }) => <small className="lr-count" title={title}>{children}</small>;

// its number moves at once, the store is told each time (as these sliders always did)
export function OpacityLine({ value = 1, name, title, onChange }) {
  return <label className="bm-line" title={title}><span>{tr("Opacity")}</span><span className="tl-slider"><input type="range" min={0.1} max={1} step={0.05} value={value} aria-label={tr("Opacity of \"{name}\"", { name })} style={{ "--at": `${(value - 0.1) / 0.009}%` }} onChange={(e) => onChange(Number(e.target.value))} /></span><b dir="ltr">{Math.round(100 * value)} %</b></label>;
}

// which rows are open, kept for the session: each keeps its own state (the user compares two open ones), and a tab switch folds nothing
const kept = new Map();
export function useOpenRows(scope) {
  const [open, setOpen] = useState(() => kept.get(scope) || {});
  return [(id) => !!open[id], (id) => () => setOpen((o) => { const n = { ...o, [id]: !o[id] }; kept.set(scope, n); return n; })];
}
