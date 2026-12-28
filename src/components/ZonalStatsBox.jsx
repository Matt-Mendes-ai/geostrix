// TASKS.csv #2002 — 'Statistics inside a boundary' on a value raster's card: pick a closed boundary or claim, read the count, mean, range and
// percentiles of the grid's cells inside it (lib/zonalStats.js), and copy them as text for a report.
import React, { useMemo, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { zonalStats } from "../lib/zonalStats.js";
import { isAreaBoundary, closedPartsOf } from "../lib/areaBoundary.js";
import { rasterUnitOf } from "../lib/rasterMethod.js";
import { RightMark } from "./foldMarks.jsx";
import { PickBox } from "./tileParts.jsx";
import { Line, Note } from "./tileRows.jsx";

const fmt = (v) => (Number.isFinite(v) ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : Number(v.toPrecision(4)).toLocaleString()) : "–");

export default function ZonalStatsBox({ raster, boundaries, onClip = null }) { // onClip(boundary): makes the clipped raster (TASKS.csv #3470)
  const areas = useMemo(() => (boundaries || []).filter(isAreaBoundary), [boundaries]);
  const [id, setId] = useState("");
  const b = areas.find((x) => x.id === id);
  const s = useMemo(() => (b && raster.grid ? zonalStats(raster.grid, closedPartsOf(b).polylines /* TASKS.csv #3827 — an open line is not ground */) : null), [b, raster.grid]);
  if (!raster.grid || !areas.length) return null;
  const unit = rasterUnitOf(raster) || "";
  const rows = s ? [[tr("Cells with a value"), `${s.count.toLocaleString()} of ${s.cells.toLocaleString()}`], [tr("Area of those cells"), `${s.areaHa.toLocaleString(undefined, { maximumFractionDigits: 1 })} ha`], [tr("Mean"), fmt(s.mean)], [tr("Minimum"), fmt(s.min)], [tr("10th percentile"), fmt(s.p10)], [tr("Median"), fmt(s.p50)], [tr("90th percentile"), fmt(s.p90)], [tr("Maximum"), fmt(s.max)]] : [];
  const text = s ? `${raster.name} inside ${b.name}${unit ? ` (${unit})` : ""}\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}` : "";
  return (
    <details className="mp-more">
      <summary className="cp-head"><span><b>{tr("Statistics inside a boundary")}</b></span><RightMark /></summary>
      <div className="mp-part">
        <PickBox label={tr("Boundary")} name={tr("Boundary to read the grid inside")} value={id} onChange={setId} options={[["", tr("Choose a boundary or claim…")], ...areas.map((x) => [x.id, x.name])]} />
        {b && !s && <Note>{tr("No cell of this grid lies inside it.")}</Note>}
        {s && (
          <div className="mp-lines" style={{ fontVariantNumeric: "tabular-nums" }}>
            {rows.map(([k, v]) => <Line key={k} label={k} value={v} />)}
            {unit && <Note>{tr("Values in {unit}; cells are read at their centres.", { unit })}</Note>}
          </div>
        )}
        {(s || (b && onClip)) && <div className="mp-pair">
          {s && <button type="button" className="gs-btn tl-btn" onClick={() => navigator.clipboard?.writeText(text).catch(() => {})}>{tr("Copy as text")}</button>}
          {b && onClip && <button type="button" className="gs-btn tl-btn" onClick={() => onClip(b)} title={tr("A new raster of this grid's cells inside the boundary (the original stays), cropped to its extent")}>{tr("Clip to this boundary (new raster)")}</button>}
        </div>}
      </div>
    </details>
  );
}
