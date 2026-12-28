// TASKS.csv #3555 (Fireweed rehearsal, Macpass) — a project saved with a hole filter reopened with nothing saying that 416 of 559 holes were
// hidden ('Holes: 559' in the status bar, the one line that explains it below the fold of the sidebar). A quiet line over the view while any
// hole is unchecked: how many are shown, and a button that shows them all.
import { t as tr } from "../../lib/i18n.js";
import { hiddenHoleCount } from "../../lib/holeFilter.js";
import { useState } from "react";
import { useModuleAction } from "../../lib/menuRequests.js";
import { showHoleAlone, holesToPutBack } from "../../lib/viewer/showHole.js"; // TASKS.csv #5937


export default function HiddenHolesNote({ collars, visibleHoles, setVisibleHoles, zoomToHole, frameShown }) {
  const [back, setBack] = useState(null); // #5937 — the user's own checked holes, while a hole opened from Best intercepts is shown alone
  useModuleAction(["show-hole"], (_, { holeId }) => { const r = showHoleAlone(collars, visibleHoles, holeId, back); setBack(r.back); setVisibleHoles(r.visible); zoomToHole(holeId); });
  const total = collars?.length || 0, hidden = hiddenHoleCount(collars, visibleHoles);
  if (!hidden || hidden >= total + 1) return null;
  const mine = holesToPutBack(collars, visibleHoles, back), link = { background: "none", border: "none", color: "var(--color-accent-dark)", cursor: "pointer", padding: 0, fontSize: "inherit", textDecoration: "underline" };
  return (
    <div style={{ position: "absolute", bottom: 12, left: 0, right: 0, direction: "ltr", display: "grid", gridTemplateColumns: "minmax(312px, 1fr) minmax(0, auto) minmax(12px, 1fr)", pointerEvents: "none" }}>{/* #5937 — centred, but never on the scale bar at the view's left (also in Arabic) */}
    <div role="status" dir="auto" style={{ gridColumn: 2, pointerEvents: "auto", display: "flex", alignItems: "center", gap: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", background: "var(--color-bg)", padding: "4px 10px", borderRadius: 6, border: "1px solid var(--color-border)" }}>
      <span>{tr("{shown} of {total} holes shown", { shown: (total - hidden).toLocaleString(), total: total.toLocaleString() })}</span>
      <button data-btn-own="" type="button" onClick={() => setVisibleHoles({})} style={link}>{tr("Show all")}</button>
      {mine > 0 && <button data-btn-own="" type="button" data-holes-back="" onClick={() => { frameShown(); setVisibleHoles(back.visible); setBack(null); }} style={link}>{tr("My holes")}</button>}
    </div>
    </div>
  );
}
