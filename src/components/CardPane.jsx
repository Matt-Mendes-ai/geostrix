// TASKS.csv #5779 (group 8, Matt's yes of 2026-12-27) — a Geophysics side panel as cards, in place of numbered steps: a card per part of the job, Fine-tune, the action and
// what stands under it, on one screen. A result folds the cards to one line each, what they hold in it, and stands under them in figures; a folded card opens on its line.
//   steps: [{ key, label, sum (the one line, folded), body, open (before a result; default true; "always": after one too), head (false: no line of its own while open, before a result),
//     info (beside the open card's name), under (a card of its own under it, while it is open), name (its name folded: a file's), before (over the card: a tab strip),
//     plain (its body is cards of its own: none round them while it is open) }]
//   action: beside — a ⋯ menu at its end
//   one: opening a card folds the others; tabs: the choice over the cards; after: what stands under the action
// Every card stays mounted, folded or not: a part that sets a value when it mounts does so either way (as StepPane's steps).
import React, { useEffect, useRef, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { RightMark } from "./foldMarks.jsx";
import { StepMessage } from "./StepPane.jsx";
import { splitUnit } from "./tileParts.jsx";
import { takeStep, STEP_EVENT } from "../lib/stepRequest.js";
import { metresBlock } from "../lib/metresBlock.js";

export default function CardPane({ id, label, top, message = null, tabs, steps, one = false, action, result, fineTune, after, needsMetres = false }) {
  const box = useRef(null), ready = result?.key != null, blocked = needsMetres ? metresBlock() : null;
  const [asked, setAsked] = useState({}); // card -> opened or folded by the user
  const isOpen = (s) => asked[s.key] ?? (s.open === "always" || (!ready && s.open !== false));
  const show = (key, on = true) => setAsked((a) => (one && on ? Object.fromEntries(steps.map((s) => [s.key, s.key === key])) : { ...a, [key]: on }));
  const seen = useRef(result?.key ?? null);
  useEffect(() => {
    const k = result?.key ?? null;
    if (k !== seen.current) { setAsked({}); if (k != null) setTimeout(() => box.current?.querySelector?.('[data-step-body="result"]')?.scrollIntoView?.({ block: "nearest" })); }
    seen.current = k;
  }, [result?.key]); // a new result folds the cards and is brought into view
  useEffect(() => {
    const take = () => { const k = takeStep(id); if (k?.[0] === "+") setAsked((a) => ({ ...a, [k.slice(1)]: true })); /* #5973 */ else if (k != null) show(k); };
    take();
    const on = (e) => { if (e.detail?.id === id) take(); };
    window.addEventListener(STEP_EVENT, on);
    return () => window.removeEventListener(STEP_EVENT, on);
  }, [id]);
  return (
    <div ref={box} className="gs-steps cp" data-tiles="" data-step-pane={id} data-step={ready ? "result" : steps[0]?.key}>
      {top}
      {message != null && message !== false && message !== "" && <StepMessage message={message} />}
      {tabs}
      {steps.map((s) => { const on = isOpen(s), plain = on && s.plain, head = !plain && (ready || !on || s.head !== false); return (<React.Fragment key={s.key}>
        {s.before}
        <div data-step-body={s.key} className={plain ? undefined : "tl-card"} role="group" aria-label={s.label}>
          {head && <CardHead label={on ? s.label : s.name || s.label} sum={s.sum} info={s.info} open={on} onClick={() => show(s.key, !on)} />}
          <div className="cp-body" hidden={!on}>{s.body}</div>
        </div>
        {s.under && <div className="tl-card" hidden={!on}>{s.under}</div>}
      </React.Fragment>); })}
      {ready && <div data-step-body="result" role="region" aria-label={`${label}: ${tr("Result")}`} className="tl-card">{result.body}</div>}
      {fineTune}
      {blocked && action && <div role="note" data-metres-only="" className="tl-caution">{blocked}</div>}
      {action && <div className="cp-go"><button type="button" className="gs-btn gs-btn--primary gs-btn--block" {...(action.attrs || {})} onClick={action.onClick} disabled={action.disabled || !!blocked} title={action.title} style={{ justifyContent: "center", marginBottom: 0 }}>{action.icon}{action.label}</button>{action.beside}</div>}
      {after}
    </div>
  );
}

const CardHead = ({ label, sum, info, open, onClick }) => (
  <button type="button" data-btn-own="" className="cp-head" aria-expanded={open} onClick={onClick} title={typeof label === "string" && label.length > 24 ? label : undefined}><span><b>{label}</b>{!open && sum && <small>{sum}</small>}</span>{open && info && <em>{info}</em>}<RightMark /></button>
);

// a card of its own that opens on its line; sum: what it holds; onOpen: its owner keeps whether it is open
export function FoldCard({ label, sum, children, open, onOpen, ...rest }) {
  return <details data-more-fold="" className="tl-card cp-fold" open={open} {...rest}><summary className="cp-head" onClick={onOpen && ((e) => { e.preventDefault(); onOpen(!open); })}><span><b>{label}</b>{sum && <small>{sum}</small>}</span><RightMark /></summary><div className="cp-body">{children}</div></details>;
}

// what a second tab holds: not on screen until that tab is chosen (scripts/word-count.mjs counts its words as behind a fold)
export const TabBody = ({ children }) => children;

// a fact in a pill; warn: a caution, short, its whole sentence in the tooltip or one click away
export function Chip({ warn = false, title, onClick, open, children }) {
  const more = { className: warn ? "cp-chip cp-chip--warn" : "cp-chip", title };
  return onClick ? <button type="button" data-btn-own="" {...more} aria-expanded={open} onClick={onClick}>{children}</button> : <span {...more}>{children}</span>;
}

// "DC resistivity / IP line (2D, SimPEG)", translated -> the pane header's name and the grey line under it
export function titleAndSub(whole) {
  const [title, sub] = splitUnit(whole);
  return { title, sub: sub && <small style={{ color: "var(--color-text-muted)" }}>{sub}</small> };
}
