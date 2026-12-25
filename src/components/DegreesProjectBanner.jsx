// TASKS.csv #1148 — a project in latitude / longitude: x and y are degrees, elevations metres, so terrain draws as spikes and
// distances and volumes mean nothing (Matt: SRTM for Australia, EPSG:4326). Says so and moves everything to the metric CRS for
// the place in one click (the store's whole-project move, as Cartography does it). Lazy: only a project in degrees loads it.
import React, { useEffect, useMemo, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { inFeet } from "../lib/metreUnits.js"; import { FEET_DEPTHS } from "../lib/withoutFigures.js"; // TASKS.csv #5334
import { EXPORT_RESULT_EVENT } from "../lib/desktop.js";
import { bannerMoves, figureWarning } from "../lib/metresBlock.js"; // TASKS.csv #5393 — the one copy of the feet sentence
import { degreesCentre, footCentre, crsCandidatesAt } from "../lib/projectCrs.js";
import { crsName, isGeographicCrs } from "../lib/reproject.js";
import { requestProjectCrs } from "../lib/projectCrsRequest.js";
import { confirmDestructive } from "../lib/confirmDestructive.js";
import { t as tr } from "../lib/i18n.js";

const say = (message) => window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail: { ok: true, sticky: true, message } })); // #5334 — the move's notes: this banner is gone by then

export default function DegreesProjectBanner() {
  const { project, collars, surfaceSamples, terrain, mapLayers, reprojectProjectTo } = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const feet = inFeet(project), degrees = isGeographicCrs(project.epsg); // TASKS.csv #5334; neither: the old grids in yards or links (#5355)
  const target = useMemo(() => {
    const c = !degrees ? footCentre({ collars, surfaceSamples, terrain, mapLayers }, project.epsg) : degreesCentre({ collars, surfaceSamples, terrain, mapLayers });
    return c ? crsCandidatesAt(c.lon, c.lat)[0] || null : null;
  }, [collars, surfaceSamples, terrain, mapLayers, degrees, project.epsg]);
  useEffect(() => { bannerMoves(!!target); return () => bannerMoves(true); }, [target]); // #5774 — a refused export names the button that is here
  const move = async () => {
    if (!await confirmDestructive(tr("Move every loaded object from {v} to {v2}?", { v: crsName(project.epsg) || `EPSG:${project.epsg}`, v2: target.name }), { recover: tr("Undo history is cleared.") + (feet ? ` ${tr(FEET_DEPTHS)}` : "") })) return;
    setBusy(true); setErr(null);
    try { const r = await reprojectProjectTo(target.code, { rotateAzimuths: true }); if (r?.cancelled) { setBusy(false); return; } if (!degrees && r?.notes?.length) say(r.notes.join(" ")); } // cancelled: #2620 // this banner goes with the degrees
    catch (e) { setErr(e.message || String(e)); setBusy(false); }
  };
  return (
    <div role="alert" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "8px 14px", background: "var(--color-warn-bg)", borderBottom: "1px solid var(--color-warn-border)", color: "var(--color-warn-text)", fontSize: "var(--font-size-base)" }}>
      <span style={{ flex: 1, minWidth: 240 }}>
        {feet ? figureWarning(project) : !degrees ? tr("Needs a CRS in metres.") : tr("Hole paths need a CRS in metres: {name} is in latitude and longitude.", { name: crsName(project.epsg) || `EPSG:${project.epsg}` })}
        {err && <>{" "}{tr("The move failed: {message}", { message: err })}</>}
      </span>
      {target && <button type="button" disabled={busy} onClick={move} className="gs-btn">{busy ? tr("Moving…") : tr("Move to {name}", { name: target.name })}</button>}
      <button type="button" disabled={busy} onClick={() => requestProjectCrs(tr("Choose a coordinate system in metres. This only relabels the project: to move loaded data, use Maps > Reproject."))} className="gs-btn">{tr("Choose another…")}</button>
    </div>
  );
}
