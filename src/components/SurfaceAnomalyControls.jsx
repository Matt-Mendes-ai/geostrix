// TASKS.csv #843 — "Colour by" for surface samples in the 3D View's layer panel: the sampling medium (as before), one
// element (its saved threshold from #841, or percentile classes), or a pathfinder index for a deposit type, with the
// spatial-coherence check. The settings live in the view state (layerStyles.surface_anomaly), so they are saved with
// the project and in themes. Maths in lib/anomalyMap.js; the legend and notes come from the same result.
import React, { useState, useMemo } from "react";
import { textAttrFieldGroups, PATHFINDER_PRESETS, DEFAULT_ANOMALY } from "../lib/anomalyMap.js"; // groups: TASKS.csv #2089
import { fieldLabel } from "../lib/labMetaFields.js"; // TASKS.csv #1828
import { saveFile } from "../lib/desktop.js";
import { groupOptions } from "../lib/thresholds.js";
import { t as tr } from "../lib/i18n.js";
import { toExportCsv, crsCell } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped; crsCell: #1064
import { anomalyClassRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import { useStore } from "../lib/store.jsx";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { hiddenOf, toggleHidden } from "../lib/hiddenClasses.js"; // TASKS.csv #4261
import BreaksBox, { ClassColours } from "./BreaksBox.jsx"; // TASKS.csv #4846
import { ALL_SAMPLES } from "../lib/anomalyMap.js";
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

export default function SurfaceAnomalyControls({ cfg: cfg0, setCfg, surfaceSamples, surfaceElements, mapLayers, thresholds = [], result, drawn = [] }) {
  const cfg = { ...DEFAULT_ANOMALY, ...(cfg0 || {}) };
  const { project } = useStore();
  const [open, setOpen] = useState(false);
  const set = (patch) => setCfg({ ...cfg, ...patch });
  const preset = PATHFINDER_PRESETS.find((p) => p.id === cfg.preset) || null; // #1322
  const have = new Set(surfaceElements.map((e) => e.symbol));
  const els = cfg.elements?.length ? cfg.elements : preset?.elements || [];
  // TASKS.csv #1500 — a scan of every sample's attributes (4,521 on Lawyers): it ran on every render of the 3D View, several times
  // during an open; now once per data change, and only while the settings that list it are open
  const showsGroups = open && cfg.mode !== "medium" && cfg.mode !== "field";
  const gOpts = useMemo(() => (showsGroups ? groupOptions(surfaceSamples, mapLayers) : []), [showsGroups, surfaceSamples, mapLayers]);
  const modeValue = cfg.mode === "element" ? `el:${cfg.symbol || ""}` : cfg.mode === "field" ? `field:${cfg.field || ""}` : cfg.mode; // field: #1822
  const attrFields = useMemo(() => textAttrFieldGroups(surfaceSamples), [surfaceSamples]); // #1822; #2089 — { main, other }
  // TASKS.csv #854 — the drawn samples with their class (and the hot-spot z, #853) as CSV
  const exportCsv = () => {
    if (!result) return;
    // #1025 — with the value each sample was classified on (it was left out)
    const rows = anomalyClassRows(drawn, result, { crs: crsCell(project) }); // #1083 — rows in lib, tested
    // #1064 — the rule and the CRS as columns: the leading "# rule" line was read by QGIS as the header (no points)
    saveFile({ suggestedName: `anomaly_classes.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(rows) });
  };
  const savedFor = (sym) => thresholds.some((t) => t.symbol === sym);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "0 2px 8px", fontSize: "var(--font-size-sm)" }}>
      <label style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-text-secondary)", minWidth: 0 }}>{tr("Colour by")}
        <select value={modeValue} onChange={(e) => { const v = e.target.value; if (v.startsWith("el:")) set({ mode: "element", symbol: v.slice(3) }); else if (v.startsWith("field:")) set({ mode: "field", field: v.slice(6) }); else set({ mode: v }); }} style={selStyle} aria-label={tr("Colour surface samples by")}>
          <option value="medium">{tr("Sampling medium")}</option>
          <option value="index">{tr("Pathfinder index")}</option>
          <option value="hotspot">{tr("Hot spots (Getis–Ord Gi*)")}</option>
          {surfaceElements.map((e) => <option key={e.symbol} value={`el:${e.symbol}`}>{e.symbol}{savedFor(e.symbol) ? ` — ${tr("threshold saved")}` : ""}</option>)}
          {attrFields.main.map((f) => <option key={`field:${f}`} value={`field:${f}`}>{tr("Field: {name}", { name: fieldLabel(f) })}</option>)}{/* #1822 */}
          {attrFields.other.length > 0 && <optgroup label={tr("Other fields: lab bookkeeping, one value on every sample, or a different one on each")}>{/* #2089 */}
            {attrFields.other.map((f) => <option key={`field:${f}`} value={`field:${f}`}>{tr("Field: {name}", { name: fieldLabel(f) })}</option>)}
          </optgroup>}
        </select>
        {cfg.mode !== "medium" && cfg.mode !== "field" && <button data-btn-own="" type="button" onClick={() => setOpen((o) => !o)} style={linkBtn} aria-expanded={open}>{open ? tr("Fewer options") : tr("Options")}</button>}
      </label>
      {cfg.mode !== "medium" && cfg.mode !== "field" && open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, border: "1px solid var(--color-border)", borderRadius: 6, padding: 8 }}>
          {cfg.mode === "element" && (
            <label style={row}>{tr("Classes")}
              <select value={cfg.scheme} onChange={(e) => set({ scheme: e.target.value })} style={selStyle}>
                <option value="threshold">{tr("Saved threshold (Geochem > Thresholds)")}</option>
                <option value="percentile">{tr("Percentiles 50 / 75 / 90 / 95 / 98")}</option>
                <option value="custom">{tr("Custom")}</option>{/* TASKS.csv #4846 */}
              </select>
            </label>
          )}
          {cfg.mode === "element" && cfg.scheme === "custom" && result?.custom && <CustomClasses cfg={cfg} set={set} custom={result.custom} />}
          {cfg.mode === "hotspot" && (
            <>
              <label style={row}>{tr("Element")}
                <select value={cfg.symbol || ""} onChange={(e) => set({ symbol: e.target.value })} style={selStyle}>
                  <option value="">{tr("— choose —")}</option>
                  {surfaceElements.map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol}</option>)}
                </select>
              </label>
              <label style={row}>{acrossLabel(tr("Neighbours within (m)"))}<NumberInput min="1" step="10" value={cfg.hotRadius} onChange={(v) => set({ hotRadius: Math.max(1, v ?? 250) })} style={{ ...selStyle, width: 70 }} /></label>
              <div style={{ color: "var(--color-text-muted)" }}>{tr("A hot spot is high along with its neighbours, not a lone spike.") /* TASKS.csv #4846 — shortened (Less UI text) */}</div>
            </>
          )}
          {cfg.mode === "index" && (
            <>
              <label style={row}>{tr("Deposit type")}
                <select value={cfg.preset || ""} onChange={(e) => set({ preset: e.target.value || null, elements: null })} style={{ ...selStyle, flex: 1, minWidth: 0, maxWidth: 190 }} aria-label={tr("Deposit type")}>{/* flex / minWidth: TASKS.csv #2573 — it overflowed the pane */}
                  <option value="">{tr("Choose a deposit type…")}</option>
                  {PATHFINDER_PRESETS.map((p) => <option key={p.id} value={p.id}>{tr(p.label)}</option>)}
                </select>
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 8px" }} title={tr("Edit the suite after an orientation survey: pathfinders vary with cover, climate and weathering.")}>
                {[...new Set([...(preset?.elements || []), ...els])].map((sym) => (
                  <label key={sym} style={{ display: "flex", alignItems: "center", gap: 3, color: have.has(sym) ? "var(--color-text)" : "var(--color-text-disabled)" }}>
                    <input type="checkbox" checked={els.includes(sym)} disabled={!have.has(sym)} onChange={(e) => { const next = e.target.checked ? [...els, sym] : els.filter((x) => x !== sym); set({ elements: next.length ? next : null }); }} />{sym}
                  </label>
                ))}
              </div>
              {preset && <div style={{ color: "var(--color-text-muted)" }}>{preset.ref}</div>}
            </>
          )}
          {cfg.mode !== "hotspot" && <label style={row}>{tr("Populations")}
            <select value={cfg.groupBy || ""} onChange={(e) => set({ groupBy: e.target.value || null })} style={{ ...selStyle, maxWidth: 190 }}>
              <option value="">{cfg.mode === "element" && cfg.scheme === "threshold" ? tr("As saved with the threshold") : cfg.mode === "element" && cfg.scheme === "custom" ? tr("All samples") /* #4846 */ : tr("Sampling medium")}</option>
              {/* #1393 — the blank option IS 'Sampling medium' outside a saved threshold: not listed twice */}
              {gOpts.filter((o) => o.value !== "medium" || (cfg.mode === "element" && cfg.scheme === "threshold") || (cfg.mode === "element" && cfg.scheme === "custom") /* #4846 — its blank is All samples */).filter((o) => !(cfg.scheme === "custom" && o.value === "none") /* #4846 — the blank already is */).map((o) => <option key={o.value} value={o.value}>{o.kind === "column" ? tr("Column: {v}", { v: o.label }) : o.kind === "labmeta" ? tr("Lab column: {v}", { v: o.label }) /* #1828 */ : o.kind === "map" ? tr("Map: {v}", { v: o.label }) : tr(o.label)}</option>)}
            </select>
          </label>}
          {cfg.mode !== "hotspot" && <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={!!cfg.coherence} onChange={(e) => set({ coherence: e.target.checked })} />{tr("Mark isolated anomalies")}
          </label>}
          {cfg.mode !== "hotspot" && cfg.coherence && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", color: "var(--color-text-secondary)" }}>
              {tr("at least")}<NumberInput min="1" step="1" value={cfg.minNeighbours} onChange={(v) => set({ minNeighbours: Math.max(1, v ?? 1) })} style={{ ...selStyle, width: 46 }} />
              {tr("anomalous neighbours within")}<NumberInput min="1" step="10" value={cfg.radius} onChange={(v) => set({ radius: Math.max(1, v ?? 100) })} style={{ ...selStyle, width: 64 }} />m
            </div>
          )}
        </div>
      )}
      {result && (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ color: "var(--color-text-secondary)", lineHeight: 1.35 }}>{result.label}</div>
          {result.classes.map((c) => { // TASKS.csv #4261 (#4244) — a class is a button: click it to hide or show its samples
            const off = hiddenOf(cfg).has(c.label);
            return (
              <button data-btn-own="" key={c.label} type="button" aria-pressed={!off} title={tr("Hide / show")} onClick={() => set({ hiddenClasses: toggleHidden(cfg, c.label) })}
                style={{ display: "flex", alignItems: "center", gap: 5, color: "var(--color-text-secondary)", fontSize: "var(--font-size-xs)", background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", fontFamily: "inherit", opacity: off ? 0.45 : 1, textDecoration: off ? "line-through" : "none" }}>
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: c.color, flexShrink: 0 }} />{tr(c.label)}
              </button>
            );
          })}
          {result.notes.map((n) => <div key={n.text} style={{ color: "var(--color-warn-text)", fontSize: "var(--font-size-xs)", lineHeight: 1.35 }}>{tr(n.text, n.params)}</div>)}
          <button data-btn-own="" type="button" onClick={exportCsv} style={{ ...linkBtn, alignSelf: "flex-start" }}>{tr("Samples with classes (CSV)")}</button>{/* TASKS.csv #854 */}
        </div>
      )}
    </div>
  );
}
// TASKS.csv #4846 — Custom classes: the breaks of each population (all samples, or each of the chosen populations), typed in the element's
// unit and started from the percentile cuts; a colour per class. Kept in cfg.custom[symbol] ({ breaks: { [population]: [...] }, colours }).
function CustomClasses({ cfg, set, custom }) {
  const sym = cfg.symbol, own = cfg.custom?.[sym] || {};
  const save = (patch) => set({ custom: { ...(cfg.custom || {}), [sym]: { ...own, ...patch } } });
  const multi = custom.keys.length > 1 || custom.keys[0] !== ALL_SAMPLES;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {custom.keys.map((k) => (
        <BreaksBox key={k} label={multi ? String(k) : undefined} rowStyle={row} inputStyle={selStyle} breaks={custom.breaks[k] || []} onCommit={(b) => { const next = { ...(own.breaks || {}) }; if (b.length) next[k] = b; else delete next[k]; save({ breaks: next }); }} />
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
        <ClassColours colours={custom.colours} onPick={(i, c) => { const next = [...(own.colours || [])]; next[i] = c; save({ colours: next }); }} />
        {(own.breaks || own.colours) && <button data-btn-own="" type="button" onClick={() => set({ custom: { ...(cfg.custom || {}), [sym]: undefined } })} style={linkBtn}>{tr("Reset")}</button>}
      </div>
    </div>
  );
}
const selStyle = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "3px 5px", color: "var(--color-text)", fontSize: "var(--font-size-sm)", fontFamily: "inherit", minWidth: 0, maxWidth: "100%" }; // minWidth / maxWidth: TASKS.csv #4256 (2) — at Larger text the Colour by select ended 85 px past the sidebar
const row = { display: "flex", alignItems: "center", gap: 6, color: "var(--color-text-secondary)" };
const linkBtn = { background: "none", border: "none", padding: 0, color: "var(--color-accent-dark)", cursor: "pointer", fontSize: "var(--font-size-sm)", fontFamily: "inherit" };
