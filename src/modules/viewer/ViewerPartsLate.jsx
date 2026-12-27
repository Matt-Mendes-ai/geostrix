// TASKS.csv #4264 — the 3D View's two sidebar parts that draw only on demand, moved out of ViewerParts.jsx so that the first screen does not carry them (about 11 kB of startup
// JavaScript): LayerQuickPanel (a layer row's chips, opened with the row) and VoxelRangeRow (the Min / Max band of a block model, drawn once a model is loaded). ViewerModule loads
// them with lazyPart; GeophysicsModule imports VoxelRangeRow from here. The code is unchanged.
import { retryLazy } from "../../lib/lazyRetry.js";
import React, { useState, useRef, useEffect, useMemo } from "react";
import { Eye, EyeOff, Trash2 } from "../../components/icons.js";
import VoxelRangeNumber from "../../components/VoxelRangeNumber.jsx"; // TASKS.csv #1208
import AssayStaleBadge from "../../components/AssayStaleBadge.jsx"; // TASKS.csv #3686
import HeightsRecord from "../../components/GradeEstimationHeightsRecord.jsx"; // TASKS.csv #5543
import { iconAction, activateOnKey } from "../../lib/a11y.js";
import { voxelCellCounted } from "../../lib/viewer/geomath.js";
import { coincidentModels } from "../../lib/voxelOverlap.js"; // TASKS.csv #1808
import { isTargetModel } from "../../lib/targetModel.js"; // TASKS.csv #1832
import { modelListName } from "../../lib/modelListName.js"; // TASKS.csv #1839
import { distinctValues } from "../../lib/layers.js";
import { chipLook } from "../../lib/viewer/modelHelpers.js";
import { pickColour } from "../../lib/pickColour.js"; // TASKS.csv #5636
import { lazyModal } from "../../lib/lazyModal.jsx";
import { t as tr, fmtNum } from "../../lib/i18n.js";
import { mineralBarColour } from "../../lib/traceBarsData.js"; // TASKS.csv #3943
import { miniBtn } from "./ViewerParts.jsx";
const TotalSulphidesBox = retryLazy(() => import("../../components/TotalSulphidesBox.jsx")); // TASKS.csv #3941 — loaded when the Mineralization panel opens (startup size)
const MineralBarsChooser = retryLazy(() => import("../../components/TraceBarsChooser.jsx")); // TASKS.csv #3943
const NumericSymbologyEditor = lazyModal(() => import("../../components/NumericSymbologyEditor.jsx"));
const FieldColourPanel = lazyModal(() => import("../../components/FieldColourPanel.jsx")); // TASKS.csv #3553
// TASKS.csv #2585 — the unit beside Min / Max: the estimate's unit, else the "(unit)" of the property (blockModelExport.valueUnit would pull the
// CSV library into the startup chunk)
const valueUnit = (m) => (m?.params?.unit && m.params.unit !== "index" ? m.params.unit : /\(([^)]*)\)\s*$/.exec(String(m?.property || ""))?.[1] || null);

// TASKS.csv #66 — the inline-expand content: category chips (click to toggle, shift-click to
// isolate) for non-numeric layers, plus a compact sources list, both reusing the same
// categoryFilter/legendOverride/_src data #63 already introduced for the full LayerInspector modal.
// Deliberately terser than that modal (chips instead of rows with color pickers/labels/counts) since
// the point of this view is a quick glance + quick toggle, not the full editing surface.
export function LayerQuickPanel({ rows, meta, layerKey, categoryFilter, onToggleCategory, onIsolate, onRemoveSource, numericSym, onNumericSymChange, colorOf, labelOf, style, onStyle, customBars = null, onColor = null }) {
  const categories = meta.numeric ? [] : distinctValues(rows);
  const sources = (() => {
    const counts = new Map();
    rows.forEach((r) => { const s = r._src || "(unlabeled)"; counts.set(s, (counts.get(s) || 0) + 1); });
    return Array.from(counts.entries());
  })();
  return (
    <div style={{ paddingTop: 8 }}>
      {meta.purpose && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.4, marginBottom: 8 }}>{tr(meta.purpose)}</div> /* TASKS.csv #3529 — what this layer is used for */}
      {meta.numeric && onNumericSymChange && (
        <FieldColourPanel rows={rows} sym={numericSym} onChange={onNumericSymChange}>{/* #3553 — or by a kept text column (the density's method) */}
          <NumericSymbologyEditor layerKey={layerKey} rows={rows} sym={numericSym} onChange={onNumericSymChange} />
        </FieldColourPanel>
      )}
      {!meta.numeric && categories.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: sources.length > 1 ? 8 : 0 }}>
          {categories.map(([value, count]) => {
            const hidden = categoryFilter.has(value);
            // TASKS.csv #1252 — the legend editor's colour and label, as the 3D view and the sections draw them
            const { color, label: lbl } = chipLook(value, meta, layerKey, colorOf, labelOf);
            return (
              <span role="button" tabIndex={0} onKeyDown={activateOnKey}
                key={value}
                onClick={(e) => (e.shiftKey ? onIsolate(value) : onToggleCategory(value))}
                title={tr("{lbl} ({count}) — click to toggle, shift-click to show only this one", { lbl, count })}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 7px", borderRadius: 10,
                  fontSize: "var(--font-size-xs)", cursor: "pointer", border: `1px solid ${hidden ? "var(--color-border-light)" : color}`,
                  color: hidden ? "var(--color-text-disabled)" : "var(--color-text)", background: hidden ? "transparent" : "var(--color-divider)",
                }}
              >
                {onColor && !style?.color && !style?.colourBy /* #5636 — the dot, with room round it, opens the colour box */ ? <span data-chip-colour="" role="button" tabIndex={0} onKeyDown={activateOnKey} title={tr("Colour")} aria-label={tr("Colour of {name}", { name: lbl })} onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); pickColour(color, (c) => onColor(value, c), { x: r.left, y: r.bottom }); }} style={{ padding: 3, margin: -3, display: "inline-flex", flexShrink: 0 }}><span style={{ width: 9, height: 9, borderRadius: "50%", background: color, opacity: hidden ? 0.35 : 1 }} /></span>
                  : <span style={{ width: 7, height: 7, borderRadius: "50%", background: color, flexShrink: 0, opacity: hidden ? 0.35 : 1 }} />}
                {lbl} <span style={{ color: "var(--color-text-muted)" }}>{count}</span>
              </span>
            );
          })}
        </div>
      )}
      {layerKey === "mnlgy" && rows.length > 0 && <React.Suspense fallback={null}><TotalSulphidesBox rows={rows} style={style} onStyle={onStyle} /> {/* TASKS.csv #3941 */}
        <MineralBarsChooser rows={rows} style={style} onStyle={onStyle} custom={customBars} colourOf={(id) => mineralBarColour(id, (style?.bars || []).indexOf(id), (v) => colorOf?.("mnlgy", v))} /></React.Suspense> /* TASKS.csv #3943 */}
      {sources.length > 1 && (
        <div>
          {sources.map(([src, count]) => (
            <div key={src} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "var(--font-size-sm)", marginBottom: 3 }}>
              <div style={{ flex: 1, minWidth: 0, color: "var(--color-text-faint)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={src}>{src}</div>
              <span style={{ color: "var(--color-text-muted)", flexShrink: 0 }}>{count}</span>
              <Trash2 size={12} style={{ cursor: "pointer", color: "var(--color-text-faint)", flexShrink: 0 }} {...iconAction(() => onRemoveSource(src), tr("Remove the {count} row(s) imported from \"{src}\"", { count, src }))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// TASKS.csv #188 — Targeting module: min/max range control per voxel/block model, debounced the
// same way as GeophysicsModule's own VoxelModelRow ("Cutoff" slider) — a plain useState for the
// displayed values, only pushed to the store (which triggers ViewerModule's full InstancedMesh
// rebuild) after 150ms of no further dragging, so a slider drag doesn't rebuild a model that can be
// tens of thousands of instances on every pixel of movement. `threshold` is the pre-existing lower
// bound (GeophysicsModule's Cutoff); `rangeMax` is the new upper bound this task added — together
// they isolate a BAND (e.g. "just my IP high", "just my mag low"), not just a single cutoff.
// TASKS.csv #1780 (review #1646, Kodiak) — `compact` leaves out the name / eye line (the Geophysics card has its own); `onShell`
// adds "Shell at this range" (a closed solid of the cells in the band, lib/voxelShell.js); a model imported with log colours
// (model.logScale) gets log-stepped sliders: a linear step over 15-15,000 ohm.m put 2-3 positions in the 100-600 ohm.m range.
export function VoxelRangeRow({ model, onUpdate, compact = false, onShell = null, others = null }) {
  const sameCells = others ? coincidentModels(model, others) : []; // TASKS.csv #1808 — drawn into each other
  // TASKS.csv #2073 (review #2013, Geophysics) — a model whose colour range is narrower than its cells (an inversion voxel stretched over the
  // 2nd-98th percentile) showed three maxima: the Max box 8,801 (rangeMax = the largest cell, set by addVoxelModel), the slider's end 1,385
  // and 'Range' 1,385. The boxes now show the band inside the model's range; at the ends the stored bound is the cells' own extent, so no
  // cell beyond the colour range is hidden.
  const ext = useMemo(() => { let lo = Infinity, hi = -Infinity; for (const c of model.cells || []) { if (c.value < lo) lo = c.value; if (c.value > hi) hi = c.value; } return { lo: Math.min(lo, model.min), hi: Math.max(hi, model.max) }; }, [model.cells, model.min, model.max]);
  const shown = (v, fallback) => Math.min(Math.max(Number.isFinite(v) ? v : fallback, model.min), model.max);
  const storeMin = (v) => (v <= model.min ? ext.lo : v), storeMax = (v) => (v >= model.max ? ext.hi : v);
  const [dispMin, setDispMin] = useState(shown(model.threshold, model.min));
  const [dispMax, setDispMax] = useState(shown(model.rangeMax, model.max));
  const useLog = !!model.logScale && model.min > 0 && model.max > model.min;
  const toS = (v) => (useLog ? Math.log10(Math.max(model.min, v)) : v), fromS = (s) => (useLog ? 10 ** s : s);
  const sMin = toS(model.min), sMax = toS(model.max), sStep = (sMax - sMin) / 200 || 0.01;
  const fromSlider = (raw) => (raw >= sMax - sStep / 2 ? model.max : raw <= sMin + sStep / 2 ? model.min : Number(Number(fromS(raw)).toPrecision(4))); // #3227 — at the box's 4 figures; the ends exact
  const debounceRef = useRef(null);
  const push = (patch) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { debounceRef.current = null; onUpdate(model.id, patch); }, 150);
  };
  // TASKS.csv #1283 — the sliders follow the store when the band is changed elsewhere (the Geophysics Cutoff slider, a
  // project load, Undo): ViewerModule never unmounts, so the mount-time copy went stale and the pane counted cells the 3D
  // view was not drawing. Not while this row's own 150 ms push is pending, or the thumb would jump back under the mouse.
  useEffect(() => {
    if (debounceRef.current) return;
    setDispMin(shown(model.threshold, model.min));
    setDispMax(shown(model.rangeMax, model.max));
  }, [model.threshold, model.rangeMax, model.min, model.max]);
  const onMinInput = (v) => { setDispMin(v); push({ threshold: storeMin(v) }); };
  const onMaxInput = (v) => { setDispMax(v); push({ rangeMax: storeMax(v) }); };
  const reset = () => { setDispMin(model.min); setDispMax(model.max); onUpdate(model.id, { threshold: ext.lo, rangeMax: ext.hi }); };
  const bandLo = storeMin(dispMin), bandHi = storeMax(dispMax); // what the 3D view applies
  const visibleCount = model.cells.filter((c) => c.value >= bandLo && c.value <= bandHi && voxelCellCounted(model, c)).length;
  const measured = model.unmeasured === "grey" || model.unmeasured === "hide" ? model.cells.reduce((n, c) => n + (c.unmeasured ? 0 : 1), 0) : null; // #5863
  const isFiltered = dispMin > model.min || dispMax < model.max;
  const isBand = isFiltered && isTargetModel({ ...model, threshold: bandLo, rangeMax: bandHi }); // #1832 — a cutoff that only hides air is no band
  const [largestOnly, setLargestOnly] = useState(false); // TASKS.csv #1840 — one target body, not every speck in the range
  return (
    <div style={compact ? { marginTop: 6, fontSize: "var(--font-size-base)" } : { marginTop: 8, padding: "8px 9px", background: "var(--color-bg-subtle)", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-base)" }}>
      {!compact && <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onUpdate(model.id, { visible: model.visible === false })} style={{ cursor: "pointer", color: model.visible !== false ? "var(--color-accent)" : "var(--color-text-disabled)", flexShrink: 0 }} title={model.visible !== false ? tr("Hide") : tr("Show")}>
          {model.visible !== false ? <Eye size={14} /> : <EyeOff size={14} />}
        </div>
        <div style={{ flex: 1, minWidth: 0, color: "var(--color-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={modelListName(model, others)}>{modelListName(model, others)}</div>{/* #1839 — the property beside a shared name */}
        <AssayStaleBadge params={model.params} />{/* TASKS.csv #3686 */}
        <HeightsRecord params={model.params} tag />{/* #5543 */}
        {isBand && <span style={{ color: "var(--color-link)", fontSize: "var(--font-size-xs)", flexShrink: 0 }} title={tr("A range filter is active on this model")}>{tr("band")}</span>}
      </div>}
      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 6 }}>
        <span style={{ color: "var(--color-text-faint)", width: 30, flexShrink: 0 }}>{tr("Min")}</span>
        <input type="range" min={sMin} max={sMax} step={sStep} value={toS(dispMin)} onChange={(e) => onMinInput(Math.min(fromSlider(Number(e.target.value)), dispMax))} style={{ flex: 1, minWidth: 0 }} title={useLog ? tr("Log-stepped: the model's values span decades") : undefined} />
        <VoxelRangeNumber value={dispMin} label={tr("Lowest value shown of \"{name}\"", { name: model.name })} onCommit={(v) => { const x = Math.min(Math.max(v, model.min), dispMax); setDispMin(x); onUpdate(model.id, { threshold: storeMin(x) }); }} />{valueUnit(model) && <span style={{ color: "var(--color-text-faint)", fontSize: "var(--font-size-xs)", flexShrink: 0 }}>{valueUnit(model)}</span>}{/* #2585 / #2457 */}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 4 }}>
        <span style={{ color: "var(--color-text-faint)", width: 30, flexShrink: 0 }}>{tr("Max")}</span>
        <input type="range" min={sMin} max={sMax} step={sStep} value={toS(dispMax)} onChange={(e) => onMaxInput(Math.max(fromSlider(Number(e.target.value)), dispMin))} style={{ flex: 1, minWidth: 0 }} title={useLog ? tr("Log-stepped: the model's values span decades") : undefined} />
        <VoxelRangeNumber value={dispMax} label={tr("Highest value shown of \"{name}\"", { name: model.name })} onCommit={(v) => { const x = Math.max(Math.min(v, model.max), dispMin); setDispMax(x); onUpdate(model.id, { rangeMax: storeMax(x) }); }} />{valueUnit(model) && <span style={{ color: "var(--color-text-faint)", fontSize: "var(--font-size-xs)", flexShrink: 0 }}>{valueUnit(model)}</span>}{/* #2585 / #2457 */}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>
        <span>{model.visible === false ? tr("Hidden: {visibleCount} of {cells} cell(s) are in the range, but the model is hidden", { visibleCount: fmtNum(visibleCount), cells: fmtNum(measured ?? model.cells.length) }) /* TASKS.csv #3824 (7) — 'Showing 67,344 of 67,344' for a hidden model */ : measured != null ? tr("Showing {visibleCount} of {cells} measured cell(s)", { visibleCount: fmtNum(visibleCount), cells: fmtNum(measured) }) : tr("Showing {visibleCount} of {cells} cell(s)", { visibleCount: fmtNum(visibleCount), cells: fmtNum(model.cells.length) })}</span>
        {isFiltered && <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={reset} style={{ cursor: "pointer", color: "var(--color-link)" }}>{tr("Reset")}</span>}
      </div>
      {sameCells.length > 0 && ( // TASKS.csv #1808 (review #1646, Kodiak) — two inversions on one mesh drew a mosaic of two palettes
        <div style={{ marginTop: 4, fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", lineHeight: 1.35 }}>
          {tr("Drawn in the same cells as {names}: show one at a time.", { names: sameCells.map((m) => `"${m.name}${m.property ? ` (${m.property})` : ""}"`).join(", ") })}{" "}
          <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onUpdate(model.id, { visible: false })} style={{ cursor: "pointer", color: "var(--color-link)", textDecoration: "underline" }}>{tr("Hide this one")}</span>
        </div>
      )}
      {onShell && isFiltered && visibleCount > 0 && ( // TASKS.csv #1780 — the band as a closed solid for targeting and sections
        <>
        <label style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 5, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }} title={tr("Keep only the biggest connected body of this range.")}>
          <input type="checkbox" checked={largestOnly} onChange={(e) => setLargestOnly(e.target.checked)} />{tr("Largest body only (in the shell)")}{/* #2457 (6) — it acts when the shell is made */}
        </label>
        <button data-btn-own="" type="button" onClick={() => onShell(model, { largestOnly })} style={{ ...miniBtn, marginTop: 5, width: "100%", justifyContent: "center" }} title={tr("A closed solid around the cells in this range, added to the surfaces: a grade shell, or a geophysical high or low.")} /* #2585 (4) — not only geophysics */>{tr("Shell at this range → generated surfaces")}</button>
        </>
      )}
    </div>
  );
}


