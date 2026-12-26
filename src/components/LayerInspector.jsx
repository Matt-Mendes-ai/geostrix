import BoldValue from "./BoldValue.jsx";
import React, { useMemo, useRef, useState } from "react";
import { X, Eye, EyeOff, Trash2 } from "./icons.js";
import { distinctValues } from "../lib/layers.js";
import { saveFile } from "../lib/desktop.js";
import { layerStylePayload, layerStyleEntries } from "../lib/tableExports.js"; // TASKS.csv #1083
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { backdropProps } from "../lib/modalStyles.js"; // TASKS.csv #387
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { categoryColor, categoryLabel } from "../lib/layers.js"; // TASKS.csv #1289
import { inspectorColumns, inspectorCell } from "../lib/inspectorColumns.js"; // TASKS.csv #1402
import { macrostratLithColours } from "../lib/macrostratColours.js"; // TASKS.csv #2005
import Papa from "papaparse";
import { codeDescriptions } from "../lib/codeDescriptions.js"; // TASKS.csv #1778
import CodeDictionaryTable from "./CodeDictionaryTable.jsx"; // TASKS.csv #2163
import { entriesInCodeOrder } from "../lib/legendCodeOrder.js"; // TASKS.csv #3296
import { openDataTable } from "../lib/dataTableRequests.js"; // TASKS.csv #3563
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { askConfirm } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx";
import { MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import { openHelp } from "../lib/help.js";

// TASKS.csv #123 — QGIS-specialist audit finding: "Themes save whole-view state per-project; there's
// no reusable style definition (color ramp + classification + symbol) that travels between projects
// or gets shared with a colleague." Scoped to categorical layers' legend (color + label per value) —
// the thing a geologist would actually want to standardize across properties (a company-standard
// lithology palette) — since numeric layers here don't have a user-editable classification to export
// in the first place (geotech/recovery/sg use fixed built-in colour ramps; only geophys_pts/voxel
// models have real user classification, already served by their own per-project stops, not a
// standalone reusable file). A plain JSON file, not tied to any one project or layer instance — the
// `layerKind` field is informational only (shown to the user on import), matching by VALUE, so a style
// saved from one project's Lithology legend applies to any other project's Lithology legend (or any
// other categorical layer, if the codes happen to line up) without requiring an exact layer match.
function exportLayerStyle(layerKey, meta, categories, legendOverride) {
  const payload = layerStylePayload(layerKey, meta, categories, legendOverride); // #1083 — in lib, round-trip tested
  saveFile({ suggestedName: `${meta.label.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}_style.json`, filters: [{ name: "GeoStrix style", extensions: ["json"] }], content: JSON.stringify(payload, null, 2) });
}

export default function LayerInspector({ layerKey, rows, meta, categoryFilter, numericRange, legendOverride, codeOrder = null, codeLabel = null, onToggleCategory, onSetRange, onSetColor, onSetLabel, onClose, onShowAll, onHideAll, onIsolate, onRemoveSource }) {
  useEscapeKey(onClose); // TASKS.csv #238
  useFocusTrap(); // TASKS.csv #238
  const [search, setSearch] = useState("");
  const [styleNotice, setStyleNotice] = useState(null);
  const [rightPane, setRightPane] = useState("rows"); // TASKS.csv #2163 — the rows, or the code dictionary
  // TASKS.csv #2005 — the lithology codes coloured like Macrostrat's lithologies (its list fetched once, when asked)
  const macrostratColours = async () => {
    setStyleNotice({ ok: true, text: tr("Asking Macrostrat for its lithology colours…") });
    try {
      const { fetchMacrostratLithologies } = await import("../lib/macrostratFetch.js");
      const liths = await fetchMacrostratLithologies();
      const desc = new Map();
      for (const r of rows) if (r?.description) { const m = desc.get(r.value) || new Map(); m.set(r.description, (m.get(r.description) || 0) + 1); desc.set(r.value, m); }
      const codes = categories.map(([value]) => ({ value, name: categoryLabel(legendOverride[value], meta, value), description: desc.has(value) ? [...desc.get(value)].sort((a, b) => b[1] - a[1])[0][0] : "" }));
      const hits = macrostratLithColours(codes, liths);
      hits.forEach((h) => onSetColor(h.value, h.color));
      setStyleNotice({ ok: true, text: tr("Coloured {n} of {total} codes like Macrostrat's lithologies (CC BY 4.0): {list}. The others keep their colours.", { n: hits.length, total: codes.length, list: hits.slice(0, 12).map((h) => `${h.value} → ${h.lith}`).join(", ") + (hits.length > 12 ? ", …" : "") }) });
    } catch (e) { setStyleNotice({ ok: false, ...failedNotice(tr("Couldn't fetch Macrostrat's lithologies."), e) }); }
  };
  const styleFileInput = useRef(null);
  const descFileInput = useRef(null); // TASKS.csv #1778
  // TASKS.csv #1233 / #1402 — the columns follow the data: Hole for every hole-based layer, description, intensity, percent
  const columns = useMemo(() => inspectorColumns(layerKey, rows), [layerKey, rows]);
  // TASKS.csv #3296 — by count, with the order set on a Layout legend (#3130) first: the 3D figure legend lists them the same way
  const categories = meta.numeric ? [] : entriesInCodeOrder(distinctValues(rows), codeOrder, codeLabel || ((v) => v));

  const importLayerStyle = async (file) => {
    setStyleNotice(null);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      let found;
      try { found = layerStyleEntries(payload, categories.map(([v]) => v)); } catch { throw new Error(tr("Not a GeoStrix style file (missing 'entries').")); } // #1083 — reader in lib
      found.apply.forEach(({ value, color, label }) => { if (color) onSetColor(value, color); if (label) onSetLabel(value, label); });
      const applied = found.apply.length;
      setStyleNotice({ ok: true, text: tr("Applied style to {applied} of {n} value(s) from \"{v}\"{v2}", { applied, n: Object.keys(payload.entries).length, v: payload.layerLabel || payload.layerKind || file.name, v2: applied < Object.keys(payload.entries).length ? tr(" — the rest don't appear in this layer's current data.") : "." }) });
    } catch (err) {
      setStyleNotice({ ok: false, text: tr("Couldn't load style file: {message}", { message: err.message }) });
    }
  };
  // TASKS.csv #1778 — a code -> description CSV sets the legend labels (the colours stay); every legend, section key and strip log reads them
  const importDescriptions = async (file) => {
    setStyleNotice(null);
    try {
      const parsed = Papa.parse(await file.text(), { skipEmptyLines: true });
      const found = codeDescriptions(parsed.data, categories.map(([v]) => v));
      found.apply.forEach(({ value, label }) => onSetLabel(value, label));
      const extra = found.unmatched.length ? " " + tr("{n} code(s) in the file are not in this layer: {codes}.", { n: found.unmatched.length, codes: found.unmatched.slice(0, 6).join(", ") + (found.unmatched.length > 6 ? "…" : "") }) : "";
      setStyleNotice({ ok: found.apply.length > 0, text: (found.apply.length ? tr("Labelled {applied} of {n} code(s) from \"{file}\"; their colours are kept.", { applied: found.apply.length, n: categories.length, file: file.name }) : tr("No code of this layer is in \"{file}\" (the first column, or a column named code, holds the codes).", { file: file.name })) + extra });
    } catch (err) {
      setStyleNotice({ ok: false, text: tr("Couldn't read the descriptions: {message}", { message: err.message }) });
    }
  };
  const searched = search ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(search.toLowerCase())) : rows;
  // TASKS.csv #63 — which source file(s) fed this layer, so a layer built from several CSVs (e.g.
  // litho.csv for one property plus another for a second) can have just one of them pulled back out
  // without clearing the whole layer. Older rows imported before _src was tracked show as "unlabeled".
  const sources = (() => {
    const counts = new Map();
    rows.forEach((r) => { const s = r._src || "(unlabeled — imported before this was tracked)"; counts.set(s, (counts.get(s) || 0) + 1); });
    return Array.from(counts.entries());
  })();

  return (
    <div style={overlay} {...backdropProps(onClose)}>
      <div style={panel} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div style={header}>
          <div style={{ fontSize: "var(--font-size-lg)", color: "var(--color-accent-dark)", fontWeight: 600 }}>{meta.label}</div>
          <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button data-btn-own="" type="button" className="ge-pane-close ge-pane-help" onClick={() => openHelp("colour-filter-holes")} aria-label={tr("Help")} title={tr("Help for this tool (F1, works offline)")}>?</button>
            <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} />
          </span>
        </div>
        <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
          <div style={{ width: 300, flexShrink: 0, borderInlineEnd: "1px solid var(--color-border)", padding: 14, overflowY: "auto", overflowX: "hidden" }}>
            <div style={label}>{meta.numeric ? tr("Range filter") : tr("Legend & filter")}</div>
            {meta.numeric ? (
              numericRange && (
                <div style={{ fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>
                  <div style={{ marginBottom: 8, color: "var(--color-text-secondary)", fontSize: "var(--font-size-sm)" }}>{tr("Only render rows with value in range:")}</div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <NumberInput value={numericRange.min} onChange={(v) => onSetRange({ ...numericRange, min: v ?? numericRange.min })} style={numInp} />
                    <span style={{ color: "var(--color-text-muted)" }}>–</span>
                    <NumberInput value={numericRange.max} onChange={(v) => onSetRange({ ...numericRange, max: v ?? numericRange.max })} style={numInp} />
                  </div>
                </div>
              )
            ) : (
              <>
                {/* Bulk show/hide (TASKS.csv #63) — the per-row eye icons already let you toggle one
                    category at a time, but "hide everything, then turn on just one" was tedious with
                    many categories (e.g. a dozen lithology codes). "Only" on each row does that in one
                    click; Show all/Hide all handle the common "reset" cases. */}
                <div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center" }}>
                  <button className="gs-btn gs-btn--sm" onClick={onShowAll}>{tr("Show all")}</button>
                  <button className="gs-btn gs-btn--sm" onClick={onHideAll}>{tr("Hide all")}</button>
                  <span className="ge-stat" style={{ marginInlineStart: "auto", fontSize: "var(--font-size-sm)" }}>{categories.length === 1 ? tr("1 code") : <BoldValue text={tr("{n} codes", { n: "\u0001" })} value={categories.length.toLocaleString()} />}</span>
                </div>
                {styleNotice && (
                  <div style={{ marginBottom: 10, padding: "6px 8px", background: styleNotice.ok ? "var(--color-bg-subtle)" : "var(--color-danger-bg)", border: `1px solid ${styleNotice.ok ? "var(--color-border)" : "var(--color-danger-border)"}`, borderRadius: 5, fontSize: "var(--font-size-sm)", color: styleNotice.ok ? "var(--color-text-secondary)" : "var(--color-danger-text)", lineHeight: 1.4 }}>
                    {styleNotice.more ? <PaneMsg msg={styleNotice} /> : styleNotice.text}
                  </div>
                )}
                {categories.map(([value, count]) => {
                  const hidden = categoryFilter.has(value);
                  const ov = legendOverride[value] || {};
                  const color = categoryColor(ov, meta, value); // #1289
                  const lbl = categoryLabel(ov, meta, value);
                  return (
                    <div key={value} style={{ marginBottom: 8, opacity: hidden ? 0.4 : 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onToggleCategory(value)} style={{ cursor: "pointer", color: hidden ? "var(--color-text-disabled)" : "var(--color-accent)", flexShrink: 0 }}>{hidden ? <EyeOff size={14} /> : <Eye size={14} />}</div>
                        <input type="color" value={toHex(color)} onChange={(e) => onSetColor(value, e.target.value)} style={{ width: 20, height: 20, padding: 0, border: "none", background: "none", cursor: "pointer", flexShrink: 0 }} />
                        <input value={lbl} onChange={(e) => onSetLabel(value, e.target.value)} style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", borderBottom: "1px solid var(--color-border)", color: "var(--color-text)", fontSize: "var(--font-size-base)", padding: "2px 0", fontFamily: "inherit" }} />
                        <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", flexShrink: 0 }}>{count}</span>
                        <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => onIsolate(value)} style={{ fontSize: "var(--font-size-xs)", color: "#6a9fd8", cursor: "pointer", flexShrink: 0, textDecoration: "underline" }}>{tr("only")}</span>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
            {sources.length > 1 && (
              <>
                <div style={{ ...label, marginTop: 16 }}>{tr("Sources ({sources} files)", { sources: sources.length })}</div>
                {sources.map(([src, count]) => (
                  <div key={src} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-sm)" }}>
                    <div style={{ flex: 1, minWidth: 0, color: "var(--color-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={src}>{src}</div>
                    <span style={{ color: "var(--color-text-muted)", flexShrink: 0 }}>{count}</span>
                    <Trash2 aria-label={tr("Remove the rows imported from \"{src}\"", { src })} title={tr("Remove the rows imported from \"{src}\"", { src })} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)", flexShrink: 0 }} onClick={async () => { if (await askConfirm(tr("Remove the {count} row(s) from \"{src}\"?", { count, src }))) onRemoveSource(src); }} />
                  </div>
                ))}
              </>
            )}
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div style={{ display: "flex", gap: 4, padding: "8px 14px 0", alignItems: "center" }}>
              {!meta.numeric && (
                <div role="tablist" style={{ display: "flex", gap: 4 }}>{/* TASKS.csv #2163 */}
                  {[["rows", tr("Rows")], ["dict", tr("Code dictionary")]].map(([k, text]) => (
                    <button data-btn-own="" key={k} role="tab" aria-selected={rightPane === k} onClick={() => setRightPane(k)} style={{ ...miniBtn, flex: "none", padding: "4px 10px", ...(rightPane === k ? { color: "var(--color-accent-dark)", borderColor: "var(--color-accent)" } : {}) }}>{text}</button>
                  ))}
                </div>
              )}
              <span className="ge-stat" style={{ marginInlineStart: "auto", fontSize: "var(--font-size-sm)" }}>{rows.length === 1 ? tr("1 row") : <BoldValue text={tr("{n} rows", { n: "\u0001" })} value={rows.length.toLocaleString()} />}</span>
            </div>
            {!meta.numeric && rightPane === "dict" ? <CodeDictionaryTable layerKey={layerKey} rows={rows} categories={categories} legendOverride={legendOverride} meta={meta} onSetLabel={onSetLabel} /> : <>
            <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--color-border)" }}>
              <input placeholder={tr("Search rows…")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "7px 10px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" }} />
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "0 14px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
                <thead><tr style={{ position: "sticky", top: 0, background: "var(--color-bg)" }}>{columns.map((c) => <th key={c.key} style={th}>{c.kept /* #3553: the file's own column name */ || /^[αβ%]$/.test(c.label) ? c.label : tr(c.label)}</th>)}</tr></thead>
                <tbody>
                  {searched.slice(0, 400).map((r, i) => (
                    <tr key={i} style={{ borderBottom: "1px solid var(--color-hover-bg)", opacity: !meta.numeric && categoryFilter.has(String(r.value)) ? 0.35 : 1 }}>
                      {columns.map((c) => { const text = inspectorCell(c, r); return <td key={c.key} style={c.wide ? { ...td, maxWidth: "26vw", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } : td} title={c.wide ? text : undefined}>{text}</td>; })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {searched.length > 400 && <div style={{ padding: "8px 0", color: "var(--color-text-muted)", fontSize: "var(--font-size-sm)" }}>{tr("Showing first 400 of {searched} matching rows.", { searched: searched.length })}</div>}
            </div>
            </>}
          </div>
        </div>
        {/* TASKS.csv #5779 — Close, the file actions under "⋯", and the whole table (#3563) as the one gold button */}
        <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "10px 16px", borderTop: "1px solid var(--color-border)" }}>
          <button type="button" className="gs-btn" style={{ width: 140 }} onClick={onClose}>{tr("Close")}</button>
          <span style={{ flex: 1 }} />
          {!meta.numeric && (
            <MoreMenu title={tr("More")}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }} onClick={(e) => { e.currentTarget.closest("details").open = false; }}>
                <button className="gs-btn gs-btn--sm" onClick={() => descFileInput.current.click()} title={tr("A table of codes and descriptions (CSV: the first two columns, or columns named code and description). Each code's label in legends, section keys and strip logs becomes its description; colours stay.")}>{tr("Descriptions from CSV…")}</button>{/* #1778 */}
                {layerKey === "litho" && <button className="gs-btn gs-btn--sm" onClick={macrostratColours} title={tr("Colour each code like Macrostrat's lithology of the same name (by its code, label or logged description; data CC BY 4.0). Unmatched codes keep their colour.")}>{tr("Macrostrat colours")}</button>}{/* TASKS.csv #2005 */}
                <button className="gs-btn gs-btn--sm" onClick={() => exportLayerStyle(layerKey, meta, categories, legendOverride)} title={tr("Save this legend's colours/labels as a reusable file")}>{tr("Export style")}</button>
                <button className="gs-btn gs-btn--sm" onClick={() => styleFileInput.current.click()} title={tr("Apply a previously-exported style file to this legend")}>{tr("Import style")}</button>
              </div>
            </MoreMenu>
          )}
          <input ref={styleFileInput} type="file" accept=".json" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; if (f) importLayerStyle(f); e.target.value = ""; }} />
          <input ref={descFileInput} type="file" accept=".csv,.txt,.tsv" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; if (f) importDescriptions(f); e.target.value = ""; }} />
          <button type="button" className="gs-btn gs-btn--primary" style={{ width: 220 }} onClick={() => { openDataTable({ source: layerKey }); onClose(); }} title={tr("Every row of this layer as a table to sort and filter")}>{tr("Open table")}</button>
        </div>
      </div>
    </div>
  );
}

function toHex(c) {
  if (c.startsWith("#")) return c;
  const m = c.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (m) return "#" + [1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, "0")).join("");
  try { const d = document.createElement("div"); d.style.color = c; document.body.appendChild(d); const rgb = getComputedStyle(d).color; document.body.removeChild(d); const mm = rgb.match(/\d+/g); return "#" + mm.slice(0, 3).map((v) => (+v).toString(16).padStart(2, "0")).join(""); } catch (_) { return "#888888"; }
}

const overlay = { position: "fixed", inset: 0, background: "rgba(8,10,14,0.7)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" };
const panel = { width: "min(max(1100px, 68vw), 95vw)", height: "min(88vh, 950px)", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden", fontFamily: "'Exo 2', system-ui, sans-serif" };
const header = { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid var(--color-border)" };
const label = { fontSize: "var(--font-size-sm)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-text-muted)", marginBottom: 8 };
const th = { textAlign: "start", padding: "6px 8px", color: "var(--color-text-muted)", fontWeight: 500, borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, background: "var(--color-bg)" };
const td = { padding: "5px 8px", color: "var(--color-text-strong)" };
const numInp = { width: 70, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 6px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const miniBtn = { flex: 1, padding: "5px 0", borderRadius: 5, fontSize: "var(--font-size-sm)", cursor: "pointer", border: "1px solid var(--color-border-light)", background: "var(--color-bg-subtle)", color: "var(--color-text-secondary)", fontFamily: "inherit" };
