// TASKS.csv #228 — surface geochemistry (soil/rock-chip/stream-sediment/talus-fines) sample import.
// Deliberately a separate, simpler modal rather than generalizing AssayImportModal: a surface sample
// is one row per sample with its own world x/y/z (no hole_id/from/to, no long-vs-wide analyte format
// real exports use for downhole assays) — the only things genuinely shared with the assay importer are
// the element-column auto-detection/unit-inference helpers (isElementColumn/inferUnit, both reused
// as-is from geochem.js) and this same left-column-mapping/right-element-checklist layout.
import { useStore } from "../lib/store.jsx"; // TASKS.csv #615
import React, { useMemo, useRef, useState } from "react"; // useRef: #1670; useMemo: #2728
import { X } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { inferUnit, ELEMENT_SYMBOLS, UNIT_ONLY_SYMBOLS, surfaceAttrLeftOut, SURFACE_ATTR_MAX_DISTINCT, oxideOfHeader, keepsOxide, parseAssayValue, columnDetectionLimit, minusOneList, LOI } from "../lib/geochem.js"; // left out: #2728; basis: #2627
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import SourceCrsField, { ownGridText } from "./SourceCrsField.jsx"; // TASKS.csv #600
import DegreesLine, { degreesAsked, degreesText } from "./DegreesLine.jsx"; // TASKS.csv #5593
import { degreesState } from "../lib/degreeCoords.js";
import { crsName } from "../lib/reproject.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { conversionsOver100 } from "../lib/assayReimport.js"; // TASKS.csv #3217
import { percentColumnsReadingPpm } from "../lib/percentAsPpm.js"; // TASKS.csv #4309 — the assay import's #3197 check
import AssayImportPercentNote from "./AssayImportPercentNote.jsx";
import { commonestMedium } from "../lib/surfaceMedium.js"; // TASKS.csv #3731
import { modalShown } from "../lib/shownName.js"; // TASKS.csv #4162
import { needsUnit, unitsNeeded, repointed, ounceOptions } from "../lib/assayCells.js"; // TASKS.csv #4673
import { unitHint } from "./AssayImportUnitHint.js";
import QcLabelAsk from "./QcLabelAsk.jsx";
import { unknownSampleTypes } from "../lib/assayQcColumns.js";
import { judgeColumn } from "../lib/suspectGrades.js"; // TASKS.csv #5568
import SuspectAsk, { codesHint } from "./SuspectAsk.jsx";
import AssayImportMinusOne from "./AssayImportMinusOne.jsx"; // TASKS.csv #5851
import BoldValue from "./BoldValue.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { qcRecordFromFileRow, parentColumn, firstOfDuplicatePairs, surfacePairRow } from "../lib/surfaceQaqc.js";
import { num } from "../lib/layersImport.js";

// TASKS.csv #845 — every stream program (Matt: "Do all stream programs"): moss mats, heavy-mineral concentrates, BLEG and
// stream waters are different measurements from active sediment and are kept as their own media (never ranked together)
export const SURFACE_MEDIA = ["soil", "rock chip", "stream sediment", "moss mat", "heavy mineral concentrate", "BLEG", "stream water", "talus fines", "other"];

export default function SurfaceImportModal({ modal, onChange, onCancel, onCommit, onJoinFile, projectEpsg, mineGrid = null }) { // onJoinFile: #1670; mineGrid: #2684 (lib/mineGrid.js mineSourceOf)
  const joinRef = useRef(null);
  const svStore = useStore(), crsUnset = svStore.project?.crsSet === false; // TASKS.csv #615
  // TASKS.csv #3217 (surface follow-up) — last time's choices said, and a conversion that would put readings over 100 % said before Import refuses it
  const svUnits = useMemo(() => Object.fromEntries((svStore.surfaceElements || []).map((e) => [e.symbol, e.unit])), [svStore.surfaceElements]);
  const svClashes = modal.elements.filter((e) => e.checked && svUnits[e.symbol] && svUnits[e.symbol] !== e.unit);
  const svClashKey = svClashes.map((e) => `${e.symbol}:${e.header}:${e.unit}`).join("|");
  const svOver = useMemo(() => conversionsOver100(modal.allRows || [], modal.elements.filter((e) => e.checked && svUnits[e.symbol] && svUnits[e.symbol] !== e.unit)), [modal.allRows, svClashKey, svUnits]); // svClashKey stands for the clashes
  const svLast = modal.elements.filter((e) => e.checked && e.asLastTime);
  // TASKS.csv #4309 — a surface file's _pct columns holding ppm went in as per cent with no word: the same check as the assay import (file and public-survey rows)
  const pctAsPpm = useMemo(() => percentColumnsReadingPpm(modal.allRows || [], modal.elements.filter((e) => e.checked)), [modal.allRows, modal.elements]);
  const checkedCount = modal.elements.filter((e) => e.checked).length;
  // TASKS.csv #2728 — the columns that will not be kept as sample attributes (too many different values), named before the import
  const leftOut = useMemo(() => surfaceAttrLeftOut(modal.headers, modal.allRows, modal.mapping, modal.elements, modal.attrExclude), [modal.headers, modal.allRows, modal.mapping, modal.elements, modal.attrExclude]);
  const unknownLabels = useMemo(() => (modal.mapping.qcType ? unknownSampleTypes((modal.allRows || []).map((r) => r[modal.mapping.qcType])) : []), [modal.allRows, modal.mapping.qcType]);
  // TASKS.csv #5568 — codes such as 9999: asked as the assay import does (#5531); each column judged once per file
  const judged = useMemo(() => new Map(), [modal.allRows]);
  const suspects = modal.elements.filter((e) => e.checked && e.symbol !== LOI).flatMap((e) => {
    let j = judged.get(e.header);
    if (!j) judged.set(e.header, (j = judgeColumn(modal.allRows || [], e.header)));
    return j.found.length ? [{ name: e.header, found: j.found }] : [];
  });
  const askSuspects = suspects.length > 0 && !modal.suspectMode;
  // TASKS.csv #5851 — the -1 cells of each column, counted once per file, as the assay import does
  const ones = useMemo(() => new Map(), [modal.allRows]);
  const minusOnes = minusOneList(modal.elements.filter((e) => e.checked && e.symbol !== LOI).map((e) => {
    let c = ones.get(e.header);
    if (!c) { const cells = (modal.allRows || []).map((r) => r[e.header]), n = cells.filter((x) => parseAssayValue(x) === -1).length; ones.set(e.header, (c = { n, dl: n ? columnDetectionLimit(cells) : null })); }
    return { symbol: e.symbol, ...c };
  }), modal.minusOne);
  const [addSymbol, setAddSymbol] = useState("");
  const [addHeader, setAddHeader] = useState("");

  // TASKS.csv #3731 — choosing the medium column moves the fallback medium to the commonest medium that column's own words give (a rock appendix's unread types stay rock chip, not
  // the soil it opened on), unless the fallback was picked by hand
  const setMapping = (key, col) => onChange({ ...modal, mapping: { ...modal.mapping, [key]: col }, ...(key === "medium" && !modal.defaultMediumPicked ? { defaultMedium: (col && commonestMedium((modal.allRows || []).map((r) => r[col]), SURFACE_MEDIA)) || modal.defaultMedium } : {}) });
  const toggleEl = (sym) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...e, checked: !e.checked } : e) });
  // unitChosen: #3217 — kept on the project's element, so the next import of the file opens with it; a change is the user's, not last time's
  const setUnit = (sym, unit) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...e, unit, unitChosen: true, asLastTime: e.asLastTime && e.unit === unit } : e) });
  const setHeader = (sym, header) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...repointed(e, header), asLastTime: e.asLastTime && e.header === header } : e) });
  const setUnits = (syms, unit) => onChange({ ...modal, elements: modal.elements.map((e) => syms.includes(e.symbol) ? { ...e, unit, unitChosen: true, asLastTime: e.asLastTime && e.unit === unit } : e) }); // #4309
  const removeEl = (sym) => onChange({ ...modal, elements: modal.elements.filter((e) => e.symbol !== sym) });
  const addElement = () => {
    const sym = addSymbol.trim();
    if (!sym || !addHeader) return;
    const unit = inferUnit(addHeader, sym);
    onChange({
      ...modal,
      elements: modal.elements.some((e) => e.symbol === sym)
        ? modal.elements.map((e) => e.symbol === sym ? { ...e, header: addHeader, checked: true } : e)
        : [...modal.elements, { symbol: sym, header: addHeader, unit, checked: true }],
    });
    setAddSymbol(""); setAddHeader("");
  };
  const setAll = (checked) => onChange({ ...modal, elements: modal.elements.map((e) => ({ ...e, checked })) });
  const setKeepOxide = (sym, keep) => onChange({ ...modal, elements: modal.elements.map((e) => (e.symbol === sym ? { ...e, keepOxide: keep } : e)) }); // TASKS.csv #2627

  const required = [["x", tr("Easting (X)")], ["y", tr("Northing (Y)")]]; // #606: Z is optional (missing -> placed on the terrain)

  // TASKS.csv #5779 (group 6, Matt 2026-12-26: "yes, build the Geochem surface tools as drawn") — one screen, as the assay import: the CRS and the counts, the columns
  // beside the elements, and why Import waits beside it. The long explanations are in the Help card
  const unmapped = required.filter(([key]) => !modal.mapping[key]).map(([, lbl]) => lbl);
  const needUnit = unitsNeeded(modal.elements); // #4673
  const degrees = degreesState({ project: svStore.project, rows: modal.allRows, mapping: modal.mapping, sourceEpsg: modal.sourceEpsg, metres: modal.degreesAreMetres }), askDegrees = degreesText(degrees); // TASKS.csv #5593
  const importPrimary = { label: tr(checkedCount === 1 ? "Import {checkedCount} element" : "Import {checkedCount} elements", { checkedCount }), onClick: onCommit, disabled: !modal.mapping.x || !modal.mapping.y || !!askDegrees || needUnit.length > 0 || askSuspects /* TASKS.csv #847 — Z is optional since #606 */ };
  // what holds Import, else what is worth a look before it (a conversion over 100 %, a _pct column holding ppm: #3217, #4309)
  const hint = askDegrees ? degreesAsked() : unmapped.length > 0 ? tr("Map the {cols} column(s) to import.", { cols: unmapped.join(", ") }) : needUnit.length > 0 ? unitHint(needUnit) : askSuspects ? codesHint() : svOver.length > 0 || pctAsPpm.length > 0 ? tr("One thing needs a look before you import.") : "";
  // the rows the import keeps apart as QC: by the QC type column, else by the medium column, as GeochemModule reads them (#842, #1794)
  const qcCol = modal.mapping.qcType || modal.mapping.medium;
  const qcRows = useMemo(() => (qcCol ? (modal.allRows || []).reduce((n, r) => { const type = String(r[qcCol] ?? "").trim(); return n + (type && qcRecordFromFileRow({ type, as: modal.typeAs?.[type], attrs: r }) ? 1 : 0); }, 0) - firstOfDuplicatePairs(modal.allRows, surfacePairRow(modal.mapping, parentColumn(modal.headers || Object.keys(modal.allRows?.[0] || {})), modal.typeAs, num)).size /* #5850 */ : 0), [modal.allRows, qcCol, modal.typeAs, modal.mapping, modal.headers]);
  const columns = (key, none, props = {}) => (
    <select value={modal.mapping[key] || ""} onChange={(e) => setMapping(key, e.target.value)} {...props} style={{ ...sel, flex: 1, minWidth: 0, width: "100%", ...props.style }}>
      <option value="">{none}</option>
      {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
    </select>
  );
  // TASKS.csv #2085 — what the file's own medium column holds, when it is not used
  const unusedMedium = () => {
    if (modal.mapping.medium) return null;
    const col = modal.headers.find((h) => /^(medium|sample_?medium|samp_?type|sample_?type|smpl_?medium)$/i.test(String(h).trim()));
    if (!col) return null;
    const counts = new Map();
    for (const r of modal.allRows || []) { const v = String(r[col] ?? "").trim(); if (v) counts.set(v, (counts.get(v) || 0) + 1); }
    if (!counts.size) return null;
    const list = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([v, n]) => `${v} ${n}`).join(", ");
    return <div style={warn}>{tr("The file's \"{col}\" column holds {list}; with no medium column chosen, every row is imported as {medium}.", { col, list, medium: modal.defaultMedium })}</div>;
  };
  const many = modal.elements.length > 24; // a long list scrolls by itself
  const link = (text, on, color) => <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setAll(on)} style={{ color, cursor: "pointer" }}>{text}</span>;

  const elementRow = (e) => (
    <div key={e.symbol} data-element={e.symbol} style={{ display: "flex", alignItems: "center", gap: 8, breakInside: "avoid", paddingBottom: 6 }}>
      <input type="checkbox" checked={e.checked} aria-label={e.symbol} onChange={() => toggleEl(e.symbol)} style={{ flexShrink: 0 }} />
      <span style={{ fontSize: "var(--font-size-base)", color: e.checked ? "var(--color-text)" : "var(--color-text-muted)", minWidth: 28, flexShrink: 0 }}>{e.symbol}</span>
      {e.n === 0 && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", flexShrink: 0 }} title={tr("This column is blank in every row of the file: left unticked so it does not appear in every element list.")}>{tr("no values")}</span>}{/* #1389 */}
      <select value={e.header} onChange={(ev) => setHeader(e.symbol, ev.target.value)} aria-label={tr("Column of {symbol}", { symbol: e.symbol })} style={{ ...small, flex: 1, minWidth: 0 }} title={tr("Which column this element's values come from")}>
        {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <select value={needsUnit(e) ? "" : e.unit} onChange={(ev) => setUnit(e.symbol, ev.target.value)} aria-label={tr("Unit of {symbol}", { symbol: e.symbol })} style={{ ...small, width: tr("ppm").length > 5 ? 110 : 76, flexShrink: 0 }}>
        {needsUnit(e) && <option value="" disabled>?</option>}
        <option value="ppm">{tr("ppm")}</option><option value="%">%</option><option value="ppb">{tr("ppb")}</option>{ounceOptions(e.symbol).map((u) => <option key={u}>{u}</option>)}
      </select>
      {oxideOfHeader(e.header) && ( /* TASKS.csv #2627 — the basis this oxide column is stored in, as the drill import (#2487) */
        <select value={keepsOxide(e) ? "oxide" : "element"} onChange={(ev) => setKeepOxide(e.symbol, ev.target.value === "oxide")} aria-label={tr("Basis of {symbol}", { symbol: e.symbol })} style={{ ...small, fontSize: "var(--font-size-xs)", padding: "1px 3px", flexShrink: 0 }}>
          <option value="oxide">{tr("as {v}", { v: oxideOfHeader(e.header).oxide })}</option><option value="element">{tr("as {v}", { v: e.symbol })}</option>
        </select>
      )}
      <X role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} onClick={() => removeEl(e.symbol)} title={tr("Remove this element mapping")} aria-label={tr("Remove the {symbol} mapping", { symbol: e.symbol })} />
    </div>
  );

  const screen = () => (
    <div data-surface-import="" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 11, color: "var(--color-text)" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "0 1 auto", minWidth: "min(340px, 100%)", maxWidth: 560 }}>
          {/* TASKS.csv #600 — reprojected into the project CRS on import, like collars */}
          <SourceCrsField
            value={modal.sourceEpsg || ""} onChange={(c) => onChange({ ...modal, sourceEpsg: c === "" ? "" : String(c), sourceEpsgFrom: null })} mineGrid={mineGrid}
            defaultText={ownGridText(svStore.project) || (crsUnset ? tr("No project CRS yet: pick these coordinates' CRS, or GeoStrix asks on import") : tr("Same as project — {v}", { v: crsName(projectEpsg) || tr("EPSG:{v}", { v: projectEpsg ?? "?" }) }))}
          />
          {/* a CRS read from the file is a guess the import reprojects with: said in one line */}
          {modal.sourceEpsgFrom === "(own CRS)" ? ( /* TASKS.csv #2016 — from the shapefile's .prj / the GeoPackage's SRS */
            <div style={{ ...warn, marginTop: -8 }}>{tr("From the file's own CRS (.prj or GeoPackage SRS), reprojected on import: check it.")}</div>
          ) : modal.sourceEpsgFrom && (
            <div style={{ ...warn, marginTop: -8 }}>{tr("From the file's \"{sourceEpsgFrom}\" column, reprojected on import: check it.", { sourceEpsgFrom: modal.sourceEpsgFrom })}</div>
          )}
        </div>
        <span style={{ flex: 1 }} />
        <span className="ge-stat" style={{ fontSize: "var(--font-size-sm)" }}><BoldValue text={tr("Rows {n}", { n: "\u0001" })} value={(modal.allRows || []).length.toLocaleString()} /></span>
        {qcRows > 0 && <span className="ge-stat" data-qc-rows="" style={{ fontSize: "var(--font-size-sm)" }}><BoldValue text={tr("QC rows {n}", { n: "\u0001" })} value={qcRows.toLocaleString()} /></span>}
      </div>
      <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 270px", maxWidth: 345, display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={head}>{tr("Column mapping")}</div>
          {required.map(([key, lbl]) => <Row key={key} label={lbl} needed>{columns(key, tr("— none —"), { style: { borderColor: modal.mapping[key] ? "var(--color-border)" : "var(--color-danger-border-strong)" } })}</Row>)}
          <DegreesLine state={degrees} epsg={modal.sourceEpsg} onDegrees={() => onChange({ ...modal, sourceEpsg: "4326", sourceEpsgFrom: null })} onMetres={() => onChange({ ...modal, degreesAreMetres: true, ...(degrees === "untied" ? { sourceEpsg: "", sourceEpsgFrom: null } : {}) /* #5994 */ })} />{/* #5593 */}
          <Row label={tr("Elevation (Z)")} title={tr("Optional. Samples with no elevation (blank, or a column that is 0 on every row) are placed on the terrain in the 3D view.")}>{columns("z", tr("— none: place on the terrain —"))}</Row>
          <Row label={tr("Sample ID")}>{columns("sample_id", tr("— none —"))}</Row>
          {/* TASKS.csv #1670 (review #1646, Kodiak) — a soil program's field sheet and assay sheet, joined here by sample ID */}
          {onJoinFile && <div style={{ marginInlineStart: 112 }}>
            <button type="button" onClick={() => joinRef.current?.click()} className="gs-btn gs-btn--sm" title={tr("For data in two files (a field sheet and the lab's assays): the other file's columns are added to these rows where sample IDs match.")}>{tr("Add columns from another file…")}</button>
            <input ref={joinRef} type="file" accept=".csv,.txt,.xlsx,.xls" style={{ display: "none" }} aria-label={tr("File to join by sample ID")} onChange={(e) => { const f = e.target.files[0]; if (f) onJoinFile(f); e.target.value = ""; }} />
            {modal.joinNote && <div role="status" style={{ ...note, marginTop: 4, color: modal.joinNote.warn ? "var(--color-warn-text)" : "var(--color-text-muted)" }}>{modal.joinNote.text}</div>}
          </div>}
          <Row label={tr("Medium")}>{columns("medium", tr("— column, if present —"))}</Row>
          <Row label={tr("where blank")} muted><select value={modal.defaultMedium} onChange={(e) => onChange({ ...modal, defaultMedium: e.target.value, defaultMediumPicked: true })} style={{ ...sel, width: 180, maxWidth: "100%" }} title={tr("Used for every row when no medium column is mapped, or a row's medium value doesn't match anything recognized")}>
            {SURFACE_MEDIA.map((m) => <option key={m} value={m}>{tr(m)}</option>)}
          </select></Row>
          {unusedMedium()}
          {/* TASKS.csv #1794 (review #1646, Kodiak) — the QC type apart from the medium: REG / DUP / STD / BLK / Control mark inserts, not media */}
          <Row label={tr("QC type")} title={tr("The column marking standards, blanks and duplicates (REG / DUP / STD / BLK / Control ...): those rows go to Surface QAQC and are not drawn as samples. On none, these labels are read from the medium column.")}>{columns("qcType", tr("— none —"))}</Row>
          <QcLabelAsk labels={unknownLabels} value={modal.typeAs} onChange={(typeAs) => onChange({ ...modal, typeAs })} sel={sel} />
          {/* #2728 — the columns left out are dropped: said where the columns are chosen */}
          {leftOut.length > 0 && <div style={warn} title={leftOut.join(", ")}>{tr("Not kept as attributes (over {max} different values): {list}", { max: SURFACE_ATTR_MAX_DISTINCT, list: leftOut.length > 8 ? `${leftOut.slice(0, 8).join(", ")} …` : leftOut.join(", ") })}</div>}
        </div>
        <div style={{ flex: "2 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={{ ...head, display: "flex", gap: 12 }}>
            <span>{tr("Elements ({checkedCount} of {elements})", { checkedCount, elements: modal.elements.length })}</span><span style={{ flex: 1 }} />
            {link(tr("All"), true, "var(--color-accent-dark)")}{link(tr("None"), false, "var(--color-text-secondary)")}
          </div>
          {svLast.length > 0 && ( /* TASKS.csv #3217 */
            <div role="status" style={note}>{tr("As last time in this project: {list}.", { list: svLast.slice(0, 12).map((e) => `${e.symbol} ${e.header} (${e.unit})`).join(", ") + (svLast.length > 12 ? ", …" : "") })}</div>
          )}
          {svOver.length > 0 && ( /* TASKS.csv #3217 */
            <div role="alert" style={{ ...note, color: "var(--color-danger-fg)" }}>{tr("Converting {list} would put readings over 100 %: set their unit to the one the column is in, or Import will refuse them.", { list: svOver.map((b) => `${b.header} (${b.unit})`).join(", ") })}</div>
          )}
          <AssayImportPercentNote list={pctAsPpm} onUse={(syms) => setUnits(syms, "ppm")} />
          <SuspectAsk suspects={suspects} value={modal.suspectMode} onChange={(v) => onChange({ ...modal, suspectMode: v })} style={note} />
          <AssayImportMinusOne list={minusOnes} onChange={(sym, v) => onChange({ ...modal, minusOne: { ...modal.minusOne, [sym]: v } })} style={note} />
          <div style={many ? { maxHeight: "46vh", overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6, padding: "8px 8px 2px" } : undefined}>
            <div style={{ columnCount: 2, columnWidth: modal.elements.some((e) => oxideOfHeader(e.header)) ? 300 : 240, columnGap: 22 }}>{/* two columns at 1024; an oxide's basis box needs the width */}{modal.elements.map(elementRow)}</div>
            {modal.elements.length === 0 && <div style={{ ...note, color: "var(--color-text-muted)", paddingBottom: 6 }}>{tr("No element columns recognized — add one manually below.")}</div>}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              list="geostrix-element-symbols-surface" value={addSymbol} onChange={(ev) => setAddSymbol(ev.target.value)}
              placeholder={tr("Symbol (e.g. Cu)")} style={{ ...small, width: 130, boxSizing: "border-box" }}
            />
            <datalist id="geostrix-element-symbols-surface">
              {[...ELEMENT_SYMBOLS, ...UNIT_ONLY_SYMBOLS /* #3129 — C, N by hand */].map((s) => <option key={s} value={s} />)}
            </datalist>
            <select value={addHeader} onChange={(ev) => setAddHeader(ev.target.value)} aria-label={tr("Column")} style={{ ...small, flex: 1, minWidth: 0 }}>
              <option value="">{tr("— pick the source column —")}</option>
              {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
            <button type="button" onClick={addElement} disabled={!addSymbol.trim() || !addHeader} className="gs-btn gs-btn--sm">{tr("Add")}</button>
          </div>
        </div>
      </div>
    </div>
  );
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Surface samples")}</summary>
      <div style={note}>{tr("Add columns from another file joins them by sample ID.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("A column with more than {max} different values that is not a note or an id is not kept as a sample attribute.", { max: SURFACE_ATTR_MAX_DISTINCT })}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Samples are reprojected into the project CRS on import. A CRS read from the file (its .prj, GeoPackage SRS or a CRS column) is a guess: check it.")}</div>
      <div style={{ ...note, margin: "6px 0" }}>{tr("Elements marked as last time take the column and unit chosen at this project's last surface import; change any of them in the list.")}</div>
      <DialogHelpCard page="import-surface-samples" lines={[]} />
    </details>
  );
  const heading = tr("Import surface samples: {fileName}", { fileName: modalShown(modal) }) /* #4162 */;
  return <StepDialog asks title={heading} onClose={onCancel} steps={[{ key: "import", label: heading, primary: importPrimary, hint, render: screen }]} at={0} onAt={() => {}} inlineHint help={help} width="min(1080px, 95vw)" />;
}

// one mapping: its name, and the choice beside it
function Row({ label, title, needed = false, muted = false, children }) {
  return (
    <label title={title} style={{ display: "grid", gridTemplateColumns: "104px minmax(0, 1fr)", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: "var(--font-size-base)", color: muted ? "var(--color-text-muted)" : "var(--color-text)" }}>{label}{needed && <span aria-hidden="true" style={{ color: "var(--color-danger-solid)" }}> *</span>}</span>{children}
    </label>
  );
}

const head = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" };
const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
const warn = { ...note, color: "var(--color-warn-text)" };
const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const small = { ...sel, padding: "4px 6px", fontSize: "var(--font-size-sm)" };
