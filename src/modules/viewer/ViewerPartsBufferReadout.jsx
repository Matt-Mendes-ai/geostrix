// TASKS.csv #5210 (figure standard, pilot: Draw a section) — beside Buffer ±: the distance each side, the total width and how many holes are in range,
// by the section's own selection (lib/sectionReadout.js). After the first click it follows the pointer (the "geostrix-section-hover" event from
// ViewerModule's live line, so the 3D view itself does not re-render); when nothing is in range it says why, and a wider buffer is offered as a
// button the user chooses to press, with its count.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t as tr } from "../../lib/i18n.js";
import { acrossLabel } from "../../lib/metreUnits.js"; // TASKS.csv #5608 — the buffer is in the project's unit
import { sectionReadout } from "../../lib/sectionReadout.js";
import { SECTION_HOVER_EVENT } from "./sectionLive.js";
import BufferDiagram from "./ViewerPartsBufferDiagram.jsx";



export default function BufferReadout({ buffer, start, getTraces, visibleHoles, collarCount, onApply }) {
  const [end, setEnd] = useState(null);
  const [preview, setPreview] = useState(null); // a wider buffer being looked at, not applied
  const [undoTo, setUndoTo] = useState(null); // the buffer before the last Apply
  const [open, setOpen] = useState(false); // the diagram
  const btn = useRef(null);
  useEffect(() => {
    if (!start) { setEnd(null); return undefined; }
    const on = (e) => setEnd(e.detail || null);
    window.addEventListener(SECTION_HOVER_EVENT, on);
    return () => window.removeEventListener(SECTION_HOVER_EVENT, on);
  }, [start]);
  useEffect(() => { setPreview(null); }, [buffer, start]); // a changed buffer or a new line ends a preview
  const b = start && end ? end : null;
  const r = useMemo(() => sectionReadout({ traces: getTraces(), a: start, b, buffer, visibleHoles, collarCount }), [buffer, start, end, visibleHoles, collarCount]);
  const pv = useMemo(() => (preview && b ? sectionReadout({ traces: getTraces(), a: start, b, buffer: preview, visibleHoles, collarCount }) : null), [preview, buffer, start, end, visibleHoles, collarCount]);
  const n = r.inRange;
  const why = r.reason === "hidden" ? tr("{n} hidden", { n: r.hidden })
    : r.reason === "no-traces" ? tr("No traces: check Data QC")
    : r.reason === "distance" ? acrossLabel(tr("Nearest: {d} m", { d: Math.round(r.nearest) })) : null;
  const apply = (v) => { setUndoTo(buffer); onApply(v); };
  const rect = open && btn.current ? btn.current.getBoundingClientRect() : null;
  const top = rect ? (btn.current.closest(".ge-ribbon")?.getBoundingClientRect().bottom ?? rect.bottom) : 0; // below the ribbon: the diagram never covers the read-out it explains
  return (
    <span data-buffer-readout="" role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginLeft: 6, lineHeight: 1.3 }}>
      <span>{acrossLabel(tr("±{each} m, {total} m wide", { each: r.each, total: r.total }))} <button ref={btn} data-btn-own="" type="button" data-buffer-diagram-toggle="" aria-expanded={open} onClick={() => setOpen(!open)} style={{ background: "none", border: "none", padding: 0, color: "var(--color-accent-dark)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>{tr("Diagram")}</button></span>
      {n != null && <span data-buffer-count={n} style={{ color: n > 0 ? "var(--color-text-secondary)" : "var(--color-warn-text)" }}>{tr("{n} in range", { n })}{n === 0 && why ? `, ${why}` : ""}</span>}
      {n === 0 && r.wider && !preview && <button type="button" className="gs-btn gs-btn--sm" data-buffer-wider={r.wider.buffer} onClick={() => setPreview(r.wider.buffer)}>{acrossLabel(tr("Preview {b} m", { b: r.wider.buffer }))}</button>}
      {preview && <span data-buffer-preview={preview}>{acrossLabel(tr("{b} m: {n} in range", { b: preview, n: pv ? pv.inRange : 0 }))} <button type="button" className="gs-btn gs-btn--sm gs-btn--primary" data-buffer-apply="" onClick={() => apply(preview)}>{tr("Apply")}</button> <button type="button" className="gs-btn gs-btn--sm" data-buffer-cancel-preview="" onClick={() => setPreview(null)}>{tr("Cancel")}</button></span>}
      {undoTo != null && undoTo !== buffer && !preview && <button type="button" className="gs-btn gs-btn--sm" data-buffer-undo="" onClick={() => { onApply(undoTo); setUndoTo(null); }}>{acrossLabel(tr("Undo ({b} m)", { b: undoTo }))}</button>}
      {open && rect && <div role="dialog" aria-label={tr("Diagram")} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } }} style={{ position: "fixed", left: Math.max(8, Math.min(rect.left, window.innerWidth - 340)), top: top + 6, zIndex: 60 }}>
        <BufferDiagram start={start} end={b} getTraces={getTraces} buffer={buffer} visibleHoles={visibleHoles} preview={preview} />
      </div>}
    </span>
  );
}
