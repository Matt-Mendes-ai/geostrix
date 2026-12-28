// TASKS.csv #2823 — the collar markers' size in the Figure overlay popover, beside the vertical exaggeration, saved with the view
// (figureOverlay.collarSize): Auto (from the drilling, lib/viewer/collarMarkerSize.js) or a radius in m. Showing / hiding the markers is the
// Collars row's eye in the layer list (figureOverlay.collarsOff, Matt), kept apart from the size.
// Choosing a radius starts it at 3.2 m, the size every marker had before, to edit from there.
// Matt ("I also would like to resize the collars"): the same control in the layer list's Collars card too (label 'Collar size', while the
// markers are shown); both drive figureOverlay.collarSize, so they stay in step.
import React from "react";
import { t as tr } from "../../lib/i18n.js";
import { DEFAULT_COLLAR_RADIUS } from "../../lib/viewer/collarMarkerSize.js";
import NumberInput from "../../components/NumberInput.jsx"; // TASKS.csv #3926
// TASKS.csv #3926 — NumberInput hands back a number (null when emptied); the handlers here read e.target.value, so it goes back to them as text
const asEvent = (fn) => (v) => fn({ target: { value: v == null ? "" : String(v) } });

// row: a line of the layer list's card, with that list's select (TASKS.csv #5945); without it, a line of the Figure pop-up
export default function CollarSizeControl({ figureOverlay, setFigureOverlay, label = null, row = null }) {
  const cms = figureOverlay.collarSize, small = { fontSize: "var(--font-size-sm)" }, Pick = row || "select";
  const set = (v) => setFigureOverlay((f) => ({ ...f, collarSize: v }));
  return (
    <label className={row ? "bm-line" : undefined} style={row ? undefined : { display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", marginBottom: 8 }} title={tr("Auto sizes the collar markers from the drilling: small where the holes are short and close together (an underground drive), as before on spread drilling.")}>
      <span>{label || tr("Collar markers")}</span>
      <Pick aria-label={tr("Collar markers")} value={cms > 0 ? "m" : "auto"} onChange={(e) => set(e.target.value === "m" ? DEFAULT_COLLAR_RADIUS : "auto")} style={row ? undefined : { ...small, padding: "2px 4px" }}>
        <option value="auto">{tr("Auto")}</option><option value="m">{tr("Radius (m)")}</option>
      </Pick>
      {cms > 0 && <NumberInput min={0.01} step={0.1} aria-label={tr("Radius (m)")} value={cms} onChange={asEvent((e) => { const v = Number(e.target.value); if (v > 0) set(v); })} style={{ width: 56, ...small }} />}
    </label>
  );
}
