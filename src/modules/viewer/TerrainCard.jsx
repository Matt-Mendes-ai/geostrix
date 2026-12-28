// The terrain's row under 'Rasters & terrain' in StrixViewer's layer list; #5945: a row that opens, as the others.
import React from "react";
import { ArrowUpRight, Mountain, ZoomIn } from "../../components/icons.js";
import { ListRow, OpacityLine } from "../../components/listParts.jsx";
import { Squares } from "../../components/tileParts.jsx";
import { t as tr } from "../../lib/i18n.js";
import { requestModuleAction } from "../../lib/menuRequests.js"; // TASKS.csv #4042
import DetailTilesToggle from "./DetailTilesToggle.jsx"; // TASKS.csv #3252
import { tiledTerrain } from "./useLodTiles.js";
import { terrainColour, TERRAIN_GREY } from "../../lib/terrainColour.js"; // TASKS.csv #3947

export default function TerrainCard({ terrain, updateTerrain, openRowMenu, zoomTo, goToModule, lodTiles = null, open, onOpen }) { // lodTiles: #3252 (the 'Detail tiles' switch)
  const on = terrain.visible !== false, streams = () => { goToModule("geochem"); requestModuleAction("plan-stream-sites", { tab: "streams" }); }; // TASKS.csv #4042
  return (
    <ListRow id="terrain" name={terrain.name} open={open} onOpen={onOpen} eye={{ on, onClick: () => updateTerrain?.({ visible: !on }) }}
      mark={<Mountain size={15} style={{ color: terrainColour(terrain) === TERRAIN_GREY ? "var(--color-terrain-line)" : terrainColour(terrain), flexShrink: 0 }} /> /* #3947 — the colour picked; the default grey as its darker line, which reads on the panel (the grey itself is 2:1 on white) */}
      onMenu={(e) => openRowMenu(e, terrain.name, [
        { label: on ? "Hide" : "Show", onClick: () => updateTerrain?.({ visible: !on }) },
        { label: tr("Zoom to"), onClick: () => zoomTo() },
        { label: tr("Plan stream sites…"), onClick: streams },
        "-", { label: tr("Colour, drape and remove — Maps tab"), onClick: () => goToModule("maps") }])}>
      <OpacityLine value={terrain.opacity ?? 1} name={terrain.name} onChange={(v) => updateTerrain?.({ opacity: v })} />
      {lodTiles && tiledTerrain(terrain) && <DetailTilesToggle kind="terrain" on={lodTiles.prefs.terrain} chosen={lodTiles.prefs.terrainChosen} offReason={lodTiles.offReason} onChange={(v) => lodTiles.setPref("terrain", v)} />}
      <Squares items={[{ id: "zoom", Icon: ZoomIn, label: tr("Zoom"), onClick: () => zoomTo() }, { id: "maps", Icon: ArrowUpRight, label: tr("Maps"), title: tr("Edit or remove the terrain in the Maps tab"), onClick: () => goToModule("maps") }]} />{/* the terrain is taken away where it was imported */}
    </ListRow>
  );
}
