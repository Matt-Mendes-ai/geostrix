// TASKS.csv #5948 — the choices under the map when an area is drawn for satellite imagery: the source, the resolution (#781) and what they would fetch for this area. Its values are RasterModule's.
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { SAT_LEVELS, planLatestFetch, levelsAddingNothing, naipCoverage, levelsAtNative } from "../lib/imageryLevels.js"; // levelsAtNative: #3450
import { fetchFits, fetchBudgetMB, centreBox } from "../lib/fetchMemory.js"; // TASKS.csv #3251
import { optionForBox } from "../lib/fetchAreas.js"; // TASKS.csv #3954
import { PickBox } from "./tileParts.jsx";
import { Switch } from "./tileRows.jsx";

const NAIP_FINEST_M = 0.6; // lib/naipFetch.js, which stays out of this module until NAIP is fetched

export default function SatelliteControls({ bbox, setArea, satSource, setSatSource, satLevel, setSatLevel, clipSat, setClipSat, satAreaOptions, satWorst, ramGB }) {
  const naip = satSource === "naip";
  const p = bbox ? planLatestFetch(bbox, satLevel, naip ? NAIP_FINEST_M : undefined, { naip }) : null; // #837; naip: #3251 — Full in up to 2 x 2 pictures
  const outlined = !!optionForBox(satAreaOptions, bbox)?.outline?.length; // #3954
  const none = bbox ? levelsAddingNothing(bbox, naip ? NAIP_FINEST_M : undefined) : new Set(), levels = Object.entries(SAT_LEVELS); /* #1766 */
  const w = bbox ? satWorst(bbox) : null; // #3251 — the pictures and memory, at the most (NAIP planned at 0.3 m); over this computer's share, said
  const n = bbox ? levelsAtNative(bbox, naip ? NAIP_FINEST_M : undefined) : null, level = n && tr("{label} resolution", { label: SAT_LEVELS[n.reached].label }); // TASKS.csv #3450 — why the higher levels are greyed out, and what gives finer detail
  return (
    <div className="bm-choices">
      <PickBox label={tr("Imagery source")} value={satSource} onChange={setSatSource} /* TASKS.csv #816 / #837 / #838 */
        title={naip ? tr("USDA NAIP aerial imagery: public domain, the USA only, usually 0.6 m, flown every few years, so it can be older than Sentinel-2.") : tr("Latest clear Sentinel-2 scene — Copernicus data, free for any use with attribution")}
        options={[["sentinel2", tr("Sentinel-2, worldwide (10 m, latest clear scene)")], ["naip", tr("NAIP aerial, USA only (about 0.6 m)")]]} />
      <PickBox label={tr("Image resolution")} value={satLevel} onChange={setSatLevel} short={tr("{label} resolution", { label: SAT_LEVELS[satLevel].label })}
        title={naip ? tr("Higher levels keep more aerial detail over a large area; over a small one they reach the imagery's own pixels.") : tr("Higher levels keep more of the 10 m detail over a large area. Past Sentinel-2's own 10 m pixels, a higher level adds nothing.")}>
        {levels.map(([k, l]) => <option key={k} value={k} disabled={none.has(k) && k !== satLevel}>{none.has(k) ? tr("{label} resolution (no finer here: the imagery's own pixels)", { label: l.label }) : tr("{label} resolution", { label: l.label })}</option>)}
      </PickBox>
      {outlined && <Switch label={tr("Clip to the outline")} checked={clipSat} onChange={(e) => setClipSat(e.target.checked)} />}
      {p && <span>{tr("≈ {v} m pixels · image {gridW} × {gridH} px{v3}", { gridW: p.gridW, gridH: p.gridH, v: naip ? (p.pixelM < 10 ? p.pixelM.toFixed(1) : Math.round(p.pixelM)) : Math.round(p.pixelM), v3: p.nativeLimited ? (naip ? tr(" · imagery's finest") : tr(" · imagery's finest (10 m)")) : "" })}</span>}
      {p && setArea && !p.nativeLimited && p.pixelM > 1.5 * (naip ? NAIP_FINEST_M : 10) && (
        <button className="gs-btn gs-btn--sm" type="button" onClick={() => setArea(centreBox(bbox, p.fullSideM))}
          title={tr("The imagery's own pixels at this resolution cover about {km} km across: keep the centre of the drawn area", { km: (p.fullSideM / 1000).toFixed(1) })}>{tr("Full resolution: centre {km} km", { km: (p.fullSideM / 1000).toFixed(1) })}</button>
      )}
      {w && (w.parts > 1 || !fetchFits(w.memoryMB, ramGB)) && <span data-warn={fetchFits(w.memoryMB, ramGB) ? undefined : ""}>{w.parts > 1 ? tr("up to {n} pictures, about {mb} MB", { n: w.parts, mb: w.memoryMB.toLocaleString() }) : tr("about {mb} MB", { mb: w.memoryMB.toLocaleString() })}{fetchFits(w.memoryMB, ramGB) ? "" : " " + tr("over this computer's {max} MB", { max: fetchBudgetMB(ramGB).toLocaleString() })}</span>}
      {naip && bbox && naipCoverage(bbox) !== "inside" && <span role="note" data-warn="high">{naipCoverage(bbox) === "outside" ? tr("Outside the USA: NAIP has no imagery here.") : tr("Part of this area is outside the USA: NAIP covers only the rest.")}</span>}{/* #1474 */}
      {n && <span role="note">{naip
        ? tr("{level} already reaches NAIP's own pixels for an area this size: the higher levels would give the same picture.", { level })
        : tr("Sentinel-2's pixels are 10 m, and {level} already fetches them for an area this size. For finer detail, import an orthophoto as a GeoTIFF (Maps > GeoTIFF / GXF).", { level })}</span>}
      {naip && satLevel === "full" && <span role="note">{tr("Some states are flown at 0.3 m (Colorado since 2023): Full then fetches 0.3 m pixels, over a quarter of the area at the most.")}</span>}
      {p && !p.nativeLimited && p.pixelM > 3 * (naip ? NAIP_FINEST_M : 10) && <span role="note" data-warn="">{tr("Pixels {k} times coarser than the imagery's own: a smaller area gets finer ones.", { k: Math.round(p.pixelM / (naip ? NAIP_FINEST_M : 10)) })}</span>}{/* #2126 */}
    </div>
  );
}
