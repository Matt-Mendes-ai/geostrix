// TASKS.csv #4070 — a 3D Modelling pane as steps, like the Guide (Matt's layout C, 2026-11-24: "steps, like the Guide"). One shell for every pane:
//   - a step bar (numbered pills; any pill opens its step, going back deletes nothing);
//   - one question per step, its answer already filled in from the data by the pane;
//   - Back / Next, and on the action step the pane's main action as its one gold primary (#4069);
//   - a Result step, in numbers, that opens by itself when a run lands (result.key changes) and is greyed until then;
//   - the Fine-tune drawer: every other setting, passed in as a closed <MoreFold summary="Fine-tune…"> so the word count reads it as folded (#3939);
//   - the pane header's "?" opens Help (TaskPaneHeader), so the long explanations live there.
// A short pane is one step: no bar, no Back / Next. The step a pane is on is kept for the session (per pane id), so closing and reopening it returns there.
import React, { useEffect, useRef, useState } from "react";
import { t as tr } from "../lib/i18n.js";

import { openHelp } from "../lib/help.js";
import { PencilMark } from "./foldMarks.jsx";
import { requestStep, takeStep, STEP_EVENT } from "../lib/stepRequest.js"; // a step asked for from outside the pane (lib/stepRequest.js)
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
export { requestStep };

const kept = new Map(); // pane id -> step index (this session)

const muted = { color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" };

// steps: [{ key, label, question, body, hint }] (label and question already translated); action: { label, onClick, disabled, title, icon, step, attrs } (step: the index it sits on, default the last; attrs: extra attributes, e.g. data-mcp);
// result: { key, body, label, offTitle } (key: what changes when a new result lands, null before any; label: the Result step's name, default "Result"; offTitle: the tooltip of the greyed pill, default "After the first run"); fineTune: a node (a closed MoreFold);
// label: the pane's name (translated); start: the step a pane opens on the first time ("result" for a pane whose last step is the list the user opens it for; default the first);
// message: what the last action said (an import's note, an error), shown under the step bar inside the step rather than above the bar, so a long one does not push
// the steps down (TASKS.csv #4070, side 2; StepDialog's hint / error slot for panes): a node, a string (a note), or { text, level: "error" | "warn" | "info" }
// helpPage: a Help page id, for a pane with no header of its own (the inline panes of the Layout and Geochem sidebars): a "?" at the end of the step bar opens it
// TASKS.csv #4202 (6): fresh — a pane that is a short form opened and closed with its own state (Geochem's Calculated element) starts on its first step every time it opens, not on the step it was left on
// TASKS.csv #5779 — column: everything in one column, with no step bar: the choices, Fine-tune, the action, then the result under it (result.title: its heading);
// fold: the choices in one line; with it, a result folds everything above it to that line
// a step's `bare`: no card round it, it draws its own (#5779 group 17: Lithology groups)
// a step's `after`: what stands under the action, while its step is open (#5948)
// a step's `named`: its card is a group with the step's name (Find and a screen reader know it by it)
// TASKS.csv #5853 (style A, "Tiles") — a column is white cards on light grey: a card per step, one for the result (result.after: what stands under that card); a pane of steps asks for it with `tiles`
export default function StepPane(props) { return props.column ? <ColumnPane {...props} /> : <Steps {...props} />; }

function ColumnPane({ id, label, steps, action, result, fineTune, top, fold = null, needsMetres = false }) {
  const blocked = needsMetres ? metresBlock() : null, box = useRef(null), ready = result?.key != null && !!result.body;
  const [open, setOpen] = useState(!ready);
  const show = (key) => { setOpen(key !== "result"); setTimeout(() => box.current?.querySelector(`[data-step-body="${key}"]`)?.scrollIntoView({ block: "nearest" })); }; // once the fold has opened or closed
  const seen = useRef(result?.key ?? null);
  useEffect(() => { const k = result?.key ?? null; if (k != null && k !== seen.current) show("result"); seen.current = k; }, [result?.key]); // a new result is brought into view
  useEffect(() => {
    const take = () => { const k = takeStep(id); if (k != null) show(k); };
    take();
    const on = (e) => { if (e.detail?.id === id) take(); };
    window.addEventListener(STEP_EVENT, on);
    return () => window.removeEventListener(STEP_EVENT, on);
  }, [id]);
  const choices = <>
      {steps.map((s) => <div key={s.key} data-step-body={s.key} className={s.bare ? "tl-bare" : "tl-card"} {...(s.named ? { role: "group", "aria-label": s.label } : {})}>{s.body}</div>)}
      {fineTune}
      {blocked && <MetresLine>{blocked}</MetresLine>}
      {action && <PrimaryAction action={action} blocked={blocked} />}
  </>;
  return (
    <div ref={box} className="gs-steps" data-step-pane={id} data-step={ready ? "result" : steps[0].key} data-column="" data-tiles="" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {top}
      {/* one tree with and without a result: the parts inside stay mounted when it folds (the automatic cap is set by one of them) */}
      {fold ? <details data-choices-fold="" open={open || !ready} onToggle={(e) => { if (e.target === e.currentTarget && ready) setOpen(e.currentTarget.open); }}>
        <summary className="tl-card tl-fold" style={{ display: ready ? undefined : "none", marginBottom: open ? 10 : 0 }}><span>{fold}</span><PencilMark /></summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{choices}</div>
      </details> : choices}
      {ready && <div data-step-body="result" role="region" aria-label={`${label}: ${tr("Result")}`} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="tl-card">{result.title && <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}><bdi>{result.title}</bdi></div>}{result.body}</div>{result.after}</div>}
    </div>
  );
}
const MetresLine = ({ children, style }) => <div role="note" data-metres-only="" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45, ...style }}>{children}</div>;
const PrimaryAction = ({ action, blocked, style }) => (
  <button type="button" className="gs-btn gs-btn--primary gs-btn--block" {...(action.attrs || {})} onClick={action.onClick} disabled={action.disabled || !!blocked} title={action.title} style={{ justifyContent: "center", marginBottom: 0, ...style }}>
    {action.icon}{action.label}
  </button>
);

// the step's name under its number, while the pointer or the keyboard is on it
const StepName = ({ tip }) => <div role="tooltip" style={{ position: "absolute", top: "100%", ...tip.at, marginTop: 3, zIndex: 6, padding: "2px 7px", borderRadius: 5, fontSize: "var(--font-size-xs)", whiteSpace: "nowrap", pointerEvents: "none", background: "var(--color-text)", color: "var(--color-bg)" }}>{tip.text}</div>;

function Steps({ id, label, steps, action, result, fineTune, top, start = 0, message = null, helpPage = null, needsMetres = false /* #5340: the action builds in metres */, fresh = false, names = false, tiles: cards = false }) {
  const [tip, setTip] = useState(null);
  const blocked = needsMetres ? metresBlock() : null;
  const resultLabel = result?.label || tr("Result");
  const all = result ? [...steps, { key: "result", label: resultLabel, body: result.body, icon: result.icon }] : steps;
  const last = all.length - 1;
  const [atNow, setAtState] = useState(() => Math.min((fresh ? null : kept.get(id)) ?? (start === "result" ? last : start), last));
  const gone = atNow >= steps.length && !(result && (result.key != null || result.body)); // TASKS.csv #5690 — on Result, and the result is gone (its surface was removed)
  const at = gone ? Math.max(0, steps.length - 1) : atNow; // the step that makes one, not an empty step
  const setAt = (i) => { const k = Math.max(0, Math.min(last, i)); kept.set(id, k); setAtState(k); };
  // a new result opens the Result step (not the one there when the pane opened)
  const seen = useRef(result?.key ?? null);
  useEffect(() => {
    const k = result?.key ?? null;
    if (k != null && k !== seen.current) setAt(last);
    seen.current = k;
  }, [result?.key]); // only a new result moves the pane
  const keys = all.map((s) => s.key).join("|");
  useEffect(() => {
    const take = () => { const k = takeStep(id); const i = k == null ? -1 : keys.split("|").indexOf(k); if (i >= 0) setAt(i); };
    take();
    const on = (e) => { if (e.detail?.id === id) take(); };
    window.addEventListener(STEP_EVENT, on);
    return () => window.removeEventListener(STEP_EVENT, on);
  }, [id, keys]);
  const step = all[Math.min(at, last)];
  const onResult = result && at === last;
  const resultReady = !!(result && result.key != null);
  const actionAt = action ? (action.step ?? steps.length - 1) : -1;
  const one = all.length === 1;
  // TASKS.csv #5779 (Matt, 2026-12-26: "names shown on hover") — names: each step's name shows at once on hover and on keyboard focus, the greyed Result's too
  const nameTip = (text, i) => {
    const show = (e) => { const b = e.currentTarget, half = i < all.length / 2; setTip({ text, at: half ? { left: b.offsetLeft } : { right: b.parentElement.clientWidth - b.offsetLeft - b.offsetWidth } }); }, hide = () => setTip(null);
    return { onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide };
  };
  const tiles = all.every((s) => s.icon); // TASKS.csv #5706 — steps that all bring an icon are named square buttons, not numbers
  return (
    <div className="gs-steps" data-step-pane={id} data-step={step.key} data-tiles={cards ? "" : undefined}>
      {top}
      {!one && (
        <div role="tablist" aria-label={label} style={{ display: "flex", gap: 4, margin: "2px 0 8px", flexWrap: tiles ? "wrap" : undefined, position: names ? "relative" : undefined }}>
          {all.map((s, i) => {
            const isResult = result && i === last, off = isResult && !resultReady, on = i === at;
            if (tiles) return (
              <button key={s.key} type="button" role="tab" aria-selected={on} disabled={off} onClick={() => setAt(i)} data-btn-own="" className="gs-mapstrip-btn" style={{ flex: "1 0 56px" }}
                title={off ? result.offTitle || tr("Not yet") : undefined} aria-label={`${i + 1}. ${s.label}`}><s.icon size={16} aria-hidden="true" /><span>{s.label}</span></button>
            );
            return (
              <button key={s.key} type="button" role="tab" aria-selected={on} disabled={off && !names} aria-disabled={(off && names) || undefined} onClick={() => { if (!off) setAt(i); }} data-btn-own="" {...(names ? nameTip(off ? `${s.label}: ${tr("Not yet")}` : s.label, i) : {})}
                title={names ? undefined : off ? result.offTitle || tr("Not yet") : s.label} aria-label={`${i + 1}. ${s.label}`}
                style={{ flex: on ? "1 0 auto" : 1, minWidth: on ? 0 : 24, height: 24, borderRadius: 12, cursor: off ? "default" : "pointer", fontSize: "var(--font-size-xs)", fontWeight: 600, padding: on ? "0 8px" : "0 4px", /* TASKS.csv #4232 (8): "3 Sha…" at Text size Larger */
                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  border: `${on ? 2 : 1}px solid ${on ? "var(--btn-primary-border)" : "var(--color-border)"}`,
                  background: on ? "var(--btn-primary-bg)" : off ? "var(--color-bg-subtle)" : "var(--color-bg)",
                  color: on ? "var(--btn-primary-text)" : off ? "var(--color-text-faint)" : "var(--color-text-secondary)" }}>
                {on ? `${i + 1} ${s.label}` : i + 1}
              </button>
            );
          })}
          {tip && <StepName tip={tip} />}
          {helpPage && <button type="button" data-btn-own="" data-step-help={helpPage} onClick={() => openHelp(helpPage)} aria-label={`? ${label}`}
            style={{ flex: "none", width: 24, height: 24, borderRadius: 12, padding: 0, cursor: "pointer", fontSize: "var(--font-size-xs)", fontWeight: 600, border: "1px solid var(--color-border)", background: "var(--color-bg)", color: "var(--color-text-secondary)" }}>?</button>}
        </div>
      )}
      {message != null && message !== "" && message !== false && <StepMessage message={message} />}
      {/* every step stays mounted, only the shown one visible: a step's parts that set a value when they mount (the Grade shell's automatic cap,
          ShellCapNote) do so whichever step is open, as they did in the one long pane */}
      {all.map((s, i) => (
        <div key={s.key} data-step-body={s.key} hidden={i !== at} className={cards ? (s.bare ? "tl-bare" : "tl-card") : undefined}>
          {s.question && <div style={{ fontWeight: 600, marginBottom: 6 }} title={s.hint || undefined}>{s.question}</div>}
          {s.body}
        </div>
      ))}
      {blocked && action && at === actionAt && <MetresLine style={{ marginTop: 8 }}>{blocked}</MetresLine>}
      {action && at === actionAt && <PrimaryAction action={action} blocked={blocked} style={{ marginTop: 8, marginBottom: undefined }} />}
      {all.map((s, i) => s.after && <div key={s.key} hidden={i !== at} style={{ marginTop: 10 }}>{s.after}</div>)}
      {!one && (
        <div style={{ display: "flex", justifyContent: "space-between", gap: 6, margin: "8px 0" }}>
          <button type="button" className="gs-btn gs-btn--sm" onClick={() => setAt(onResult ? 0 : at - 1)} disabled={at === 0} style={at === 0 ? { visibility: "hidden" } : undefined}>
            {tr("Back")}
          </button>
          {at < last && !(result && at + 1 === last && !resultReady) && at !== actionAt && (
            <button type="button" className="gs-btn gs-btn--sm" onClick={() => setAt(at + 1)}>{tr("Next")}</button>
          )}
          {at === actionAt && resultReady && <button type="button" className="gs-btn gs-btn--sm gs-btn--quiet" onClick={() => setAt(last)}>{resultLabel}</button>}
        </div>
      )}
      {fineTune}
    </div>
  );
}

// a row of choices as radio cards (a step's answer): options [{ value, label, sub, title, disabled }]
export function StepChoices({ value, options, onChange, label, columns = 1 }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} disabled={o.disabled} title={o.title} onClick={() => onChange(o.value)} data-btn-own=""
            style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 6, textAlign: "start", padding: "5px 8px", borderRadius: 6, cursor: o.disabled ? "default" : "pointer",
              background: on ? "var(--color-bg-subtle)" : "var(--color-bg)", color: o.disabled ? "var(--color-text-faint)" : "var(--color-text)", fontSize: "var(--font-size-sm)",
              border: `${on ? 2 : 1}px solid ${on ? "var(--btn-primary-border)" : "var(--color-border)"}`, minWidth: 0 }}>
            <span style={{ fontWeight: on ? 600 : 400, minWidth: 0, overflowWrap: "anywhere" /* #4232 (8): "Along …" */ }}>{o.label}</span>
            {o.sub != null && <span style={{ ...muted, flexShrink: 0 }}>{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

// a Result step's numbers: rows [{ label, value, level }] (level: "high" red, "some" amber, "muted" grey and light: a figure the pane says not to lean on)
export function StepNumbers({ rows }) {
  const colour = { high: "var(--color-danger-fg)", some: "var(--color-warn-text-strong)", muted: "var(--color-text-muted)" };
  return (
    <div role="table" style={{ display: "grid", gridTemplateColumns: "1fr auto", columnGap: 10, rowGap: 3, fontSize: "var(--font-size-sm)", marginBottom: 6 }}>
      {rows.filter(Boolean).map((r) => (
        <React.Fragment key={r.label}>
          <span role="rowheader" style={{ color: "var(--color-text-secondary)" }} title={r.title}>{r.label}</span>
          <span role="cell" style={{ fontWeight: r.level === "muted" ? 400 : 600, textAlign: "end", color: colour[r.level] || "var(--color-text)" }}>{r.value}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

// the message slot's look: a plain string is a note; { text, level } takes StepDialog's error / warn colours, or the info box
const MESSAGE_LOOK = {
  error: { role: "alert", style: { background: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", color: "var(--color-danger-text)" } },
  warn: { role: "status", style: { background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", color: "var(--color-warn-text)" } },
  info: { role: "status", style: { background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", color: "var(--color-text-secondary)" } },
};
export function StepMessage({ message }) {
  if (React.isValidElement(message) || Array.isArray(message)) return <div data-step-message="" style={{ marginBottom: 8 }}>{message}</div>;
  const m = typeof message === "string" ? { text: message, level: "info" } : message;
  const look = MESSAGE_LOOK[m.level] || MESSAGE_LOOK.info;
  return <div data-step-message="" role={look.role} style={{ padding: "6px 9px", borderRadius: 6, fontSize: "var(--font-size-sm)", lineHeight: 1.45, marginBottom: 8, ...look.style }}>{m.text}</div>;
}
