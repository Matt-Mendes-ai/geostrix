// TASKS.csv #5297 — the first occupant of the viewer's right-hand panel slot: alpha / beta of a structure read on the oriented core in the photo. Depth comes from the viewer's cursor (a
// click) or is typed (typing wins); the line beta is measured from (bottom or top of the hole, #427 / #548) defaults to the project's own. Each pick is one layers.structure row
// (lib/corePhotos/alphaBetaPick.js) carrying this photo's root + rel. Nothing is drawn on the picture.
import React, { useMemo, useState } from "react";
import { useProjectDraft } from "../lib/leaveGuard.js";
import { t as tr } from "../lib/i18n.js";
import { useStore } from "../lib/store.jsx";
import { rowsOf } from "../lib/rowTable.js";
import { photoPick, picksOfPhoto, defaultRef } from "../lib/corePhotos/alphaBetaPick.js";

const field = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "3px 6px", color: "var(--color-text)", fontSize: "var(--font-size-base)", width: "100%", boxSizing: "border-box" };
const num = (n) => String(Math.round(n * 10) / 10);

export default function AlphaBetaPanel({ photo, depth, setDepth }) {
  const { layers, setLayers, collars, survey, desurveyMethod } = useStore();
  const structure = layers?.structure;
  const [alpha, setAlpha] = useState(""), [beta, setBeta] = useState("");
  const [ref, setRef] = useState(() => defaultRef(structure));
  const [msg, setMsg] = useState("");
  useProjectDraft(alpha !== "" || beta !== "" ? tr("Core and RC chip photos") : null, () => {}); // TASKS.csv #5436 — typed, not yet added; the viewer's host closes it
  const mine = useMemo(() => picksOfPhoto(structure, photo), [structure, photo.root, photo.rel]);
  const add = () => {
    const collar = (collars || []).find((c) => c.hole_id === photo.hole_id) || null;
    const hs = collar ? rowsOf(survey).filter((s) => s.hole_id === photo.hole_id) : [];
    const r = photoPick({ photo, depth, alpha, beta, ref, collar, survey: hs, method: desurveyMethod });
    if (r.error) { setMsg(tr(r.error)); return; }
    setLayers((p) => ({ ...p, structure: [...(p.structure || []), r.row] }));
    setMsg(r.pending ? tr("No dip: {reason}", { reason: tr(r.reason) }) : tr("Dip {dip}° / {dir}°", { dip: num(r.row.dip), dir: num(r.row.azimuth) }));
    setAlpha(""); setBeta("");
  };
  const onKey = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  const lab = { display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-sm)" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 10 }}>
      <div style={{ fontWeight: 600, color: "var(--color-accent-dark)" }}>{tr("Alpha / beta")}</div>
      <label style={lab}>{tr("Depth")} (m)<input data-ab-depth="" inputMode="decimal" value={depth} onChange={(e) => setDepth(e.target.value)} onKeyDown={onKey} style={field} /></label>
      <label style={lab}>{tr("Alpha")} (°)<input data-ab-alpha="" inputMode="decimal" value={alpha} onChange={(e) => setAlpha(e.target.value)} onKeyDown={onKey} style={field} /></label>
      <label style={lab}>{tr("Beta")} (°)<input data-ab-beta="" inputMode="decimal" value={beta} onChange={(e) => setBeta(e.target.value)} onKeyDown={onKey} style={field} /></label>
      <label style={lab}>
        <select data-ab-ref="" aria-label={tr("Beta")} value={ref} onChange={(e) => setRef(e.target.value)} style={field}><option value="bottom">{tr("Bottom")}</option><option value="top">{tr("Top")}</option></select>
      </label>
      <button type="button" data-ab-add="" className="gs-btn gs-btn--primary" onClick={add}>{tr("Add")}</button>
      <div role="status" style={{ minHeight: 18, fontSize: "var(--font-size-sm)" }}>{msg}</div>
      {mine.length > 0 && (
        <div data-ab-list="" style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "var(--font-size-sm)" }}>
          {mine.map((r, i) => (
            <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span style={{ flex: 1 }}>{num(r.depth)} m · {num(r.alpha)}° / {num(r.beta)}°{Number.isFinite(r.dip) ? ` · ${num(r.dip)}° / ${num(r.azimuth)}°` : ""}</span>
              <button type="button" className="gs-btn gs-btn--sm" onClick={() => setLayers((p) => ({ ...p, structure: (p.structure || []).filter((x) => x !== r) }))}>{tr("Remove")}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
