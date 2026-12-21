// TASKS.csv #5215 (usability phase 4) — the guide bar of a learning path (src/lib/learn): one step at a time, over the tab and never in its way. Presentational: LearnHost.jsx
// holds the state. The bar carries the step's name and its buttons only; what a step does, when to use it, what it needs and what you should see are the Help page behind "Help".
// Dismissable (Esc, Close), keyboard-operable, and closing it loses no work. An empty project is asked before its sample opens (the credit shown word for word).
import React from "react";
import { t as tr } from "../lib/i18n.js";

// keys that other screens already translate (dynamic, so no new counted words)
const K = { step: "Step {i} of {n}", sample: "Try it with the example", none: "No data yet.", add: "Add data", guide: "Guide", done: "Done", next: "Next", waiting: "Waiting", open: "Open", help: "Help", back: "Back", close: "Close" };
const WORD = { done: K.done, next: K.next, waiting: K.waiting };
const DOT = { done: "var(--color-success-fg)", next: "var(--color-tier-basic)", waiting: "var(--color-border)" };

export default function LearnBar({ path, credit, status, at, ask, onOpen, onBack, onNext, onClose, onHelp, onSample, onGo = () => {} }) {
  const n = status.steps.length, s = status.steps[at];
  return (
    <div data-learn={path.id} role="status" aria-label={tr(K.guide)} tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
      className="ge-card" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 56, zIndex: 55, width: "min(560px, calc(100vw - 24px))", padding: "8px 10px", borderRadius: 10, boxShadow: "var(--shadow-pop)", fontSize: "var(--font-size-sm)", display: "flex", flexDirection: "column", gap: 6 }}>
      {ask ? (<>
        <div data-learn-ask="">{tr(path.none || K.none)}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-learn-sample="" onClick={onSample}>{tr(K.sample)}</button> {/* gs-primary-alt */}
          <button type="button" className="gs-btn gs-btn--sm" data-learn-add="" onClick={onOpen}>{tr(K.add)}</button>
          <button type="button" className="gs-btn gs-btn--sm" data-learn-close="" onClick={onClose}>{tr(K.close)}</button>
        </div>
        <div data-learn-credit="" lang="en" dir="auto" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{credit ?? path.sample.credit}</div>
      </>) : (<>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 600 }}>{tr(K.step, { i: at + 1, n })}</span>
          <span style={{ flex: 1 }}>{tr(s.label)}</span>
          <span style={{ display: "flex", gap: 4 }}>
            {status.steps.map((x, i) => (
              <button key={x.id} data-btn-own="" type="button" data-learn-dot={x.state} aria-current={i === at ? "step" : undefined} aria-label={`${tr(x.label)}: ${tr(WORD[x.state])}`} title={`${tr(x.label)}: ${tr(WORD[x.state])}`} onClick={() => onGo(i)}
                style={{ width: 9, height: 9, padding: 0, borderRadius: "50%", border: i === at ? "2px solid var(--color-text)" : "1px solid var(--color-border)", background: DOT[x.state], cursor: "pointer" }} />
            ))}
          </span>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {s.act && <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-learn-open="" onClick={onOpen}>{tr(K.open)}</button>}
          <button type="button" className="gs-btn gs-btn--sm" data-learn-help="" onClick={() => onHelp()}>{tr(K.help)}</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="gs-btn gs-btn--sm" data-learn-back="" disabled={at === 0} onClick={onBack}>{tr(K.back)}</button>
          <button type="button" className="gs-btn gs-btn--sm" data-learn-next="" disabled={at === n - 1} onClick={onNext}>{tr(K.next)}</button>
          <button type="button" className="gs-btn gs-btn--sm" data-learn-close="" onClick={onClose}>{tr(K.close)}</button>
        </div>
        {path.endCard && at === n - 1 && (
          <div data-learn-end="" style={{ borderTop: "1px solid var(--color-border)", paddingTop: 6, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <b>{tr(path.endCard)}</b><span style={{ flex: 1 }}>{tr(path.endNote)}</span>
            <button type="button" className="gs-btn gs-btn--sm" data-learn-end-help="" onClick={() => onHelp(path.endHelp)}>{tr(K.help)}</button>
          </div>
        )}
      </>)}
    </div>
  );
}
