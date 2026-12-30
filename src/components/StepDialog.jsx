// TASKS.csv #4073 — one shell for every pop-up that is really a short job: the georeferencing dialog of #4071 was restyled as steps and Matt asked for the same everywhere
// ("I like the way the cross section pop up window was restyled. We should do similar for all pop up windows"). It is StepPane's idea (#4070, components/StepPane.jsx:
// a step bar, one question per step, Back / Next and one gold primary, a Result step) in a dialog:
//   - the step bar: numbered circles joined by a line, the current one gold like StepPane's pill; a finished step opens again (going back deletes nothing);
//   - ONE step on screen (only its body is mounted); a dialog that is one screen passes one step: no bar, Cancel and the primary;
//   - the footer: Back (Cancel on the first step) and the ONE gold primary (.gs-btn--primary, #4069): its label and its action belong to the step; with no
//     action it goes to the next step. The last step is the check / Result: its primary is the thing the dialog is for (Place, Import, Run);
//   - a Help-card slot: the header's "?" opens it, so the long explanations live there. Pass the card's content as a <details open> with a <summary> title: the word count reads a <details> body as folded (#3939);
//   - a hint (one short sentence saying what is missing, or what to do) and an error, both shown under the step.
// TASKS.csv #5214 — optional slots on a step, drawn in the standard order: purpose (one line), the inputs (render), advanced <AdvancedFold changes={…}>…</AdvancedFold> ("Advanced · N changed"),
// preview { node, stale?, onCancel? } (tagged Approximate; Cancel while it is stale), then the hint / error and the named primary. A step with none of them is drawn as before.
// The parts are exported too, with the shared styles, so a dialog that cannot be steps yet looks like the same family.
// TASKS.csv #5779 — hintIn: true: the step draws its hint itself (id "step-hint-<step>"), where the footer has no room for it; the gold button still points at it. bodyStyle: the body's own style on top (a window with two lines in it is small).
// TASKS.csv #5653 — missing: true (something on this step is still needed: no tick once passed); hintGo: () => … makes the hint a button that goes there.
// steps: [{ key, label, render: () => node, primary: { label, onClick?, disabled?, title?, attrs? } (null: the step has its gold button itself, #5779), secondary?: { label, onClick, disabled?, title? } (#4169: a plain button beside the primary), footer?: node (#5779: before it), aside?: node (#5779: beside Close, with inlineHint), hint?: string }] (labels already translated); at / onAt: the step index, owned by the dialog
// (it needs to know it); panelStyle: extra panel styles merged last (a resizable dialog); help: node | null (a <details open>); error: string | null; title: the dialog's name; extra: header controls before the Help button.
import React from "react";
import { X } from "./icons.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useTouchedDraft } from "../lib/leaveGuard.js"; // TASKS.csv #5436
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { overlay } from "../lib/modalStyles.js";
import { activateOnKey } from "../lib/a11y.js";
import { t as tr } from "../lib/i18n.js";
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #5286 — an error given as a notice keeps its details behind More

// TASKS.csv #5214, #5290 — a step's live preview { node, stale?, onCancel? }, the one slot StepDialog and the Grade shell pane's Cut-off step draw: tagged
// Approximate (a preview is a cheaper picture of what the run will make, never the run), with Cancel while a stale one has a job of its own to stop.
export function StepPreview({ preview, style = null }) {
  if (!preview) return null;
  return (
    <div data-step-preview="" style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 }}>
        <span>{tr("Approximate")}</span>
        {preview.stale && preview.onCancel && <button type="button" data-preview-cancel="" className="gs-btn gs-btn--sm" onClick={preview.onCancel}>{tr("Cancel")}</button>}
      </div>
      {preview.node}
    </div>
  );
}

export const stepDialogStyles = {
  body: { padding: 16, overflow: "auto", display: "flex", gap: 16, flex: 1, flexWrap: "wrap", minHeight: "min(360px, 125vh - 600px)" /* TASKS.csv #6085 — as before from 768 px up; on a lower screen it gives way (150 at 600), or a long message pushed the foot's buttons out of the window */ },
  label: { fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)" },
  note: { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 },
  warn: { padding: "6px 10px", background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 6, fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" },
  error: { padding: "8px 10px", background: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: 6, fontSize: "var(--font-size-base)", color: "var(--color-danger-text)" },
  input: { width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "4px 6px", color: "var(--color-text)", fontSize: "var(--font-size-base)" },
};
const S = stepDialogStyles;

// the step bar: circles 1..n joined by a line; labels are the steps' names
// TASKS.csv #4145 — reachAll: a step ahead opens from the bar too (the import dialogs: their later steps hold the source CRS, the north reference, the element list and the
// below-detection rule, and nothing else led there when the dialog saw nothing to flag). A chip you can open is a button (Tab, Enter), as the passed ones were only a click.
export function StepBar({ steps, at, onAt, label, reachAll = false }) {
  return (
    <div role="list" aria-label={label} style={{ display: "flex", padding: "10px 16px", borderBottom: "1px solid var(--color-border)", background: "var(--color-bg-subtle)" }}>
      {steps.map((s, i) => {
        const on = i === at, lacks = i < at && !!s.missing, done = i < at && !s.skipped && !lacks; // lacks: #5653 // skipped: a step the user passed over shows a dash, not the tick of a step done (#4158 (10)); it can still be gone back to
        return (
          <div key={s.key} role="listitem" aria-current={on ? "step" : undefined} style={{ flex: i < steps.length - 1 ? 1 : "none", display: "flex", alignItems: "center", gap: 8, fontSize: "var(--font-size-base)", color: on ? "var(--color-text)" : "var(--color-text-muted)", fontWeight: on ? 600 : 400 }}>
            {(() => { const open = i < at || (reachAll && !on); const Chip = open ? "button" : "span"; return (
            <Chip {...(open ? { type: "button", onClick: () => onAt(i), "aria-label": s.label } : {})} style={{ width: 22, height: 22, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "var(--font-size-sm)", cursor: open ? "pointer" : "default", padding: 0, font: "inherit",
              background: on ? "var(--btn-primary-bg)" : "var(--color-bg)", color: on ? "var(--btn-primary-text)" : done ? "var(--color-success-fg)" : lacks ? "var(--color-warn-text)" : "var(--color-text-muted)",
              border: `${on ? 2 : 1}px solid ${on ? "var(--btn-primary-border)" : done ? "var(--color-success-fg)" : lacks ? "var(--color-warn-border)" : "var(--color-border-light)"}` }}>{done ? "✓" : lacks ? "!" : i < at ? "–" : i + 1}</Chip>); })()}
            {s.label}{i < steps.length - 1 && <span style={{ flex: 1, height: 1, background: "var(--color-border-light)", marginInlineStart: 6 }} />}
          </div>
        );
      })}
    </div>
  );
}

// zIndex: a dialog that must stand above another open dialog (the CRS question over the import's column matching, #3951); cancelLabel: the first step's
// way out when it is not a cancel ("Decide later" on an unset CRS); overlayProps: spread on the overlay (the first-run wizard swallows a file dropped
// beside its drop area, so the 3D view under it does not import it); a step's primary.attrs: spread on the gold button (data-start-next / data-start-done,
// which the tests and the Guide find it by, as StepPane's action does, #4070). All optional (TASKS.csv #4073, side 2).
export default function StepDialog({ asks = false, title, onClose, steps, at, onAt, help = null, error: given = null, extra = null, width = "min(1120px, 96vw)", zIndex = null, cancelLabel = null, overlayProps = null, panelStyle = null, reachAll = false, inlineHint = false, cancelLast = false /* #5779: Cancel stands beside the primary, at the end */, fit = false /* #5779 group 17: with inlineHint, the foot's buttons as wide as their words */ }) {
  const error = React.isValidElement(given) ? given.props.msg ?? null : given; // TASKS.csv #5870 — a dialog may hand over its <PaneMsg msg>: its words are read here, else the bar is empty
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [touch] = useTouchedDraft(asks ? title : null); // #5436 — asks: a project switch asks once anything in it was changed
  useEscapeKey(() => (helpOpen ? setHelpOpen(false) : onClose()));
  useFocusTrap();
  const i = Math.max(0, Math.min(steps.length - 1, at)), step = steps[i], one = steps.length === 1;
  const p = step.primary || {};
  const hintId = "step-hint-" + i; // #5217 — a disabled primary points at the hint that says why
  const reserveHint = steps.some((s) => "hint" in s); // a dialog with a hint keeps its slot, so the dialog does not change height as the hint comes and goes
  // #5779 — inlineHint: the reason Import waits stands in the footer beside it, not on a line above
  const hintEl = step.hint && !step.hintIn && <div id={hintId} role="status" style={S.warn}>{step.hintGo ? <button type="button" data-btn-own="" onClick={step.hintGo} style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", textDecoration: "underline", cursor: "pointer" }}>{step.hint}</button> : step.hint}</div>;
  const cancel = i > 0 || p.onClick === onClose ? null : <button type="button" className="gs-btn" style={cancelLast ? { flexShrink: 0, minWidth: 90, justifyContent: "center" } : fit ? { flexShrink: 0 } : inlineHint ? { width: 180 } : { flex: 1 }} onClick={onClose}>{cancelLabel || tr("Cancel")}</button>;
  const go = () => { if (p.onClick) p.onClick(); else onAt(Math.min(steps.length - 1, i + 1)); };
  return (
    <div style={zIndex != null ? { ...overlay, zIndex } : overlay} {...overlayProps}>
      <div style={{ width, maxHeight: "92vh", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative", ...panelStyle }}
        role="dialog" aria-modal="true" aria-label={title} onChangeCapture={asks ? touch : undefined} data-step-dialog data-step={step.key} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid var(--color-border)" }}>
          <div style={{ fontSize: "var(--font-size-lg)", color: "var(--color-accent-dark)", fontWeight: 600 }}>{title}</div>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            {extra}
            {help && <button type="button" data-dialog-help-btn="" className="gs-btn gs-btn--icon" aria-label={tr("Help")} aria-pressed={helpOpen} onClick={() => setHelpOpen((h) => !h)}>?</button>}
            <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
          </div>
        </div>
        {help && helpOpen && (
          <div role="note" style={{ position: "absolute", insetInlineEnd: 16, top: 54, width: 420, maxWidth: "calc(100% - 32px)", zIndex: 5, background: "var(--color-bg)", border: "1px solid var(--color-border-light)", borderRadius: 10, padding: 14, boxShadow: "0 8px 28px rgba(0,0,0,0.25)", display: "flex", flexDirection: "column", gap: 4 }}>
            {help}
          </div>
        )}
        {!one && <StepBar steps={steps} at={i} onAt={onAt} label={title} reachAll={reachAll} />}
        <div style={step.bodyStyle ? { ...S.body, ...step.bodyStyle } : S.body} data-step-body={step.key}>
          {step.purpose && <div data-step-purpose="" style={{ ...S.note, flexBasis: "100%" }}>{step.purpose}</div>}
          {step.render()}
          {step.advanced && <div style={{ flexBasis: "100%" }}>{step.advanced}</div>}
          {step.preview && <StepPreview preview={step.preview} style={{ flexBasis: "100%" }} />}{/* #5290: Cancel only where a job can be stopped */}
        </div>
        {((!inlineHint && (reserveHint || step.hint)) || error) && (
          <div style={{ padding: "0 16px 12px", display: "flex", flexDirection: "column", gap: 6, minHeight: reserveHint && !inlineHint ? 36 : undefined }}>
            {!inlineHint && hintEl}
            {error && <div role="alert" style={S.error}>{typeof error === "string" ? error : error.text}{error.more && <MoreFold style={{ marginBottom: 0 }}><div style={{ whiteSpace: "pre-line" }}>{error.more}</div></MoreFold>}</div>}
          </div>
        )}
        <div style={{ display: "flex", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--color-border)" }}>
          {/* TASKS.csv #4070 consistency pass (side 2) — a first step whose primary IS the dialog's close (an empty state's "Close") gets no Cancel beside it: two buttons that both close */}
          {i > 0 ? <button type="button" className="gs-btn" style={inlineHint ? { width: 180 } : { flex: 1 }} onClick={() => onAt(i - 1)}>{tr("Back")}</button> : !cancelLast && cancel}
          {inlineHint && <>{step.aside}{/* #5779: a line beside Close ("Not a resource estimate.") */}<span style={{ flex: 1 }} />{hintEl}</>}
          {/* TASKS.csv #4169 — an action that belongs to a step but is not the way on (QAQC's "Export current view"): a plain button between Back and the primary, which then stays the way forward */}
          {step.footer}{/* #5779: "⋯" and what stands before the buttons */}
          {step.secondary && <button type="button" className="gs-btn" style={inlineHint ? { flexShrink: 0 } : { flex: 1.5 }} disabled={!!step.secondary.disabled} title={step.secondary.title} onClick={step.secondary.onClick}>{step.secondary.label}</button>}
          {cancelLast && cancel}
          {step.primary !== null && <button {...p.attrs} type="button" className="gs-btn gs-btn--primary" style={cancelLast ? { flexShrink: 0, minWidth: 190, justifyContent: "center", gap: 8 } : fit ? { flexShrink: 0 } : inlineHint ? { width: 300, maxWidth: "50%" } : { flex: 2 }} disabled={!!p.disabled} aria-describedby={p.disabled && step.hint ? hintId : undefined} title={p.disabled && step.hint ? step.hint : p.title} onClick={go}>{p.label}</button>}
        </div>
      </div>
    </div>
  );
}
