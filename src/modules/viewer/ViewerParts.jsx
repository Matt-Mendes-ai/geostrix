// TASKS.csv #1084 — the 3D View's toolbar and sidebar rows, moved out of ViewerModule.jsx when it reached its size cap
// (test/viewerModuleSize1084.test.mjs). Unchanged code: ViewToolbar, ContextItem, HoleRow, LayerRow, LayerQuickPanel,
// VoxelRangeRow, distToSegment and the shared sidebar styles, plus the two lazy modals only they use.
import { planInDegrees } from "../../lib/planFrame.js"; // TASKS.csv #5623
import { openDataTable } from "../../lib/dataTableRequests.js"; // TASKS.csv #3563
import React, { useState, useRef, useEffect, useMemo } from "react";
import { windowRange } from "../../lib/listWindow.js"; // TASKS.csv #3893
import { Bookmark, BookmarkPlus, Camera, ChevronDown, ChevronUp, Database, Download, RefreshCw, Eye, EyeOff, FileBarChart2, ListFilter, Maximize2, Milestone, PenTool, Pencil, Scissors, ShieldAlert, TerminalSquare, Trash2, Upload, X, Rows3, Crosshair, Compass, Target, Mountain, Shapes, Palette, Highlighter } from "../../components/icons.js";
import { Ribbon, RibbonGroup, RibbonButton, RIBBON_TONES, ribbonWords } from "../../components/Ribbon.jsx";
import { AddDataIcon, ModelIcon, GridIcon, FigureIcon, ThemesIcon, Slice3dIcon, DrawSectionIcon, FenceIcon, SectionImageIcon, LevelPlanIcon, IdentifyIcon, MeasureIcon, BestInterceptsIcon, GeologyIcon, SnapshotIcon } from "../../components/ribbonIcons.jsx"; // TASKS.csv #3958
import HoverToolInfo from "../../components/HoverToolInfo.jsx";
const BufferReadout = lazyPart(() => import("./ViewerPartsBufferReadout.jsx")); // TASKS.csv #5210 — startup size: drawn only while a section is armed
import RibbonMenu from "../../components/RibbonMenu.jsx"; // TASKS.csv #3928
import { iconAction, activateOnKey } from "../../lib/a11y.js";

import { confirmDestructive } from "../../lib/confirmDestructive.js";
import { lazyModal, lazyPart } from "../../lib/lazyModal.jsx";
import { t as tr, fmtNum } from "../../lib/i18n.js";
import { orphanHoleIds } from "../../lib/noCollars.js"; // TASKS.csv #1809
import { VE_CHOICES, veOf } from "./verticalExaggeration.js"; // TASKS.csv #2623
import { drillSiteSpacing } from "../../lib/drillSpacing.js"; // TASKS.csv #2517
import CollarSizeControl from "./CollarSizeControl.jsx"; // TASKS.csv #2823
import TubeSizeControl from "./TubeSizeControl.jsx"; // TASKS.csv #3668
import { autoGridSize, isAutoGrid } from "../../lib/viewer/gridGroup.js"; // TASKS.csv #2318
import { useStore } from "../../lib/store.jsx"; // TASKS.csv #2517 — the collars
import { requestModuleAction } from "../../lib/menuRequests.js"; // TASKS.csv #3914 — Add data hands files to the drop import
import NumberInput from "../../components/NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { coveredPaneProps } from "./interpretLeave.js"; // TASKS.csv #5872
export { leaveDrawing, drawingName, drawingState } from "./interpretLeave.js"; // TASKS.csv #5874, #5875
import { useTextSize } from "../../lib/useTextSize.js"; // TASKS.csv #3900 — the hole rows grow with the text size
import { TEXT_BUMP } from "../../lib/textSize.js";
import { acrossLabel } from "../../lib/metreUnits.js"; // TASKS.csv #5340
// TASKS.csv #1702 (review #1645, Copley) — "Intercepts" opened lithology boundary picks; to a geologist an intercept is "24 m @ 0.44 % Cu".
// The button is now "Contact picks", and "Grade intercepts" opens Best intercepts (Geochem's tool) on the loaded assays from here.
const BestIntercepts = lazyModal(() => import("../../components/BestIntercepts.jsx"));

export const MeasureResults = lazyModal(() => import("../../components/MeasureResults.jsx"));
export function ViewToolbar({
  openPopover, setOpenPopover, gridConfig, setGridConfig,
  figureOverlay, setFigureOverlay, projectName, legendCount, legendShown, // TASKS.csv #311
  themes, themeNameDraft, setThemeNameDraft, captureCurrentTheme, applyTheme,
  renamingThemeId, setRenamingThemeId, renameDraft, setRenameDraft, renameTheme, deleteTheme,
  onDbConnect, onQc, qcDisabled, onBoundaryIntercepts, boundaryDisabled, boundaryWhy = null /* #1810 */, onSqlWorkspace, sqlDisabled,
  onReloadDb = null, reloadDbCount = 0, reloadDbTitle = "", // TASKS.csv #1963
  onSnapshot, snapshotDisabled, exportDisabled = snapshotDisabled, onExportHoles, sectionMode, onToggleSection, sectionCorridor, setSectionCorridor, sectionStart, getTraces, visibleHoles, collarCount,
  identifyOn, onToggleIdentify, measureMode, onToggleMeasure, onSwitchMeasureMode, measurePts, clearMeasure, setMeasurePts /* #5298 */,
  interpretOpen, onInterpret, // TASKS.csv #1152
  show, paneProps, // TASKS.csv #458
  onLevelPlan, // TASKS.csv #525
  onSectionImage, // TASKS.csv #4048 — Sections > Section image: the Georeference a section image dialog (the sidebar's Section images row opens the same one)
}) {
  const toggle = (name) => setOpenPopover((p) => (p === name ? null : name));
  // TASKS.csv #2517 — the section Buffer opens at half the drill-site spacing (±12.5 m on a 25 m grid, not ±100 m), until the user types one;
  // the section step 'next line' (2 x buffer) is then the line spacing
  const { collars: spacingCollars = [], assays: gAssays = [], assayElements: gEls = [], survey: gSurvey = [], layers: gLayers = {} } = useStore() || {};
  const [gradeIntOpen, setGradeIntOpen] = useState(false); // #1702
  const addDataRef = useRef(null); // TASKS.csv #3914
  // TASKS.csv #4293 — the section window's own 2 m pad: its default buffer keeps drillSiteSpacing's 2 m rule (the 25 m grid case of #2517 relies on it), not the pad rule every other default takes (lib/siteYardstick.js)
  const spacing = useMemo(() => drillSiteSpacing(spacingCollars), [spacingCollars, planInDegrees() /* #5623 */]);
  // TASKS.csv #2778 (Matt: b) — no collars: Simple shows 3D slice and Level plan instead of the drillhole tools
  const noHoles = !spacingCollars.length;
  // TASKS.csv #2318 — the grid's size from the data while it is on auto; a typed size or divisions turns auto off
  const gridAuto = useMemo(() => autoGridSize(spacingCollars), [spacingCollars, planInDegrees() /* #5623 */]);
  const gridOnAuto = !!gridAuto && isAutoGrid(gridConfig);
  const bufferTyped = useRef(false);
  useEffect(() => { if (!bufferTyped.current && spacing?.buffer && setSectionCorridor) setSectionCorridor(spacing.buffer); }, [spacing]); // the setter is stable
  return (
    <Ribbon show={show} label="StrixViewer tools">
      {/* TASKS.csv #3914 — one door for every file: the picked files go through the same import as files dropped on the view */}
      <RibbonGroup label="Data">
        <input ref={addDataRef} type="file" multiple hidden onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ""; if (files.length) requestModuleAction("import-dropped-files", { files }); }} />
        <RibbonButton icon={AddDataIcon} label="Add data" tone="data" title="Add collars, surveys, logs, assays, maps, grids, terrain or models, read the same way as a file dropped on the view." onClick={() => addDataRef.current?.click()} />
        <RibbonButton advanced icon={Camera} label="Core photos" tone="data" title="Core and RC chip photos" onClick={() => requestModuleAction("core-photos-open", {})} />
        <RibbonButton advanced icon={FileBarChart2} label="Spectra" tone="data" title="Reflectance spectra by hole and depth" onClick={() => requestModuleAction("spectra-open", {})} />{/* #5634 */}
      </RibbonGroup>
      {/* TASKS.csv #3908 (Matt, 2026-11-18) — the guided modelling tools, in StrixViewer: one Basic button, a small menu (guided/GuidedTool.jsx,
          loaded on first use). The ids are guided/guidedTools.js's; the labels stay here so the menu costs the startup chunk nothing. */}
      <RibbonGroup label="Model">
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Model")} text={tr("Build a model from your logs, step by step.")} suppress={openPopover === "model" /* #3928: the card never covers its own menu */}>
            <button data-btn-own="" className={`ge-ribbon-btn ${openPopover === "model" ? "active" : ""}`} aria-expanded={openPopover === "model"} aria-haspopup="menu" onClick={() => toggle("model")}><ModelIcon size={22} color={RIBBON_TONES.model} /><span className="ge-ribbon-label">{ribbonWords(tr("Model"))}</span></button>
          </HoverToolInfo>
          {openPopover === "model" && (
            <RibbonMenu label={tr("Model")} onClose={() => setOpenPopover(null)} data-ribbon-popover="" style={{ ...popoverStyle, width: 220, padding: 6 }}>{/* #3928: focus in, arrows, Escape */}
              {GUIDED_MENU.map(([id, label]) => <button data-btn-own="" key={id} type="button" role="menuitem" onClick={() => { setOpenPopover(null); requestModuleAction("guided-open", { tool: id }); }}
                style={{ display: "block", width: "100%", textAlign: "start", padding: "6px 8px", border: "none", background: "transparent", cursor: "pointer", fontSize: "var(--font-size-base)", color: "var(--color-text)", fontWeight: id === "start" ? 600 : 400 }}>{tr(label)}</button>)}
            </RibbonMenu>
          )}
        </div>
      </RibbonGroup>
      <RibbonGroup label="View" advanced={!noHoles}>{/* #1707 — all Advanced (3D slice not with no holes, #2778): no empty caption in Simple */}
        <div className="ge-ribbon-cell ge-adv">
          <HoverToolInfo title={tr("Grid")} text={tr("The ground grid: size, spacing, colour, wall grids.")} suppress={openPopover === "grid"}>
            <button data-btn-own="" className={`ge-ribbon-btn ${openPopover === "grid" ? "active" : ""}`} aria-expanded={openPopover === "grid"} aria-haspopup="dialog" onClick={() => toggle("grid")}><GridIcon size={22} color={RIBBON_TONES.view} /><span className="ge-ribbon-label">{ribbonWords(tr("Grid"))}</span></button>
          </HoverToolInfo>
          {openPopover === "grid" && (
            <div data-ribbon-popover="" style={popoverStyle}>
              <div style={popoverHeader}>{tr("Grid")}<X size={14} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} {...iconAction(() => setOpenPopover(null), tr("Close the grid settings popover"))} /></div>
              <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 8px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setGridConfig((g) => ({ ...g, visible: !g.visible }))} style={{ cursor: "pointer", color: gridConfig.visible ? "var(--color-accent)" : "var(--color-text-disabled)" }}>
                  {gridConfig.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                </div>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setGridConfig((g) => ({ ...g, visible: !g.visible }))} style={{ flex: 1, cursor: "pointer", fontSize: "var(--font-size-base)", color: gridConfig.visible ? "var(--color-text)" : "var(--color-text-faint)" }}>{tr("Show grid")}</div>{/* #2369 — the words toggle too */}
                <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }} title={tr("Add two vertical wall grids to the ground grid, forming a 3D reference box")}>
                  <input type="checkbox" checked={gridConfig.mode === "3d"} onChange={(e) => setGridConfig((g) => ({ ...g, mode: e.target.checked ? "3d" : "ground" }))} /> 3D
                </label>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <NumberInput min={10} suggested={gridOnAuto} title={acrossLabel(tr("Grid size (m)"))} aria-label={acrossLabel(tr("Grid size (m)"))} value={gridOnAuto ? gridAuto.size : gridConfig.size} onChange={(v) => setGridConfig((g) => ({ ...g, sizeAuto: false, ...(gridOnAuto && { divisions: gridAuto.divisions }), size: v }))} style={{ width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)", fontFamily: "inherit" }} wrapStyle={{ width: 0, flex: 1 }} />
                <NumberInput min={1} step={1} suggested={gridOnAuto} title={tr("Divisions")} aria-label={tr("Divisions")} value={gridOnAuto ? gridAuto.divisions : gridConfig.divisions} onChange={(v) => setGridConfig((g) => ({ ...g, sizeAuto: false, ...(gridOnAuto && { size: gridAuto.size }), divisions: v }))} style={{ width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)", fontFamily: "inherit" }} wrapStyle={{ width: 0, flex: 1 }} />
                <input type="color" title={tr("Grid colour")} value={gridConfig.color} onChange={(e) => setGridConfig((g) => ({ ...g, color: e.target.value }))} style={{ width: 30, height: 28, padding: 0, border: "1px solid var(--color-border)", borderRadius: 5, background: "none", cursor: "pointer" }} />
              </div>
              {gridAuto && <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 4 }} title={tr("Fit the grid to the collars; typing a size turns this off.")}>{/* #2318 */}
                <input type="checkbox" checked={gridOnAuto} onChange={(e) => setGridConfig((g) => (e.target.checked ? { ...g, sizeAuto: true } : { ...g, sizeAuto: false, size: gridAuto.size, divisions: gridAuto.divisions }))} />{tr("Size from the data ({cell} m cells)", { cell: fmtNum((gridAuto.size / gridAuto.divisions)) })}</label>}
              {/* TASKS.csv #311 — the origin axis lines: off by default (debug-looking in a screenshot); colours as the gizmo's (#189) */}
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginTop: 8, cursor: "pointer" }} title={tr("Draw X/Y/Z axis lines at the project origin. Off by default.")}>
                <input type="checkbox" checked={!!gridConfig.axes} onChange={(e) => setGridConfig((g) => ({ ...g, axes: e.target.checked }))} />{" "}{tr("Origin axis lines")}</label>
            </div>
          )}
        </div>
        <div className="ge-ribbon-cell ge-adv">
          <HoverToolInfo title={tr("Figure overlay")} text={tr("A title, legend and scale bar over the view, for a report-ready screenshot.")} suppress={openPopover === "figure"}>
            <button data-btn-own="" className={`ge-ribbon-btn ${openPopover === "figure" ? "active" : ""}`} aria-expanded={openPopover === "figure"} aria-haspopup="dialog" onClick={() => toggle("figure")}><FigureIcon size={22} color={RIBBON_TONES.view} /><span className="ge-ribbon-label">{ribbonWords(tr("Figure"))}</span></button>
          </HoverToolInfo>
          {openPopover === "figure" && (
            <div data-ribbon-popover="" style={{ ...popoverStyle, width: 268 }}>
              <div style={popoverHeader}>{tr("Figure overlay")}<X size={14} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} {...iconAction(() => setOpenPopover(null), tr("Close the figure overlay popover"))} /></div>
              <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 8px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 8 }}>
                <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setFigureOverlay((f) => ({ ...f, enabled: !f.enabled }))} style={{ cursor: "pointer", color: figureOverlay.enabled ? "var(--color-accent)" : "var(--color-text-disabled)" }} {...iconAction(() => setFigureOverlay((f) => ({ ...f, enabled: !f.enabled })), tr("Toggle the figure overlay"))}>
                  {figureOverlay.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                </div>
                <div style={{ flex: 1, fontSize: "var(--font-size-base)", color: figureOverlay.enabled ? "var(--color-text)" : "var(--color-text-faint)" }}>{tr("Show overlay")}</div>
              </div>
              {/* TASKS.csv #2623 — vertical exaggeration of the 3D view; stated on the figure (beside the scale bar) whenever it is above 1x */}
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", marginBottom: 8 }} title={tr("Stretches the view vertically. Coordinates and measurements stay true.")}>
                {tr("Vertical exaggeration")}
                <select aria-label={tr("Vertical exaggeration")} value={veOf(figureOverlay.ve)} onChange={(e) => setFigureOverlay((f) => ({ ...f, ve: Number(e.target.value) }))} style={{ fontSize: "var(--font-size-sm)", padding: "2px 4px" }}>
                  {VE_CHOICES.map((v) => <option key={v} value={v}>{v === 1 ? tr("none (1x)") : `${v}x`}</option>)}
                </select>
              </label>
              <CollarSizeControl figureOverlay={figureOverlay} setFigureOverlay={setFigureOverlay} />{/* #2823 */}
              <TubeSizeControl figureOverlay={figureOverlay} setFigureOverlay={setFigureOverlay} />{/* #3668 */}
              <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 8, opacity: figureOverlay.enabled ? 1 : 0.45 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                  <input type="checkbox" disabled={!figureOverlay.enabled} checked={!!figureOverlay.title} onChange={(e) => setFigureOverlay((f) => ({ ...f, title: e.target.checked }))} />{" "}{tr("Title")}</label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                  <input type="checkbox" disabled={!figureOverlay.enabled} checked={!!figureOverlay.legend} onChange={(e) => setFigureOverlay((f) => ({ ...f, legend: e.target.checked }))} />{" "}{tr("Legend{v}", { v: legendCount ? (legendShown != null && legendShown < legendCount ? ` (${tr("{n} of {m} shown", { n: legendShown, m: legendCount })})` : ` (${legendCount} shown)`) : tr(" (nothing switched on)") })}
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)", cursor: "pointer" }}>
                  <input type="checkbox" disabled={!figureOverlay.enabled} checked={!!figureOverlay.scale} onChange={(e) => setFigureOverlay((f) => ({ ...f, scale: e.target.checked }))} />{" "}{tr("Scale bar")}</label>
              </div>
              <input
                type="text" disabled={!figureOverlay.enabled}
                placeholder={projectName || tr("Figure title…")}
                value={figureOverlay.titleText || ""}
                onChange={(e) => setFigureOverlay((f) => ({ ...f, titleText: e.target.value }))}
                title={tr("Replaces the project name in the title. Blank keeps it.")}
                style={{ width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit", marginBottom: 8, opacity: figureOverlay.enabled ? 1 : 0.45 }}
              />
              {/* The scale-bar honesty statement. A perspective camera has no single scale — the bar is
                  exact only in the plane through the point you are orbiting around. Saying so here (and
                  on the bar itself, "at view centre") is the whole reason this is a popover: an
                  authoritative-looking bar that is quietly wrong at the depth the reader cares about
                  would be worse than no bar at all. */}
              <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-caption)", lineHeight: 1.5 }}>{tr("The scale bar is exact at the")}{" "}<b>{tr("view centre")}</b>{" "}{tr("— the point you orbit around. Nearer things read larger. For a scale that holds everywhere, add a Viewport on the")}{" "}<b>{tr("Layout")}</b>{" "}{tr("tab and tick")}{" "}<b>{tr("True scale (orthographic)")}</b>{" "}{tr("there.")}<br />{tr("The legend lists what is on in this view.")}</div>
            </div>
          )}
        </div>
        <div className="ge-ribbon-cell ge-adv">
          <HoverToolInfo title={tr("Themes")} text={tr("Save this view as a named theme.")} suppress={openPopover === "themes"}>
            <button data-btn-own="" className={`ge-ribbon-btn ${openPopover === "themes" ? "active" : ""}`} aria-expanded={openPopover === "themes"} aria-haspopup="dialog" onClick={() => toggle("themes")}><ThemesIcon size={22} color={RIBBON_TONES.view} /><span className="ge-ribbon-label">{ribbonWords(tr("Themes"))}</span></button>
          </HoverToolInfo>
          {openPopover === "themes" && (
            <div data-ribbon-popover="" style={{ ...popoverStyle, width: 260 }}>
              <div style={popoverHeader}>{tr("Themes")}<X size={14} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} {...iconAction(() => setOpenPopover(null), tr("Close the themes popover"))} /></div>
              <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                <input
                  type="text" placeholder={tr("Theme name…")} value={themeNameDraft}
                  onChange={(e) => setThemeNameDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && themeNameDraft.trim()) { captureCurrentTheme(themeNameDraft.trim()); setThemeNameDraft(""); } }}
                  style={{ width: 0, flex: 1, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)" }}
                />
                <button
                  onClick={() => { if (themeNameDraft.trim()) { captureCurrentTheme(themeNameDraft.trim()); setThemeNameDraft(""); } }}
                  disabled={!themeNameDraft.trim()}
                  title={tr("Save the current view as a named theme")}
                  className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "6px 9px", opacity: themeNameDraft.trim() ? 1 : 0.5, cursor: themeNameDraft.trim() ? "pointer" : "default" }}
                ><BookmarkPlus size={14} /></button>
              </div>
              {themes.length === 0 && (
                <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4, lineHeight: 1.4 }}>{tr("Save this view as a theme, to reload or bind to a Layout Viewport.")}</div>
              )}
              <div style={{ maxHeight: 220, overflowY: "auto" }}>
                {themes.map((t) => (
                  <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }}>
                    {renamingThemeId === t.id ? (
                      <input
                        autoFocus value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => { if (renameDraft.trim() && renameDraft.trim() !== t.name) renameTheme(t.id, renameDraft.trim()); setRenamingThemeId(null); }}
                        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setRenamingThemeId(null); }}
                        style={{ flex: 1, minWidth: 0, background: "var(--color-bg)", border: "1px solid #3a4658", borderRadius: 5, padding: "4px 6px", color: "var(--color-text)", fontSize: "var(--font-size-base)" }}
                      />
                    ) : (
                      <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => applyTheme(t)} title={tr("Apply this theme to the view")} style={{ cursor: "pointer", flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: "var(--color-text)", display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
                        <Bookmark size={14} style={{ flexShrink: 0, color: "var(--color-text-secondary)" }} />
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name}</span>
                      </div>
                    )}
                    <Pencil size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(() => { setRenamingThemeId(t.id); setRenameDraft(t.name); }, tr("Rename theme \"{name}\"", { name: t.name }))} />
                    <X size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} {...iconAction(async () => { if (await confirmDestructive(tr("Delete theme \"{name}\"?", { name: t.name }))) deleteTheme(t.id); }, tr("Delete theme \"{name}\"", { name: t.name }))} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <RibbonButton advanced={!noHoles} icon={Slice3dIcon} label="3D slice" tone="section" title="Cut the view with a moving vertical or horizontal slab" {...paneProps("slice3d")} />
      </RibbonGroup>
      <RibbonGroup label="Sections">
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Draw cross-section")} text={sectionMode ? tr("Esc cancels.") : tr("Click two points on the plan. The section opens in a new window.")}>
            <button data-btn-own="" className={`ge-ribbon-btn ${sectionMode ? "active" : ""}`} aria-pressed={!!(sectionMode)} onClick={onToggleSection}><DrawSectionIcon size={22} color={RIBBON_TONES.section} /><span className="ge-ribbon-label">{ribbonWords(tr("Draw section"))}</span></button>
          </HoverToolInfo>
        </div>
        {sectionMode && (
          <>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", marginLeft: 4 }} title={tr("Every visible layer goes into the section")}>{acrossLabel(tr("Buffer (m)"))}<NumberInput min={1} suggested value={sectionCorridor} onChange={(v) => { bufferTyped.current = true; setSectionCorridor(v); }} style={{ width: 60, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "4px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)", fontFamily: "inherit" }} />
            {spacing && !bufferTyped.current && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }} title={acrossLabel(tr("Type your own buffer. Measured: {n} sites, median {s} m apart.", { n: fmtNum(spacing.sites), s: Math.round(spacing.spacing * 10) / 10 }))}>{spacing.buffer < spacing.spacing / 2 - 0.5 ? tr("the cap") /* #4191 (1) — 'half the … m pad spacing' stood beside a buffer at its cap */ : spacing.shared ? acrossLabel(tr("half the {s} m pad spacing", { s: Math.round(spacing.spacing * 10) / 10 })) /* #3763 — holes fanned from shared pads: the median distance between PADS */ : acrossLabel(tr("half the {s} m drill spacing", { s: Math.round(spacing.spacing * 10) / 10 }))}</span>}{/* #2517 */}
          </label>
          <BufferReadout buffer={sectionCorridor} start={sectionStart} getTraces={getTraces} visibleHoles={visibleHoles} collarCount={collarCount} onApply={(v) => { bufferTyped.current = true; setSectionCorridor(v); }} />
          </>
        )}
        <RibbonButton advanced icon={Crosshair} label="By coordinates" tone="section" title="Open a section from a centre, azimuth and length — or through a hole (scissors in the Holes list)" {...paneProps("sectionCoords")} />
        <RibbonButton advanced icon={FenceIcon} label="Fence series" tone="section" title="Parallel sections at a set azimuth and spacing, on round grid lines" {...paneProps("fence")} />
        <RibbonButton advanced icon={SectionImageIcon} label="Section image" tone="section" title="Place a section figure in 3D: load it, click labelled points, place." onClick={onSectionImage} />{/* TASKS.csv #4048 */}
        <RibbonButton advanced={!noHoles} icon={LevelPlanIcon} label="Level plan" tone="section" title="Horizontal section (level plan) at an RL: pierce points, logs and assays in a slab, block-model cells and surfaces cut at that elevation" onClick={onLevelPlan} />
      </RibbonGroup>
      <RibbonGroup label="Measure & check">
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Identify")} text={tr("Click anything for its layer and details. Esc stops.")}>
            <button data-btn-own="" className={`ge-ribbon-btn ${identifyOn ? "active" : ""}`} aria-pressed={identifyOn} onClick={onToggleIdentify}><IdentifyIcon size={22} color={RIBBON_TONES.analyse} /><span className="ge-ribbon-label">{ribbonWords(tr("Identify"))}</span></button>
          </HoverToolInfo>
        </div>
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Measure")} text={measureMode ? tr("Click points to measure. Click again to stop.") : tr("Click points to measure. Distance chains a line; Area closes a polygon.")}>
            <button data-btn-own="" className={`ge-ribbon-btn ${measureMode ? "active" : ""}`} aria-pressed={!!(measureMode)} onClick={onToggleMeasure}><MeasureIcon size={22} color={RIBBON_TONES.analyse} /><span className="ge-ribbon-label">{ribbonWords(tr("Measure"))}</span></button>
          </HoverToolInfo>
        </div>
        {measureMode && <MeasureResults mode={measureMode} pts={measurePts} onClear={clearMeasure} onSwitchMode={onSwitchMeasureMode} onPts={setMeasurePts} />}
        <div className="ge-ribbon-cell ge-adv">{/* TASKS.csv #1152; Advanced since #3914 (a mapping job; the Faults tool opens it when it needs it) */}
          <HoverToolInfo title={tr("Interpretation lines")} text={tr("Draw faults, contacts and lineaments over a survey, as a map layer.")}>
            <button data-btn-own="" className={`ge-ribbon-btn ${interpretOpen ? "active" : ""}`} aria-pressed={!!interpretOpen} onClick={onInterpret}><PenTool size={22} strokeWidth={1.7} color={RIBBON_TONES.analyse} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Interpret"))}</span></button>
          </HoverToolInfo>
        </div>
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Data table")} text={tr("Assays and logs as a sortable table. Read only: edit the source file.")}>
            <button data-btn-own="" className="ge-ribbon-btn" onClick={() => openDataTable({})}><Rows3 size={22} strokeWidth={1.7} color={RIBBON_TONES.analyse} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Data table"))}</span></button>{/* TASKS.csv #3563 */}
          </HoverToolInfo>
        </div>
        <div className="ge-ribbon-cell ge-adv">{/* TASKS.csv #3908 — Advanced, so Model keeps the Basic list at nine (ribbonTiers3903) */}
          <HoverToolInfo title={tr("Run data QC")} text={qcDisabled ? tr("Load drillhole data first. Data QC then lists mistakes to fix before modelling.") : tr("List drilling-data mistakes to fix before modelling.")}>
            <button data-btn-own="" className={`ge-ribbon-btn${qcDisabled ? " is-disabled" : ""}`} onClick={qcDisabled ? undefined : onQc} aria-disabled={qcDisabled || undefined}><ShieldAlert size={22} strokeWidth={1.7} color={RIBBON_TONES.analyse} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Data QC"))}</span></button>
          </HoverToolInfo>
        </div>
        <div className="ge-ribbon-cell ge-adv">{/* TASKS.csv #3914 — a specialist report: Advanced */}
          <HoverToolInfo title={tr("Contact picks")} text={boundaryDisabled ? `${boundaryWhy || tr("Load some lithology/alteration interval data first.")} ` + tr("Exclude or soften unit boundary points before a surface.") : tr("Exclude or soften unit boundary points before a surface.")}>
            <button data-btn-own="" className={`ge-ribbon-btn${boundaryDisabled ? " is-disabled" : ""}`} onClick={boundaryDisabled ? undefined : onBoundaryIntercepts} aria-disabled={boundaryDisabled || undefined}><Milestone size={22} strokeWidth={1.7} color={RIBBON_TONES.analyse} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Contact picks"))}</span></button>{/* #1702 — was "Intercepts" */}
          </HoverToolInfo>
        </div>
        <RibbonButton advanced={noHoles} icon={BestInterceptsIcon} label="Best intercepts" tone="analyse" disabled={!gAssays.length} disabledReason="Load assays first (Geochem tab)" title="Best intercepts: length-weighted runs of the assays above a cut-off, as reported (e.g. 24 m @ 0.44 % Cu)" onClick={() => setGradeIntOpen(true)} />{/* #1702 */}
        {gradeIntOpen && <BestIntercepts assays={gAssays} assayElements={gEls} collars={spacingCollars} survey={gSurvey} layers={gLayers} onClose={() => setGradeIntOpen(false)} />}
      </RibbonGroup>
      <RibbonGroup advanced label="Database">
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Connect database")} text={tr("Pull tables straight from a PostgreSQL database, with no CSV.")}>
            <button data-btn-own="" className="ge-ribbon-btn" onClick={onDbConnect}><Database size={22} strokeWidth={1.7} color={RIBBON_TONES.data} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Database"))}</span></button>
          </HoverToolInfo>
        </div>
        <div className="ge-ribbon-cell">{/* TASKS.csv #1963 — Matt: "a reload data button. That way I don't have to search for the schema in the database and load it again" */}
          <HoverToolInfo title={tr("Reload from database")} text={reloadDbCount ? tr("Pull this project's database tables again, replacing their rows. {n} table(s): {list}", { n: reloadDbCount, list: reloadDbTitle.split("\n").join("; ") }) : tr("Nothing to reload yet: import a table from the Browser panel or Database first.")}>
            <button data-btn-own="" className={`ge-ribbon-btn${reloadDbCount ? "" : " is-disabled"}`} onClick={reloadDbCount ? onReloadDb : undefined} aria-disabled={!reloadDbCount || undefined} aria-description={reloadDbCount ? undefined : tr("Nothing to reload yet")} title={reloadDbTitle || undefined}><RefreshCw size={22} strokeWidth={1.7} color={RIBBON_TONES.data} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Reload data"))}</span></button>
          </HoverToolInfo>
        </div>
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("SQL workspace")} text={sqlDisabled ? tr("Load data first. Then run SQL queries on it, with no Postgres connection.") : tr("SQL queries on what is loaded, with no Postgres connection.")}>
            <button data-btn-own="" className={`ge-ribbon-btn${sqlDisabled ? " is-disabled" : ""}`} onClick={sqlDisabled ? undefined : onSqlWorkspace} aria-disabled={sqlDisabled || undefined}><TerminalSquare size={22} strokeWidth={1.7} color={RIBBON_TONES.data} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("SQL"))}</span></button>
          </HoverToolInfo>
        </div>
      </RibbonGroup>
      <RibbonGroup label="Output">
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Snapshot to Layout")} text={snapshotDisabled ? tr("Load data first. Then the framed view goes to Layout as an image.") : tr("Put this view, as framed, on the Layout page as an image.")}>
            <button data-btn-own="" className={`ge-ribbon-btn${snapshotDisabled ? " is-disabled" : ""}`} onClick={snapshotDisabled ? undefined : onSnapshot} aria-disabled={snapshotDisabled || undefined}><SnapshotIcon size={22} color={RIBBON_TONES.output} /><span className="ge-ribbon-label">{ribbonWords(tr("Snapshot"))}</span></button>
          </HoverToolInfo>
        </div>
        {/* TASKS.csv #1085 — the drillhole exports, which lived only on right-click of the import buttons */}
        <div className="ge-ribbon-cell">
          <HoverToolInfo title={tr("Export drillholes")} text={exportDisabled ? tr("No drillholes to export: load collars first.") : tr("Collars as points and traces as 3D lines (Shapefile, GeoPackage, DXF), or the tables as CSV.")}>
            <button data-btn-own="" className={`ge-ribbon-btn${exportDisabled ? " is-disabled" : ""}`} onClick={exportDisabled ? undefined : onExportHoles} aria-disabled={exportDisabled || undefined} aria-haspopup="menu"><Download size={22} strokeWidth={1.7} color={RIBBON_TONES.output} fill="currentColor" fillOpacity={0.16} aria-hidden="true" /><span className="ge-ribbon-label">{ribbonWords(tr("Export"))}</span></button>
          </HoverToolInfo>
        </div>
      </RibbonGroup>
    </Ribbon>
  );
}
// TASKS.csv #3908 — the Model menu: [guided tool id, label], in the order the Start here card lists them
const GUIDED_MENU = [["start", "Start here"], ["cover", "Cover and weathering"], ["layers", "Rock layers"], ["bodies", "Intrusions and bodies"], ["veins", "Veins and dykes"], ["alteration", "Alteration halo"] /* TASKS.csv #4011 */, ["faults", "Faults"], ["grade", "Grade model"]];
const popoverStyle = { position: "absolute", top: "calc(100% + 4px)", left: 0, width: 230, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.12)", padding: 10, zIndex: 50 };
const popoverHeader = { display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", fontWeight: "var(--font-weight-title)" /* TASKS.csv #3892 */, marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" };

// TASKS.csv #1439 (review #1352, Silvertip) — the Surface Geology ribbon (moved here from ViewerModule, at its size cap): the
// field data's tools beside the map and the outcrop measurements - Identify, the rock chips' style, interpretation lines and
// unit polygons drawn in the app, so a geology map can be made here and Model it can use it.
export function SurfaceRibbon({ show, paneProps: ownProps, drawing, onShowPane, onStereonet, onModelIt, mapPolygons = true, identifyOn, onToggleIdentify, interpretOpen, onInterpret, onPolygons, onStyleSamples, sampleCount = 0 }) {
  const paneProps = coveredPaneProps(ownProps, interpretOpen, drawing, onShowPane); // TASKS.csv #5872
  return (
    <Ribbon show={show} label="Geological Mapping tools">{/* TASKS.csv #3907 — Basic tools: the short list (load and read mapped data); drawing, the stereonet and Model it are Advanced */}
      <RibbonGroup label="Geological mapping">
        <RibbonButton icon={GeologyIcon} label="Geology map" tone="data" title="Geology map layers (GeoPackage / shapefile / MapInfo TAB): import, colour by unit, drape on the terrain" {...paneProps("sgMaps")} />
        <RibbonButton icon={Compass} label="Outcrop structures" tone="data" title="Outcrop structure measurements (CSV / MapInfo points): bedding, foliation, faults, veins" {...paneProps("sgStructs")} />
        <RibbonButton advanced icon={Target} label="Stereonet" tone="analyse" title="Stereonet of the outcrop measurements (and any downhole structure picks)" onClick={onStereonet} />
      </RibbonGroup>
      <RibbonGroup advanced label="Draw">
        <RibbonButton icon={Shapes} label="Unit polygons" tone="data" active={interpretOpen === "polygon"} title="Draw a map unit's outline by clicking in the 3D view: a geology map layer with a unit field, for Model it." onClick={onPolygons} />
        <RibbonButton icon={PenTool} label="Interpret" tone="analyse" active={interpretOpen === true} title="Draw faults, contacts and lineaments by clicking in the 3D view; each set of lines is a map layer" onClick={onInterpret} />
      </RibbonGroup>
      <RibbonGroup label="Field data">
        <RibbonButton icon={IdentifyIcon} label="Identify" tone="analyse" active={identifyOn} title="Click anything in the 3D view to see which layer it belongs to and its details. Esc stops." onClick={onToggleIdentify} />
        <RibbonButton icon={Palette} label="Rock chips" tone="view" disabled={!sampleCount} disabledReason="No surface samples yet: drop a rock-chip or soil file on the 3D view, or import it on the Geochem tab" /* #3381 — a dropped sample file is taken (#2268) */ title="Style the surface samples: colour, size, shape, labels; colour by element is in the sidebar" onClick={onStyleSamples} />
      </RibbonGroup>
      <RibbonGroup advanced label="Next step">
        <RibbonButton icon={Mountain} label="Model it" tone="model" title="Build a 3D model from this map and these measurements: opens 3D Modelling > Model from map" onClick={onModelIt}
          disabled={!mapPolygons} disabledReason="Import a geology map (Geology map) or draw its units (Unit polygons) first: Model it builds from map polygons with a unit field" />{/* #1447 */}
      </RibbonGroup>
    </Ribbon>
  );
}

export function ContextItem({ label, onClick, disabled, title }) {
  if (disabled) {
    return <div role="menuitem" aria-disabled="true" title={title} style={{ padding: "7px 10px", borderRadius: 5, cursor: "default", color: "var(--color-text-disabled)" }}>{label}</div>;
  }
  // TASKS.csv #730 — menuitem (was button); tabIndex 0 stays, #575's menuItemsOf finds items by it
  return <div role="menuitem" tabIndex={0} onKeyDown={activateOnKey} onClick={onClick} title={title} onMouseEnter={(e) => (e.currentTarget.style.background = "var(--color-hover-bg)")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")} style={{ padding: "7px 10px", borderRadius: 5, cursor: "pointer", color: "var(--color-text)" }}>{label}</div>;
}
// TASKS.csv #222 (audit: 38 ms per hole-visibility toggle at 200 holes) — React.memo, with toggleHole / onOpenStripLog useCallback-stable:
// toggling one hole's eye re-renders that row only. Not windowed: the Holes list shares the sidebar's one scroll container with the
// other sections, so windowing it needs a layout change; memoization fixes the measured toggle cost.
export const typedSectionInput = { width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)" }; // #393
// TASKS.csv #1809 (review #1646, Kodiak) — holes known only from their logs and assays (no collar): listed with a strip-log button, as
// the strip log needs only depths. With 0 collars, Kodiak's 33 holes (904 lithology, 782 alteration, 6,239 assay intervals) had no
// downhole view anywhere. The ids are those of the interval layers and assays that match no collar.
export function OrphanHoles({ layers, assays, collars, onOpenStripLog }) {
  const ids = React.useMemo(() => orphanHoleIds(layers, assays, collars), [layers, assays, collars]);
  if (!ids.length) return null;
  return (
    <>
      <div className="ge-section-label" style={{ marginTop: 16 }} title={tr("No collar: not drawn in 3D; strip logs still open.")}>{tr("Holes without collars ({n})", { n: ids.length })}</div>
      {ids.map((id) => (
        <div key={id} role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onOpenStripLog(id)} title={tr("Strip log — {hole_id}", { hole_id: id })}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", borderRadius: 5, cursor: "pointer", fontSize: "var(--font-size-base)", color: "var(--color-text-secondary)" }}>
          <span style={{ flex: 1 }}>{id}</span>
          <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("no collar")}</span>
          <FileBarChart2 size={12} />
        </div>
      ))}
    </>
  );
}

// TASKS.csv #2173 — the sidebar's hole list rendered a row (eye, zoom, section, strip-log icons) for EVERY hole: 10,544 holes made
// 265,000 elements in the page, and every layout of the window took about 0.5 s. #2173 showed 300 at a time with 'Show more'.
// TASKS.csv #3893 (Matt, 2026-11-17: "give it a scroll bar within it"; the plan's window accepted, 'Show more' goes) — the list is its own scroll box,
// at most HOLE_LIST_ROWS rows or 40 % of the window tall, so the sections below it stay in reach; it draws only the rows in view and
// HOLE_LIST_OVERSCAN on each side (lib/listWindow.js), between two spacers, so a page holds about 35 rows however many holes there are.
// A row is HOLE_ROW_H px tall, always (one line, a long id is cut with an ellipsis): the window depends on it.
export const HOLE_ROW_H = 26, HOLE_LIST_ROWS = 12, HOLE_LIST_OVERSCAN = 10;
// TASKS.csv #3900 — HOLE_ROW_H is the row at Normal text; the list draws HOLE_ROW_H plus the text size's bump (26 / 28 / 30) and gives that to the window
export const holeRowH = (size) => HOLE_ROW_H + (TEXT_BUMP[size] ?? 0);
// TASKS.csv #3280 (11) (Galore review) — the list kept the collar file's order (CC23 after PD23): by hole id, numbers as numbers. The caller
// hands a new array each render; the sorted one is kept while the same holes come in the same order (an O(n) check, not a sort per render).
const ID_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }), idSorted = { src: [], out: [] };
export function holesById(holes) {
  const s = idSorted.src;
  if (s.length === holes.length && holes.every((h, i) => h === s[i])) return idSorted.out;
  idSorted.src = holes; idSorted.out = [...new Map(holes.map((h) => [h.hole_id, h])).values()].sort((a, b) => ID_ORDER.compare(String(a.hole_id), String(b.hole_id))); // #5800: one row a hole
  return idSorted.out;
}
// lit / onHighlight (TASKS.csv #4319): the highlighted holes (a Set) and the row's highlight toggle
export function HoleRowList({ holes: given, filterKey, visibleHoles, onToggle, onOpenStripLog, onSection, onZoom, onMenu, lit = null, onHighlight = null, fill = null }) {
  const holes = holesById(given);
  const boxRef = useRef(null);
  const [ts] = useTextSize(), rowH = holeRowH(ts);
  const [view, setView] = useState({ top: 0, h: HOLE_LIST_ROWS * rowH }); // h: the box's height, measured once it is drawn
  useEffect(() => { if (boxRef.current) boxRef.current.scrollTop = 0; setView((v) => (v.top ? { ...v, top: 0 } : v)); }, [filterKey]); // a new filter starts again from the top
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setView((v) => (el.clientHeight && el.clientHeight !== v.h ? { ...v, h: el.clientHeight } : v)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [tall, setTall] = useState(null);
  useEffect(() => { // fill (#5689): the scrolling panel the list has to itself: as tall as what is left of it
    const el = boxRef.current, box = fill?.current;
    if (!box) return undefined;
    const ro = new ResizeObserver(() => { if (el.offsetParent) setTall(Math.max(8 * rowH, Math.floor(box.clientHeight - 16 - (el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop)))); });
    ro.observe(box); ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [fill, rowH]);
  // a re-render only when the first row in view changes, not on every scroll pixel
  const onScroll = (e) => { const t = e.currentTarget.scrollTop; setView((v) => (Math.floor(v.top / rowH) === Math.floor(t / rowH) ? v : { ...v, top: t })); };
  const { start, end, padTop, padBottom } = windowRange(view.top, rowH, view.h, holes.length, HOLE_LIST_OVERSCAN);
  return (
    <div ref={boxRef} className={fill ? "sp-holes" : undefined} role="list" aria-label={tr("Holes list")} tabIndex={0} onScroll={onScroll}
      style={{ maxHeight: fill && tall ? tall : `min(40vh, ${HOLE_LIST_ROWS * rowH}px)`, overflowY: "auto", overscrollBehavior: "contain", scrollbarGutter: "stable" }}>
      {padTop > 0 && <div aria-hidden="true" style={{ height: padTop }} />}
      {holes.slice(start, end).map((c) => (
        <div role="listitem" key={c.hole_id}>
          <HoleRow rowH={rowH} hole_id={c.hole_id} visible={visibleHoles[c.hole_id]} onToggle={onToggle} onOpenStripLog={onOpenStripLog} onSection={onSection} onZoom={onZoom} onMenu={onMenu} lit={!!lit?.has(String(c.hole_id))} onHighlight={onHighlight} />
        </div>
      ))}
      {padBottom > 0 && <div aria-hidden="true" style={{ height: padBottom }} />}
    </div>
  );
}

export const HoleRow = React.memo(function HoleRow({ rowH = HOLE_ROW_H, hole_id, visible, onToggle, onOpenStripLog, onSection, onZoom, onMenu, lit = false, onHighlight = null }) {
  return (
    <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onToggle(hole_id)} onContextMenu={onMenu ? (e) => onMenu(e, hole_id) : undefined} /* #3681 — the row's menu */ style={{ display: "flex", alignItems: "center", gap: 8, height: rowH, boxSizing: "border-box" /* #3893: the window needs one row height */, padding: "0 8px", borderRadius: 5, cursor: "pointer", fontSize: "var(--font-size-base)", color: visible === false ? "var(--color-text-disabled)" : "var(--color-text)" }}>
      {visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={hole_id}>{hole_id}</span>
      {onHighlight && ( /* TASKS.csv #4319 — highlight this hole in the 3D view */
        <span role="button" tabIndex={0} onKeyDown={activateOnKey} aria-pressed={lit} aria-label={tr("Highlight {hole_id}", { hole_id })}
          onClick={(e) => { e.stopPropagation(); onHighlight(hole_id); }}
          title={tr("Highlight {hole_id}", { hole_id })}
          style={{ display: "flex", alignItems: "center", color: lit ? "#d6007a" : "var(--color-text-muted)", padding: 2, borderRadius: 4 }}
        >
          <Highlighter size={12} />
        </span>
      )}
      {onZoom && ( /* TASKS.csv #393 — zoom the 3D view to this hole */
        <span role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Zoom to {hole_id}", { hole_id })}
          onClick={(e) => { e.stopPropagation(); onZoom(hole_id); }}
          title={tr("Zoom to {hole_id}", { hole_id })}
          style={{ display: "flex", alignItems: "center", color: "var(--color-text-muted)", padding: 2, borderRadius: 4 }}
          onMouseEnter={(e) => (e.currentTarget.style.color = "#1a2028")}
          onMouseLeave={(e) => (e.currentTarget.style.color = "#65717e")}
        >
          <Maximize2 size={12} />
        </span>
      )}
      {onSection && ( /* TASKS.csv #393 — section in the plane of this hole */
        <span role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Section through {hole_id}", { hole_id })}
          onClick={(e) => { e.stopPropagation(); onSection(hole_id); }}
          title={tr("Section through {hole_id} — along the hole's own bearing, Buffer from the section tool", { hole_id })}
          style={{ display: "flex", alignItems: "center", color: "var(--color-text-muted)", padding: 2, borderRadius: 4 }}
          onMouseEnter={(e) => (e.currentTarget.style.color = "#1a2028")}
          onMouseLeave={(e) => (e.currentTarget.style.color = "#65717e")}
        >
          <Scissors size={12} />
        </span>
      )}
      <span role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Strip log — {hole_id}", { hole_id })}
        onClick={(e) => { e.stopPropagation(); onOpenStripLog(hole_id); }}
        title={tr("Strip log — {hole_id}", { hole_id })}
        style={{ display: "flex", alignItems: "center", color: "var(--color-text-muted)", padding: 2, borderRadius: 4 }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "#1a2028")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "#65717e")}
      >
        <FileBarChart2 size={12} />
      </span>
    </div>
  );
});

// shown (TASKS.csv #3295): the rows the layer's code filter leaves shown, when it hides some (null otherwise)
export function LayerRow({ label, count, shown = null, visible, onToggle, onUpload, onInspect, onZoom, onClear, onContextMenu, input, expanded, onToggleExpand, children }) {
  return (
    <div style={{ background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, marginBottom: 6 }} onContextMenu={onContextMenu}>
      {/* #386 — gap 9 (was 6): the zoom / filter / clear icons sat exactly on the WCAG 2.5.8 24 px spacing limit */}
      <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "7px 10px" }}>
        {/* TASKS.csv #66 — inline expand (category chips + sources) without opening the full
            LayerInspector modal. Only offered once there's something to expand. */}
        {count > 0 && onToggleExpand ? (
          <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onToggleExpand} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} title={expanded ? tr("Collapse") : tr("Expand")} aria-label={`${expanded ? tr("Collapse") : tr("Expand")} ${label}`} aria-expanded={!!expanded}>{/* #596 */}
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </div>
        ) : <div style={{ width: 13, flexShrink: 0 }} />}
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onToggle} style={{ cursor: "pointer", color: visible ? "var(--color-accent)" : "var(--color-text-disabled)" }} title={visible ? tr("Hide layer") : tr("Show layer")} aria-label={`${visible ? tr("Hide") : tr("Show")} ${label}`}>{visible ? <Eye size={14} /> : <EyeOff size={14} />}</div>
        <div style={{ flex: 1, minWidth: 0, fontSize: "var(--font-size-base)", color: visible ? "var(--color-text)" : "var(--color-text-faint)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={typeof label === "string" ? label : undefined /* TASKS.csv #3694 — the full name and unit when the row is too narrow */}>{label}</div>
        {count > 0 && <Maximize2 size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(onZoom, tr("Zoom to the {label} layer", { label }))} />}
        {count > 0 && <ListFilter size={14} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(onInspect, tr("Colours / filter / legend / sources for the {label} layer", { label }))} />}
        {/* TASKS.csv #63 — "unload" this layer's data entirely. Separate from the per-source removal
            inside the inspector (ListFilter above) — this is the "I don't want this tab's data at all
            anymore" case, the inspector handles "just pull out one of several CSVs I merged in". */}
        {count > 0 && onClear && <Trash2 size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} {...iconAction(onClear, tr("Remove all data from the {label} layer", { label }))} />}
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onUpload} style={{ cursor: "pointer", fontSize: "var(--font-size-sm)", color: count ? "var(--color-accent-dark)" : "var(--color-text-muted)", flexShrink: 0 }} title={tr("Import CSV")} aria-label={count ? tr("Import CSV into {label} ({count} rows)", { label, count }) : tr("Import CSV into {label}", { label })}>{count ? (shown != null && shown < count ? <span title={tr("{hidden} of {count} intervals hidden by the code filter (Filter / legend)", { hidden: fmtNum((count - shown)), count: fmtNum(count) })}>{tr("{shown} of {count}", { shown, count })}</span> /* #3295 — filtered to some codes: said on the row */ : `${count}`) : <Upload size={12} />}</div>
        {input}
      </div>
      {expanded && children && (
        <div style={{ padding: "0 10px 9px 32px", borderTop: "1px solid var(--color-divider)" }}>{children}</div>
      )}
    </div>
  );
}
export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / l2; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}


export const miniBtn = { width: 60, padding: "5px 0", borderRadius: 6, fontSize: "var(--font-size-sm)", cursor: "pointer", border: "1px solid var(--color-border-light)", background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)" };
export const iconBtn = { width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, color: "var(--color-text)", cursor: "pointer" };
export const miniField = { flex: 1, display: "flex", flexDirection: "column", gap: 3, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" };

// TASKS.csv #4101 — the 3D View sidebar's "More display options": the hole labels, the collar size, the drawing style and the assay element picker in one fold, after the
// layer rows (which stay first). Folded, not hidden: one click opens it. It starts open while no assay element is chosen (the chips are how the first one is picked);
// whether the user left it open or closed is remembered per computer (localStorage, as the sidebar width is), never saved in the project.
export const MORE_DISPLAY_KEY = "geostrix.viewer.moreDisplayOpen";
const rememberedMoreDisplay = () => { try { const v = localStorage.getItem(MORE_DISPLAY_KEY); return v === "1" ? true : v === "0" ? false : null; } catch { return null; } };
export function MoreDisplayFold({ children, openFirst = false }) {
  const [open, setOpen] = useState(() => rememberedMoreDisplay() ?? !!openFirst);
  return (
    <details data-more-fold="" data-more-display="" open={open} style={{ marginTop: 12, marginBottom: 8 }}
      onToggle={(e) => { const o = e.currentTarget.open; if (o === open) return; setOpen(o); try { localStorage.setItem(MORE_DISPLAY_KEY, o ? "1" : "0"); } catch { /* private window: it just is not remembered */ } }}>
      <summary style={{ cursor: "pointer", color: "var(--color-link)", fontSize: "var(--font-size-sm)" }}>{tr("More display options")}</summary>
      <div style={{ marginTop: 6 }}>{children}</div>
    </details>
  );
}
