// TASKS.csv #3891 — 'Rasters & terrain' first in the 3D View's sidebar (above Geometry), moved out of ViewerModule.jsx unchanged (its #1084 size
// cap): the heading, the terrain card, each raster's row and legend. Shown only when the project has a raster or a terrain. The sidebar is shared
// by the 3D View, Geological Mapping, 3D Modelling, Targeting and Mine Design tabs, so it moves in all of them; the order is fixed, never saved.
// User request (the block's own history): rasters / terrain show up as toggleable layer rows here too, not just inside the Geophysics module's
// import panel, and only once something has been imported.
import React from "react";
import { ArrowUpRight, Image, Trash2, ZoomIn } from "../../components/icons.js";
import { ListRow, OpacityLine } from "../../components/listParts.jsx";
import { Squares } from "../../components/tileParts.jsx";
import { t as tr } from "../../lib/i18n.js";
import { confirmDestructive } from "../../lib/confirmDestructive.js";
import { lazyPart } from "../../lib/lazyModal.jsx";
import TerrainCard from "./TerrainCard.jsx";
import RasterScene from "../../components/RasterScene.jsx"; // TASKS.csv #4051
import DetailTilesToggle from "./DetailTilesToggle.jsx"; // #3252
import MiddleName from "../../components/MiddleName.jsx"; // #2852
import { sharedHeads } from "../../lib/middleName.js"; // #4278
const RasterLegend = lazyPart(() => import("../../components/RasterLegend.jsx")); // TASKS.csv #2011; startup size: only where a raster is listed

export default function RastersTerrainSection({ rasters, terrain, updateTerrain, updateRaster, removeRaster, openRowMenu, zoomToObject, terrainMeshRef, rasterMeshesRef, goToModule, lodTiles, isOpen, flip }) {
  const ask = async (r) => { if (await confirmDestructive(tr("Remove raster \"{name}\"?", { name: r.name }))) removeRaster(r.id); };
  if (!(rasters.length > 0 || terrain)) return null;
  return (
    <>
      <div className="sp-group" data-layer-group="rasters">{tr("Rasters & terrain")}</div>{/* #3891: the first heading */}
      {terrain && <TerrainCard terrain={terrain} updateTerrain={updateTerrain} openRowMenu={openRowMenu} zoomTo={() => zoomToObject(terrainMeshRef.current)} goToModule={goToModule} lodTiles={lodTiles} open={isOpen("terrain")} onOpen={flip("terrain")} />}{/* viewer/TerrainCard.jsx (moved out at the #1084 cap) */}
      {rasters.map((r) => (<React.Fragment key={r.id}>{/* fragment: #2011 — the legend under the row */}
        <ListRow id={`raster:${r.id}`} name={r.name} label={<MiddleName name={r.name} drop={sharedHeads(rasters.map((x) => x.name)).get(String(r.name ?? "")) || ""} />} mark={<Image size={15} className="sp-mark" />} open={isOpen(`raster:${r.id}`)} onOpen={flip(`raster:${r.id}`)}
          eye={{ on: r.visible !== false, onClick: () => updateRaster(r.id, { visible: r.visible === false }) }}
          onMenu={(e) => openRowMenu(e, r.name, [
            { label: r.visible === false ? "Show" : "Hide", onClick: () => updateRaster(r.id, { visible: r.visible === false }) },
            { label: tr("Zoom to"), onClick: () => zoomToObject(rasterMeshesRef.current[r.id]) },
            "-", { label: tr("Drape and elevation — Maps tab"), onClick: () => goToModule("maps") },
            { label: tr("Remove…"), onClick: () => ask(r) }])}>
          <OpacityLine value={r.opacity ?? 0.85} name={r.name} onChange={(v) => updateRaster(r.id, { opacity: v })} />
          {r.lod && r.drapeMode === "terrain" && <DetailTilesToggle kind="imagery" on={lodTiles.prefs.imagery} chosen onChange={(v) => lodTiles.setPref("imagery", v)} />}{/* #3252 */}
          <Squares items={[
            { id: "zoom", Icon: ZoomIn, label: tr("Zoom"), title: tr("Zoom to \"{name}\"", { name: r.name }), onClick: () => zoomToObject(rasterMeshesRef.current[r.id]) }, // #2080
            { id: "maps", Icon: ArrowUpRight, label: tr("Maps"), title: tr("Edit drape mode / elevation for this raster in the Raster tab"), onClick: () => goToModule("maps") },
            { id: "remove", Icon: Trash2, label: tr("Remove"), title: tr("Remove raster \"{name}\"", { name: r.name }), onClick: () => ask(r) }, // #1088 — asked first, as in its menu (rasters are not undoable)
          ]} />
        </ListRow>
        <RasterScene raster={r} compact />{/* TASKS.csv #4051 — the scene's date */}
        <RasterLegend raster={r} updateRaster={updateRaster} compact />
      </React.Fragment>))}
    </>
  );
}
