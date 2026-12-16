// TASKS.csv #5209 (figure standard, pilot: Draw a section) — the small card of "Draw my first section": what is missing and the action that fixes it, or,
// once the section is open, Snapshot to Layout / Draw another section and where the PDF comes from. While the tool is armed the view's own prompt does
// the talking (Click the start, then the end... / Choose the end point), so there is no card. Esc or Close leaves; the task stays pending until it is done.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { MACPASS_CREDIT } from "../../lib/sampleCredits.js";

const row = { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 };
export default function SectionGuideCard({ phase, check, sent, onAct, onClose }) {
  return (
    <div data-section-guide={phase} role="status" tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
      style={{ position: "absolute", top: 12, right: 12, zIndex: 20, maxWidth: 280, fontSize: "var(--font-size-sm)", color: "var(--color-text)", background: "var(--color-bg)", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--color-border-light)", boxShadow: "0 4px 14px rgba(0,0,0,0.4)" }}>
      <button data-btn-own="" type="button" aria-label={tr("Close")} onClick={onClose} style={{ position: "absolute", top: 4, right: 6, background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--color-text-secondary)" }}>✕</button>
      {phase === "done" ? (<>
        <div style={{ paddingRight: 14 }}>{sent ? tr("Sent to Layout.") : tr("Section open.")}</div>
        <div style={row}>
          <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-guide-snapshot="" onClick={() => onAct("snapshot")}>{tr("Snapshot to Layout")}</button>
          <button type="button" className="gs-btn gs-btn--sm" data-guide-another="" onClick={() => onAct("another")}>{tr("Draw another section")}</button>
        </div>
        <div style={{ marginTop: 6, color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>{tr("PDF: Layout, then File > Export PDF.")}</div>
      </>) : check.ok ? (<>
        <div style={{ paddingRight: 14 }}>{tr("Data ready.")}</div>
        <div style={row}><button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-guide-continue="" onClick={() => onAct("continue")}>{tr("Continue")}</button></div> {/* gs-primary-alt */}
      </>) : (<>
        <div style={{ paddingRight: 14 }}>{check.kind === "empty" ? tr("No data yet.") : check.kind === "coords" ? tr("{n} collars lack coordinates.", { n: check.n }) : check.kind === "hidden" ? tr("All holes are hidden.") : tr("Holes have no traces. Check depths and survey.")}</div>
        <div style={row}>
          {check.kind === "empty" ? (<>
            <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-guide-sample="" onClick={() => onAct("sample")}>{tr("Try the sample")}</button> {/* gs-primary-alt */}
            <button type="button" className="gs-btn gs-btn--sm" data-guide-add="" onClick={() => onAct("add")}>{tr("Use my project")}</button>
          </>) : check.kind === "hidden" ? <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-guide-show="" onClick={() => onAct("show")}>{tr("Show all holes")}</button> /* gs-primary-alt */
            : <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-guide-qc="" onClick={() => onAct("qc")}>{tr("Open Data QC")}</button>} {/* gs-primary-alt */}
          <button type="button" className="gs-btn gs-btn--sm" data-guide-anyway="" onClick={() => onAct("anyway")}>{tr("Draw anyway")}</button>
        </div>
        {check.kind === "empty" && <div data-guide-credit="" lang="en" dir="auto" style={{ marginTop: 6, color: "var(--color-text-muted)", fontSize: "var(--font-size-xs)" }}>{MACPASS_CREDIT}</div>}
      </>)}
    </div>
  );
}
