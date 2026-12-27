// TASKS.csv #5706 — one loaded survey grid as a card, everything inside it (the approved drawing): name, source · cell size, eye, "⋯", colour bar,
// opacity, and the chips Flat / On terrain (the Maps tab's own drapeMode through updateRaster) and Filter… (the Maps tab's grid filter on this survey).
// The 3D View's own raster row (viewer/RastersTerrainSection.jsx) is not this. Used by the three method panels; other panels follow (#5779).
import React from "react";
import { Eye, EyeOff } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { confirmDestructive } from "../lib/confirmDestructive.js";
import { requestModuleAction } from "../lib/menuRequests.js";
import { rasterMethodOf, filterBlockedBy } from "../lib/rasterMethod.js"; // #5802
import { MoreMenu } from "./toolParts.jsx";
import SurveyScale from "./SurveyScale.jsx";
import RasterScene from "./RasterScene.jsx";

// "Total magnetic intensity (Geoscience Australia, 80 m)" -> the name, who it is from, and the cell size where the name or source says one
export function surveyWords(raster) {
  const name = String(raster?.name ?? ""), source = String(raster?.provenance?.source ?? "");
  const tail = name.match(/\s*\(([^()]*)\)\s*$/);
  const short = tail && tail.index > 0 ? name.slice(0, tail.index) : name;
  const from = (source || tail?.[1] || "").split(",")[0].trim();
  const cell = `${tail?.[1] ?? ""}, ${source}`.match(/(?:^|[\s,])(\d+(?:\.\d+)?\s?(?:m|ft))(?=$|[\s,)])/)?.[1] || "";
  return { short, second: [from, cell].filter(Boolean).join(" · "), full: [name, source].filter(Boolean).join("\n") };
}

// the grids the Maps filter step takes (RasterModule's `filterable`), less those no filter applies to: on a radiometric or EM grid every one is off
// (#5802: the card's Filter… led to a greyed button). upward stands for them all: it is off only there
export const canFilter = (r, surveys) => !!r?.grid && !r.geochem && !r.terrainDerivative && !filterBlockedBy("upward", rasterMethodOf(r, surveys));

export default function SurveyCard({ raster: r, surveys, terrain, updateRaster, removeRaster, goToModule }) {
  const { short, second, full } = surveyWords(r), shown = r.visible !== false, opacity = r.opacity ?? 0.85;
  const onTerrain = !!terrain && (r.drapeMode === "terrain" || r.drapeMode === "collars"), flat = r.drapeMode === "flat" || (r.drapeMode === "terrain" && !terrain);
  const eye = shown ? tr("Hide") : tr("Show");
  const item = { justifyContent: "flex-start", width: "100%" };
  return (
    <div className="gs-survey-card" data-survey-card={r.id}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
        <div style={{ flex: 1, minWidth: 0 }} title={full}>
          <div dir="auto" style={{ fontWeight: 700, color: "var(--color-text)", overflowWrap: "anywhere" }}>{short}</div>
          {second && <div dir="auto" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{second}</div>}
        </div>
        <button data-btn-own="" type="button" className="gs-card-icon" aria-pressed={shown} aria-label={eye} title={eye} onClick={() => updateRaster(r.id, { visible: !shown })}>{shown ? <Eye size={16} /> : <EyeOff size={16} />}</button>
        <MoreMenu down title={tr("Options")} data-survey-more="">
          <button type="button" className="gs-btn" style={item} onClick={() => goToModule("maps")}>{tr("Drape and elevation — Maps tab")}</button>
          <button type="button" className="gs-btn" style={item} onClick={async () => { if (await confirmDestructive(tr("Remove raster \"{name}\"?", { name: r.name }))) removeRaster(r.id); }}>{tr("Remove…")}</button>
        </MoreMenu>
      </div>
      <SurveyScale raster={r} />
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
        {tr("Opacity")}
        <input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => updateRaster(r.id, { opacity: Number(e.target.value) })} style={{ flex: 1, minWidth: 0 }} />
        <bdi dir="ltr" style={{ minWidth: 40, textAlign: "end" }}>{Math.round(opacity * 100)} %</bdi>
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
        <button data-btn-own="" type="button" className="gs-chip" aria-pressed={flat} onClick={() => { if (r.drapeMode !== "flat") updateRaster(r.id, { drapeMode: "flat" }); }}>{tr("Flat")}</button>
        <button data-btn-own="" type="button" className="gs-chip" aria-pressed={onTerrain} disabled={!terrain} title={terrain ? undefined : tr("Load a terrain first")} onClick={() => { if (r.drapeMode !== "terrain") updateRaster(r.id, { drapeMode: "terrain" }); }}>{tr("On terrain")}</button>
        {canFilter(r, surveys) && <button data-btn-own="" type="button" className="gs-chip" onClick={() => { goToModule("maps"); requestModuleAction("maps-filter-raster", { id: r.id }); }}>{tr("Filter…")}</button>}
      </div>
      <RasterScene raster={r} compact />
    </div>
  );
}
