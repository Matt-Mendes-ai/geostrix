// TASKS.csv #5948 (style A) — one raster of the Maps tab as a white card: its name, colour bar, opacity and the four everyday tools as squares (#5706); everything else under Fine-tune (#4087).
// What each control does is RasterModule's (`on`) or the shared part's own.
import React from "react";
import { ChevronDown, ChevronUp, Crosshair, Download, Eye, EyeOff, Image, ScatterChart, Sigma, SlidersHorizontal, Trash2 } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { requestPlanZoom } from "../lib/planZoom.js"; // TASKS.csv #2657
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { gridCellText } from "../lib/raster.js"; // TASKS.csv #1242
import { detectKeyColour } from "../lib/rasterKey.js"; // TASKS.csv #1623
import { sceneOfRaster } from "../lib/sceneInfo.js"; // TASKS.csv #4051
import { paletteShortName } from "../lib/layers.js";
import { DEFAULT_RASTER_STYLE } from "../lib/rasterColour.js";
import AdvancedFold from "./AdvancedFold.jsx";
import FeetGridNote from "./FeetGridNote.jsx"; // TASKS.csv #5352
import GridContourControls from "./GridContourControls.jsx"; // TASKS.csv #1622
import MiddleName from "./MiddleName.jsx"; // TASKS.csv #2852
import RasterColourControls from "./RasterColourControls.jsx"; // TASKS.csv #1236
import RasterLegend from "./RasterLegend.jsx"; // TASKS.csv #2011
import RasterPictureLegend from "./RasterPictureLegend.jsx"; // TASKS.csv #1858
import RasterScene from "./RasterScene.jsx";
import ZonalStatsBox from "./ZonalStatsBox.jsx"; // TASKS.csv #2002
import { Squares } from "./tileParts.jsx";
import { Note, NumBox, Row, Swatch, Switch } from "./tileRows.jsx";

export default function RasterCard({ raster: r, count, filtered, head, project, terrain, collars, boundaries, updateRaster, removeRaster, moveRaster, sceneBusy, on }) {
  const m = r.pixelM > 0 ? (r.pixelM < 1 ? r.pixelM.toFixed(2) : r.pixelM.toFixed(1)) : null, onGround = r.drapeMode === "terrain" || r.drapeMode === "collars";
  const zoom = tr("Zoom the plan to \"{name}\"", { name: r.name }), remove = tr("Remove raster \"{name}\"", { name: r.name });
  const save = r.grid ? tr("Export the values of \"{name}\" as a GeoTIFF", { name: r.name }) : tr("Export the picture \"{name}\" as a GeoTIFF", { name: r.name });
  const scene = sceneOfRaster(r), natural = scene?.sentinel && scene.areaLonLat && !scene.trueColour;
  return (
    <div className="tl-card mp-card" data-raster-card={r.id}>
      <div data-raster-head="" className="mp-head">
        <MiddleName name={r.name} drop={head} onRename={(name) => updateRaster(r.id, { name })} style={{ color: "var(--color-text)" }} />{/* #2852 — the tail kept, the full name on hover; #4278 — the shared start dropped, a double-click renames */}
        {m && <small title={tr("Fetched at {m} m pixels, {w} × {h} px", { m, w: r.gridW, h: r.gridH })}>{tr("{m} m px", { m })}</small>}{/* #3251 */}
      </div>
      <FeetGridNote of={r} project={project} />{/* #5352 */}
      {r.terrainDerivative && r.terrainDerivative.terrainId != null && terrain?.id !== r.terrainDerivative.terrainId && ( /* TASKS.csv #1626 — made from a terrain since replaced */
        <Note warn>{tr("Made from the terrain \"{name}\", since replaced: it still shows that old ground. Make it again from the current terrain (Maps > Terrain > Hillshade, slope, aspect…).", { name: r.terrainDerivative.terrainName || "?" })}</Note>
      )}
      {r.grid && r.colourStops?.length > 1 && <div aria-hidden="true" data-raster-ramp="" className="mp-ramp" style={{ background: `linear-gradient(to right, ${r.colourStops.map((c) => c.color).join(", ")})` }} />}
      <OpacityRow value={r.opacity ?? 0.85} onChange={(opacity) => updateRaster(r.id, { opacity })} />
      <Squares items={[ // TASKS.csv #5706 — the four everyday tools
        { id: "show", Icon: r.visible !== false ? Eye : EyeOff, label: tr("Show"), pressed: r.visible !== false, onClick: () => updateRaster(r.id, { visible: r.visible === false }) },
        r.bbox && { id: "zoom", Icon: Crosshair, label: tr("Zoom"), title: zoom, onClick: () => requestPlanZoom(r.bbox) },
        (r.grid || r.dataUrl) && { id: "export", Icon: Download, label: tr("Export"), title: save, onClick: () => (r.grid ? on.exportGrid(r) : on.exportPicture(r)) }, // #854; a picture: #1860
        { id: "delete", Icon: Trash2, label: tr("Delete"), title: remove, onClick: async () => { if (await askConfirm(tr("Remove \"{name}\"?", { name: r.name }))) removeRaster(r.id); } },
      ]} />
      <AdvancedFold summary={tr("Fine-tune…")} note={r.grid && !r.ternary ? paletteShortName((r.colourStyle || DEFAULT_RASTER_STYLE).palette) : ""} style={{ marginBottom: 0 }} data-fine-tune={`raster-${r.id}`}>
        <Squares items={[
          r.grid && !r.geochem /* #1622 — no magnetic filters for a geochemistry grid */ && !r.terrainDerivative /* #1626 — nor for a slope / aspect / curvature */ && { id: "filter", Icon: SlidersHorizontal, label: tr("Filter"), pressed: filtered, name: tr("Filter the values of \"{name}\"", { name: r.name }), title: tr("Grid filters: RTP, first vertical derivative, upward continuation, tilt derivative, analytic signal"), onClick: () => on.filter(r) },
          r.grid && { id: "points", Icon: ScatterChart, label: tr("Points"), name: tr("Use the values of \"{name}\" as survey points", { name: r.name }), title: tr("Use as survey points ({nx}×{ny} grid values, {v}) — for the Geophysics inversion", { nx: r.grid.nx, ny: r.grid.ny, v: gridCellText(r.grid) }), onClick: () => on.points(r) },
          r.spectralIndex?.pca && { id: "pca", Icon: Sigma, label: tr("CSV"), onClick: () => on.pca(r) }, // TASKS.csv #4828
          natural && { id: "natural", Icon: Image, label: tr("True colour"), title: tr("Show the scene of \"{name}\" in true colour", { name: r.name }), disabled: !!sceneBusy, onClick: () => on.trueColour(r) }, // TASKS.csv #4051
          count > 1 && { id: "up", Icon: ChevronUp, label: tr("Move up"), title: tr("Move \"{name}\" up the list (drawn under the next on the plan)", { name: r.name }), onClick: () => moveRaster(r.id, -1) },
          count > 1 && { id: "down", Icon: ChevronDown, label: tr("Move down"), title: tr("Move \"{name}\" down the list (drawn over the one before on the plan)", { name: r.name }), onClick: () => moveRaster(r.id, 1) }, // #2853
        ]} />
        <Switch label={tr("Drape on terrain{v}", { v: !terrain ? tr(" (import a DEM under Maps → Terrain first)") : "" })} checked={r.drapeMode === "terrain" || (r.drapeMode === "collars" && !!terrain)} disabled={!terrain}
          onChange={(e) => updateRaster(r.id, { drapeMode: e.target.checked ? "terrain" : "flat" })} />
        {/* TASKS.csv #2447 — with no terrain, on the collar surface (a score map's default), drawn under the holes */}
        {!terrain && collars.length >= 3 && <Switch label={tr("On the ground between the collars (no terrain): the holes are drawn over it")} checked={r.drapeMode === "collars"} onChange={(e) => updateRaster(r.id, { drapeMode: e.target.checked ? "collars" : "flat" })} />}
        <Row label={tr("Elev.")}><NumBox value={Math.round(r.elevation * 10) / 10 /* #4290 (10) */} disabled={onGround} onChange={(v) => updateRaster(r.id, { elevation: v })} /></Row>
        {r.grid && !r.ternary && <RasterColourControls raster={r} onUpdate={updateRaster} />}{/* #1236 */}
        {r.grid && <GridContourControls raster={r} />}{/* #1622 — contours of a geochemistry grid; #2398 — of any raster that keeps its grid (a TMI, an eU grid) */}
        {!r.grid && r.dataUrl && ( /* TASKS.csv #1623 - a colour picture's background (white fill) shown transparent */
          <Switch label={tr("Transparent colour")} checked={!!r.keyColour} onChange={async (e) => {
            if (!e.target.checked) { updateRaster(r.id, { keyColour: null }); return; }
            const k = await detectKeyColour(r.dataUrl);
            updateRaster(r.id, { keyColour: k?.colour || "#ffffff" });
          }}>{r.keyColour && <Swatch value={r.keyColour} onChange={(keyColour) => updateRaster(r.id, { keyColour })} label={tr("This colour (and colours within a few shades of it) is not drawn")} />}</Switch>
        )}
        <RasterScene raster={r} />{/* TASKS.csv #4051 — the scene's date */}
        <RasterLegend raster={r} updateRaster={updateRaster} />{/* TASKS.csv #2011 */}
        {!r.grid && !r.ternary && !r.legend && r.dataUrl && <RasterPictureLegend raster={r} updateRaster={updateRaster} />}{/* TASKS.csv #1858 */}
        {r.grid && <ZonalStatsBox raster={r} boundaries={boundaries} onClip={(b) => on.clip(r, b)} />}{/* TASKS.csv #2002 */}
      </AdvancedFold>
    </div>
  );
}

// how see-through a layer is: the slider and its number
export const OpacityRow = ({ value, onChange }) => (
  <label className="mp-opacity"><span>{tr("Opacity")}</span><span className="tl-slider" style={{ "--at": `${Math.round((value - 0.1) / 0.009)}%` }}><input type="range" min={0.1} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} /></span><bdi dir="ltr">{Math.round(value * 100)} %</bdi></label>
);
