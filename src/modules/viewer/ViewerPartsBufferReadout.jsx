// TASKS.csv #5210 (figure standard, pilot: Draw a section) — beside Buffer ±: the distance each side, the total width and how many holes are in range,
// by the section's own selection (lib/sectionReadout.js). After the first click it follows the pointer (the "geostrix-section-hover" event from
// ViewerModule's live line, so the 3D view itself does not re-render); when nothing is in range it says why, and a wider buffer is offered as a
// button the user chooses to press, with its count.
import React, { useEffect, useMemo, useState } from "react";
import { t as tr } from "../../lib/i18n.js";
import { sectionReadout } from "../../lib/sectionReadout.js";

export const SECTION_HOVER_EVENT = "geostrix-section-hover";

export default function BufferReadout({ buffer, start, getTraces, visibleHoles, collarCount, onApply }) {
  const [end, setEnd] = useState(null);
  useEffect(() => {
    if (!start) { setEnd(null); return undefined; }
    const on = (e) => setEnd(e.detail || null);
    window.addEventListener(SECTION_HOVER_EVENT, on);
    return () => window.removeEventListener(SECTION_HOVER_EVENT, on);
  }, [start]);
  const r = useMemo(() => sectionReadout({ traces: getTraces(), a: start, b: start && end ? end : null, buffer, visibleHoles, collarCount }), [buffer, start, end, visibleHoles, collarCount]);
  const n = r.inRange;
  const why = r.reason === "hidden" ? tr("{n} hidden", { n: r.hidden })
    : r.reason === "no-traces" ? tr("No traces: check Data QC")
    : r.reason === "distance" ? tr("Nearest: {d} m", { d: Math.round(r.nearest) }) : null;
  return (
    <span data-buffer-readout="" role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginLeft: 6, lineHeight: 1.3 }}>
      <span>{tr("±{each} m, {total} m wide", { each: r.each, total: r.total })}</span>
      {n != null && <span data-buffer-count={n} style={{ color: n > 0 ? "var(--color-text-secondary)" : "var(--color-warning-text, var(--color-text-secondary))" }}>{tr("{n} in range", { n })}{n === 0 && why ? `, ${why}` : ""}</span>}
      {n === 0 && r.wider && <button type="button" className="gs-btn gs-btn--sm" data-buffer-wider={r.wider.buffer} onClick={() => onApply(r.wider.buffer)}>{tr("Use {b} m ({n})", { b: r.wider.buffer, n: r.wider.inRange })}</button>}
    </span>
  );
}
