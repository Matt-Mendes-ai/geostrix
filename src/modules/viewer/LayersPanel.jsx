// TASKS.csv #5945 (Matt's yes, 2026-12-27) — StrixViewer's layer list in the look of 3D Modelling's Model tab: every layer is a row (what it is, its name, how many, its eye),
// a press opens its card with each action as a button that says its word. It was ViewerModule's own column of grey boxes with small icons; what each control does is unchanged.
import React, { useMemo, useState } from "react";
import * as THREE from "three";
import { ArrowUpRight, BarChart3, Beaker, Box, ChevronDown, ChevronRight, FileSpreadsheet, Image, Info, Layers3, ListFilter, Map as MapIcon, MapPin, Palette, Pickaxe, Plus, Settings2, Shapes, Spline, Trash2, Upload, Waypoints, ZoomIn } from "../../components/icons.js";
import { Count, EyeButton, ListRow, OpacityLine, useOpenRows } from "../../components/listParts.jsx";
import { FoldCard } from "../../components/CardPane.jsx";
import { RowPick, Squares } from "../../components/tileParts.jsx";
import AssayBarsToggle from "../../components/AssayBarsToggle.jsx";
import DrawnWrongNote from "../../components/DrawnWrongNote.jsx";
import CollarSizeControl from "./CollarSizeControl.jsx";
import LightDrawingControl from "./LightDrawingControl.jsx";
import RastersTerrainSection from "./RastersTerrainSection.jsx";
import ImportedSurfaceRows, { isImportedSurface } from "./ImportedSurfaceRows.jsx";
import OmfObjectRow from "./OmfObjectRow.jsx";
import SectionRows from "./SectionRows.jsx";
import SurfaceElementBasis from "./SurfaceElementBasis.jsx";
import SurfacePlacementNotices from "./SurfacePlacementNotices.jsx";
import { LayerQuickPanel } from "./ViewerPartsLate.jsx";
import { ASSAY_ELEMENT_COLORS, assayHueIndex } from "../../lib/legendGroups.js";
import { iconAction } from "../../lib/a11y.js";
import { CHIP_FILTER_MIN, filterAssayChips, orderAssayChips } from "../../lib/viewer/assayChipOrder.js";
import { chipLook } from "../../lib/viewer/modelHelpers.js";
import { confirmDestructive } from "../../lib/confirmDestructive.js";
import { colorForMedium, distinctValues, LAYER_META } from "../../lib/layers.js";
import { featureCountText } from "../../lib/featureCount.js";
import { gradeUnitLabel } from "../../lib/geochemColumns.js";
import { isAreaBoundary } from "../../lib/areaBoundary.js";
import { partChoices } from "../../lib/boundaryParts.js";
import { layerRowCount } from "../../lib/tableFields.js";
import { smallSel } from "../../lib/sidebarStyles.js";
import { fmtNum, t as tr } from "../../lib/i18n.js";

const NONE = new Set();
// TASKS.csv #4101 — the Assays card (the hole labels and the collar size are on the Collars row now): open while no element is chosen (its tiles are how the first one is picked); whether the user
// left it open or folded is remembered per computer (localStorage, as the sidebar width is), never saved in the project
export const MORE_DISPLAY_KEY = "geostrix.viewer.moreDisplayOpen";
const rememberedMoreDisplay = () => { try { const v = localStorage.getItem(MORE_DISPLAY_KEY); return v === "1" ? true : v === "0" ? false : null; } catch { return null; } };
const Group = ({ children, id }) => <div className="sp-group" data-layer-group={id}>{children}</div>;

// a layer's four commonest codes, in the colours the view draws them in
function CodesMark({ rows, meta, layerKey, colorOf, labelOf }) {
  const top = useMemo(() => (meta.numeric ? [] : distinctValues(rows).slice(0, 4).map(([v]) => v)), [rows, meta]);
  if (top.length < 2) return <Layers3 size={15} className="sp-mark" />;
  return <span className="lr-codes" aria-hidden="true">{top.map((v) => <i key={v} style={{ background: chipLook(v, meta, layerKey, colorOf, labelOf).color }} />)}</span>;
}

export default function LayersPanel({ p }) {
  const { addLayerGroup, ALL_LAYER_KEYS, anomalyControls, askConfirm, askPrompt, assayChipCounts, assayDisplayElements, assayElements, assays, assaySource, assayStyle, assayVisible, basicTools, bentSections, boundaries, boundaryLinesRef, categoryFilter, chipQ, clearCollars, clearLayer, clearSurvey, collars, confirmRemoveSurface, customLayers, customPicks, customVisible, deleteLayerGroup, effectiveColor, effectiveLabel, emptyLayerKeys, expandedLayers, figureOverlay, fileInputs, filteredShown, fitBox, goToModule, hasLayerData, hasPxrf, holeLabelMode, implicitMeshesRef, implicitSurfaces, isolateCategory, layerGroups, layerGroupsRef, layerStyles, layerVisible, layers, lodTiles, mapLayerMeshesRef, mapLayers, northText, numericSymbology, omfMeshesRef, omfObjects, openCustomStyle, openLayerStyle, openRowMenu, overlayExportItems, overlayLib, placementCounts, rasterMeshesRef, rasters, removeBoundary, removeCustomLayer, removeImplicitSurface, removeLayerSource, removeMapLayer, removeOmfObject, removeRaster, removeSectionImage, removeVoxel, renameLayerGroup, sectionImageMeshesRef, sectionImages, sections, selectByLocation, selectByLocationBoundaryId, selectByLocationPart, setAssayDisplayElements, setAssaySource, setAssayStyleModalSymbol, setAssayVisible, setChipQ, setExpandedLayers, setFigureOverlay, setGroupOpen, setHoleLabelMode, setInspectLayer, setLayerContextMenu, setLayerStyle, setLayerVisible, setLegendColor, setNotices, setNumericSymbology, setRebuildSeq, setSectionGeorefOpen, setSectionVerticalId, setSelectByLocationBoundaryId, setSelectByLocationPart, stripsOver, styleKindFor, surfaceAnomaly, surfaceElements, surfaceFlatZ, surfaceLabels, surfaceSamples, survey, terrain, terrainMeshRef, toggleAssayElement, toggleCategory, toggleCustom, toggleImplicitSurface, toggleLayer, toggleLayerGroupCollapsed, transparentLimit, updateBoundary, updateMapLayer, updateOmfObject, updateRaster, updateSectionImage, updateTerrain, updateVoxelModel, voxelLegend, voxelMeshesRef, voxelModels, zoomToCustom, zoomToImplicitSurface, zoomToLayer, zoomToObject } = p;
  const [assayOpen, setAssayOpen] = useState(() => rememberedMoreDisplay() ?? assayDisplayElements.length === 0);
  const flipAssays = () => { setAssayOpen(!assayOpen); try { localStorage.setItem(MORE_DISPLAY_KEY, assayOpen ? "0" : "1"); } catch { /* private window: it just is not remembered */ } };
  const [isOpen, flip] = useOpenRows("layers"), loaded = collars.length + survey.length + assays.length + ALL_LAYER_KEYS.filter(hasLayerData).length + customLayers.length > 0;
  const pickFile = (key) => () => fileInputs.current[key]?.click();
  const zoomSq = (onClick, title) => ({ id: "zoom", Icon: ZoomIn, label: tr("Zoom"), title, onClick });
  const styleSq = (onClick, title) => ({ id: "style", Icon: Palette, label: tr("Style"), title, onClick });
  const importSq = (onClick, title) => ({ id: "import", Icon: Upload, label: tr("Import"), title, onClick });
  const mapsSq = (onClick, title) => ({ id: "maps", Icon: ArrowUpRight, label: tr("Maps"), title, onClick });
  const removeSq = (onClick, title) => ({ id: "remove", Icon: Trash2, label: tr("Remove"), title, onClick });
  const zoomMesh = (ref, id) => () => { const m = ref.current[id]; if (m) fitBox(new THREE.Box3().setFromObject(m)); };

  // #25 — a point survey has no hole_id: its import is the Geophysics tab's
  const layerRow = (key) => {
    const meta = LAYER_META[key], rows = layers[key] || [], geo = key === "geophys_pts", hidden = filteredShown[key], label = tr(meta.label) + (meta.unit ? ` (${meta.unit})` : "") /* #3529 */;
    const cut = hidden != null && hidden < rows.length; // #3295 — filtered to some codes: said on the row
    return (
      <ListRow key={key} id={key} name={label} open={!!expandedLayers[key]} onOpen={() => setExpandedLayers((o) => ({ ...o, [key]: !o[key] }))} mark={<CodesMark rows={rows} meta={meta} layerKey={key} colorOf={effectiveColor} labelOf={effectiveLabel} />}
        onMenu={(e) => { e.preventDefault(); setLayerContextMenu({ key, label: meta.label, x: e.clientX, y: e.clientY }); }} eye={{ on: !!layerVisible[key], onClick: () => toggleLayer(key), title: layerVisible[key] ? tr("Hide layer") : tr("Show layer") }}
        extra={cut ? <Count title={tr("{hidden} of {count} intervals hidden by the code filter (Filter / legend)", { hidden: fmtNum(rows.length - hidden), count: fmtNum(rows.length) })}>{tr("{shown} of {count}", { shown: hidden, count: rows.length })}</Count> : <Count>{fmtNum(rows.length)}</Count>}>
        <LayerQuickPanel rows={rows} meta={meta} layerKey={key} categoryFilter={categoryFilter[key] || NONE} colorOf={effectiveColor} labelOf={effectiveLabel}
          onToggleCategory={(v) => toggleCategory(key, v)} onColor={(v, c) => setLegendColor(key, v, c)} onIsolate={(v) => isolateCategory(key, v)} onRemoveSource={(src) => removeLayerSource(key, src)}
          numericSym={numericSymbology[key]} style={layerStyles[key]} onStyle={(s) => setLayerStyle(key, styleKindFor(key) || "point", s)}
          customBars={key === "mnlgy" ? { layers: customLayers, styles: layerStyles, set: (id, bar) => setLayerStyle(`custom:${id}`, "interval", { bar: bar || null }), setFields: (id, barFields, kind) => setLayerStyle(`custom:${id}`, kind || "point", { barFields }) } : null} /* #4008; #4196 */
          onNumericSymChange={(next) => setNumericSymbology((q) => { const n = { ...q }; if (next) n[key] = next; else delete n[key]; return n; })} />
        <Squares items={[
          zoomSq(() => zoomToLayer(key), tr("Zoom to the {label} layer", { label })),
          { id: "style", Icon: ListFilter, label: tr("Style"), title: tr("Colours / filter / legend / sources for the {label} layer", { label }), onClick: () => setInspectLayer(key) },
          importSq(geo ? () => goToModule("geophysics") : pickFile(key), tr("Import CSV into {label} ({count} rows)", { label, count: rows.length })),
          removeSq(() => clearLayer(key), tr("Remove all data from the {label} layer", { label })), // #63 — the layer's whole data; one file of several is removed in the list above
        ]} />
      </ListRow>
    );
  };

  const shownText = assayDisplayElements.length === 0 ? tr("No elements selected") : !assayVisible ? tr("{n} chosen, all hidden (the eye)", { n: assayDisplayElements.length }) /* #2941 */ : assayDisplayElements.slice(0, 6).join(", ") + (assayDisplayElements.length > 6 ? "…" : "");
  const newGroup = () => askPrompt("New group name:", "", (name) => { if (name && name.trim()) addLayerGroup(name.trim()); });
  const custom = !basicTools || customLayers.length > 0, maps = !basicTools || mapLayers.length > 0, images = !basicTools || sectionImages.length > 0; // TASKS.csv #3906 — with Basic tools, an empty section waits for All tools
  const askCustom = async (l) => { if (await confirmDestructive(tr("Remove the custom layer \"{name}\"?", { name: l.name }), { undoable: true })) removeCustomLayer(l.id); }; // #2338
  const askMap = async (l) => { if (await confirmDestructive(tr("Remove the map layer \"{name}\" from the project?", { name: l.name }), { undoable: true })) removeMapLayer(l.id); };
  const askImage = async (im) => { if (await confirmDestructive(tr("Remove the section image \"{name}\" from the project?", { name: im.name }))) removeSectionImage(im.id); };
  const askBoundary = async (b) => { if (await confirmDestructive(tr("Remove boundary \"{name}\"?", { name: b.name }))) removeBoundary(b.id); };
  const areas = boundaries.filter(isAreaBoundary); // #1466 — not contours / open lines

  return (
    <div className="gs-steps cp lr-list" data-tiles="" data-layers-panel="">
      {(rasters.length > 0 || terrain) && <RastersTerrainSection {...{ rasters, terrain, updateTerrain, updateRaster, removeRaster, openRowMenu, zoomToObject, terrainMeshRef, rasterMeshesRef, goToModule, lodTiles, isOpen, flip }} />}{/* #3891: first */}

      {loaded && <Group id="holes">{tr("Drillholes")}</Group>}
      {collars.length > 0 && (
        <ListRow id="collars" name={tr("Collars")} mark={<MapPin size={15} className="sp-mark" />} extra={<Count>{fmtNum(collars.length)}</Count>} open={isOpen("collars")} onOpen={flip("collars")}
          onMenu={(e) => { e.preventDefault(); setLayerContextMenu({ key: "__collars__", label: tr("Collars"), x: e.clientX, y: e.clientY }); }}
          eye={{ on: !figureOverlay.collarsOff, title: tr("Show or hide the collar markers. The holes, their labels and picking on them stay."), onClick: () => setFigureOverlay((f) => ({ ...f, collarsOff: !f.collarsOff })) }}>
          <label className="bm-line"><span>{tr("Hole labels")}</span>
            <RowPick aria-label={tr("Hole labels")} value={holeLabelMode} onChange={(e) => setHoleLabelMode(e.target.value)}>
              <option value="none">{tr("Off")}</option>
              <option value="hole_id">{tr("Hole ID")}</option>
              <option value="hole_id_z">{tr("Hole ID + elevation")}</option>
              <option value="hole_id_depth">{tr("Hole ID + total depth")}</option>
              <option value="hole_id_toe">{tr("Hole ID at the toe")}</option>
              <option value="hole_id_both">{tr("Hole ID at both ends")}</option>
            </RowPick></label>
          {!figureOverlay.collarsOff && <CollarSizeControl row={RowPick} figureOverlay={figureOverlay} setFigureOverlay={setFigureOverlay} label={tr("Collar size")} />}
          <LightDrawingControl row={RowPick} onChange={() => setRebuildSeq((n) => n + 1)} />{/* #3620 */}
          <Squares items={[importSq(pickFile("collar"), tr("Import collars — CSV, shapefile (.zip/.shp), or GeoPackage (.gpkg) — right-click for export/inspect")), removeSq(clearCollars, tr("Remove all collars"))]} />
        </ListRow>
      )}
      {survey.length > 0 && (
        <ListRow id="survey" name={tr("Survey")} mark={<Spline size={15} className="sp-mark" />} extra={<Count>{fmtNum(survey.length)}</Count>} open={isOpen("survey")} onOpen={flip("survey")}
          onMenu={(e) => { e.preventDefault(); setLayerContextMenu({ key: "__survey__", label: tr("Survey"), x: e.clientX, y: e.clientY }); }}>
          <Squares items={[importSq(pickFile("survey"), tr("Import survey — CSV, shapefile (.zip/.shp), or GeoPackage (.gpkg) — right-click for export/inspect") + northText /* #3588 (6) */), removeSq(clearSurvey, tr("Remove all survey stations"))]} />
        </ListRow>
      )}
      {/* TASKS.csv #124 — select by location: once there are collars, and a boundary or claim to select against (#126) */}
      {collars.length > 0 && boundaries.length > 0 && (
        <FoldCard label={tr("Select by location")} open={isOpen("where")} onOpen={flip("where")}>
          <RowPick value={selectByLocationBoundaryId} onChange={(e) => { setSelectByLocationBoundaryId(e.target.value); setSelectByLocationPart(""); /* #3234 */ }} aria-label={tr("Select by location")}>
            {[["", tr("— pick a boundary/claim —")], ...areas.map((b) => [b.id, `${b.name}${b.kind === "claim" ? tr(" (claim)") : ""}`])].map(([v, name]) => <option key={v} value={v}>{name}</option>)}
          </RowPick>
          {(() => { const parts = partChoices(boundaries.find((b) => b.id === selectByLocationBoundaryId)); return parts.length > 0 && ( /* TASKS.csv #3234 */
            <RowPick value={selectByLocationPart} onChange={(e) => setSelectByLocationPart(e.target.value)} aria-label={tr("Part of the boundary")}>{[["", tr("Every part")], ...parts.map((n) => [n, n])].map(([v, name]) => <option key={v} value={v}>{name}</option>)}</RowPick>); })()}
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => selectByLocation("isolate")} disabled={!selectByLocationBoundaryId} className="gs-btn gs-btn--block" style={{ flex: 1, marginBottom: 0 }} title={tr("Show only collars inside this boundary, hide every other hole")}>{tr("Isolate inside")}</button>
            <button type="button" onClick={() => selectByLocation("hide")} disabled={!selectByLocationBoundaryId} className="gs-btn gs-btn--block" style={{ flex: 1, marginBottom: 0 }} title={tr("Hide collars inside this boundary, leave every other hole as-is")}>{tr("Hide inside")}</button>
          </div>
        </FoldCard>
      )}

      {assayElements.length > 0 && (
        <ListRow id="assays" name={tr("Assays")} sub={shownText} mark={<BarChart3 size={15} className="sp-mark" />} extra={<Count title={tr("{assays} intervals loaded", { assays: assays.length })}>{fmtNum(assays.length)}</Count>} open={assayOpen} onOpen={flipAssays}
          eye={{ on: assayVisible, title: assayVisible ? tr("Hide all assay elements") : tr("Show assay elements"), onClick: () => setAssayVisible((v) => !v) }}>
          {hasPxrf && ( /* TASKS.csv #1695 — lab assays by default; the pXRF readings on request, as cubes that say pXRF */
            <label className="bm-line" title={tr("pXRF readings sit beside the lab assays: as screening numbers, the markers, sizes and default classes come from the lab assays unless you choose them. A pXRF marker is a cube.")}><span>{tr("Source")}</span>
              <RowPick value={assaySource} onChange={(e) => setAssaySource(e.target.value)} aria-label={tr("Assay source")}>
                <option value="lab">{tr("Lab assays")}</option>
                <option value="pxrf">{tr("pXRF readings (screening)")}</option>
                <option value="both">{tr("Lab + pXRF")}</option>
              </RowPick></label>
          )}
          {assayElements.length > CHIP_FILTER_MIN && <input type="search" value={chipQ} onChange={(e) => setChipQ(e.target.value)} placeholder={tr("Filter elements")} aria-label={tr("Filter elements")} style={{ ...smallSel, width: "100%", boxSizing: "border-box" }} />}{/* #2785 */}
          {/* several elements at once, each toggled by its tile; the dot is its marker colour (the tiles are the legend), the border its own hue (#306); the gear opens the style editor */}
          <div className="lr-elements" style={{ opacity: assayVisible ? 1 : 0.45 /* #2941 — greyed while the eye hides them */ }}>
            {filterAssayChips(orderAssayChips(assayElements, assayDisplayElements, assayChipCounts), chipQ, assayDisplayElements).map((e) => { /* #2374 — shown first, then most values */
              const on = assayDisplayElements.includes(e.symbol), style = assayStyle[e.symbol];
              const defaultHue = ASSAY_ELEMENT_COLORS[assayHueIndex(e.symbol, assayElements) % ASSAY_ELEMENT_COLORS.length]; // #3879 — the element's own hue, whatever else is on
              const color = on ? (style?.breaks?.length ? style.breaks[Math.floor(style.breaks.length / 2)].color : style?.color || defaultHue) : null; // a middle class for a classed one
              const styled = !!(style && ((style.color && style.color !== defaultHue) || (style.sizeMult != null && style.sizeMult !== 1) || style.minCutoff != null || style.breaks?.some((b) => !b.seeded) || style.shape || style.opacity != null)); // #649 shape / opacity
              return (
                <div key={e.symbol} data-on={on || undefined} style={on ? { borderColor: defaultHue } : undefined} title={on ? tr("Hide {symbol} — right-click for more", { symbol: e.symbol }) : tr("Show {symbol}", { symbol: e.symbol })}
                  onContextMenu={(ev) => openRowMenu(ev, `${e.symbol}${e.unit ? ` (${gradeUnitLabel(e.symbol, e.unit)})` : ""}`, [ // TASKS.csv #649; #3749 — g/t — like the other layers (#635)
                    { label: on ? tr("Hide {name}", { name: e.symbol }) : tr("Show {symbol}", { symbol: e.symbol }), onClick: () => toggleAssayElement(e.symbol) },
                    on && { label: tr("Style (colour, shape, size, classes)…"), onClick: () => setAssayStyleModalSymbol(e.symbol) },
                    on && assayDisplayElements.length > 1 && { label: tr("Show only {name}", { name: e.symbol }), onClick: () => setAssayDisplayElements([e.symbol]) },
                    "-", { label: tr("Import or edit assays — Geochem tab"), onClick: () => goToModule("geochem") }])}>
                  <button type="button" data-btn-own="" aria-pressed={on} onClick={() => toggleAssayElement(e.symbol)}>{on && <i style={{ background: color }} />}{e.symbol}</button>
                  {on && <Settings2 size={13} style={{ color: styled ? "var(--color-accent)" : "var(--color-text-muted)" }} {...iconAction((ev) => { ev.stopPropagation(); setAssayStyleModalSymbol(e.symbol); }, tr(styled ? "Style {el} (customized)" : "Style {el}", { el: e.symbol }))} />}
                </div>
              );
            })}
          </div>
          <div className="bm-line"><AssayBarsToggle style={layerStyles.assay} onStyle={(s) => setLayerStyle("assay", "point", s)} count={assayDisplayElements.length} />{/* TASKS.csv #3943 */}
            {assayDisplayElements.length > 0 && <button type="button" data-btn-own="" className="sp-link" style={{ marginInlineStart: "auto" }} onClick={() => setAssayDisplayElements([])}>{tr("Clear")}</button>}</div>
        </ListRow>
      )}

      {/* TASKS.csv #76 — the named groups first, then the layers in none; a layer joins one through its right-click menu */}
      {layerGroups.map((g) => {
        const mine = g.keys.filter(hasLayerData), on = g.keys.some((k) => layerVisible[k]);
        return (
          <React.Fragment key={g.id}>
            <div className="sp-group" data-layer-group={g.id}>
              <button type="button" data-btn-own="" className="sp-row-icon" aria-expanded={!g.collapsed} title={g.collapsed ? tr("Expand group") : tr("Collapse group")} aria-label={g.collapsed ? tr("Expand group") : tr("Collapse group")} onClick={() => toggleLayerGroupCollapsed(g.id)}>{g.collapsed ? <ChevronRight size={14} className="sp-flip" /> : <ChevronDown size={14} />}</button>
              <button type="button" data-btn-own="" className="lr-group" title={tr("Click to rename")} onClick={() => askPrompt("Rename group:", g.name, (name) => { if (name && name.trim()) renameLayerGroup(g.id, name.trim()); })}><span dir="auto">{g.name}</span> <Count>{mine.length}</Count></button>
              <EyeButton on={on} name={g.name} title={tr("Toggle all layers in this group")} onClick={() => g.keys.forEach((k) => { if (on ? layerVisible[k] : !layerVisible[k]) toggleLayer(k); })} />
              <button type="button" data-btn-own="" className="sp-row-icon" title={tr("Delete group \"{name}\" (its layers stay, just ungrouped)", { name: g.name })} aria-label={tr("Delete group \"{name}\" (its layers stay, just ungrouped)", { name: g.name })}
                onClick={async () => { if (await askConfirm(tr("Delete group \"{name}\"? Its layers stay — they just go back to being ungrouped.", { name: g.name }))) deleteLayerGroup(g.id); }}><Trash2 size={14} /></button>
            </div>
            {!g.collapsed && (mine.length ? mine.map(layerRow) : <div className="sp-none">{g.keys.length === 0 ? tr("Empty — right-click a layer below and \"Add to group…\"") : tr("Every layer in this group is currently empty (no data loaded).")}</div>)}
          </React.Fragment>
        );
      })}
      {ALL_LAYER_KEYS.filter((key) => !layerGroups.some((g) => g.keys.includes(key)) && hasLayerData(key)).map(layerRow)}

      {customLayers.length > 0 && <>
        <div className="sp-group" data-layer-group="custom">{tr("Custom layers")}
          {customLayers.length > 1 && <span className="lr-acts">
            <button type="button" data-btn-own="" className="sp-link" onClick={() => setGroupOpen(true)} title={tr("Combine per-mineral layers into one Mineralization layer")}>{tr("Group as Mineralization…")}</button>
            <button type="button" data-btn-own="" className="sp-link lr-danger" onClick={customPicks.deleteAll} title={tr("Delete all custom layers. Ctrl or Shift + click rows to pick several.")}>{tr("Delete all")}</button></span>}{/* TASKS.csv #4007 */}
        </div>
        {customPicks.pickedIds.length > 0 && (
          <div className="lr-picked"><b>{tr("{n} picked", { n: customPicks.pickedIds.length })}</b>
            {customPicks.pickedIds.length > 1 && <button type="button" data-btn-own="" className="sp-link" onClick={() => setGroupOpen(customPicks.pickedIds)}>{tr("Group as Mineralization…")}</button>}
            <button type="button" data-btn-own="" className="sp-link lr-danger" onClick={customPicks.deletePicked}>{tr("Delete")}</button>
            <button type="button" data-btn-own="" className="sp-link" onClick={customPicks.clearPicks}>{tr("Clear")}</button>
          </div>
        )}
        {customLayers.map((l) => {
          const on = customVisible[l.id] !== false, key = `custom:${l.id}`;
          return (
            <ListRow key={l.id} id={key} name={l.name} label={customPicks.names.get(l.id) ?? l.name /* #4007 — a long db name keeps its distinguishing end */} title={l.notes ? `${l.name}\n${l.notes}` : l.name} mark={<FileSpreadsheet size={15} className="sp-mark" />} picked={customPicks.picked.has(l.id)}
              open={isOpen(key)} onOpen={(e) => { if (!customPicks.clickRow(e, l.id)) flip(key)(); /* #4007 — Ctrl / Shift + click picks the row */ }} eye={{ on, onClick: () => toggleCustom(l.id) }}
              extra={<><Count>{fmtNum(layerRowCount(l)) /* #3424 */}</Count>{l.notes && <span title={l.notes} className="lr-info"><Info size={12} aria-label={tr("Layer notes: {v}", { v: l.notes })} /></span>}{stripsOver.includes(l.id) && <span role="img" aria-label={tr("Hidden in the rock: the strips beside the hole are full.")} title={tr("Hidden in the rock: the strips beside the hole are full.")} style={{ color: "var(--color-warn-text)" }}>⚠</span>}</>} /* #2432 — what the import left out or assumed */
              onMenu={(e) => openRowMenu(e, l.name, [
                { label: on ? "Hide" : "Show", onClick: () => toggleCustom(l.id) },
                { label: tr("Zoom to"), onClick: () => zoomToCustom(l.id) },
                { label: tr("Style (colour, size, shape)…"), onClick: () => openCustomStyle(l) },
                "-", { label: tr("Remove…"), onClick: () => askCustom(l) },
                customPicks.hasSiblings(l) && { label: tr("Delete this import's layers…"), onClick: () => customPicks.deleteImport(l) } /* #4007 */])}>
              <Squares items={[zoomSq(() => zoomToCustom(l.id), tr("Zoom to custom layer \"{name}\"", { name: l.name })), styleSq(() => openCustomStyle(l)), removeSq(() => askCustom(l), tr("Remove custom layer \"{name}\"", { name: l.name }))]} />
            </ListRow>
          );
        })}
      </>}

      {/* QGIS-style: the boundaries, the OMF objects and the block models as the same rows; a model's whole card is a press away in 3D Modelling */}
      {(boundaries.length > 0 || omfObjects.length > 0 || voxelModels.length > 0 || implicitSurfaces.some(isImportedSurface)) && <>
        <Group id="models">{tr("Boundaries and models")}</Group>
        <ImportedSurfaceRows surfaces={implicitSurfaces} meshesRef={implicitMeshesRef} labels={surfaceLabels} toggle={toggleImplicitSurface} zoom={zoomToImplicitSurface} remove={removeImplicitSurface} confirmRemove={confirmRemoveSurface} isOpen={isOpen} flip={flip} />{/* #3762 */}
        {boundaries.map((b) => {
          const on = b.visible !== false, key = `boundary:${b.id}`, zoom = () => zoomToObject(boundaryLinesRef.current[b.id]);
          return (
            <ListRow key={b.id} id={key} name={b.name} mark={<Shapes size={15} style={{ color: b.color || "var(--color-text-secondary)", flexShrink: 0 }} />} extra={<Count>{tr("boundary")}</Count>} open={isOpen(key)} onOpen={flip(key)} eye={{ on, onClick: () => updateBoundary(b.id, { visible: !on }) }}
              onMenu={(e) => openRowMenu(e, b.name, [
                { label: on ? "Hide" : "Show", onClick: () => updateBoundary(b.id, { visible: !on }) },
                { label: tr("Zoom to"), onClick: zoom },
                "-", ...overlayExportItems(b.name, async () => (await overlayLib()).boundaryFeatures(b), { kml: { colorOf: () => b.color, nameOf: () => b.name } }), // #1025
                "-", { label: tr("Colour and style — Maps tab"), onClick: () => goToModule("maps") },
                { label: tr("Remove…"), onClick: () => askBoundary(b) }])}>
              <Squares items={[zoomSq(zoom), mapsSq(() => goToModule("maps"), tr("Edit boundary \"{name}\" in the Maps tab", { name: b.name })), removeSq(() => askBoundary(b), tr("Remove boundary \"{name}\"", { name: b.name }))]} />
            </ListRow>
          );
        })}
        {omfObjects.map((o) => <OmfObjectRow key={o.id} o={o} update={updateOmfObject} remove={removeOmfObject} zoom={() => zoomToObject(omfMeshesRef.current[o.id])} openRowMenu={openRowMenu} open={isOpen(`omf:${o.id}`)} onOpen={flip(`omf:${o.id}`)} />)}{/* TASKS.csv #3895 */}
        {voxelModels.map((v) => {
          const on = v.visible !== false, key = `voxel:${v.id}`, zoom = () => zoomToObject(voxelMeshesRef.current[v.id]);
          return (
            <ListRow key={v.id} id={key} name={v.name} mark={<Box size={15} className="sp-mark" />} open={isOpen(key)} onOpen={flip(key)} eye={{ on, onClick: () => updateVoxelModel(v.id, { visible: !on }) }} under={<DrawnWrongNote of={v} /> /* #5393 */}
              onMenu={(e) => openRowMenu(e, v.name, [
                { label: on ? "Hide" : "Show", onClick: () => updateVoxelModel(v.id, { visible: !on }) },
                { label: tr("Zoom to"), onClick: zoom },
                "-", { label: voxelLegend.title(), onClick: () => voxelLegend(v) }, // #1417 — its own card
                { label: tr("Remove…"), onClick: () => removeVoxel(v) }])}>
              <OpacityLine value={v.opacity ?? 1} name={v.name} onChange={(x) => updateVoxelModel(v.id, { opacity: x })}
                title={(v.cells?.length || 0) > transparentLimit ? tr("Opacity. Over {n} blocks a see-through model is drawn as its outer skin (and unit contacts) to stay fast; use the cut-off or a 3D slice to look inside.", { n: transparentLimit.toLocaleString() }) : undefined /* #904 */} />
              <Squares items={[zoomSq(zoom, tr("Zoom to \"{name}\"", { name: v.name })), { id: "legend", Icon: Palette, label: tr("Legend"), title: voxelLegend.title(), onClick: () => voxelLegend(v) }, removeSq(() => removeVoxel(v), tr("Remove block/voxel model \"{name}\"", { name: v.name }))]} />
            </ListRow>
          );
        })}
      </>}

      {/* TASKS.csv #228 — surface samples: one row for the whole collection, the medium legend inline; edits are on Geochem */}
      {surfaceSamples.length > 0 && <>
        <Group id="samples">{tr("Surface samples")}</Group>
        <ListRow id="surface_samples" name={tr(surfaceSamples.length === 1 ? "{n} sample" : "{n} samples", { n: surfaceSamples.length })} mark={<Beaker size={15} className="sp-mark" />} open={isOpen("samples")} onOpen={flip("samples")}
          eye={{ on: !!layerVisible.surface_samples, onClick: () => setLayerVisible((q) => ({ ...q, surface_samples: !q.surface_samples })) }}
          onMenu={(e) => openRowMenu(e, `${surfaceSamples.length} surface samples`, [
            { label: layerVisible.surface_samples ? "Hide" : "Show", onClick: () => setLayerVisible((q) => ({ ...q, surface_samples: !q.surface_samples })) },
            { label: tr("Zoom to"), onClick: () => zoomToObject(layerGroupsRef.current.surface_samples) },
            { label: tr("Style (colour, size, shape)…"), onClick: () => openLayerStyle("surface_samples", "Surface samples") },
            // #1025 — every element with its unit, the detection flags, the sample's own columns and its anomaly class
            "-", ...overlayExportItems("surface_samples", async () => (await overlayLib()).surfaceSampleFeatures(surfaceSamples, surfaceElements, surfaceAnomaly ? { result: surfaceAnomaly, drawn: surfaceSamples /* #1819 — classes per sample */ } : null), {
              kml: { nameOf: (f) => f.attributes.sample_id, colorOf: (f) => (f.attributes.anomalous ? "#d7301f" : "#7a7a7a") },
              csvRows: async () => (await overlayLib()).surfaceSampleRows(surfaceSamples, surfaceElements, surfaceAnomaly ? { result: surfaceAnomaly, drawn: surfaceSamples } : null) }),
            "-", { label: tr("Import or edit samples — Geochem tab"), onClick: () => goToModule("geochem") }])}
          under={<div className="tl-card lr-under">
            <SurfacePlacementNotices counts={placementCounts} z={surfaceFlatZ} />{/* #1818 / #1806 / #606 / #2571 */}
            {anomalyControls}{/* TASKS.csv #843 / #854 */}
            <SurfaceElementBasis elements={surfaceElements} onNotice={(n) => setNotices((q) => [...q, n])} />{/* #2627: Li % <-> % Li2O */}
            {!surfaceAnomaly && <div className="cp-chips">{Array.from(new Set(surfaceSamples.map((s) => s.medium))).map((m) => <span key={m} className="cp-chip"><i className="lr-dot" style={{ background: colorForMedium(m) }} />{m}</span>)}</div>}
          </div>}>
          <Squares items={[zoomSq(() => zoomToObject(layerGroupsRef.current.surface_samples)), styleSq(() => openLayerStyle("surface_samples", "Surface samples"), tr("Style (colour, size, shape)…")), { id: "geochem", Icon: ArrowUpRight, label: tr("Geochem"), title: tr("Import more assays, or edit them, in the Geochem tab"), onClick: () => goToModule("geochem") }]} />
        </ListRow>
      </>}

      {/* TASKS.csv #628 — line / polygon shapefiles and GeoPackage tables (#609), QGIS-style; their styling stays on Geological Mapping */}
      {mapLayers.length > 0 && <Group id="maps">{tr("Map layers{v}", { v: "" })} <Count>{mapLayers.length}</Count></Group>}
      {mapLayers.map((l) => {
        const on = l.visible !== false, key = `map:${l.id}`;
        return (
          <ListRow key={l.id} id={key} name={l.name} title={l.crsNote ? `${l.name}\n${l.crsNote}` : l.name} mark={<MapIcon size={15} className="sp-mark" />} extra={<Count>{featureCountText(l.features.length, l.geomType)}</Count>} open={isOpen(key)} onOpen={flip(key)} eye={{ on, onClick: () => updateMapLayer(l.id, { visible: !on }) }}
            onMenu={(e) => openRowMenu(e, l.name, [
              { label: on ? "Hide" : "Show", onClick: () => updateMapLayer(l.id, { visible: !on }) },
              { label: tr("Zoom to"), onClick: () => zoomToObject(mapLayerMeshesRef.current[l.id]) },
              "-", ...overlayExportItems(l.name, async () => (await overlayLib()).mapLayerFeatures(l), { kml: async () => ({ colorOf: (await overlayLib()).mapLayerColorOf(l), nameOf: (f) => String(f.attributes?.[l.styleField] ?? l.name) }) }), // #1025
              "-", { label: tr("Colours, labels and draping — Geological Mapping tab"), onClick: () => goToModule("surface") },
              { label: tr("Remove…"), onClick: () => askMap(l) }])}>
            <Squares items={[zoomSq(zoomMesh(mapLayerMeshesRef, l.id), tr("Zoom to map layer \"{name}\"", { name: l.name })), styleSq(() => goToModule("surface"), tr("Colours, labels and draping — Geological Mapping tab")), removeSq(() => askMap(l), tr("Remove map layer \"{name}\"", { name: l.name }))]} />
          </ListRow>
        );
      })}

      {/* TASKS.csv #630 — georeferenced cross-section images standing in the 3D view */}
      {sectionImages.length > 0 && <Group id="images">{tr("Section images{v}", { v: "" })} <Count>{sectionImages.length}</Count></Group>}
      {sectionImages.map((im) => {
        const on = im.visible !== false, key = `image:${im.id}`, fitted = im.verticalAdjust?.warp ? tr(" (fitted at {n} points)", { n: im.verticalAdjust.warp.points }) : im.verticalAdjust ? tr(" (adjusted {offset} m)", { offset: im.verticalAdjust.offset }) : "";
        return (
          <ListRow key={im.id} id={key} name={im.name} title={im.name + (im.rmse != null ? tr(" (fit error {rmse} m)", { rmse: im.rmse.toFixed(1) }) : "")} mark={<Image size={15} className="sp-mark" />} open={isOpen(key)} onOpen={flip(key)} eye={{ on, onClick: () => updateSectionImage(im.id, { visible: !on }) }}
            onMenu={(e) => openRowMenu(e, im.name, [
              { label: on ? "Hide" : "Show", onClick: () => updateSectionImage(im.id, { visible: !on }) },
              { label: tr("Zoom to"), onClick: () => zoomToObject(sectionImageMeshesRef.current[im.id]) },
              { label: tr("Match to terrain…"), onClick: () => setSectionVerticalId(im.id) }, // TASKS.csv #3880
              { label: tr("Move to another line…"), onClick: () => setSectionGeorefOpen({ moveId: im.id }) }, // TASKS.csv #3924
              { label: tr("Opaque"), onClick: () => updateSectionImage(im.id, { opacity: 1 }) },
              { label: tr("Half transparent"), onClick: () => updateSectionImage(im.id, { opacity: 0.5 }) },
              "-", { label: tr("Remove…"), onClick: () => askImage(im) }])}>
            <OpacityLine value={im.opacity ?? 1} name={im.name} onChange={(x) => updateSectionImage(im.id, { opacity: x })} />
            <button type="button" data-btn-own="" className="sp-link" onClick={() => setSectionVerticalId(im.id)} title={tr("Click along the image's drawn topography line and fit its heights to the terrain, or type a vertical offset and scale.")}>{tr("Match to terrain…")}{fitted}</button>{/* TASKS.csv #3880 */}
            <Squares items={[zoomSq(zoomMesh(sectionImageMeshesRef, im.id), tr("Zoom to section image \"{name}\"", { name: im.name })), { id: "move", Icon: Waypoints, label: tr("Move"), title: tr("Move to another line…"), onClick: () => setSectionGeorefOpen({ moveId: im.id }) }, removeSq(() => askImage(im), tr("Remove section image \"{name}\"", { name: im.name }))]} />
          </ListRow>
        );
      })}

      {(sections.length > 0 || bentSections.length > 0) && <SectionRows p={p} isOpen={isOpen} flip={flip} />}

      {/* what can still be added: each has its own button here. Open until folded: a table can also be dropped on its CSV square */}
      <FoldCard label={tr("Add")} open={!isOpen("add")} onOpen={flip("add")} data-add-layers="">
        <Squares items={[
          { id: "collars", Icon: MapPin, label: tr("Collars"), title: tr("Import collars — CSV, shapefile (.zip/.shp), or GeoPackage (.gpkg) — right-click for export/inspect"), onClick: pickFile("collar") },
          { id: "survey", Icon: Spline, label: tr("Survey"), title: tr("Import survey — CSV, shapefile (.zip/.shp), or GeoPackage (.gpkg) — right-click for export/inspect") + northText, onClick: pickFile("survey") },
          // #6064: last, a log with no layer of its own here: the CSV square's import, in the list people look for it in (and with Basic tools, which has no CSV square)
          { id: "layer", Icon: Pickaxe, label: tr("Layer"), title: tr("+ Add layer…"), options: [...emptyLayerKeys.map((key) => [key, tr(LAYER_META[key].label)]), ["customCsv", tr("Custom layer (CSV)…")]], onPick: (key) => (key === "geophys_pts" ? goToModule("geophysics") : fileInputs.current[key]?.click()) },
        ]} />
        <Squares items={[
          custom && { id: "csv", dropAs: "custom", Icon: FileSpreadsheet, label: "CSV", title: tr("+ Add CSV layer"), onClick: pickFile("customCsv") },
          maps && { id: "map", Icon: MapIcon, label: tr("Map"), title: tr("+ Add map layer (.shp / .zip / .gpkg)"), onClick: pickFile("mapLayer") },
          images && { id: "image", Icon: Image, label: tr("Image"), title: tr("+ Georeference a section image…"), onClick: () => setSectionGeorefOpen(true) },
          { id: "group", Icon: Plus, label: tr("Group"), title: tr("New layer group"), onClick: newGroup },
        ]} />
      </FoldCard>
    </div>
  );
}
