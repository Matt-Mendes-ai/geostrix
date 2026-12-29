import React, { useEffect, useMemo, useState } from "react";
import { X } from "./icons.js";
import { percentColumnsReadingPpm, ppmColumnsReadingPpb } from "../lib/percentAsPpm.js"; // TASKS.csv #3197; ppb: #3294
import AssayImportPercentNote from "./AssayImportPercentNote.jsx"; // TASKS.csv #4309 — the line shared with the surface import
import { conversionsOver100 } from "../lib/assayReimport.js"; // TASKS.csv #3217
import { isElementColumn, inferUnit, ELEMENT_SYMBOLS, UNIT_ONLY_SYMBOLS, unitAssumed, repeatColumns, numberedRepeatCandidates, oxideOfHeader, keepsOxide, importStoreUnit, oxidesOver100, minusOneList, LOI } from "../lib/geochem.js"; // LOI: #2887; // importStoreUnit, oxidesOver100: #2490 // numberedRepeatCandidates: #2350 // repeatColumns: #2194; oxide basis: #2487
import { scanAssayColumns, negativeSummary, zeroCount, blankCount, minusOneOf } from "../lib/assayColumnScan.js"; // TASKS.csv #2164
import { longMinusOnes } from "../lib/longAssays.js"; // TASKS.csv #5851
import AssayImportMinusOne from "./AssayImportMinusOne.jsx";
import { suspectSummary } from "../lib/suspectGrades.js"; // TASKS.csv #5531
import SuspectAsk, { codesHint } from "./SuspectAsk.jsx";
import StepDialog from "./StepDialog.jsx";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5285, #5214
import { Field, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import BoldValue from "./BoldValue.jsx";
import RowsOf from "./RowsOf.jsx";
import { defaultRowFilter } from "../lib/importRowFilter.js";
import { assayRowsComing } from "../lib/importRowsGeochem.js"; // TASKS.csv #6033
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { assayUnitPlan, unitLine, unitChoices } from "../lib/headerUnits.js"; // TASKS.csv #5400
import { inFeet } from "../lib/metreUnits.js";
import { pointReadings } from "../lib/pxrfPoints.js"; // TASKS.csv #1653
import { pxrfSignature } from "../lib/pxrfSignature.js"; // TASKS.csv #2198
import RowFilterBox from "./RowFilterBox.jsx"; // TASKS.csv #2391 — the row filter of the drillhole import (#2330), here too
import DialogHelpCard from "./DialogHelpCard.jsx"; // TASKS.csv #4070 — the dialog's ? card
import { assayTextColumns, assayUsedColumns, chosenExtraColumns, emptyColumn } from "../lib/assayExtraFields.js"; // TASKS.csv #3728
import { otherNumericColumns, customAssayEntry, nameAndUnit } from "../lib/assayOtherColumns.js"; // TASKS.csv #3923
import { modalShown } from "../lib/shownName.js"; // TASKS.csv #4162
import { needsUnit, unitsNeeded, repointed, ounceOptions } from "../lib/assayCells.js"; // TASKS.csv #4673
import { unitHint, depthHintText } from "./AssayImportUnitHint.js";
import { depthUnitOf } from "../lib/depthUnitHint.js"; // TASKS.csv #5750
import QcLabelAsk from "./QcLabelAsk.jsx";
import { qcFields, unknownSampleTypes } from "../lib/assayQcColumns.js";

const Z_IMPORT = 62; // TASKS.csv #3688 / #4073 — as the column matching's: above the other dialogs (60), below the CRS question (64)

export default function AssayImportModal({ modal, onChange, onCancel, onCommit, onQcLinks = null, existingUnits = {}, collars = [] }) { // onQcLinks: TASKS.csv #3409
  // TASKS.csv #2037 — the columns an interval import cannot do without (a long file also needs its analyte and value columns)
  const unmapped = [["hole_id", tr("Hole ID")], ["from", tr("From")], ["to", tr("To")], ...(modal.format === "long" ? [["analyte", tr("Analyte")], ["value", tr("Value")]] : [])].filter(([k]) => !modal.mapping?.[k]).map(([, label]) => label);
  const labLike = modal.isPxrf ? pxrfSignature(modal.headers || []) : null; // #2198 — a lab file on the pXRF button
  const checkedCount = modal.elements.filter((e) => e.checked).length;
  // TASKS.csv #3728 — the text columns kept with each sample (Zone, Target): offered, the groupable ones ticked
  const unknownLabels = useMemo(() => (modal.qc?.sample_type ? unknownSampleTypes((modal.allRows || []).map((r) => qcFields(r, modal.qc).sample_type)) : []), [modal.allRows, modal.qc]);
  const extraOffer = useMemo(() => assayTextColumns(modal.headers || [], modal.allRows || [], assayUsedColumns(modal.mapping, modal.qc, modal.elements)), [modal.headers, modal.allRows, modal.mapping, modal.qc, modal.elements]);
  const extraTicked = chosenExtraColumns(modal, extraOffer);
  const holeEmpty = useMemo(() => emptyColumn(modal.allRows, modal.mapping?.hole_id), [modal.allRows, modal.mapping?.hole_id]); // TASKS.csv #4195
  // TASKS.csv #3923 — the numeric columns that are not chemical elements (AuEq_gpt, TREO_ppm ...): offered as assays of their own, kept as supplied
  const others = useMemo(() => (modal.format === "wide" ? otherNumericColumns(modal.headers || [], modal.allRows || [], assayUsedColumns(modal.mapping, modal.qc, modal.elements)) : []), [modal.format, modal.headers, modal.allRows, modal.mapping, modal.qc, modal.elements]);
  const [showOthers, setShowOthers] = useState(null); // null: open when the file has an equivalent or a total, else closed
  const othersOpen = showOthers ?? others.some((c) => c.kind);
  const takenNames = () => [...ELEMENT_SYMBOLS, ...UNIT_ONLY_SYMBOLS, ...modal.elements.map((e) => e.symbol), ...Object.keys(existingUnits || {})];
  const addOthers = (cols) => { const taken = takenNames(), made = []; for (const c of cols) { const e = customAssayEntry(c, modal.allRows, taken); taken.push(e.symbol); made.push(e); } if (made.length) onChange({ ...modal, elements: [...modal.elements, ...made] }); };
  // TASKS.csv #333 — count negative numbers in the columns being imported, so the user decides what they mean before they become grades;
  // #1677 exact zeros; #502 empty cells. TASKS.csv #2164 — one chunked pass over the rows for every candidate column (assayColumnScan.js),
  // so a 590,000-row file no longer freezes the window before the dialog paints; ticking an element re-sums per-column results (#583).
  const scanHeaders = modal.format === "long" ? [modal.mapping.value].filter(Boolean) : [...new Set(modal.elements.map((e) => e.header).filter(Boolean))];
  const scanKey = scanHeaders.join("\u0001");
  const [scan, setScan] = useState(null);
  const [scanPct, setScanPct] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setScan(null); setScanPct(0);
    scanAssayColumns(modal.allRows || [], scanHeaders, { group: modal.format === "long" ? modal.mapping.analyte : null /* #5531 */, onProgress: (f) => { if (!cancelled) setScanPct(f); }, isCancelled: () => cancelled })
      .then((st) => { if (!cancelled && st) setScan(st); });
    return () => { cancelled = true; };
  }, [modal.allRows, scanKey, modal.mapping.analyte]); // scanKey stands for scanHeaders
  const importedHeaders = modal.format === "long" ? [modal.mapping.value] : modal.elements.filter((e) => e.checked).map((e) => e.header);
  const NONE = { codes: 0, sentinels: 0, over: 0, overCols: [], overAny: 0 };
  // #1648 — over-limit codes are counted apart, and fall back into the other two when the user turns their reading off
  // TASKS.csv #2887 (WA iron review) — the questions about negative and zero values are about assays: an LOI column's negatives are gains on
  // ignition and its -10s no-data codes, read by its own rule (geochem.js readLoiCell), so they are not counted here ('69 negative values …
  // Assays can't be negative' counted the two LOI columns)
  const codeHeaders = modal.format === "long" ? importedHeaders : modal.elements.filter((e) => e.checked && e.symbol !== LOI).map((e) => e.header);
  const negatives = scan ? negativeSummary(scan, codeHeaders, modal.overLimitCodes !== false) : NONE;
  const zeros = scan ? zeroCount(scan, codeHeaders) : 0;
  // TASKS.csv #5851 — the -1 cells, by element: how many, and how each column's are read
  const longOnes = useMemo(() => (modal.format === "long" && scan?.get(modal.mapping.value)?.minus1 ? longMinusOnes(modal.allRows || [], modal.headers, modal.mapping, modal.selectedMethod, modal.elements.filter((e) => e.checked).map((e) => e.symbol)) : []), [scan, modal.format, modal.allRows, modal.headers, modal.mapping, modal.selectedMethod, modal.elements]);
  const minusOnes = !scan || modal.negativeMode === "missing" ? [] : minusOneList(modal.format === "long" ? longOnes : modal.elements.filter((e) => e.checked && e.symbol !== LOI).map((e) => ({ symbol: e.symbol, ...minusOneOf(scan, e.header) })), modal.minusOne);
  // TASKS.csv #5531 — codes like 9999 among the grades: asked, and Import waits for the answer
  const suspects = useMemo(() => (scan ? suspectSummary(scan, codeHeaders, (a) => modal.elements.some((e) => e.checked && e.symbol === isElementColumn(a))) : []), [scan, codeHeaders.join("\u0001"), modal.elements]);
  const askSuspects = suspects.length > 0 && !modal.suspectMode;
  const blanks = useMemo(() => (scan ? blankCount(scan, importedHeaders, { long: modal.format === "long" }) : 0), [scan, importedHeaders.join("\u0001"), modal.format]);
  // TASKS.csv #334 — elements already in the project under a different unit get converted on import.
  // #2490 — against the unit the import will actually store (an oxide column's own basis), not the box's raw text
  const unitClashes = modal.elements.filter((e) => e.checked && existingUnits[e.symbol] && existingUnits[e.symbol] !== importStoreUnit(e));
  // TASKS.csv #3217 — a conversion that would put readings over 100 %: refused at Import, said here first
  const clashKey = unitClashes.map((e) => `${e.symbol}:${e.header}:${e.unit}`).join("|");
  const clashOver = useMemo(() => (modal.format === "wide" ? conversionsOver100(modal.allRows || [], modal.elements.filter((e) => e.checked && existingUnits[e.symbol] && existingUnits[e.symbol] !== importStoreUnit(e))) : []), [modal.format, modal.allRows, clashKey]); // clashKey stands for the clashes
  const lastTime = modal.elements.filter((e) => e.checked && e.asLastTime); // #3217 — seeded from the project
  // TASKS.csv #3197 — per-cent columns whose values run far past 100 (median over 100: ppm under a _pct name), said here, where the unit menu is
  const pctAsPpm = useMemo(() => (modal.format === "wide" ? percentColumnsReadingPpm(modal.allRows || [], modal.elements.filter((e) => e.checked)) : []), [modal.format, modal.allRows, modal.elements]);
  const ppmAsPpb = useMemo(() => (modal.format === "wide" ? ppmColumnsReadingPpb(modal.allRows || [], modal.elements.filter((e) => e.checked)) : []), [modal.format, modal.allRows, modal.elements]); // #3294
  const over100 = useMemo(() => (modal.format === "wide" ? oxidesOver100(modal.allRows || [], modal.elements.filter((e) => e.checked), modal.mapping || {}) : []), [modal.format, modal.allRows, modal.elements, modal.mapping]); // #2490
  // TASKS.csv #210 — manual "add a column the auto-detector missed" control, wide format only (long
  // format's elements come from distinct analyte VALUES in one column, not headers — a different,
  // already-complete picker via the method/analyte dropdowns above).
  const [addSymbol, setAddSymbol] = useState("");
  // TASKS.csv #2765 (split from #2356) — a 60-element suite: a filter over the element list (symbol or column name)
  const [elFilter, setElFilter] = useState("");
  const shownEls = useMemo(() => { const f = elFilter.trim().toLowerCase(); return f ? modal.elements.filter((e) => e.symbol.toLowerCase().includes(f) || String(e.header || "").toLowerCase().includes(f)) : modal.elements; }, [modal.elements, elFilter]);
  const [addHeader, setAddHeader] = useState("");

  const setMapping = (key, col) => onChange({ ...modal, mapping: { ...modal.mapping, [key]: col } });
  const pts = useMemo(() => (modal.isPxrf ? pointReadings(modal.allRows || [], modal.headers, modal.mapping) : { allPoints: false }), [modal.isPxrf, modal.allRows, modal.headers, modal.mapping]); // #1653
  // TASKS.csv #2350 — numbered repeat candidates of the ticked elements (from the file's values)
  const checkedKey = modal.elements.filter((e) => e.checked).map((e) => `${e.symbol}:${e.header}`).join("|");
  const numbered = useMemo(() => (modal.format === "long" ? [] : numberedRepeatCandidates(modal.headers || [], modal.allRows || [], modal.elements.filter((e) => e.checked))), [modal.format, modal.headers, modal.allRows, checkedKey]);
  const toggleEl = (sym) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...e, checked: !e.checked } : e) });
  const setUnit = (sym, unit) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...e, unit, unitChosen: true, asLastTime: e.asLastTime && e.unit === unit } : e) }); // unitChosen: #718; asLastTime: #3217 (a change is the user's, not last time's)
  const setUnits = (syms, unit) => onChange({ ...modal, elements: modal.elements.map((e) => syms.includes(e.symbol) ? { ...e, unit, unitChosen: true, asLastTime: e.asLastTime && e.unit === unit } : e) }); // #3197
  const setCustomUnit = (sym, v) => onChange({ ...modal, elements: modal.elements.map((e) => { if (e.symbol !== sym) return e; const { unitLabel, ...rest } = e; return { ...rest, unit: v === "g/t" ? "ppm" : v, ...(v === "g/t" ? { unitLabel: "g/t" } : {}), unitChosen: true }; }) }); // #3923 — g/t is ppm, kept as typed
  const setKeepOxide = (sym, keep) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...e, keepOxide: keep } : e) }); // #2487
  const setAllOxide = (keep) => onChange({ ...modal, elements: modal.elements.map((e) => (oxideOfHeader(e.header) ? { ...e, keepOxide: keep } : e)) }); // #2888 — every oxide column at once
  // TASKS.csv #2487 — the oxide columns and the basis each will be stored in, said before the commit
  const oxideEls = modal.format === "wide" ? modal.elements.filter((e) => e.checked && oxideOfHeader(e.header)) : [];
  const keptOx = oxideEls.filter(keepsOxide).map((e) => oxideOfHeader(e.header).oxide), storedOx = oxideEls.filter((e) => !keepsOxide(e)).map((e) => `${oxideOfHeader(e.header).oxide} → ${e.symbol}`);
  // TASKS.csv #718 — a unit the header did not state, until the user picks one
  const assumedTag = (e) => (!e.unitChosen && unitAssumed(e.header) ? <span key="a" title={tr("\"{header}\" does not say its unit, so {unit} was assumed from the element. Check it against the lab certificate.", { header: e.header, unit: e.unit })} style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", fontStyle: "italic", flexShrink: 0 }}>{tr("assumed")}</span> : null);
  // TASKS.csv #210 — lets the user repoint an auto-detected (or manually added) element at a
  // DIFFERENT raw column, e.g. when a file has both "Ag_XRF_Corrected_ppm_D" and "Ag_pXRF_ppm" and
  // the auto-picked one isn't the one they want. commitAssayImport already reads `values[e.symbol]`
  // from `r[e.header]`, so changing header here is the entire fix — no other wiring needed.
  const setHeader = (sym, header) => onChange({ ...modal, elements: modal.elements.map((e) => e.symbol === sym ? { ...repointed(e, header), asLastTime: e.asLastTime && e.header === header } : e) }); // asLastTime: #3217; the column's unit: #4673
  const removeEl = (sym) => onChange({ ...modal, elements: modal.elements.filter((e) => e.symbol !== sym) });
  const addElement = () => {
    const sym = addSymbol.trim();
    if (!sym || !addHeader) return;
    // TASKS.csv #3923 — a name that is not a chemical element (AuEq, TREO): the unit as the column's name gives it (g/t stays g/t), kept as supplied
    const custom = !ELEMENT_SYMBOLS.includes(sym) && !UNIT_ONLY_SYMBOLS.includes(sym) && !modal.elements.some((e) => e.symbol === sym), nu = custom ? nameAndUnit(addHeader) : null;
    const unit = nu ? nu.unit : inferUnit(addHeader, sym);
    onChange({
      ...modal,
      elements: modal.elements.some((e) => e.symbol === sym)
        ? modal.elements.map((e) => e.symbol === sym ? { ...e, header: addHeader, checked: true } : e)
        : [...modal.elements, { symbol: sym, header: addHeader, unit, checked: true, ...(nu ? { custom: true, asSupplied: true, ...(nu.unitLabel ? { unitLabel: nu.unitLabel } : {}) } : {}) }],
    });
    setAddSymbol(""); setAddHeader("");
  };
  const setAll = (checked) => onChange({ ...modal, elements: modal.elements.map((e) => ({ ...e, checked })) });
  const setMethod = (method) => {
    const analytes = Array.from(new Set(modal.allRows.filter((r) => !modal.mapping.method || r[modal.mapping.method] === method).map((r) => r[modal.mapping.analyte]).filter(Boolean)));
    const prev = new Map(modal.elements.map((e) => [e.symbol, e.checked]));
    const elements = analytes.filter(isElementColumn).map((sym) => ({ symbol: sym, header: sym, unit: inferUnit(sym, sym), checked: prev.has(sym) ? prev.get(sym) : true }));
    onChange({ ...modal, selectedMethod: method, elements });
  };

  // TASKS.csv #5779 — one screen, as drawn and approved (it was three steps, #4073): the columns, the elements and every question about the values are in sight.
  // Import is the gold primary: Enter accepts the guesses (#3533)
  const needUnit = unitsNeeded(modal.elements); // #4673
  // TASKS.csv #5400 — feet or metres for From / To: the person's choice, else what the headers say; a feet CRS with a silent header is asked
    const depthHint = useMemo(() => depthUnitOf("assay", modal.mapping, modal.allRows, collars), [modal.mapping, modal.allRows, collars]); // #5750
  const units = assayUnitPlan(modal, inFeet(), depthHint), unitsSaid = unitLine(units, modal.units), unitsAsked = units.mode === "ask"; // the hint: #5771
  const hintShows = depthHint && (depthHint.kind === "feet" ? units.mode === "m" || unitsAsked : units.mode === "ft");
  const unitsOffered = unitChoices(assayUnitPlan({ ...modal, units: undefined }, inFeet()).mode === "headers");
  const busyOrWaiting = !!modal.busy || !scan || checkedCount === 0 || unmapped.length > 0; // !scan: #2164; 0 elements: #2183; unmapped: #2037
  const importLabel = modal.busy ? tr("Importing…") : !scan && (modal.allRows || []).length > 0 ? tr("Checking the values… {pct}%", { pct: Math.round(scanPct * 100) }) /* TASKS.csv #3072 — why it waits, on the button */ : tr(checkedCount === 1 ? "Import {checkedCount} element" : "Import {checkedCount} elements", { checkedCount }); // busy: #583
  const importPrimary = { label: importLabel, onClick: onCommit, disabled: busyOrWaiting || needUnit.length > 0 /* #4673 */ || unitsAsked || askSuspects /* #5531 */, attrs: { "data-autofocus": "", "aria-busy": !scan || !!modal.busy, title: !scan ? tr("The values are being checked for negatives, zeros and empty cells.") : undefined } /* #3533; #3072 */ };
  // TASKS.csv #2037 / #2183 — why Import waits, said under the step (seen)
  const waitHint = !modal.busy && scan ? (unmapped.length > 0 ? tr("Map the {cols} column(s) to import.", { cols: unmapped.join(", ") }) : checkedCount === 0 ? tr("Tick or add at least one element to import.") : needUnit.length > 0 ? unitHint(needUnit) : unitsAsked ? tr("Choose metres or feet") : askSuspects ? codesHint() : "") : "";
  // TASKS.csv #1184 — the columns QAQC runs on, where they can be seen and changed: Sample ID beside the depths, the rest in Fine-tune, whose closed line counts the ones mapped
  const qcRows = modal.qc ? [["sample_type", tr("Sample type")], ["parent_id", tr("Parent sample")], ["qc_code", tr("CRM / standard name")], ["certificate", tr("Lab certificate") /* #2764 */]] : [];
  const long = modal.format === "long";
  const flagCol = long ? modal.mapping.flag || "" : ""; // TASKS.csv #5370 — a long file's flag column (LDL, BDL, UDL)
  const setQc = (key, v) => onChange({ ...modal, qc: { ...modal.qc, [key]: v } });
  const columns = (value, onPick, props = {}) => (
    <select value={value || ""} onChange={(e) => onPick(e.target.value)} {...props} style={{ ...sel, minWidth: 0, ...props.style }}>
      <option value="">{tr("— none —")}</option>
      {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
    </select>
  );
  const mapRow = (key, lbl, control, needed = false) => (
    <div key={key} style={{ display: "grid", gridTemplateColumns: "86px minmax(0, 1fr)", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: "var(--font-size-base)" }}>{lbl}{needed && <span style={{ color: "var(--color-danger-solid)" }}> *</span>}</span>{control}
    </div>
  );
  // a row filter that leaves rows out is never under the fold
  const flagged = useMemo(() => !!defaultRowFilter(modal.headers, modal.allRows || [], { qc: false }), [modal.headers, modal.allRows]); // TASKS.csv #5821 — reads every row: once per table
  const rowsUp = !long && (modal.rowFilter ? true : modal.rowFilter === undefined && flagged);
  const total = (modal.allRows || []).length, coming = useMemo(() => assayRowsComing(modal), [modal.allRows, modal.headers, modal.mapping, modal.qc, modal.typeAs, modal.format, modal.selectedMethod, modal.elements, modal.rowFilter]);
  const rowFilter = <RowFilterBox modal={modal} onChange={onChange} sel={sel} qc={false /* #3207 — QC samples are kept for QAQC */} plain={!rowsUp} coming={coming} />; // TASKS.csv #2391
  const extraUsual = extraOffer.filter((c) => chosenExtraColumns({ ...modal, extraCols: undefined }, extraOffer).includes(c.col)).map((c) => c.col).join("\u0001");
  const changes = changedOf(qcRows.map(([key, lbl]) => [lbl, modal.qc[key] || "", ""]).concat([["Flags", flagCol, ""], ["Extra fields", extraTicked.join("\u0001"), extraUsual]]));
  const fineTune = (modal.qc || long || extraOffer.length > 0 || !rowsUp) && (
    <AdvancedFold style={{ marginBottom: 0 }} changes={changes} summary={changes.length ? tr("Fine-tune…") : extraOffer.length ? tr("Fine-tune… (sample type, parent sample, CRM name, certificate, extra fields)") : tr("Fine-tune… (sample type, parent sample, CRM name, certificate)")}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        {qcRows.map(([key, lbl]) => <Field key={key} label={lbl}>{columns(modal.qc[key], (v) => setQc(key, v), { style: { maxWidth: 200 } })}</Field>)}
        {long && <Field label={tr("Flags")}>{columns(flagCol, (v) => setMapping("flag", v), { style: { maxWidth: 200 } })}</Field>}
        {!long && !rowsUp && rowFilter}
      </div>
      {/* TASKS.csv #3728 — text columns kept with each sample, offered as domains in Grade statistics and Compositing */}
      {extraOffer.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={head} title={tr("Ticked columns are offered as domains.")}>{tr("Extra fields (kept with each sample)")}</div>
          <div style={{ display: "flex", gap: "4px 18px", flexWrap: "wrap" }}>
            {extraOffer.map((c) => (
              <label key={c.col} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)" }}>
                <input type="checkbox" checked={extraTicked.includes(c.col)} aria-label={tr("Keep {col} with each sample", { col: c.col })} onChange={() => onChange({ ...modal, extraCols: extraTicked.includes(c.col) ? extraTicked.filter((x) => x !== c.col) : extraOffer.map((o) => o.col).filter((x) => x === c.col || extraTicked.includes(x)) })} />
                <span>{c.col}</span>
                <span style={{ color: "var(--color-text-muted)" }}>{c.distinct > 100 ? tr("{n} row(s), more than 100 values", { n: c.n.toLocaleString() }) : tr("{n} row(s), {k} value(s)", { n: c.n.toLocaleString(), k: c.distinct })}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </AdvancedFold>
  );

  // ---- the amber box: everything Import waits for, or that changes the values
  const ppbGuessed = modal.elements.filter((e) => e.unitFromValues && !e.unitChosen && e.header === e.mainHeader); // TASKS.csv #2337 — a gold / platinum / palladium unit read from the values
  const zeroMode = modal.zeroMode || (modal.isPxrf ? "bdl" : "real");
  const reps = long ? [] : repeatColumns(modal.headers || [], modal.elements.filter((e) => e.checked)); // TASKS.csv #2194 — the lab repeat columns beside the chosen elements (AuRp1, Au_Dup...)
  const says = (key, body) => ({ key, render: () => <div role="note" style={{ lineHeight: 1.45 }}>{body}</div> });
  // one question: [value, name, what it does in brackets, the full sentence]; what it does moves to the tooltip when there are many questions
  const question = (key, text, value, options, onPick, note = null, after = null) => ({ key, render: (roomy) => (
    <div role="radiogroup" aria-label={text} style={{ display: "flex", flexDirection: roomy ? "column" : "row", flexWrap: roomy ? "nowrap" : "wrap", gap: roomy ? 4 : "4px 14px", alignItems: roomy ? "stretch" : "center" }}>
      <b style={{ fontWeight: 600 }}>{text}</b>
      {note && <div>{note}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 18px" }}>
        {options.map(([v, name, short, full]) => (
          <label key={v} title={full} style={{ display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
            <input type="radio" name={key} checked={value === v} onChange={() => onPick(v)} />{name}{roomy && short && <span style={{ color: "var(--color-text-secondary)" }}>{short}</span>}
          </label>
        ))}
      </div>
      {after}
    </div>
  ) });
  const asks = [
    unitsAsked && says("units", unitsSaid.line),
    hintShows && { key: "depths", render: () => <div role="note" data-depth-hint="" style={{ lineHeight: 1.45 }}>{depthHintText(depthHint)}</div> },
    !unitsAsked && unitsSaid.line && { key: "unitsline", render: () => <div role="note" data-units-line="" title={unitsSaid.tip}>{unitsSaid.line}</div> },
    suspects.length > 0 && { key: "suspects", render: () => <SuspectAsk suspects={suspects} value={modal.suspectMode} onChange={(v) => onChange({ ...modal, suspectMode: v })} /> }, // TASKS.csv #5531
    unknownLabels.length > 0 && { key: "labels", render: () => <QcLabelAsk labels={unknownLabels} value={modal.typeAs} onChange={(typeAs) => onChange({ ...modal, typeAs })} sel={sel} /> },
    ...ppbGuessed.map((e) => says(`ppb${e.symbol}`, tr("{symbol}: \"{header}\" does not say its unit, and its values (median {median}, up to {max}) read as ppb, not ppm: ppb is chosen. Check it against the lab certificate.", { symbol: e.symbol, header: e.header, median: +e.unitFromValues.median.toFixed(2), max: e.unitFromValues.max.toLocaleString() }))),
    ppmAsPpb.length > 0 && says("ppmppb", <>{/* TASKS.csv #3294 — a ppm column holding ppb, against the crust's average */}
      {tr("Pick ppb if right: these columns read in ppm sit thousands of times above the element's crustal average ({list}). Or:", { list: ppmAsPpb.map((o) => tr("{header} (median {median} ppm; the crust averages about {crust} ppm)", { header: o.header, median: +o.median.toPrecision(3), crust: o.crust })).join("; ") })}{" "}
      <button type="button" onClick={() => setUnits(ppmAsPpb.map((o) => o.symbol), "ppb")} className="gs-btn gs-btn--sm" style={{ padding: "1px 8px" }}>{ppmAsPpb.length > 1 ? tr("Read these {n} as ppb", { n: ppmAsPpb.length }) : tr("Read {header} as ppb", { header: ppmAsPpb[0].header })}</button></>),
    pctAsPpm.length > 0 && { key: "pctppm", render: () => <AssayImportPercentNote list={pctAsPpm} onUse={(syms) => setUnits(syms, "ppm")} /> }, // TASKS.csv #3197 — nothing converted until chosen
    over100.length > 0 && says("over100", over100.map((o) => tr("{header} has {n} value(s) over 100 % (impossible as wt%): {hole} {from}-{to} m = {value}. Check those samples; the column stays in per cent.", { header: o.header, n: o.n, hole: o.example.hole ?? "?", from: o.example.from ?? "?", to: o.example.to ?? "?", value: o.example.value })).join(" ")), // TASKS.csv #2490
    unitClashes.length > 0 && says("clash", <>
      {unitClashes.length === 1
        ? tr("{symbol} is in {unit} here and {projectUnit} in this project: these values will be converted.", { symbol: unitClashes[0].symbol, unit: importStoreUnit(unitClashes[0]), projectUnit: existingUnits[unitClashes[0].symbol] })
        : tr("Already in this project in another unit: {v}. These values will be converted, so earlier assays keep their meaning.", { v: unitClashes.map((e) => tr("{symbol} (file {unit}, project {projectUnit})", { symbol: e.symbol, unit: importStoreUnit(e), projectUnit: existingUnits[e.symbol] })).join(", ") })}
      {clashOver.length > 0 && <div style={{ color: "var(--color-danger-fg)", marginTop: 4 }}>{tr("Converting {list} would put readings over 100 %: set their unit to the one the column is in, or Import will refuse them.", { list: clashOver.map((b) => `${b.header} (${b.unit})`).join(", ") })}</div>}{/* #3217 */}
      {unitClashes.some((e) => oxideOfHeader(e.header)) && " " + tr("To store an element as its oxide (or back), change its basis in Geochem > Imported files & elements; the project's assays convert with it.")}</>), // the way out: #2888
    negatives.overAny > 0 && { key: "over", render: () => ( /* TASKS.csv #1648 */
      <label style={{ display: "flex", gap: 6, alignItems: "flex-start", cursor: "pointer" }}>
        <input type="checkbox" checked={modal.overLimitCodes !== false} onChange={(e) => onChange({ ...modal, overLimitCodes: e.target.checked })} style={{ marginTop: 2 }} />
        <span>{tr("Read negative codes at a column's largest value as over the upper limit (-10 means \">10\", stored at the limit and flagged \">\"): {v}.", { v: negatives.overCols.join(", ") })}</span>
      </label>) },
    negatives.codes > 0 && question("negmode", tr(negatives.codes === 1 ? "{n} negative value means" : "{n} negative values mean", { n: negatives.codes.toLocaleString() }), modal.negativeMode || "bdl", [
      ["bdl", tr("Below detection"), tr("(−0.005 is “<0.005”, stored at half)"), tr("Below detection (-0.005 means \"<0.005\"; stored at half and flagged \"<\")")],
      ["missing", tr("Not assayed"), tr("(blank)")]], (v) => onChange({ ...modal, negativeMode: v }), null,
    <AssayImportMinusOne list={minusOnes} onChange={(sym, v) => onChange({ ...modal, minusOne: { ...modal.minusOne, [sym]: v } })} style={{ flexBasis: "100%" }} />), // TASKS.csv #333; -1: #5851
    zeros > 0 && question("zeromode", tr(zeros === 1 ? "{n} zero value means" : "{n} zero values mean", { n: zeros.toLocaleString() }), zeroMode, [
      ["bdl", tr("Below detection"), tr("(stored at half the smallest reading)"), tr("Below detection (stored as \"<\" at half the smallest reading in that column)")],
      ["real", tr("A real measured zero")]], (v) => onChange({ ...modal, zeroMode: v })), // TASKS.csv #1677
    blanks > 0 && question("blankmode", tr(blanks === 1 ? "{n} empty cell beside other results means" : "{n} empty cells beside other results mean", { n: blanks.toLocaleString() }), modal.blankMode || "missing", [
      ["missing", tr("Not assayed"), tr("(left out of grades)"), tr("Not assayed — left out of grades (intercepts, composites, statistics) and reported as unsampled metres")],
      ["bdl", tr("Below detection"), tr("(stored at half the limit)"), tr("Below detection — stored as \"<DL\" at half the limit (the lab's most common \"<\" limit in that column, else its lowest value)")]], (v) => onChange({ ...modal, blankMode: v }), modal.blankNote), // the note: TASKS.csv #716
  ].filter(Boolean);
  const none = long ? [] : modal.elements.filter((e) => e.n === 0); // TASKS.csv #1679
  const partial = long ? [] : modal.elements.filter((e) => e.partialOf); // TASKS.csv #3242 — partial digests kept apart from their element
  const link = (on, text, onGo) => <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={onGo} style={{ color: on ? "var(--color-accent-dark)" : "var(--color-text-secondary)", cursor: "pointer" }}>{text}</span>;

  // ---- one element: tick, name, its column and unit; anything special about it on a second line
  const unitSelect = (e) => (
    <select value={needsUnit(e) ? "" : e.unitLabel === "g/t" && e.unit === "ppm" ? "g/t" : e.unit} aria-label={tr("Unit of {symbol}", { symbol: e.symbol })} onChange={(ev) => (e.custom ? setCustomUnit(e.symbol, ev.target.value) : setUnit(e.symbol, ev.target.value))} style={{ ...small, width: tr("ppm").length > 5 ? 118 : 76, flexShrink: 0 }}>
      {needsUnit(e) && <option value="" disabled>?</option>}<option value="ppm">{tr("ppm")}</option><option value="%">%</option><option value="ppb">{tr("ppb")}</option>{ounceOptions(e.symbol).map((u) => <option key={u}>{u}</option>)}{e.custom && <option value="g/t">{tr("g/t")}</option>}
    </select>
  );
  const tag = { fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" };
  const elementRow = (e) => {
    const tags = [
      e.n === 0 && <span key="n" style={{ ...tag, color: "var(--color-text-muted)" }} title={tr("This column is blank in every row of the file: left unticked so it does not appear in every element list.")}>{tr("no values")}</span>, // #1389
      // TASKS.csv #600 / #542 — the over-limit column that fills capped samples, while the auto-picked column is used
      e.overLimit && e.header === e.mainHeader && <span key="o" title={tr("Samples at {limit} (the cap of this column) take their value from \"{header}\" ({n} values), converted to {unit}", { limit: e.overLimit.limit, header: e.overLimit.header, n: e.overLimit.n, unit: e.unit })} style={tag}>{tr("+ over-limit")}</span>,
      // TASKS.csv #2328 — the element's other method columns, joined (default when they hardly overlap)
      e.methodCols?.length > 0 && e.header === e.mainHeader && <label key="m" style={{ ...tag, display: "flex", alignItems: "center", gap: 3, cursor: "pointer", ...(e.methodCols.some((c) => c.rangeClash) ? { color: "var(--color-warn-text)" } /* #3213 */ : {}) }} title={tr("Ticked, a sample with no value in \"{header}\" takes {sym} from the next method column with one ({list}). {several} of {any} rows have two or more.", { sym: e.symbol, k: e.methodCols.length, list: e.methodCols.map((c) => `${c.header} (${c.n.toLocaleString()})`).join(", "), header: e.header, several: (e.methodOverlap?.withSeveral ?? 0).toLocaleString(), any: (e.methodOverlap?.withAny ?? 0).toLocaleString() }) + (e.methodCols.some((c) => c.rangeClash) ? " " + tr("{cols}: values a thousandfold apart from \"{header}\" read in the same unit: one of them is not in the unit its name says. Check before ticking.", { cols: e.methodCols.filter((c) => c.rangeClash).map((c) => c.header).join(", "), header: e.header }) : "") /* #3213 */}>
        <input type="checkbox" checked={!!e.join} onChange={() => onChange({ ...modal, elements: modal.elements.map((x) => (x.symbol === e.symbol ? { ...x, join: !x.join } : x)) })} aria-label={tr("Join the method columns of {sym}", { sym: e.symbol })} />{tr("+{k} col.", { k: e.methodCols.length })}
      </label>,
      assumedTag(e),
      e.asSupplied && <span key="s" title={tr("Kept as the file gives it: the lab's or the company's number, never recalculated here.")} style={tag}>{tr("as supplied")}</span>, // TASKS.csv #3923
      !long && oxideOfHeader(e.header) && ( /* TASKS.csv #2487 — the basis this oxide column is stored in */
        <select key="x" value={keepsOxide(e) ? "oxide" : "element"} onChange={(ev) => setKeepOxide(e.symbol, ev.target.value === "oxide")} aria-label={tr("Basis of {symbol}", { symbol: e.symbol })} style={{ ...small, padding: "1px 3px", fontSize: "var(--font-size-xs)" }}>
          <option value="oxide">{tr("as {v}", { v: oxideOfHeader(e.header).oxide })}</option><option value="element">{tr("as {v}", { v: e.symbol })}</option>
        </select>),
    ].filter(Boolean);
    return (
      <div key={e.symbol} data-element={e.symbol} style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={e.checked} aria-label={e.symbol} onChange={() => toggleEl(e.symbol)} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: "var(--font-size-base)", color: e.checked ? "var(--color-text)" : "var(--color-text-muted)", flexShrink: 0, ...(e.custom ? { minWidth: 30, maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } : { width: 30 }) }} title={e.custom ? e.symbol : undefined}>{e.symbol}</span>
          {/* TASKS.csv #210 — which raw column feeds this element, when a file has more than one candidate (corrected, raw, error) */}
          {long ? <span style={{ flex: 1 }} /> : <select value={e.header} onChange={(ev) => setHeader(e.symbol, ev.target.value)} aria-label={tr("Column of {symbol}", { symbol: e.symbol })} style={{ ...small, flex: 1, minWidth: 0 }} title={tr("Which column this element's values come from")}>
            {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>}
          {unitSelect(e)}
          {!long && <X role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} onClick={() => removeEl(e.symbol)} title={tr("Remove this element mapping")} aria-label={tr("Remove the {symbol} mapping", { symbol: e.symbol })} />}
        </div>
        {tags.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 10px", marginTop: 2, paddingInlineStart: 21 }}>{tags}</div>}
      </div>
    );
  };
  // TASKS.csv #210 — a column the auto-detector missed (unusual naming, or not a recognized symbol) is mapped by hand: the column and the element it is.
  // Re-using an existing symbol repoints that row instead of adding a second one.
  const addRow = !long && (
    <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
      <input list="geostrix-element-symbols" value={addSymbol} onChange={(ev) => setAddSymbol(ev.target.value)} placeholder={tr("Symbol")} aria-label={tr("Symbol (e.g. Cu)")} style={{ ...small, width: 76, boxSizing: "border-box" }} />
      <datalist id="geostrix-element-symbols">
        {[...ELEMENT_SYMBOLS, ...UNIT_ONLY_SYMBOLS /* #3129 — C, N by hand */].map((s) => <option key={s} value={s} />)}
      </datalist>
      <select value={addHeader} onChange={(ev) => setAddHeader(ev.target.value)} aria-label={tr("— pick the source column —")} style={{ ...small, flex: 1, minWidth: 0 }}>
        <option value="">{tr("— pick the source column —")}</option>
        {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <button type="button" onClick={addElement} disabled={!addSymbol.trim() || !addHeader} className="gs-btn gs-btn--sm">{tr("Add")}</button>
    </div>
  );
  const many = modal.elements.length > 12; // a long list scrolls by itself, with its filter (#2765)
  const grid = { display: "grid", gridTemplateColumns: long ? "repeat(auto-fill, minmax(170px, 1fr))" : "repeat(auto-fit, minmax(270px, 1fr))", gap: "7px 22px", alignItems: "start" };

  const screen = () => (
    <div data-assay-import="" style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 11, color: "var(--color-text)" }}>
      {labLike?.looksLikeLab && <div role="note" style={warn}>{tr("Use Import assays for lab results: this file looks like lab assays ({cols}), and here it would be pXRF screening, kept out of grades.", { cols: labLike.lab.join(", ") })}</div>}{/* TASKS.csv #2198 */}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <Segmented label={tr("Depths in")} options={unitsOffered} value={unitsAsked ? null : units.mode} onChange={(v) => onChange({ ...modal, units: v })} />{/* TASKS.csv #5400 */}
        <span style={{ flex: 1 }} />
        <span className="ge-stat" style={chip}>{long ? <BoldValue text={tr("Long format: {v}", { v: "\u0001" })} value={tr("a row per analyte")} /> : <BoldValue text={tr("Wide format: {v}", { v: "\u0001" })} value={tr("a column per element")} />}</span>
        <span className="ge-stat" style={chip}><RowsOf coming={coming} total={total}><BoldValue text={tr("Rows {n}", { n: "\u0001" })} value={total.toLocaleString()} /></RowsOf></span>
      </div>
      <div style={{ display: "flex", gap: 22, flexWrap: "wrap", ...(many ? { flex: "1 1 200px", minHeight: 170 } : {}) }}>
        <div style={{ flex: "1 1 230px", maxWidth: 280, display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={{ ...head, marginBottom: 0 }}>{tr("Column mapping")}</div>
          {[["hole_id", tr("Hole ID")], ["from", tr("From")], ["to", tr("To")]].map(([key, lbl]) => mapRow(key, lbl, columns(modal.mapping[key], (v) => setMapping(key, v), { "aria-label": lbl, style: { borderColor: modal.mapping[key] ? "var(--color-border)" : "var(--color-danger-border-strong)" } }), true))}
          {modal.qc && mapRow("sample_id", tr("Sample ID"), columns(modal.qc.sample_id, (v) => setQc("sample_id", v), { "aria-label": tr("Sample ID") }))}
          {long && modal.methods.length > 0 && (
            <Field label={tr("Analytical method / cert")}>
              <select value={modal.selectedMethod || ""} onChange={(e) => setMethod(e.target.value)} style={{ ...sel, width: "100%" }}>
                {modal.methods.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
          )}
          {holeEmpty && <div role="status" data-hole-empty style={warn}>{tr("{col} is empty: only QC rows are kept.", { col: modal.mapping.hole_id })}</div>}
          {/* TASKS.csv #1653 — pXRF points: every From equals its To */}
          {modal.isPxrf && pts.allPoints && (
            <div style={note}>
              {tr("Every reading has From = To ({n} rows): they import as points.", { n: pts.n.toLocaleString() })}
              {pts.candidate && <>{" "}{tr("{col} looks like a To depth for each reading:", { col: pts.candidate })}{" "}<button type="button" onClick={() => setMapping("to", pts.candidate)} className="gs-btn gs-btn--sm" style={{ padding: "1px 8px" }}>{tr("Use {col} as To", { col: pts.candidate })}</button></>}
            </div>
          )}
        </div>
        <div style={{ flex: "3 1 320px", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 7 }}>
          <div style={{ ...head, marginBottom: 0, display: "flex", gap: 12, alignItems: "center" }}>
            <span>{tr("Elements ({checkedCount} of {elements})", { checkedCount, elements: modal.elements.length })}</span>
            {many && <input type="search" value={elFilter} onChange={(e) => setElFilter(e.target.value)} placeholder={tr("Filter elements")} aria-label={tr("Filter elements")} style={{ ...small, width: 150, padding: "2px 8px" }} />}
            <span style={{ flex: 1 }} />
            {link(true, tr("All"), () => setAll(true))}{link(false, tr("None"), () => setAll(false))}
          </div>
          <div style={many ? { flex: "1 1 130px", minHeight: 130, maxHeight: long ? 280 : undefined, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6, padding: 8 } : undefined}>
            <div style={grid}>{shownEls.map(elementRow)}{!many && modal.elements.length > 0 && addRow}</div>
            {modal.elements.length === 0 && (<>
              <div style={{ ...note, color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("No element columns recognized — add one manually below.")}</div>
              {(modal.qc?.parent_id || modal.qc?.sample_type) && modal.qc?.sample_id && <div role="note" style={{ ...warn, marginBottom: 6 }}>{tr("Import the check samples' results instead: this table links them to their originals ({cols}) but holds no results.", { cols: [modal.qc.sample_id, modal.qc.parent_id, modal.qc.sample_type].filter(Boolean).join(", ") })}</div>}{/* TASKS.csv #2340 */}
              {onQcLinks && (modal.qc?.parent_id || modal.qc?.sample_type) && modal.qc?.sample_id && <button type="button" onClick={onQcLinks} className="gs-btn gs-btn--sm" title={tr("Matches these sample ids to the project's assays and fills their QC category and parent; assays imported later pair up too.")}>{tr("Import as QC links ({n} rows)", { n: (modal.allRows || []).length.toLocaleString() })}</button>}</>
            )}
          </div>
          {(many || modal.elements.length === 0) && addRow}
          {/* TASKS.csv #3923 — the numeric columns that are not chemical elements: equivalents (AuEq, AgEq), totals (TREO), any measured number */}
          {!long && others.length > 0 && (
            <div style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px" }}>
              <div role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => setShowOthers(!othersOpen)} style={{ cursor: "pointer", fontSize: "var(--font-size-sm)", display: "flex", justifyContent: "space-between", gap: 8 }} aria-expanded={othersOpen}>
                <span>{tr(others.length === 1 ? "Other numeric column in this file: {n}" : "Other numeric columns in this file: {n}", { n: others.length })}</span>
                <span style={{ color: "var(--color-text-muted)" }}>{othersOpen ? tr("hide this list") : tr("show this list")}</span>
              </div>
              {othersOpen && (<>
                <div style={{ ...head, lineHeight: 1.45, margin: "4px 0 6px" }}>{tr("Not chemical elements: add one to import it as its own assay, named as in the file. Equivalents and totals (AuEq, TREO) are kept as supplied, not recalculated.")}{" "}{tr("None is added for you: add the ones that are grades, such as AuEq or TREO, and leave out sample weight or recovery.")}</div>
                {others.some((c) => c.kind) && <button type="button" onClick={() => addOthers(others.filter((c) => c.kind))} className="gs-btn gs-btn--sm" style={{ marginBottom: 6 }}>{tr("Add the equivalents and totals ({n})", { n: others.filter((c) => c.kind).length })}</button>}
                <div style={{ display: "flex", flexDirection: "column", gap: 3, maxHeight: 180, overflowY: "auto" }}>
                  {others.map((c) => (
                    <div key={c.header} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--font-size-sm)" }}>
                      <span style={{ minWidth: 70 }}>{c.name}</span>
                      <span style={{ flex: 1, minWidth: 0, color: "var(--color-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={c.header}>{c.header}</span>
                      {c.kind && <span style={{ ...tag, color: "var(--color-accent-dark)" }}>{c.kind === "equivalent" ? tr("equivalent") : tr("total")}</span>}
                      <span style={{ ...tag, ...(c.assumed ? { color: "var(--color-warn-text)" } : {}) }} title={c.assumed ? tr("The column name does not say its unit: ppm is assumed. Set it after adding.") : undefined}>{c.unitLabel || c.unit}{c.assumed ? "?" : ""}</span>
                      <button type="button" onClick={() => addOthers([c])} className="gs-btn gs-btn--sm" style={{ padding: "2px 8px" }} aria-label={tr("Add the column {header} as an assay", { header: c.header })}>{tr("Add")}</button>
                    </div>
                  ))}
                </div>
              </>)}
            </div>
          )}
        </div>
      </div>
      {asks.length > 0 && (
        <div data-import-asks="" style={{ padding: "9px 12px", borderRadius: 6, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>
          {asks.map((a, i) => <div key={a.key} data-ask={a.key} style={i ? { borderTop: "1px solid var(--color-warn-border)", marginTop: 7, paddingTop: 7 } : undefined}>{a.render(asks.length <= 2)}</div>)}
        </div>
      )}
      {rowsUp && rowFilter}
      {/* TASKS.csv #2194, #2350 — repeats kept as QC duplicates: the lab's own unless unticked; numbered columns (Au2, Pt2) that agree with the element are offered, never ticked for the user */}
      {reps.length > 0 && (
        <label style={{ ...note, display: "flex", alignItems: "center", gap: 6 }}>
          <input type="checkbox" checked={modal.keepRepeats !== false} onChange={(e) => onChange({ ...modal, keepRepeats: e.target.checked })} />
          {tr("Keep the lab repeats as QC duplicates ({list})", { list: reps.map((r) => r.header).join(", ") })}
        </label>)}
      {!long && numbered.map((c) => (
        <label key={c.header} style={{ ...note, display: "flex", alignItems: "center", gap: 6 }}>
          <input type="checkbox" checked={(modal.numberedRepeats || []).includes(c.header)} onChange={(e) => onChange({ ...modal, numberedRepeats: e.target.checked ? [...(modal.numberedRepeats || []), c.header] : (modal.numberedRepeats || []).filter((h) => h !== c.header) })} />
          {tr("{header} looks like a repeat of {symbol}: {n} samples have both, median ratio {r}. Keep it as QC duplicates", { header: c.header, symbol: c.symbol, n: c.n.toLocaleString(), r: c.medianRatio.toFixed(2) })}
        </label>))}
      {/* what was read or left out, with nothing to answer */}
      {lastTime.length > 0 && <div role="status" style={note}>{tr("As last time in this project: {list}. Change any in the list.", { list: lastTime.slice(0, 12).map((e) => `${e.symbol} ${e.header} (${e.unit})`).join(", ") + (lastTime.length > 12 ? ", …" : "") })}</div>}{/* TASKS.csv #3217 */}
      {partial.length > 0 && <div role="note" style={note}>{tr("{list}: a partial (soluble) digest by the lab code in the header, kept as a measurement of its own, not as another method of the total.", { list: partial.map((e) => `${e.symbol} (${e.header})`).join(", ") })}</div>}
      {oxideEls.length > 0 && ( /* TASKS.csv #2487 */
        <div role="note" style={note}>
          {keptOx.length > 0 && tr("Kept as the oxide: {list}. Their grades, cut-offs, caps, prices and exports are the oxide's.", { list: keptOx.join(", ") })}{" "}
          {storedOx.length > 0 && tr("Stored as the element (oxide divided by its factor): {list}. The diagrams convert them back to oxides.", { list: storedOx.join(", ") })}{" "}
          {tr("Change it per column with the as … menu.")}
          {oxideEls.length > 1 && <span style={{ display: "inline-flex", gap: 10, marginInlineStart: 8 }}>{link(storedOx.length > 0, tr("All as reported (oxides)"), () => setAllOxide(true))}{link(keptOx.length > 0, tr("All as elements"), () => setAllOxide(false))}</span>}{/* TASKS.csv #2888 */}
        </div>
      )}
      {none.length > 0 && <div style={note}>{tr("Empty on every row, so left unticked: {list} ({n} columns).", { list: none.map((e) => e.symbol).join(", "), n: none.length })}</div>}
      {negatives.sentinels > 0 && <div style={note}>{tr("{sentinels} code value(s) read as not assayed ({list}).", { sentinels: negatives.sentinels, list: (negatives.sentinelCols || []).join("; ") })}</div>}{/* #2336 — the codes found, not an example */}
      {fineTune}
    </div>
  );
  const flow = [{ key: "columns", label: tr("Columns"), primary: importPrimary, hint: waitHint, render: screen }];
  const heading = tr(modal.isPxrf ? "Import pXRF: {fileName}" : "Import assays: {fileName}", { fileName: modalShown(modal) }) /* #4162 */;
  return <StepDialog asks title={heading} onClose={onCancel} steps={flow} at={0} onAt={() => {}} inlineHint width="min(1080px, 95vw)" panelStyle={many ? { height: "min(90vh, 900px)" } : null} zIndex={Z_IMPORT} /* TASKS.csv #3688 — above Data QC and the other dialogs (all 60) */
    help={<DialogHelpCard page="import-assays" lines={[tr("A blank is not zero: it is left out of grades.")]} />} />;
}

const head = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 };
const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
const warn = { ...note, color: "var(--color-warn-text)" };
const chip = { fontSize: "var(--font-size-sm)" };
const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "5px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const small = { ...sel, padding: "4px 6px", fontSize: "var(--font-size-sm)" };
