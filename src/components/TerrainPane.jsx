// TASKS.csv #5948 (style A) — Maps › Terrain: where the ground comes from (online, a DEM, points, lidar, this project's own collars and samples), the terrain itself as a card with its tools
// (export, stream sites, hillshade, contours), and under Fine-tune what shapes the next fetch or import (#4070). The state, the imports and the fetches are GeophysicsModule's.
import React from "react";
import { Loader2, Radio, Mountain, Triangle, Upload, Eye, EyeOff, Download, MapPin, Waypoints, Trash2 } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { requestModuleAction } from "../lib/menuRequests.js"; // TASKS.csv #1152
import { BENCH_DZ_M } from "../lib/collarBenches.js"; // TASKS.csv #2589
import { undergroundCollarsText } from "../lib/collarLevelsText.js"; // TASKS.csv #3551
import { niceContourInterval, terrainRange, MIN_CONTOUR_INTERVAL } from "../lib/contourInterval.js"; // TASKS.csv #2462
import { contourTerrain } from "../lib/contours.js";
import { optionForBox } from "../lib/fetchAreas.js"; // TASKS.csv #3954
import { fetchFits, fetchBudgetMB, centreBox } from "../lib/fetchMemory.js"; // TASKS.csv #3251
import { hillshadeToRasterInput, terrainDerivativeToRasterInput, autoZFactor, earlierDerivatives } from "../lib/hillshade.js"; // derivatives: TASKS.csv #797; autoZFactor: #2460; earlierDerivatives: #1764
import { mineSourceOf } from "../lib/mineGrid.js"; // TASKS.csv #2684
import { planTerrainFetch } from "../lib/srtmFetch.js"; // TASKS.csv #3251
import { terrainColour } from "../lib/terrainColour.js"; // TASKS.csv #3947
import { DEFAULT_TERRAIN_SOURCE } from "../lib/terrainSource.js"; // TASKS.csv #3882
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import BasemapView from "./BasemapView.jsx";
import MiddleName from "./MiddleName.jsx"; // TASKS.csv #2852
import LidarImportBox from "./LidarImportBox.jsx"; // TASKS.csv #1994
import PlyImportBox from "./PlyImportBox.jsx"; // TASKS.csv #5298
import SourceCrsField from "./SourceCrsField.jsx";
import StepPane from "./StepPane.jsx";
import { PaneNotice } from "./MapLayersPane.jsx";
import { OpacityRow } from "./RasterCard.jsx";
import { PickBox, Squares, UnitBox } from "./tileParts.jsx";
import { Note, NumBox, Over, Row, Swatch, Switch } from "./tileRows.jsx";

const text = (v) => (v == null ? "" : String(v));
const SHORT = { copernicus: "GLO-30", aws: "AWS", mrdem: "MRDEM-30", hrdem: "HRDEM", gem15: "GEM-15", gem15dsm: "GEM-15" }; // the closed Fine-tune says which online source

export default function TerrainPane(p) {
  const { terrainBusy, srtmProgress, terrainInput, importTerrain, pointsTerrainInput, importPointsTerrain, lidarInput, openLidar, lidarPending, setLidarPending, lidarBusy, confirmPly, confirmLidar, openSrtmPicker, terrain, terrainError, projectZPoints } = p;
  const reading = terrainBusy && !srtmProgress;
  return (
    <StepPane id="terrain" label={tr("Terrain")} tiles steps={[{ key: "terrain", bare: true, label: tr("Terrain"), body: (<>
      <div className="tl-card">
        <button className="gs-btn gs-btn--primary gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} /* #4070 part 2: the Terrain pane's gold primary */
          onClick={openSrtmPicker} disabled={terrainBusy} title={tr("Pick an area on a map and fetch elevation for it — no manual download needed")}>
          {srtmProgress ? <Loader2 size={16} className="spin" /> : <Radio size={16} />} {srtmProgress ? tr("Fetching {done}/{total}…", { done: srtmProgress.done, total: srtmProgress.total }) : tr("Fetch terrain for this area")}
        </button>
        <Squares items={[
          { id: "dem", Icon: Upload, label: reading ? tr("Reading…") : terrain ? tr("Replace") : tr("Import"), title: terrain ? tr("Replace terrain…") : tr("Import SRTM/DEM…"), disabled: terrainBusy, onClick: () => terrainInput.current.click() },
          { id: "points", Icon: Triangle, label: tr("Points"), name: tr("Terrain from points or contours…"), title: tr("Survey points (CSV, TXT or XYZ: X, Y, elevation) or DXF contours and spot heights, triangulated into a terrain where there is no elevation model"), disabled: terrainBusy, onClick: () => pointsTerrainInput.current.click() }, // TASKS.csv #894
          { id: "cloud", Icon: Mountain, label: tr("Lidar"), name: tr("Point cloud (LAS / LAZ / PLY)…"), title: tr("Lidar (LAS, LAZ, COPC) or a scan (PLY): a thinned cloud in StrixViewer; from lidar, a terrain"), disabled: terrainBusy || lidarBusy, onClick: () => lidarInput.current.click() }, // TASKS.csv #1994
        ]} />
      </div>
      <input ref={terrainInput} type="file" accept=".tif,.tiff,.grd,.gxf,.ers,.tfw,.tifw,.tiffw,.wld,.xml,.prj,.gi" /* grids: TASKS.csv #4151; .gi: #4277; world files: #4758 */ multiple style={{ display: "none" }}
        onChange={(e) => { const files = e.target.files; importTerrain(files); e.target.value = ""; }} />
      <input ref={pointsTerrainInput} type="file" accept=".csv,.txt,.xyz,.dxf" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importPointsTerrain(f); e.target.value = ""; }} />
      <input ref={lidarInput} type="file" accept=".las,.laz,.ply" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) openLidar(f); e.target.value = ""; }} />
      {lidarPending?.info.kind === "PLY" && <PlyImportBox key={lidarPending.file.name + lidarPending.file.size} pending={lidarPending} busy={lidarBusy} onImport={confirmPly} onCancel={() => setLidarPending(null)} />}
      {lidarPending && lidarPending.info.kind !== "PLY" && <LidarImportBox key={lidarPending.file.name + lidarPending.file.size} pending={lidarPending} projectEpsg={lidarPending.epsg} busy={lidarBusy} onImport={confirmLidar} onCancel={() => setLidarPending(null)} />}
      {projectZPoints.points.length >= 3 && <ProjectPointsCard {...p} />}
      {projectZPoints.points.length < 3 && projectZPoints.collarsOut.length > 0 && <Note>{p.collarsOutNote(projectZPoints.collarsOut)}</Note>}
      <AreaPickers {...p} />
      <PaneNotice n={terrainError} />
      {terrain && <TerrainCard {...p} />}
    </>) }]} fineTune={<TerrainFineTune {...p} />} />
  );
}

// TASKS.csv #1599 — a terrain through the elevations the project already has
function ProjectPointsCard({ projectZPoints, zCount, terrainFromProject, terrainBusy, openProjArea, projArea, setProjArea, zBoth, zSource, setZSource, reachText, setReachText, collarsOutNote, ugCollars, ugMode, setUgMode, benches, benchMode, setBenchMode }) {
  return (
    <div className="tl-card">
      <button className="gs-btn gs-btn--block tl-btn" onClick={terrainFromProject} disabled={terrainBusy || zCount < 3}
        title={tr("Triangulates the elevations of the project's surface samples and collars, offline. Only as good as those elevations (GPS heights are rough).")}>
        <Triangle size={14} /> {tr("Terrain from this project's samples and collars ({n})", { n: zCount.toLocaleString() })}
      </button>
      {/* TASKS.csv #3095 — the points inside a drawn area only */}
      <button className="gs-btn gs-btn--block tl-btn" type="button" onClick={() => openProjArea()} title={tr("Build the terrain from the samples and collars inside an area you draw: for a field wider than one grid can resolve")}>{tr("Limit to a drawn area…")}</button>
      {projArea && <Note>{tr("Inside {w} × {h} km", { w: ((projArea[2] - projArea[0]) * 111.32 * Math.cos(((projArea[1] + projArea[3]) / 2) * Math.PI / 180)).toFixed(1), h: ((projArea[3] - projArea[1]) * 110.57).toFixed(1) })} <button data-btn-own="" type="button" className="mp-link" onClick={() => setProjArea(null)}>{tr("Clear")}</button></Note>}
      {zBoth && ( /* TASKS.csv #3381 */
        <PickBox label={tr("From")} name={tr("Elevations the terrain is built from")} value={zSource} onChange={setZSource} options={[
          ["both", tr("Samples and collars ({s} + {c})", { s: projectZPoints.samples.toLocaleString(), c: projectZPoints.collars.toLocaleString() })],
          ["collars", tr("Collars only ({c}): surveyed, usually", { c: projectZPoints.collars.toLocaleString() })],
          ["samples", tr("Samples only ({s}): GPS heights are rough", { s: projectZPoints.samples.toLocaleString() })]]} />
      )}
      {/* TASKS.csv #3338 */}
      <Row label={tr("Ground reaches at most")} title={tr("Grid cells further than this from every sample or collar are left without ground. Blank: five times their typical spacing, and at least 500 m.")}>
        <NumBox unit={tr("m")} allowEmpty min={0} step={50} value={reachText} placeholder={tr("auto")} onChange={(v) => setReachText(text(v))} aria-label={tr("Ground reaches at most (m from a sample or collar)")} />
      </Row>
      {projectZPoints.collarsOut.length > 0 && <Note>{collarsOutNote(projectZPoints.collarsOut)}</Note>}{/* TASKS.csv #2987 */}
      {ugCollars.ids.size > 0 && ( /* TASKS.csv #3551 */
        <PickBox label={tr("Underground collars ({n}: by hole type, starting upward, or far under a collar nearby)", { n: ugCollars.ids.size.toLocaleString() })} title={undergroundCollarsText(ugCollars)} value={ugMode} onChange={setUgMode}
          options={[["out", tr("Leave them out of the ground")], ["keep", tr("Keep them all")]]} />
      )}
      {benches.n > 0 && ( /* TASKS.csv #2589; #3654 (2) — the choices name no pit (Macpass's stacked collars are mine levels and a hillside); why, in the tooltip */
        <PickBox label={tr("Where collars stack ({n} collars share a spot with one {dz} m or more higher or lower, up to {max} m)", { n: benches.n.toLocaleString(), dz: BENCH_DZ_M, max: benches.maxDz.toFixed(1) })}
          title={tr("Where collars stack, the lowest is the latest pit floor, the highest nearest the original ground. Keep all for mine levels or steep hillsides.")} value={benchMode} onChange={setBenchMode}
          options={[["all", tr("Keep them all")], ["lowest", tr("Keep the lowest")], ["highest", tr("Keep the highest")]]} />
      )}
    </div>
  );
}

// the two maps to draw an area on: for the project's own points, and for the fetch
function AreaPickers({ projAreaPicker, setProjAreaPicker, setProjArea, srtmPickerOpen, setSrtmPickerOpen, srtmSeedLonLat, srtmSeedBbox, srtmAreaOptions, runSrtmFetch, terrainDetail, terrainSource, ramGB, clipTerrain, setClipTerrain, detailNames }) {
  const at = { mode: "draw", lon: srtmSeedLonLat?.lon, lat: srtmSeedLonLat?.lat, initialBboxLonLat: srtmSeedBbox, areaOptions: srtmAreaOptions };
  return (<>
    {projAreaPicker && <BasemapView {...at} title={tr("Draw the area to build the terrain over")} confirmLabel="Use this area" onClose={() => setProjAreaPicker(false)} onConfirm={(bbox) => { setProjArea(bbox); setProjAreaPicker(false); }} />}
    {srtmPickerOpen && <BasemapView {...at} title={tr("Draw the area to fetch terrain for")} /* #815 */ onClose={() => setSrtmPickerOpen(false)} onConfirm={runSrtmFetch}
      extraControls={(bbox, { setArea }) => { // TASKS.csv #3251 — the spacing this area gets against the source's own pixel, before the fetch
        if (!bbox) return null;
        const q = planTerrainFetch(bbox, terrainDetail, terrainSource), coarse = q.effectiveM > 1.5 * q.nativeM;
        const wideM = Math.max((bbox[2] - bbox[0]) * 111320 * Math.cos(((bbox[1] + bbox[3]) / 2) * Math.PI / 180), (bbox[3] - bbox[1]) * 110574);
        return (
          <div className="bm-choices">
            {!!optionForBox(srtmAreaOptions, bbox)?.outline?.length && <Switch label={tr("Clip to the outline")} checked={clipTerrain} onChange={(e) => setClipTerrain(e.target.checked)} />}{/* #3954 */}
            <span title={tr("Nodes {n} m apart; the source's pixels here {s} m (its finest {f} m){tiles}", { n: q.nodeM.toFixed(1), s: q.sourcePixelM.toFixed(1), f: q.nativeM.toFixed(1), tiles: q.tiles ? tr(", {t} tiles, about {mb} MB to download", { t: q.tiles, mb: q.downloadMB }) : "" })}>
              {tr("≈ {m} m ground detail · {mem} MB", { m: q.effectiveM < 10 ? q.effectiveM.toFixed(1) : Math.round(q.effectiveM), mem: q.memoryMB.toLocaleString() })}</span>
            {/* TASKS.csv #3504 — the spacing of the grid's nodes at the chosen Terrain detail, beside the area's size: '~44 km × 23 km, nodes ~220 m apart at Standard' */}
            <span>{tr("nodes ≈ {n} m apart at {level}", { n: q.nodeM < 10 ? q.nodeM.toFixed(1) : Math.round(q.nodeM).toLocaleString(), level: tr(detailNames[terrainDetail] || "Standard") })}</span>
            {!fetchFits(q.memoryMB, ramGB) && <span data-warn="">{tr("over this computer's {max} MB", { max: fetchBudgetMB(ramGB).toLocaleString() })}</span>}
            {coarse && q.fullSideKm * 1000 < wideM && (
              <button className="gs-btn gs-btn--sm" type="button" onClick={() => setArea(centreBox(bbox, q.fullSideKm * 1000))}
                title={tr("The source's own {f} m detail at this Terrain detail covers about {km} km across: keep the centre of the drawn area", { f: q.nativeM.toFixed(1), km: q.fullSideKm.toFixed(1) })}>{tr("Full resolution: centre {km} km", { km: q.fullSideKm.toFixed(1) })}</button>
            )}
          </div>
        );
      }} />}
  </>);
}

function TerrainCard(p) {
  const { terrain, updateTerrain, removeTerrain, exportTerrainGeoTIFF, goToModule, hillshadeOpen, setHillshadeOpen, contourOpen, setContourOpen, contourTyped, setContourInterval, contourMsg } = p;
  const s = terrain.source, remove = tr("Remove terrain \"{name}\"", { name: terrain.name });
  const openContours = () => { if (!contourOpen && !contourTyped) { const r = terrainRange(terrain); if (r) setContourInterval(niceContourInterval(r[0], r[1])); } setContourOpen((v) => !v); }; // #2462 — the interval from the relief
  return (
    <div className="tl-card mp-card" data-terrain-card="">
      <div className="mp-head">
        <MiddleName name={terrain.name} />
        <small title={s?.nodeM ? tr("Nodes {n} m apart; the source's pixels {s} m", { n: s.nodeM.toFixed(1), s: Number(s.sourcePixelM || 0).toFixed(1) }) : undefined}>{terrain.gridW}×{terrain.gridH}{s?.nodeM ? ` · ${s.nodeM < 10 ? s.nodeM.toFixed(1) : Math.round(s.nodeM)} m` : ""}</small>{/* · m: #3251 */}
      </div>
      <OpacityRow value={terrain.opacity ?? 1} onChange={(opacity) => updateTerrain({ opacity })} />
      <Row label={tr("Colour")}><Swatch value={terrainColour(terrain)} label={tr("Colour")} onChange={(color) => updateTerrain({ color })} /></Row>
      {/GEM-15/.test(String(s?.service || "")) && <SmoothSteps {...p} />}
      <Squares items={[
        { id: "show", Icon: terrain.visible !== false ? Eye : EyeOff, label: tr("Show"), pressed: terrain.visible !== false, onClick: () => updateTerrain({ visible: terrain.visible === false }) },
        { id: "export", Icon: Download, label: tr("Export"), name: tr("Export to GeoTIFF…"), title: tr("Export the merged/processed terrain's elevation grid as a single-band GeoTIFF"), onClick: exportTerrainGeoTIFF },
        // TASKS.csv #4042 — stream-sediment sites from this DEM: the Survey planner's Stream sites (in Geochem)
        { id: "streams", Icon: MapPin, label: tr("Streams"), title: tr("Plan stream sites…"), onClick: () => { goToModule?.("geochem"); requestModuleAction("plan-stream-sites", { tab: "streams" }); } },
        { id: "hillshade", Icon: Mountain, label: tr("Hillshade"), title: tr("Hillshade, slope, aspect…"), on: hillshadeOpen, onClick: () => setHillshadeOpen((v) => !v) }, // TASKS.csv #237
        { id: "contours", Icon: Waypoints, label: tr("Contours"), title: tr("Generate contours…"), on: contourOpen, onClick: openContours },
        { id: "delete", Icon: Trash2, label: tr("Delete"), title: remove, onClick: async () => { if (await askConfirm(tr("Remove the terrain surface \"{name}\"? Any rasters draped on it will fall back to a flat elevation.", { name: terrain.name }))) removeTerrain(); } },
      ]} />
      {hillshadeOpen && <HillshadeForm {...p} />}
      {contourMsg && <div className={typeof contourMsg === "object" && contourMsg.info ? "tl-note" : "mp-error"} role="status">{typeof contourMsg === "object" ? contourMsg.text : contourMsg}</div>}{/* #1759 */}
      {contourOpen && <ContourForm {...p} />}
    </div>
  );
}

// TASKS.csv #3950 — for a GEM-15 terrain already fetched; Undo restores the heights (this session)
function SmoothSteps({ terrain, updateTerrain, gemOriginal, setTerrainError, stepSmoothNote }) {
  const undo = () => { const orig = gemOriginal.current.get(terrain.id); gemOriginal.current.delete(terrain.id); const { stepSmooth: _drop, ...src } = terrain.source || {}; updateTerrain({ elevations: orig, source: src }); setTerrainError({ info: true, text: tr("Smoothing undone.") }); };
  const run = async () => {
    const { smoothSteps } = await import("../lib/stepSmooth.js");
    const r = smoothSteps(terrain.elevations, terrain.gridW, terrain.gridH, { nodeM: terrain.source?.nodeM || 15 });
    if (!r.changed) { setTerrainError({ info: true, text: tr("No steps found: nothing changed.") }); return; }
    const sm = { changed: r.changed, maxM: +r.maxM.toFixed(2), medianM: +r.medianM.toFixed(2), steps: r.steps };
    gemOriginal.current.set(terrain.id, terrain.elevations);
    updateTerrain({ elevations: r.out, source: { ...terrain.source, stepSmooth: sm } });
    setTerrainError({ info: true, text: stepSmoothNote(sm).trim() });
  };
  if (gemOriginal.current.has(terrain.id)) return <button className="gs-btn gs-btn--block tl-btn" data-gem-smooth-undo="" onClick={undo}>{tr("Undo smoothing")}</button>;
  return terrain.source?.stepSmooth ? null : <button className="gs-btn gs-btn--block tl-btn" data-gem-smooth-run="" onClick={run} title={tr("Feathers straight steps on flat ground. Slopes, ridges and cliffs stay.")}>{tr("Smooth its steps")}</button>;
}

// TASKS.csv #237 — a raster made from the terrain's own elevation grid: hillshade (Horn's slope and aspect shading, as GDAL's and QGIS's), and #797 the other derivatives. It lands as an ordinary raster drape.
const EXPLAIN = {
  hillshade: "Lit by one sun: structures parallel to the light direction disappear.",
  multi: "Lit from 225°, 270°, 315° and 360°, each weighted by the slope's facing (GDAL's multidirectional method): structures at every strike show, useful for lineaments.",
  slope: "Steepness from the terrain grid: white flat, dark steep (the darkest grey is the 98th percentile).",
  aspect: "The compass direction each slope faces, as a colour wheel: north red, east yellow-green, south cyan, west blue; flat ground grey.",
  curvature: "Convex (ridges, spurs) red, concave (hollows, gullies) blue, planar white - from the terrain grid's own spacing, so it sees landforms that size and larger.",
};
function HillshadeForm({ terrain, derivKind, setDerivKind, hillshadeAzimuth, setHillshadeAzimuth, hillshadeAltitude, setHillshadeAltitude, rasters, updateRaster, addRaster, defaultElevation, setTerrainError, setHillshadeOpen }) {
  const lit = derivKind === "hillshade" || derivKind === "multi";
  const make = () => {
    // TASKS.csv #2460 — a hillshade exaggerated by the terrain's own slopes (1x on rugged ground), the factor in its name and message
    const zf = lit ? autoZFactor(terrain) : 1, zTag = zf > 1 ? `_x${zf}` : "";
    const raster = derivKind === "hillshade"
      ? hillshadeToRasterInput(terrain, { azimuthDeg: hillshadeAzimuth, altitudeDeg: hillshadeAltitude, zFactor: zf, name: `hillshade${zTag}_${terrain.name}` })
      : terrainDerivativeToRasterInput(terrain, derivKind, { altitudeDeg: hillshadeAltitude, zFactor: zf, name: `${derivKind === "multi" ? "hillshade_multi" : derivKind}${zTag}_${terrain.name}` });
    const { scale, ...r } = raster;
    // #1626 — which terrain it was made from, so a replaced terrain can say this one is stale; its unit for the value grid
    const unit = derivKind === "slope" ? "degrees" : derivKind === "aspect" ? "degrees from grid north" : derivKind === "curvature" ? "1/100 m" : null;
    const earlier = earlierDerivatives(rasters, terrain); // #1764 — the new one is the one shown
    earlier.forEach((x) => updateRaster(x.id, { visible: false }));
    addRaster({ ...r, elevation: defaultElevation, drapeMode: "terrain", terrainDerivative: { kind: derivKind, terrainId: terrain.id ?? null, terrainName: terrain.name || "", unit } });
    const hid = earlier.length ? " " + tr("{n} earlier derivative(s) of this terrain were hidden so this one shows: {names}. Tick them in the GeoTIFF / GXF list to show them again.", { n: earlier.length, names: earlier.map((x) => x.name).join(", ") }) : "";
    if (lit && zf > 1) setTerrainError({ info: true, text: tr("Hillshade at {z}× vertical exaggeration, set from this terrain's slopes (its steepest 2 % near 30°): on low relief a true-scale hillshade is flat grey.", { z: zf }) }); // #2460
    else if (scale) setTerrainError({ info: true, text: derivKind === "slope" ? tr("Slope draped on the terrain: white {min}° or flatter, darkest grey {max}° or steeper (this terrain's 2-98 % range).", { min: +scale.min.toPrecision(2), max: +scale.max.toPrecision(2) }) /* #2460 */ : tr("Curvature draped on the terrain: red convex, blue concave, saturated at ±{max} (1/100 m).", { max: +scale.max.toPrecision(2) }) + (r.grid ? " " + tr("Its values are kept: export them, restyle them, or use them as targeting evidence from the raster's card.") : "") });
    else setTerrainError(derivKind === "aspect" ? { info: true, text: tr("Aspect on the terrain: the direction each slope faces, clockwise from grid north (red north, yellow-green east, cyan south, blue-magenta west; grey flat).") } : null); // #1626 — the previous product's message was left showing
    if (hid) setTerrainError((prev) => ({ info: true, text: (prev?.text ? prev.text + " " : "") + hid.trim() })); // #1764
    setHillshadeOpen(false);
  };
  return (
    <div className="mp-open">
      <PickBox label={tr("Product")} name={tr("Terrain derivative")} value={derivKind} onChange={setDerivKind} options={[["hillshade", tr("Hillshade (one sun)")], ["multi", tr("Multidirectional hillshade")], ["slope", tr("Slope (degrees)")], ["aspect", tr("Aspect (direction the slope faces)")], ["curvature", tr("Curvature (ridges / hollows)")]]} />
      <Note>{tr(EXPLAIN[derivKind])}</Note>
      {lit && <div className="tl-pair">
        {derivKind === "hillshade" && <UnitBox label={tr("Sun azimuth")} unit="°" title={tr("Compass direction the light comes FROM (0=N, 90=E, 180=S, 270=W).")} allowEmpty={false} value={hillshadeAzimuth} onChange={(v) => setHillshadeAzimuth((v % 360 + 360) % 360) /* #3926 — wrapped to 0-359 as before, not refused */} />}
        <UnitBox label={tr("Sun altitude")} unit="°" title={tr("Height of the sun above the horizon, in degrees.")} allowEmpty={false} min={1} max={90} value={hillshadeAltitude} onChange={(v) => setHillshadeAltitude(v)} />
      </div>}
      <button className="gs-btn gs-btn--block tl-btn" onClick={make}>{tr("Generate")}</button>
    </div>
  );
}

// TASKS.csv #237 sub-item (2) — contours by marching squares over the same grid. They land as one BOUNDARY (each line at its own height), whose card already gives colour, opacity and labels.
function ContourForm({ terrain, contourInterval, setContourInterval, setContourTyped, contourClamped, setContourClamped, contourColor, setContourColor, setContourMsg, setContourOpen, boundaries, addBoundary, removeBoundary }) {
  const make = () => {
    setContourMsg(null);
    const { levels, truncated, min, max } = contourTerrain(terrain, { interval: contourInterval });
    if (!levels.length) {
      setContourMsg(tr("No contours generated — the terrain spans {v}–{v2} m, so an interval of {contourInterval} m doesn't cross it anywhere. Try a smaller interval.", { v: Number.isFinite(min) ? min.toFixed(1) : "?", v2: Number.isFinite(max) ? max.toFixed(1) : "?", contourInterval }));
      return;
    }
    // TASKS.csv #1466 (review #1352) — one boundary holding every level (each line at its own height), not one per level: 28 entries for one soil terrain flooded the Boundaries list and every
    // area picker. A line that does not close on itself is flagged open, so area pickers leave it out.
    const lines = [], closed = [], lineLevels = [];
    levels.forEach(({ level, polylines }) => polylines.forEach((pl) => {
      lines.push(pl.map((q) => ({ ...q, z: level })));
      const a = pl[0], b = pl[pl.length - 1];
      closed.push(pl.length > 3 && Math.hypot(a.x - b.x, a.y - b.y) < 1e-6);
      lineLevels.push(level);
    }));
    // TASKS.csv #2462 — the same terrain at the same interval again replaces its contours (each repeat added an identical boundary)
    const same = (boundaries || []).filter((b) => b.contourInterval === contourInterval && b.contourTerrain === terrain.name);
    same.forEach((b) => removeBoundary(b.id));
    addBoundary({ contourTerrain: terrain.name, name: tr("{terrain} contours ({interval} m)", { terrain: terrain.name, interval: contourInterval }), polylines: lines, closedFlags: closed, contourLevels: lineLevels, contourInterval: contourInterval, useVertexZ: true, color: contourColor, drapeMode: "flat" }); // contourInterval: #1466, its index contours
    setContourMsg({ info: true, text: tr(levels.length === 1 ? "Generated {levels} contour level ({contourInterval} m interval) as one boundary.{v2}" : "Generated {levels} contour levels ({contourInterval} m interval) as one boundary.{v2}", { levels: levels.length, contourInterval, v2: truncated ? tr(" Stopped at the 200-level cap — use a larger interval for full coverage.") : "" }) + (same.length ? tr(" It replaces the earlier contours of this terrain at this interval.") : "") }); // #2462
    setContourOpen(false);
  };
  return (
    <div className="mp-open">
      <div className="mp-beside mp-beside--end">
        <UnitBox label={tr("Interval (m)")} title={tr("Vertical spacing between contour lines, in the DEM's own elevation units (metres).")} allowEmpty={false} value={contourInterval}
          onChange={(v) => { setContourTyped(true); setContourClamped(v < MIN_CONTOUR_INTERVAL ? v : null); setContourInterval(Math.max(MIN_CONTOUR_INTERVAL, v)); } /* #3926 — still raised to the smallest interval, with its note (#2462) */} />
        <Over label={tr("Colour")} title={tr("Colour of the contour lines (all levels are one boundary).")}><Swatch value={contourColor} label={tr("Colour")} onChange={setContourColor} /></Over>
      </div>
      {contourClamped != null && <Note warn role="note">{tr("{v} m was raised to {min} m, the smallest interval.", { v: contourClamped, min: MIN_CONTOUR_INTERVAL })}</Note>}{/* #2462 */}
      <button className="gs-btn gs-btn--block tl-btn" onClick={make}>{tr("Generate")}</button>
    </div>
  );
}

function TerrainFineTune({ project, collars, demSourceEpsg, setDemSourceEpsg, demCrop, setDemCrop, demCropBuffer, setDemCropBuffer, terrainSource, setTerrainSource, outsideCanada, gemSmooth, setGemSmooth, terrainDetail, setTerrainDetail }) {
  const sources = [ // TASKS.csv #814 — online elevation models
    ["copernicus", tr("Copernicus GLO-30 (≈ 30 m)")], // TASKS.csv #3882 — the default, so first
    ["aws", tr("AWS Terrain Tiles (SRTM / CDEM blend)")],
    ["mrdem", tr("NRCan MRDEM-30 (Canada, bare earth)"), true], ["hrdem", tr("NRCan HRDEM lidar (Canada, where flown)"), true], // TASKS.csv #815
    ["gem15", tr("Google GEM-15 (15 m, bare earth)")], // TASKS.csv #3721 — experimental; gaps filled from GLO-30 and said
    ["gem15dsm", tr("Google GEM-15 surface (15 m, trees and buildings)")]];
  return (
    <AdvancedFold summary={tr("Fine-tune…")} note={SHORT[terrainSource] || ""} data-fine-tune="terrain" changes={changedOf([["DEM source CRS", demSourceEpsg, ""], ["Crop to the drillholes +", `${demCrop}|${demCropBuffer}`, "true|2000"], ["Online source", terrainSource, DEFAULT_TERRAIN_SOURCE], ["Smooth GEM-15's steps on flat ground", gemSmooth, false], ["Terrain detail", terrainDetail, 200]])}>
      <div className="mp-part">
        {/* TASKS.csv #419 — for a DEM with no CRS tag or a wrong one */}
        <SourceCrsField tile label={tr("DEM source CRS")} value={demSourceEpsg} onChange={(c) => setDemSourceEpsg(c === "" ? "" : String(c))} mineGrid={mineSourceOf(project) /* #2684 */} defaultText={tr("From the file's own CRS tag")}
          title={tr("Leave it on the file's tag; change it for a DEM with none or a wrong one (BC TRIM: BC Albers; CDEM: NAD83(CSRS) lon/lat).")} />
        {(collars || []).length > 0 && (
          <Switch label={tr("Crop to the drillholes +")} title={tr("Reads only each DEM tile's part around the drillholes, at the terrain grid's resolution: less memory, finer cells. Untick to import whole tiles.")} checked={demCrop} onChange={(e) => setDemCrop(e.target.checked)} />
        )}
        {(collars || []).length > 0 && <NumBox unit={tr("m")} allowEmpty min={1000} step={500} value={demCropBuffer} disabled={!demCrop} onChange={(v) => setDemCropBuffer(text(v))} aria-label={tr("Crop buffer in metres")} />}
        <PickBox label={tr("Online source")} value={terrainSource} short={sources.find((x) => x[0] === terrainSource)?.[1]} onChange={setTerrainSource} title={tr("Copernicus GLO-30 (default): global ≈ 30 m, with forest. AWS Terrain Tiles: to ≈ 5 m, checked for cones. NRCan MRDEM-30: bare earth; HRDEM: 1 m lidar.")}>
          {sources.map(([k, name, canada]) => <option key={k} value={k} disabled={!!canada && outsideCanada && terrainSource !== k /* #2465 */}>{name}</option>)}
        </PickBox>
        {terrainSource === "gem15dsm" && <Note data-gem-surface-note="">{tr("Trees, buildings, cut blocks and flat snow or ice show as steps. GEM-15 bare earth has the same 15 m.")}</Note>}{/* TASKS.csv #3946 */}
        {(terrainSource === "gem15" || terrainSource === "gem15dsm") && ( /* TASKS.csv #3950 — off by default */
          <Switch data-gem-smooth="" label={tr("Smooth GEM-15's steps on flat ground")} title={tr("Feathers straight steps on flat ground. Slopes, ridges and cliffs stay.")} checked={gemSmooth} onChange={(e) => setGemSmooth(e.target.checked)} />
        )}
        {/* TASKS.csv #796 — terrain detail; #3251 — at Full the fetch reads tiles to match (srtmFetch tileBudget) */}
        <PickBox label={tr("Terrain detail")} value={String(terrainDetail)} onChange={(v) => setTerrainDetail(Number(v))} title={tr("Nodes along the terrain's longer side, for the next fetch or import. High and Very high are adaptive: more triangles where the ground is rough.")}
          options={[["200", tr("Standard (200 nodes)")], ["513", tr("High (513 nodes)")], ["1025", tr("Very high (1,025 nodes)")], ["2049", tr("Full (2,049 nodes)")]]} />
        {terrainDetail > 200 && <Note>{tr("Finer ground for the next fetch or import: about {mb} MB in memory, {mb2} MB in the project file, up to a second to build.", { mb: terrainDetail > 1500 ? 40 : terrainDetail > 600 ? 9 : 2, mb2: terrainDetail > 1500 ? 22 : terrainDetail > 600 ? 6 : 1.5 })}</Note>}
      </div>
    </AdvancedFold>
  );
}
