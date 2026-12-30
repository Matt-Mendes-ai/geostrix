import BoldValue from "./BoldValue.jsx";
import React, { useMemo, useState } from "react";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #615
import { crsName } from "../lib/reproject.js"; // TASKS.csv #488
import { epsgOfCell, crsCodeByName } from "../lib/declaredCollarCrs.js"; // TASKS.csv #4148
import { listSupportedCrs } from "../lib/crsDefs.js";
import SourceCrsField, { ownGridText } from "../components/SourceCrsField.jsx"; // TASKS.csv #488
import { mineSourceOf, isMineSource } from "../lib/mineGrid.js"; // TASKS.csv #2811 — 'Local mine grid (no CRS)' in the 3D View's import
import { X } from "./icons.js";
import { LAYER_META } from "../lib/layers.js";
import { TARGET_SCHEMAS, guessMapping } from "../lib/layersImport.js"; // TASKS.csv #3590
import { companionLayers, companionPreset, companionsThere, placedRows } from "../lib/viewer/autoExtras.js"; // TASKS.csv #5278, #5998
import { alterationStyleFromName, blankShare, isSurfaceSampleTable } from "../lib/viewer/importHelpers.js"; // TASKS.csv #1511; blankShare: #2182; isSurfaceSampleTable: #4261
import { qcColumns } from "../lib/assayQcColumns.js"; // TASKS.csv #4261 — a sample id column
import { AZIMUTH_REFS, AZIMUTH_REF_SHORT, azimuthToGridOffset, importHasAzimuths } from "../lib/azimuthRef.js"; // TASKS.csv #396; azimuthToGridOffset: #3302
import { fitSimilarity, parseControlPoints } from "../lib/localGrid.js"; // TASKS.csv #412
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { fieldNeedsNumber, columnHasNoNumbers } from "../lib/importChecks.js"; // TASKS.csv #1257
import { customFromPrevious } from "../lib/viewer/customMapping.js"; // TASKS.csv #1654
import { tieOf } from "../lib/localGridTie.js"; // TASKS.csv #2491
import CoordSetsNote from "./CoordSetsNote.jsx"; // TASKS.csv #2492 — two coordinate sets, X / Y / Z from different sets, mine-grid numbers
import LogChannelsBox from "./LogChannelsBox.jsx"; // TASKS.csv #2160 — one numeric layer per log channel
import MineralPercentBox from "./MineralPercentBox.jsx"; // TASKS.csv #3205 — one numeric layer per mineral column
import CollarElevationChoice from "./CollarElevationChoice.jsx"; // TASKS.csv #3955 — where a collar file with no elevation column takes it from
import DegreesLine, { degreesAsked, degreesText } from "./DegreesLine.jsx"; // TASKS.csv #5593
import { degreesState } from "../lib/degreeCoords.js";
import { lonLatForCollars } from "../lib/projectCrs.js";
import { zOptional } from "../lib/collarElevation.js"; // TASKS.csv #3955
// TASKS.csv #3307 — a Mineralization code column that holds numbers (most of its first 200 filled cells): each number would be a legend category
const numericCodes = (rows, col) => {
  if (!col) return false;
  let num = 0, all = 0;
  for (let i = 0; i < rows.length && all < 200; i++) { const v = String(rows[i]?.[col] ?? "").trim(); if (!v) continue; all++; if (Number.isFinite(Number(v))) num++; }
  return all >= 3 && num * 10 >= all * 9;
};
import { mineralPlan } from "../lib/perMineralColumns.js"; // TASKS.csv #3205
import RowsOf from "./RowsOf.jsx";
import RowFilterBox from "./RowFilterBox.jsx"; // TASKS.csv #2330 — only rows where a column is some values (a Superseded flag pre-set)
import { surveyIdsWithoutCollar, idList, noCollarText, collarIdMap, holeRows } from "../lib/surveyCollarCheck.js"; // TASKS.csv #3202
import { looksLikeStationTable } from "../lib/geophysColumns.js"; // TASKS.csv #2848
import { looksLikeSurfaceStructures } from "../lib/mapStructures.js"; // TASKS.csv #4128
import { handStructureFiles } from "../lib/structureHandoff.js"; // TASKS.csv #4128
import { perHoleJoinOf } from "../lib/perHoleJoin.js"; // TASKS.csv #2659
import { requestModuleAction } from "../lib/menuRequests.js"; // #2848
import { applyRowFilter, defaultRowFilter } from "../lib/importRowFilter.js"; // TASKS.csv #2330 — the button counts the rows the filter keeps
import { rowsComing } from "../lib/importRows.js"; // TASKS.csv #6033 — the rows Import brings in: the button and the chip say them
// the rows the row filter keeps (the user's, else the flag preset): none, and Import waits
// cached per row array and filter: the dialog re-renders on every change, and a 400,000-row table must not be scanned each time
// TASKS.csv #2900 (5) — a share under 1 % is not '0 %' (5,840 of 2,584,475 rows read '0 %')
const blankPct = (n, total) => { const p = (100 * n) / total; return p > 0 && p < 1 ? (p < 0.1 ? "< 0.1" : p.toFixed(1)) : String(Math.round(p)); };
const countCache = new WeakMap();
const importCount = (modal) => {
  const rows = modal.allRows; if (!rows?.length || modal.logTable) return modal.rowCount; // logTable: #3038 — the rows are its first 5,000
  let c = countCache.get(rows); if (!c) countCache.set(rows, (c = new Map()));
  const k = modal.rowFilter === undefined ? `preset:${modal.target === "assays" ? "noqc" : "qc"}` : JSON.stringify(modal.rowFilter);
  if (!c.has(k)) { const f = modal.rowFilter !== undefined ? modal.rowFilter : defaultRowFilter(modal.headers, rows, { qc: modal.target !== "assays" }); c.set(k, f ? applyRowFilter(rows, f).rows.length : modal.rowCount); } // qc: #3207
  return c.get(k);
};
import { logChannelsFor } from "../lib/downholeLogChannels.js";
import { numberColumnsLeft } from "../lib/valueGuess.js"; // TASKS.csv #2889
import { recoveryColumns } from "../lib/recoveryCalc.js"; // TASKS.csv #2891
import { codeOverlap, otherCodeSystem } from "../lib/codeOverlap.js"; // TASKS.csv #2893
import { densityUnitDoubt } from "../lib/densityNote.js"; // TASKS.csv #3529
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import DialogHelpCard from "./DialogHelpCard.jsx"; // TASKS.csv #4070 — the dialog's ? card
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { modalShown } from "../lib/shownName.js"; // TASKS.csv #4162
import { isFootCrs } from "../lib/metreUnits.js"; // TASKS.csv #5334
import { depthHintText } from "./AssayImportUnitHint.js"; // TASKS.csv #5750
import { depthUnitOf } from "../lib/depthUnitHint.js"; // TASKS.csv #5771
import { azimuthColumn, kindFields } from "../lib/viewer/kindFields.js"; // TASKS.csv #5997
import { importUnitPlan, unitLine, coordinateLine, unitChoices, unitMark } from "../lib/headerUnits.js"; // TASKS.csv #5400


export const Z_IMPORT = 62; // TASKS.csv #3688 / #4073 — above the other dialogs (60), below the CRS question (64)
const MAP_FILE = /\.(shp|zip|gpkg|kml|kmz|geojson|json|gpx)$/i; // TASKS.csv #4097 — a map file, which Geophysics > Point survey does not read

export default function ImportMappingModal({ modal, onChange, onCancel, onCommit, projectEpsg, replaceInfo = null }) { // replaceInfo: #1649
  const { project: storeProject, layers: storeLayers, goToModule, collars: storeCollars } = useStore(); // #2492; layers: #2893; goToModule: #2848; collars: #2659
  // TASKS.csv #2659 — every id an existing collar at its own position: a per-hole table, whose columns join onto those holes
  const companions = useMemo(() => (modal.logTable ? [] : companionLayers(modal.target, modal.headers || [], modal.allRows || modal.sampleRows || [], modal.mapping)), [modal.target, modal.headers, modal.allRows, modal.sampleRows, modal.mapping, modal.logTable]); // TASKS.csv #5278, #5998 — the file's other columns (Formation beside Lithology, MagSus beside LITH CODE) as those layers too
  const there = useMemo(() => companionsThere(companions, { layers: storeLayers, rows: modal.allRows || [], fileName: modal.fileName }), [companions, storeLayers, modal.allRows, modal.fileName]); // TASKS.csv #6080
  const perHole = useMemo(() => (modal.target === "collars" ? perHoleJoinOf(modal.allRows || modal.sampleRows || [], modal.mapping, storeCollars) : null), [modal.target, modal.allRows, modal.sampleRows, modal.mapping, storeCollars]);
  const crsUnset = storeProject?.crsSet === false; // TASKS.csv #615
  // TASKS.csv #3302 (from #3209) — true-north azimuths (a gyro survey, or the file says so): the grid convergence at the project's collars, said
  // before Import, so the turn the azimuths take is seen (it was only in the notice after)
  const trueTurn = useMemo(() => {
    if (modal.azimuthRef !== "true" || crsUnset || !projectEpsg || !["collars", "survey", "structure"].includes(modal.target)) return null;
    const xs = (storeCollars || []).map((c) => c.x).filter(Number.isFinite).sort((a, b) => a - b), ys = (storeCollars || []).map((c) => c.y).filter(Number.isFinite).sort((a, b) => a - b);
    if (!xs.length || !ys.length) return null;
    try { const o = azimuthToGridOffset("true", xs[xs.length >> 1], ys[ys.length >> 1], projectEpsg); return o && Number.isFinite(o.offset) ? o.offset : null; } catch { return null; }
  }, [modal.azimuthRef, modal.target, crsUnset, projectEpsg, storeCollars]);
  const [at, setAt] = useState(0); // TASKS.csv #4073 — the dialog shell's step (one since #5779)
  const schema = TARGET_SCHEMAS[modal.target];
  // TASKS.csv #208 — generic "add a custom field" control, usable for any target/schema, not just
  // litho's new built-in Description field: map an arbitrary source column into an arbitrarily-named
  // field carried through on every imported row (see applyCustomFields in ViewerModule.jsx).
  const customFields = modal.customFields || [];
  // TASKS.csv #3202 — a survey file's ids with no collar, counted here so they can be left out (the collars read on a line of their own)
  const svCollars = useStore().collars;
  const uncollared = useMemo(() => (modal.target === "survey" && modal.mapping?.hole_id ? surveyIdsWithoutCollar(placedRows(modal.allRows || modal.sampleRows || [], modal.mapping) /* #6033 */, svCollars, modal.mapping.hole_id) : null), [modal.target, modal.mapping, modal.allRows, modal.sampleRows, svCollars]);
  // TASKS.csv #4149 — any other downhole table whose ids match no collar (a SWIR log on holes '1' to '5' beside RCKD-24-001 ...): said here, with the id map to tick when it is exact
  const layerNoCollar = useMemo(() => {
    if (modal.target === "survey" || modal.target === "collars" || !modal.mapping?.hole_id || !svCollars.length) return null;
    const nc = surveyIdsWithoutCollar(holeRows(modal.allRows || modal.sampleRows || [], modal.mapping.hole_id, modal.mapping), svCollars, modal.mapping.hole_id);
    return nc ? { nc, map: collarIdMap(nc.ids, svCollars) } : null;
  }, [modal.target, modal.mapping, modal.allRows, modal.sampleRows, svCollars]);
  // TASKS.csv #3529 — a density column whose middle value is not a t/m³ figure (kg/m³, a weight) is said before the import, not after the tonnes are wrong
  // TASKS.csv #3542 — a per-row Source CRS column is chosen: the Source CRS line says what that column holds (EPSG:26909, NAD83 / UTM zone 9N) instead of saying GeoStrix will ask
  const perRowCrsText = useMemo(() => {
    const col = modal.perRowEpsgCol;
    if (!col) return "";
    const seen = new Map();
    for (const r of modal.allRows || modal.sampleRows || []) { const v = epsgOfCell(r?.[col], crsName, (t) => crsCodeByName(t, listSupportedCrs())); if (v) seen.set(v, (seen.get(v) || 0) + 1); } // #4148: the code in a sentence too
    if (!seen.size) return "";
    const list = [...seen.keys()].slice(0, 3).map((v) => (crsName(Number(v)) ? `EPSG:${v} (${crsName(Number(v))})` : `EPSG:${v}`)).join(", ") + (seen.size > 3 ? ", …" : "");
    return tr("Read from the {col} column of the file: {list}", { col, list });
  }, [modal.perRowEpsgCol, modal.allRows, modal.sampleRows]);
  // TASKS.csv #3740 — a collar import with no project CRS yet but the file's own (an epsg column, or the Source CRS picked): the true-north note gives the
  // convergence at the first hole, as the survey dialog does (#3302), instead of promising a question the import never asks
  const fileCrsTurn = useMemo(() => {
    if (modal.target !== "collars" || !crsUnset || modal.azimuthRef !== "true" || !modal.mapping?.x || !modal.mapping?.y) return null;
    const rows = modal.allRows || modal.sampleRows || [];
    const r = rows.find((q) => Number.isFinite(Number(q?.[modal.mapping.x])) && Number.isFinite(Number(q?.[modal.mapping.y])));
    if (!r) return null;
    const epsg = Number(modal.sourceEpsg || (modal.perRowEpsgCol ? epsgOfCell(r[modal.perRowEpsgCol], crsName, (t) => crsCodeByName(t, listSupportedCrs())) : ""));
    if (!Number.isFinite(epsg) || epsg <= 0) return null;
    try { const o = azimuthToGridOffset("true", Number(r[modal.mapping.x]), Number(r[modal.mapping.y]), epsg); return o && Number.isFinite(o.offset) ? { deg: o.offset, epsg } : null; } catch { return null; }
  }, [modal.target, crsUnset, modal.azimuthRef, modal.mapping, modal.allRows, modal.sampleRows, modal.sourceEpsg, modal.perRowEpsgCol]);
  const densityDoubt = useMemo(() => (modal.target === "sg" ? densityUnitDoubt(modal.allRows || modal.sampleRows || [], modal.mapping?.value) : null), [modal.target, modal.mapping?.value, modal.allRows, modal.sampleRows]);
  const [addName, setAddName] = useState("");
  const [addColumn, setAddColumn] = useState("");
  // TASKS.csv #213 — user request: "other software will let the user assign a data type to the added
  // column eg. text, number, category, etc." Type controls how applyCustomFields (ViewerModule.jsx)
  // coerces the raw CSV value: "number" parses it so the field is filterable/sortable like a real
  // numeric layer field rather than a display-only string, "category" trims it to a clean string
  // (for a coded value that should match consistently), "text" keeps it exactly as Papa Parse read it
  // (the original, pre-#213 behavior — the default for any field added without picking a type).
  const [addType, setAddType] = useState("text");
  const addCustomField = () => {
    const name = addName.trim();
    if (!name || !addColumn) return;
    onChange({ ...modal, customFields: [...customFields, { column: addColumn, name, type: addType }] });
    setAddName(""); setAddColumn(""); setAddType("text");
  };
  const removeCustomField = (i) => onChange({ ...modal, customFields: customFields.filter((_, j) => j !== i) });
  const setCustomFieldType = (i, type) => onChange({ ...modal, customFields: customFields.map((cf, j) => (j === i ? { ...cf, type } : cf)) });
  // TASKS.csv #2889 — every number column left over, added at once (the WA iron material-type log: 43 Met_*_pct columns, one Add each)
  const numbersLeft = numberColumnsLeft(modal.headers, modal.allRows || modal.sampleRows || [], modal.mapping, customFields);
  // TASKS.csv #2893 — the file's codes against the layer's (a code layer that already holds another file's rows)
  const codeClash = useMemo(() => {
    if (!modal.mapping?.value || modal.target === "custom" || LAYER_META[modal.target]?.numeric || !TARGET_SCHEMAS[modal.target]?.fields.some((f) => f.key === "from")) return null;
    const o = codeOverlap(storeLayers?.[modal.target], placedRows(modal.allRows || modal.sampleRows || [], modal.mapping) /* #5998 */, modal.mapping.value, modal.mapping.hole_id);
    return otherCodeSystem(o) ? o : null;
  }, [modal.target, modal.mapping?.value, modal.mapping?.hole_id, modal.allRows, storeLayers]);
  const asOwnLayer = () => onChange({ ...modal, target: "custom", customName: String(modal.fileName || "").replace(/ \(\d+ more queued\)$/, "").replace(/\.(csv|txt|xlsx?)$/i, ""), mapping: { hole_id: modal.mapping.hole_id, from: modal.mapping.from, to: modal.mapping.to, depth: "", value: modal.mapping.value } });
  const addAllNumbers = () => onChange({ ...modal, customFields: [...customFields, ...numbersLeft.map((c) => ({ column: c, name: c, type: "number" }))] });
  // TASKS.csv #120 — only targets carrying ABSOLUTE world x/y (collars; every other target is
  // hole-relative and inherits its position from the already-reprojected collar) can meaningfully
  // have a different source CRS than the project.
  const hasAbsoluteXY = schema.fields.some((f) => f.key === "x") && schema.fields.some((f) => f.key === "y");
  // TASKS.csv #5771 — Import waits on the hint, so it is worked out again for the columns now chosen
  const withHint = (m) => ({ ...m, depthUnitHint: depthUnitOf(m.target, m.mapping, m.allRows, storeCollars) || undefined });
  const setTarget = (target) => {
    // TASKS.csv #426 — re-guess the columns for the newly chosen type instead of clearing them all.
    let mapping = guessMapping(target, modal.headers || [], modal.allRows || modal.sampleRows || []);
    // TASKS.csv #1654 (review #1645, Copley) — 'Custom layer' forgot the guesses: Value went back to '— none —' (Rock_Oxidation was the
    // guess), and a table of points (From = To on every row, the SWIR files) kept From / To instead of Depth
    if (target === "custom") mapping = customFromPrevious(mapping, modal.mapping || {}, modal.allRows || modal.sampleRows || []);
    // TASKS.csv #5593 — switched to Collars: longitude / latitude columns as on a first open (#1235); switched away, that CRS goes too
    const ll = lonLatForCollars(target, mapping, modal.headers || [], modal.allRows || modal.sampleRows || []);
    const preset = !!ll && !modal.sourceEpsg;
    const headers = modal.headers || [], rows = modal.allRows || modal.sampleRows || [], cols = azimuthColumn(target, headers, rows, ll ? ll.mapping : mapping);
    onChange(withHint({ ...modal, ...kindFields(target, headers, rows, cols, storeProject) /* #5997 */, ...companionPreset(companionLayers(target, headers, rows, cols), { layers: storeLayers, rows, fileName: modal.fileName }) /* #5998 */, target, mapping: cols, sourceEpsg: preset ? ll.sourceEpsg : modal.degreesPreset ? "" : modal.sourceEpsg, degreesPreset: preset, degreesAreMetres: false }));
  };
  const setMapping = (key, col) => onChange(withHint({ ...modal, mapping: { ...modal.mapping, [key]: col }, ...(key === "x" || key === "y" ? { degreesAreMetres: false } : {}) }));
  const degrees = modal.target === "collars" ? degreesState({ project: storeProject, rows: modal.allRows || modal.sampleRows || [], mapping: modal.mapping, sourceEpsg: modal.sourceEpsg, metres: modal.degreesAreMetres, perRowEpsgCol: modal.perRowEpsgCol }) : null; // #5593

  const logOn = !!logChannelsFor(modal.target, modal.headers, modal.allRows || modal.sampleRows || [], modal.mapping, modal.logChannels); // #2160 — the channels are the values
  const recOn = modal.target === "recovery" && !modal.mapping.value && !modal.recoveryCalcOff && !!recoveryColumns(modal.headers); // #2891 — the value is computed
  const minOn = !logOn && !!mineralPlan(modal.target, modal.headers, modal.allRows || modal.sampleRows || [], modal.mapping || {}, modal); // #3205 — the minerals are the values
  const missingRequired = schema.fields.filter((f) => f.required && !modal.mapping[f.key] && !(zOptional(modal.target) && f.key === "z") /* #3955 */ && !(logOn && f.key === "value") && !(recOn && f.key === "value") && !(minOn && f.key === "value") && !(perHole?.noXY && ["x", "y", "z"].includes(f.key)) /* #2399 */)
    .concat(schema.oneOf && !schema.oneOf.some((keys) => keys.every((k) => modal.mapping[k])) ? [{ key: "oneOf", label: "From + To, or Depth" }] : []); // #605
  // TASKS.csv #2895 (review #2876, WA iron) — magnetic azimuths with no survey date: Import was enabled, the dialog closed and nothing
  // was imported (the commit refuses it), so the mapping had to be redone from a fresh drop. The button waits for the date instead.
  const northShown = importHasAzimuths(modal.target, modal.mapping); // #5650: the north block, its date and what Import waits for
  const needsDate = northShown && modal.azimuthRef === "magnetic" && !/^\d{4}-\d{2}-\d{2}$/.test(modal.azimuthDate || "");
  const sampleTable = useMemo(() => isSurfaceSampleTable(modal.headers || [], modal.allRows || modal.sampleRows) && !!qcColumns(modal.headers || []).sample_id, [modal.headers, modal.allRows, modal.sampleRows]); // TASKS.csv #4261 — a sample id with easting / northing
  // the Options notes that warn, each with the same condition as on the Options step (the units block shows only where there are lengths or collars;
  // the north block only with compass bearings, northShown above)
  const unitsShown = (TARGET_SCHEMAS[modal.target]?.fields || []).some((f) => ["depth", "from", "to", "length", "z"].includes(f.key)) || modal.target === "collars";
  // TASKS.csv #4153 (Kendal review) — no north in the file and none recorded on the project: asked, not taken as grid north in silence (in BC magnetic north is ~18° off)
  const needsNorth = northShown && !modal.azimuthRef;
  // TASKS.csv #5400 — feet or metres, per column: the person's choice, else what the headers say; a feet CRS with a silent header is asked
  const crsFeet = isFootCrs(modal.sourceEpsg || (crsUnset ? null : projectEpsg));
  const unitsFor = importUnitPlan(modal, crsFeet);
  const lengthUnit = unitMark(unitsFor, "length"); // TASKS.csv #5938 — it was only under Fine-tune
  const unitsSaid = unitLine(unitsFor, modal.units), xyFeet = coordinateLine(modal.mapping, modal.rowUnits, crsFeet);
  const unitsText = unitsShown ? [unitsSaid.line, xyFeet].filter(Boolean).join(" ") : "", unitsTip = [unitsSaid.tip, xyFeet].filter(Boolean).join(" ");
  const unitsAsked = unitsShown && unitsFor.mode === "ask";
  const headerChoice = importUnitPlan({ ...modal, units: undefined }, crsFeet).mode === "headers";
  const hintShows = !!modal.depthUnitHint && (modal.depthUnitHint.kind === "feet" ? unitsFor.mode === "m" || unitsAsked : unitsFor.mode === "ft");
  const coming = rowsComing(modal, svCollars); // #6033
  const blocked = missingRequired.length > 0 || needsDate || needsNorth || importCount(modal) === 0;
  const importPrimary = { label: tr("Import {rowCount} rows", { rowCount: coming }), onClick: onCommit, disabled: blocked || unitsAsked /* #5400, #5771 */, attrs: { "data-autofocus": "" } /* TASKS.csv #3533 — Enter accepts the guesses */ };
  if (degreesText(degrees)) importPrimary.disabled = true; // TASKS.csv #5593 — never imported as metres unasked
  const zeroRows = importCount(modal) === 0 ? tr("The row filter keeps no row: tick at least one value under Rows.") : ""; // TASKS.csv #2431 — the row filter keeps none
  // TASKS.csv #5653 — the first thing Import waits for, said beside it on either step; clicking it goes to the control (data-need)
  const first = missingRequired[0];
  const need = zeroRows ? { text: zeroRows, step: 0, on: "rows" }
    : first ? { text: first.key === "oneOf" ? tr("Choose From + To, or Depth") : tr("Choose the {field} column", { field: tr(first.label) }), step: 0, on: first.key === "oneOf" ? schema.oneOf[0][0] : first.key }
    : degreesText(degrees) ? { text: degreesAsked(), step: 0, on: "degrees" }
    : needsNorth ? { text: tr("Choose how azimuths were measured"), step: 0, on: "north" }
    : needsDate ? { text: tr("Type the survey date"), step: 0, on: "date" }
    : unitsAsked ? { text: tr("Choose metres or feet"), step: 0, on: "units" } : null;
  const why = need ? { hint: need.text, hintGo: () => { setAt(need.step); setTimeout(() => { const el = document.querySelector(`[data-step-dialog] [data-need="${need.on}"]`); const c = el?.matches("input, select") ? el : el?.querySelector("input, select, button") || el; el?.closest("details")?.setAttribute("open", ""); c?.focus(); c?.scrollIntoView?.({ block: "center" }); }, 0); } } : { hint: "" };
  // #5779 — one screen. What Import waits on, and every warning, is in sight (the amber box, the mapping, the top row); the fold holds the rest
  const allRows = modal.allRows || modal.sampleRows || [];
  // TASKS.csv #5821 — these two read every row: once per table, not at every redraw
  const preset = useMemo(() => defaultRowFilter(modal.headers, allRows, { qc: modal.target !== "assays" }), [modal.headers, modal.allRows, modal.sampleRows, modal.target]);
  const valueBlanks = useMemo(() => blankShare(modal.allRows, modal.mapping?.value, modal.mapping), [modal.allRows, modal.mapping]); // mapping: #6080
  const rowsUp = modal.rowFilter !== undefined || !!preset || !!zeroRows;
  const dipShown = !!schema.dipConvention && (modal.target !== "collars" || !!modal.mapping?.dip); /* TASKS.csv #3542 — a collar file with no dip column has no sign to choose */
  const dipWhy = dipShown && modal.dipGuess && modal.dipConvention === "pos_down"; // TASKS.csv #2886 — the file decided it: say why
  const unitsUp = unitsShown && !!(unitsText || hintShows || unitsAsked); // the unit: in the amber box when asked or said, else under Fine-tune
  const amber = unitsUp || !!degrees || (modal.target === "collars" && !modal.mapping?.z) || !!densityDoubt || !!layerNoCollar || !!uncollared || northShown || dipWhy;
  const rowFilterPart = (
          <div data-need="rows" tabIndex={-1} style={{ flexBasis: "100%" }}><RowFilterBox modal={modal} onChange={onChange} sel={sel} coming={modal.logTable ? null : coming} /></div>
  );
  const unitRows = unitsShown && (
    <div>
                {unitsText && <div role="note" data-units-line="" title={unitsTip} style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6 }}>{unitsText}</div>}
                {hintShows && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.45 }}>{/* TASKS.csv #3692 */}{depthHintText(modal.depthUnitHint)}</div>}
                <div data-need="units" role="radiogroup" aria-label={tr("Units")} style={{ display: "flex", gap: 14, fontSize: "var(--font-size-base)" }}>
                  {unitChoices(headerChoice).map(([v, name]) => (
                    <label key={v} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                      <input type="radio" name="units" checked={unitsFor.mode === v} onChange={() => onChange({ ...modal, units: v })} />{" "}{name}</label>
                  ))}
                </div>
    </div>
  );
  // TASKS.csv #5819 — the closed fold's heading lists what it holds for this file: metres / feet can be in it
  const holds = [!unitsUp && unitsShown && tr("units"), !rowsUp && tr("rows"), tr("extra fields"), hasAbsoluteXY && tr("per-row CRS"), ...(modal.target === "collars" ? [tr("elevation shift"), tr("mine grid")] : [])].filter(Boolean);
  const gridFit = () => {
    if (modal.target !== "collars" || !modal.localGridOn) return {};
    try { return { fit: fitSimilarity(parseControlPoints(modal.localGridText)) }; } catch (e) { return { fitErr: e.message }; }
  };
  const collarExtras = () => { const { fit = null, fitErr = null } = gridFit(); return (
    <>
                {modal.target === "collars" && (
                  <div style={{ marginTop: 10 }}>
                    {/* TASKS.csv #2497 — the shift on its own: a project kept on its mine grid, or MGA X / Y with the mine RL, says "RL is +1000" without control points */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontSize: "var(--font-size-base)" }}>{tr("Elevation shift")}{" "}<NumberInput allowEmpty value={modal.zShift === "" ? null : modal.zShift ?? null} onChange={(v) => onChange({ ...modal, zShift: v == null ? "" : String(v) })} style={{ ...sel, width: 90 }} aria-label={tr("Elevation shift in metres")} /> m <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("added to every collar elevation (e.g. -1000 for a mine datum)")}</span></div>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: "var(--font-size-base)" }}>
                      <input type="checkbox" checked={!!modal.localGridOn} onChange={(e) => onChange({ ...modal, localGridOn: e.target.checked })} />{" "}{tr("X/Y are on a local mine grid")}</label>
                    {modal.localGridOn && (
                      <div style={{ marginTop: 6, marginLeft: 22 }}>
                        <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Two or more control points, one per line:")}{" "}<code>local_x local_y project_x project_y</code>{" "}{(crsUnset ? tr("— choose the project CRS first (status bar): each point is one place on both grids (a surveyed pin, a re-located hole). Leave Source CRS blank.") : tr("— each point is one place on both grids (a surveyed pin, a re-located hole), its project coordinates in EPSG:{v}. Leave Source CRS blank; scale and rotation are fitted.", { v: projectEpsg ?? "?" }))}</div>
                        <textarea dir="ltr" value={modal.localGridText || ""} onChange={(e) => onChange({ ...modal, localGridText: e.target.value })} rows={4} spellCheck={false} placeholder={"10000 5000 463000.0 6178000.0" + String.fromCharCode(10) + "12500 5200 463629.0 6178421.5"} style={{ ...sel, width: "100%", fontFamily: "monospace", resize: "vertical" }} aria-label={tr("Local grid control points")} />
                        <div role="status" style={{ marginTop: 6, fontSize: "var(--font-size-sm)", color: fitErr ? "var(--color-danger-icon-strong)" : "var(--color-text-secondary)" }}>
                          {fitErr || (fit && tr("Fitted from {n} points: scale {scale}, rotation {rotationDeg}° counter-clockwise from the local grid to the map, RMS misfit {rmsM} m{v}. Residuals: {v2} m.", { n: fit.n, scale: fit.scale.toFixed(6), rotationDeg: fit.rotationDeg.toFixed(3), rmsM: fit.rmsM.toFixed(2), v: fit.n === 2 ? tr(" (two points fit exactly — add a third to check the fit)") : fit.rmsM > 2 ? tr(" — large: check the control points") : "", v2: fit.residuals.map((r) => r.toFixed(2)).join(", ") }))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
    </>
  ); };
  const flow = [
    { key: "columns", label: tr("Columns"), missing: !!first || !!degreesText(degrees), primary: importPrimary, ...why, render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
          <Field label={tr("What kind of data is this?")}>
          <select aria-label={tr("Import as")} value={modal.target} onChange={(e) => setTarget(e.target.value)} style={{ ...sel, width: 260 }}>
            {Object.entries(TARGET_SCHEMAS).map(([k, v]) => <option key={k} value={k}>{tr(v.label)}</option>)}
          </select>
          </Field>
          {dipShown && (
            <Field label={tr("Dip sign")}>
              <select aria-label={tr("Dip sign")} value={modal.dipConvention} onChange={(e) => onChange({ ...modal, dipConvention: e.target.value })} style={sel}>
                <option value="neg_down">{tr("Negative = down")}</option>
                <option value="pos_down">{tr("Positive = down")}</option>
              </select>
            </Field>
          )}
          {modal.target === "structure" && modal.mapping.alpha && modal.mapping.beta && ( /* TASKS.csv #427 — which scribed line beta is measured from (oriented core) */
            <Field label={tr("Beta is measured clockwise (looking down-hole) from the")}>
              <select value={modal.betaRefLine || "bottom"} onChange={(e) => onChange({ ...modal, betaRefLine: e.target.value })} aria-label={tr("Beta is measured clockwise (looking down-hole) from the")} style={sel}>
                <option value="bottom">{tr("Bottom-of-hole line (usual)")}</option>
                <option value="top">{tr("Top-of-hole line")}</option>
              </select>
            </Field>
          )}
          {hasAbsoluteXY && (
            <div title={tr("Only if not the project's: x/y are reprojected.")} style={{ flex: "1 1 260px", minWidth: 0 }}>
              <SourceCrsField
                value={modal.sourceEpsg || ""} onChange={(c) => onChange({ ...modal, sourceEpsg: c === "" ? "" : String(c) })} mineGrid={modal.target === "collars" ? mineSourceOf(storeProject) : null /* #2811 — collars are what this import reprojects */}
                defaultText={perRowCrsText ? perRowCrsText /* TASKS.csv #3542 — the file's own CRS column says it */ : ownGridText(storeProject) || (crsUnset ? tr("The project CRS isn't chosen yet — pick these coordinates' CRS here, or GeoStrix asks on import") : tr("Same as project — {v}", { v: crsName(projectEpsg) || tr("EPSG:{v}", { v: projectEpsg ?? "?" }) }))}
              />
            </div>
          )}
          <span className="ge-stat" style={{ marginInlineStart: "auto", marginTop: -3, fontSize: "var(--font-size-sm)", alignSelf: "flex-start" }}><RowsOf coming={coming} total={modal.rowCount}>{coming === 1 ? tr("1 row") : <BoldValue text={tr("{n} rows", { n: "\u0001" })} value={coming.toLocaleString()} />}</RowsOf></span>
        </div>
          {/* TASKS.csv #1649 — a guess that would have replaced another file's log, and what the current choice replaces */}
          {/* TASKS.csv #1649 / #2021 — a guessed layer that would replace another file's rows stays the guess: the replace alert below says what it
              replaces (Ctrl+Z undoes it), and Custom layer is one choice away */}
          {modal.pointDensity && ( /* TASKS.csv #3665 — point density readings (From = To) stay a Custom layer, and the dialog says why and what to do */
            <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: 0, lineHeight: 1.45 }}>
              {tr("To use these as Specific gravity, give each reading a From–To interval: point readings (From = To) cannot be length-weighted, so they open as a Custom layer.")}
            </div>
          )}
          {perHole && ( /* TASKS.csv #2659 */
            <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", margin: 0, lineHeight: 1.4 }}>
              {perHole.noXY /* #2399 */
                ? tr("Per-hole values for {n} of the project's holes: importing adds {cols} to those holes as attributes (blanks and -999 left out); no hole is added.", { n: perHole.n.toLocaleString(), cols: perHole.columns.slice(0, 6).join(", ") + (perHole.columns.length > 6 ? "…" : "") })
                : tr("Per-hole values: all {n} hole(s) are already in the project; importing adds {cols} to them by hole id, and no hole is added.", { n: perHole.n.toLocaleString(), cols: perHole.columns.slice(0, 6).join(", ") + (perHole.columns.length > 6 ? "…" : "") })}
            </div>
          )}
          {/* TASKS.csv #2338 — a custom layer's name: two columns of one file were two layers both called after the file */}
          {modal.target === "custom" && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Layer name")}
              <input aria-label={tr("Custom layer name")} value={modal.customName ?? ""} placeholder={`${String(modal.fileName || "").replace(/\.(csv|tsv|txt)$/i, "")}${modal.mapping?.value ? `: ${modal.mapping.value}` : ""}`} onChange={(e) => onChange({ ...modal, customName: e.target.value })} style={{ ...sel, flex: 1, minWidth: 0 }} />
            </label>
          )}
          {replaceInfo && (
            <div role="alert" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: 0, lineHeight: 1.4 }}>
              {tr("Importing as {layer} replaces {n} row(s) from {src} in {holes} hole(s) (Ctrl+Z undoes it).", { layer: tr(LAYER_META[replaceInfo.target]?.label || replaceInfo.target), n: replaceInfo.n, src: replaceInfo.src || tr("an earlier import"), holes: replaceInfo.holes })}
            </div>
          )}
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 300px", maxWidth: 360, minWidth: 0 }}>
            <div style={head}>{tr("Column mapping")}</div>
          {schema.fields.map((f) => (
            <div key={f.key} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <div title={tr(f.label)} style={{ width: 110, fontSize: "var(--font-size-base)", color: f.required ? "var(--color-text)" : "var(--color-text-secondary)", flexShrink: 0 }}>
                {shortName(tr(f.label))}{f.key === "length" && lengthUnit && <bdi>{lengthUnit}</bdi>}{/* #5938 */}{f.required && <span style={{ color: "var(--color-danger-solid)" }}> *</span>}
              </div>
              <select data-need={f.key} aria-label={tr(f.label) + (f.key === "length" ? lengthUnit : "")} value={modal.mapping[f.key] || ""} onChange={(e) => setMapping(f.key, e.target.value)} style={{ ...sel, flex: 1, minWidth: 0, borderColor: f.required && !modal.mapping[f.key] ? "var(--color-danger-border-strong)" : "var(--color-border)" }}>
                <option value="">{tr("— none —")}</option>
                {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
              {f.key === "value" && codeClash && ( /* TASKS.csv #2893 — another code system than the layer's: said, with the way out */
                <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.45 }}>
                  {tr(codeClash.shared ? "Only {shared} of the {n} codes in {col} are in {layer}, which holds {m} codes from {files}: adding them puts two code systems in one layer." : "None of the {n} codes in {col} is in {layer}, which holds {m} codes from {files}: adding them puts two code systems in one layer.", { shared: codeClash.shared, n: codeClash.codes, col: modal.mapping.value, layer: tr(LAYER_META[modal.target]?.label || modal.target), m: codeClash.layerCodes, files: codeClash.files.slice(0, 3).join(", ") || tr("an earlier import") })}{" "}
                  <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={asOwnLayer} style={{ color: "var(--color-accent-dark)", cursor: "pointer" }}>{tr("Import it as its own layer")}</span>
                </div>
              )}
              {f.key === "value" && modal.target === "mnlgy" && numericCodes(modal.allRows || modal.sampleRows || [], modal.mapping.value) && ( /* TASKS.csv #3307 — numbers as mineral codes: a legend row per number */
                <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("Choose a column of mineral names (or the per-mineral amount columns): {col} holds numbers, and each number would be its own legend row.", { col: modal.mapping.value })}</div>
              )}
              {f.key === "value" && modal.valueGuess?.numeric && modal.mapping.value === modal.valueGuess.col && ( /* TASKS.csv #3204 — a number column guessed, said as one */
                <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("No column name matched, so {col} was chosen: the file's only number column left. Check it is the one to draw.", { col: modal.valueGuess.col })}</div>
              )}
              {f.key === "value" && modal.valueGuess && !modal.valueGuess.numeric && modal.mapping.value === modal.valueGuess.col && ( /* TASKS.csv #2889 — a guess, said as one */
                <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("No column name matched, so {col} was chosen: the file's only column of codes ({n} codes). Check it is the one to draw.", { col: modal.valueGuess.col, n: modal.valueGuess.codes })}</div>
              )}
              {/* TASKS.csv #2182 — a coded log's Value column blank on many rows: those rows are skipped, said before the import */}
              {f.key === "value" && !fieldNeedsNumber(f) && modal.target !== "custom" && !LAYER_META[modal.target]?.numeric /* #2900 (5) — a numeric layer has no codes */ && modal.mapping.value && (() => { const b = valueBlanks; if (!b || !b.blank) return null; const many = b.blank / b.total >= 0.2; /* #2493 — always said, with the choice to keep them */ return (
                <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: many ? "var(--color-warn-text)" : "var(--color-text-muted)" }}>
                  {modal.keepBlankCodes ? tr("{col} is blank on {pct} % of the rows ({n} of {m}): those rows are kept as (no code), unless a next code column has a code.", { col: modal.mapping.value, pct: blankPct(b.blank, b.total), n: b.blank.toLocaleString(), m: b.total.toLocaleString() })
                    : tr("{col} is blank on {pct} % of the rows ({n} of {m}): those rows have no code and are skipped.", { col: modal.mapping.value, pct: blankPct(b.blank, b.total), n: b.blank.toLocaleString(), m: b.total.toLocaleString() })}
                  <label style={{ display: "inline-flex", gap: 4, alignItems: "center", marginInlineStart: 8 }}><input type="checkbox" checked={!!modal.keepBlankCodes} onChange={(e) => onChange({ ...modal, keepBlankCodes: e.target.checked })} />{tr("Keep them as (no code)")}</label>
                </div>); })()}
              {f.key === "value" && companions.map((c) => ( /* TASKS.csv #5278, #5998 */
                <label key={c.target} style={{ flexBasis: "100%", display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-sm)" }}><input type="checkbox" checked={!(modal.companionsOff || []).includes(c.target)} onChange={(e) => { const off = (modal.companionsOff || []).filter((k) => k !== c.target); onChange({ ...modal, companionsOff: e.target.checked ? off : [...off, c.target] }); }} />{there.includes(c.target) ? tr("Also {layer}: {col} (already loaded)", { layer: tr(LAYER_META[c.target]?.label || c.target), col: c.column }) : tr("Also {layer}: {col}", { layer: tr(LAYER_META[c.target]?.label || c.target), col: c.column })}</label>
              ))}
              {fieldNeedsNumber(f) && modal.mapping[f.key] && columnHasNoNumbers(modal.sampleRows, modal.mapping[f.key]) && <div role="alert" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-danger-icon)" }}>{tr("\"{col}\" has no numbers in the preview rows: {field} needs a number.", { col: modal.mapping[f.key], field: tr(f.label) })}</div>}
            </div>
          ))}
              {missingRequired.length > 0 && (
                <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-danger-icon)" }}>
                  {/* TASKS.csv #2165 — which column names were looked for: the file's own name for it is then easy to spot (or it is not this kind of table) */}
                  {missingRequired.filter((f) => f.aliases?.length).map((f) => <div key={f.key} style={{ color: "var(--color-text-muted)" }}>{tr("{field}: no column matched; the names looked for are {names}.", { field: tr(f.label), names: f.aliases.slice(0, 10).join(", ") + (f.aliases.length > 10 ? ", …" : "") })}</div>)}
                </div>
              )}
              {/* TASKS.csv #2848 — no hole column but X / Y and a measurement: survey stations, which Geophysics > Point survey imports */}
              {/* TASKS.csv #4097 — a map file's points (a station shapefile): Point survey reads no shapefile, so they go to Map layers */}
              {missingRequired.some((f) => f.key === "hole_id") && modal.file && MAP_FILE.test(modal.file.name || "") && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <span style={{ flex: 1 }}>{tr("No hole column: a map file's points go to Map layers.")}</span>
                  <button type="button" onClick={() => { const file = modal.file; onCancel(); requestModuleAction("import-as-map-layer", { file }); }} className="gs-btn gs-btn--sm" style={{ whiteSpace: "nowrap" }}>{tr("Add to Map layers")}</button>
                </div>
              )}
              {/* TASKS.csv #4128 — easting / northing with a strike and a dip and no hole column: outcrop measurements, which Geological Mapping > Outcrop structures reads (it was offered only as a hole table, Import disabled) */}
              {missingRequired.some((f) => f.key === "hole_id") && modal.file && !MAP_FILE.test(modal.file.name || "") && looksLikeSurfaceStructures(modal.headers) && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <span style={{ flex: 1 }}>{tr("No hole column: these read as outcrop structures.")}</span>
                  <button type="button" onClick={() => { const file = modal.file; onCancel(); goToModule("surface"); handStructureFiles([file]); }} className="gs-btn gs-btn--sm" style={{ whiteSpace: "nowrap" }}>{tr("Add to Outcrop structures")}</button>
                </div>
              )}
              {/* TASKS.csv #4261 (#4245) — a sample id with easting / northing and no hole: rock or soil samples (the SWIR flags of 193 rocks were offered as survey stations), added to the surface samples by their id */}
              {missingRequired.some((f) => f.key === "hole_id") && modal.file && !MAP_FILE.test(modal.file.name || "") && !looksLikeSurfaceStructures(modal.headers) && sampleTable && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <span style={{ flex: 1 }}>{tr("No hole column: these read as surface samples.")}</span>
                  <button type="button" onClick={() => { const file = modal.file; onCancel(); goToModule("geochem"); requestModuleAction("import-surface-file", { file }); }} className="gs-btn gs-btn--sm" style={{ whiteSpace: "nowrap" }}>{tr("Add to surface samples")}</button>
                </div>
              )}
              {missingRequired.some((f) => f.key === "hole_id") && modal.file && !MAP_FILE.test(modal.file.name || "") && !looksLikeSurfaceStructures(modal.headers) && !sampleTable && looksLikeStationTable(modal.headers) && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <span style={{ flex: 1 }}>{tr("No hole column: if these are survey stations (X, Y and a measurement), import them under Geophysics > Point survey.")}</span>
                  <button type="button" onClick={() => { const file = modal.file; onCancel(); goToModule("geophysics"); requestModuleAction("geophysics-drop", { files: [file] }); }} className="gs-btn gs-btn--sm" style={{ whiteSpace: "nowrap" }}>{tr("Import as survey stations")}</button>
                </div>
              )}
              {/* TASKS.csv #4164 — a table GeoStrix cannot place (Import disabled, none of the pointers above fits): asked in words, not left as a mapping form */}
              {missingRequired.length > 0 && modal.file && !MAP_FILE.test(modal.file.name || "") && !(missingRequired.some((f) => f.key === "hole_id") && (looksLikeSurfaceStructures(modal.headers) || looksLikeStationTable(modal.headers))) && (
                <div data-what-is-this="" role="group" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
                  <b>{tr("What is this?")}</b>
                  <button type="button" onClick={() => { const file = modal.file; onCancel(); requestModuleAction("import-as-assays", { file }); }} className="gs-btn gs-btn--sm">{tr("Assays")}</button>
                  <button type="button" onClick={() => onChange({ ...modal, target: "custom", customName: String(modal.fileName || "").replace(/ \(\d+ more queued\)$/, "").replace(/\.(csv|txt|xlsx?)$/i, ""), mapping: guessMapping("custom", modal.headers || []) })} className="gs-btn gs-btn--sm">{tr("Import it as its own layer")}</button>
                  <button type="button" onClick={onCancel} className="gs-btn gs-btn--sm">{tr("Leave it out")}</button>
                </div>
              )}
          </div>
          <div style={{ flex: "3 1 460px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
            <div style={head}>{tr("Preview")}</div>
          {/* User request: highlight the columns currently selected in the mapping above, right in the
              preview table, so it's obvious at a glance which raw CSV columns are actually being used
              (and which are being ignored) before committing the import. Maps column name -> the
              field label(s) it's mapped to (a column CAN legitimately be picked for more than one
              field, e.g. reusing a "depth" column for both from/to on a point-style schema) so the
              header caption always reflects every mapping, not just the first one found. */}
          {(() => {
            const colToFields = {};
            schema.fields.forEach((f) => {
              const col = modal.mapping[f.key];
              if (!col) return;
              (colToFields[col] = colToFields[col] || []).push(shortName(tr(f.label)));
            });
            customFields.forEach((cf) => { (colToFields[cf.column] = colToFields[cf.column] || []).push(cf.name); });
            return (
              <div style={{ overflowX: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-sm)" }}>
                  <thead>
                    <tr>
                      {modal.headers.map((h) => {
                        const mapped = colToFields[h];
                        return (
                          <th key={h} style={mapped ? thMapped : th}>
                            {h}
                            {mapped && <div style={mappedCaption}>{mapped.join(" + ")}</div>}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {modal.sampleRows.map((r, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid var(--color-hover-bg)" }}>
                        {modal.headers.map((h) => <td key={h} style={colToFields[h] ? tdMapped : td}>{String(r[h] ?? "")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
            </div>
            {amber && (
              <div data-import-asks="" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 12, borderRadius: 8, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)" }}>
          {/* TASKS.csv #396 — which north the file's azimuths are measured from. GeoStrix draws against the
              project grid; magnetic azimuths at Harry are ~17-19 deg off grid north. */}
          {northShown /* #3542 — no azimuth column, no north to choose */ && (
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr("Azimuths in this file are measured from")}</div>
              {modal.azimuthRefFrom && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{modal.azimuthRef === "magnetic" ? tr("Set from its {col} column: magnetic north. Change if wrong.", { col: modal.azimuthRefFrom }) : tr("Set from the file's {col} column.", { col: modal.azimuthRefFrom })}</div>}{/* #1647; #4060 — said why magnetic is chosen */}
              {modal.azimuthRefShare && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 }}>{tr("Change to grid north if that is what these azimuths are: true north is chosen because {n} of {of} stations name a gyro ({others} on the rest).", { n: modal.azimuthRefShare.n.toLocaleString(), of: modal.azimuthRefShare.of.toLocaleString(), others: modal.azimuthRefShare.others.join(", ") })}</div>}{/* #3734 */}
              {modal.azimuthToolsCol && !modal.azimuthRefFrom && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 4 }}>{tr("The file's {col} column names both gyro and magnetic tools, which read different norths: choose the north these azimuths are in.", { col: modal.azimuthToolsCol })}</div>}{/* #3209 */}
              {modal.azimuthRefAlso?.length > 0 && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 4 }}>{tr("{col} is read of the azimuth columns {list}: pick another as the Azimuth column above, and set its north below, to read it.", { list: [modal.azimuthRefFrom, ...modal.azimuthRefAlso.map((a) => a.col)].join(", "), col: modal.azimuthRefFrom })}</div>}{/* #2154 */}
              <div data-need="north" style={{ display: "flex", flexWrap: "wrap", columnGap: 18, rowGap: 4, fontSize: "var(--font-size-base)" }}>
                {Object.entries(AZIMUTH_REFS).map(([k, text]) => (
                  <label key={k} title={tr(text)} style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input type="radio" name="azref" checked={modal.azimuthRef === k /* #4153 — none until chosen */} onChange={() => onChange({ ...modal, azimuthRef: k })} /> {tr(AZIMUTH_REF_SHORT[k])}
                  </label>
                ))}
                {trueTurn != null && <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{Math.abs(trueTurn) < 0.005 ? tr("At the project's collars true north and grid north coincide (no grid convergence): these azimuths are used as they are.") : tr(trueTurn > 0 ? "At the project's collars true north lies {deg}° east of grid north (the grid convergence): these azimuths are turned by +{deg}° to grid north." : "At the project's collars true north lies {deg}° west of grid north (the grid convergence): these azimuths are turned by −{deg}° to grid north.", { deg: Math.abs(trueTurn).toFixed(2) })}</div>}{/* #3302 */}
                {/* TASKS.csv #2491 — true / magnetic north with no project CRS: said here, before Import, not only in the notice after */}
                {crsUnset && (modal.azimuthRef === "true" || modal.azimuthRef === "magnetic") && (() => {
                  const tie = tieOf(storeProject);
                  if (!tie && fileCrsTurn && modal.azimuthRef === "true") return <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("The file's coordinate system (EPSG:{epsg}) becomes the project's: these azimuths are turned by true north's {deg}° {dir} of grid north.", { epsg: fileCrsTurn.epsg, deg: Math.abs(fileCrsTurn.deg).toFixed(2), dir: fileCrsTurn.deg > 0 ? tr("east") : tr("west") })}</div>; // #3740
                  return tie
                    ? <div role="note" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Converted to the local grid's north through its tie to EPSG:{epsg} (grid rotation {rot}°), at each hole's collar.", { epsg: tie.epsg, rot: tie.rotationDeg.toFixed(2) })}</div>
                    : <div role="alert" style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{storeProject?.localGrid
                      ? tr("Tie the local grid first (Maps > Coordinates): until then these azimuths are kept as in the file.")
                      : modal.target === "collars" // #2900 (1) — a collar import asks for the CRS first, and the azimuths are converted then
                        ? tr("The project has no coordinate system yet: importing these collars asks for it first, and these azimuths are then converted to grid north.")
                        : tr("Choose the project CRS first: until then these azimuths are kept as in the file.")}</div>;
                })()}
                {/* TASKS.csv #490 — which grid "grid north" is. Collars: the Source CRS above (their azimuths are
                    turned with their coordinates). Survey / structure files have no coordinates: pick the CRS here. */}
                {modal.azimuthRef === "grid" && modal.target === "collars" && modal.sourceEpsg && !isMineSource(modal.sourceEpsg) /* #2811 */ && Number(modal.sourceEpsg) !== Number(projectEpsg) && (
                  <div style={{ flexBasis: "100%", fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.4 }}>{tr("Grid north of the Source CRS above ({crs}): azimuths are turned to the project grid along with the coordinates.", { crs: crsName(modal.sourceEpsg) || `EPSG:${modal.sourceEpsg}` })}</div>
                )}
                {modal.azimuthRef === "grid" && modal.target !== "collars" && (
                  <div style={{ flexBasis: "100%" }}>
                    <SourceCrsField
                      label={tr("Grid of")} value={modal.azimuthGridEpsg || ""}
                      onChange={(c) => onChange({ ...modal, azimuthGridEpsg: c === "" ? "" : String(c) })} mineGrid={mineSourceOf(storeProject) /* #2811 */}
                      defaultText={ownGridText(storeProject) || (crsUnset ? tr("The project CRS — not chosen yet") /* #2179: not the placeholder's name */ : tr("The project CRS — {v}", { v: crsName(projectEpsg) || tr("EPSG:{v}", { v: projectEpsg ?? "?" }) }))}
                      title={tr("The grid these azimuths were measured on, if not the project's (the next UTM zone): each is turned to the project grid at its collar.")}
                    />
                  </div>
                )}
                {modal.azimuthRef === "magnetic" && (
                  <label style={{ display: "flex", alignItems: "center", gap: 6, flexBasis: "100%" }}>{tr("Survey date")}<input type="date" data-need="date" value={modal.azimuthDate || ""} onChange={(e) => onChange({ ...modal, azimuthDate: e.target.value })} style={{ ...sel, width: "auto" }} />
                    <span style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("IGRF-14 declination plus grid convergence")}</span>
                  </label>
                )}
              </div>
            </div>
          )}
              {needsNorth && <div role="alert" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-danger-icon)" }}>{tr("Not in the file: choose one.")}</div>}{/* #4153 */}
                {unitsUp && unitRows}
          {degrees && <div data-need="degrees" style={{ flexBasis: "100%" }}><DegreesLine state={degrees} epsg={modal.sourceEpsg} onDegrees={() => onChange({ ...modal, sourceEpsg: "4326" })} onMetres={() => onChange({ ...modal, degreesAreMetres: true, ...(degrees === "untied" ? { sourceEpsg: "" } : {}) /* #5994 */ })} /></div>}{/* #5593 */}
                <CollarElevationChoice modal={modal} onChange={onChange} />{/* #3955 */}
                {dipWhy && <div role="note" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", lineHeight: 1.4 }}>{tr("Choose Negative = down for underground up-holes: every dip here is positive and steep ({n} row(s)), so it is read as Positive = down.", { n: modal.dipGuess.n.toLocaleString() })}</div>}
          {densityDoubt && <div role="alert" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: 0, lineHeight: 1.4 }}>{tr("Divide by 1000 in the file if this is kg/m³: the middle value, {m}, is not a density in t/m³ (usually 1.5 to 6), and tonnes use this layer.", { m: String(+densityDoubt.median.toPrecision(4)) })}</div> /* #3529 */}
          {layerNoCollar && ( /* TASKS.csv #4149 */
            <div role="alert" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: 0, lineHeight: 1.4 }}>
              {noCollarText(layerNoCollar.nc)}
              {layerNoCollar.map && (
                <label style={{ display: "flex", gap: 6, alignItems: "flex-start", marginTop: 4, cursor: "pointer" }}>
                  <input type="checkbox" checked={!!modal.mapCollarIds} onChange={(e) => onChange({ ...modal, mapCollarIds: e.target.checked })} style={{ marginTop: 2 }} />
                  <span>{tr("Use the collars' ids: {list}.", { list: layerNoCollar.map.list })}</span>
                </label>
              )}
            </div>
          )}
          {uncollared && ( /* TASKS.csv #3202 */
            <label style={{ display: "flex", gap: 6, alignItems: "flex-start", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)", margin: 0, lineHeight: 1.4, cursor: "pointer" }}>
              <input type="checkbox" checked={modal.dropUncollared !== false} onChange={(e) => onChange({ ...modal, dropUncollared: e.target.checked })} style={{ marginTop: 2 }} />
              <span>{tr("Leave out the {stations} station(s) of {n} hole id(s) with no collar in the project ({ids}): they cannot be placed.", { stations: uncollared.stations.toLocaleString(), n: uncollared.ids.length, ids: idList(uncollared.ids) })}</span>
            </label>
          )}
              </div>
            )}
            <div>
          {modal.target === "recovery" && !modal.mapping.value && (() => { const rc = recoveryColumns(modal.headers); if (!rc) return null; const run = rc.drilled || tr("To − From"); return ( /* TASKS.csv #2891 */
            <label style={{ display: "flex", gap: 6, alignItems: "flex-start", fontSize: "var(--font-size-sm)", color: "var(--color-text)", marginBottom: 12, lineHeight: 1.45 }}>
              <input type="checkbox" checked={!modal.recoveryCalcOff} onChange={(e) => onChange({ ...modal, recoveryCalcOff: !e.target.checked })} style={{ marginTop: 2 }} />
              <span>{rc.loss ? tr("No recovery column: compute Recovery % from {loss} and {run}, as (run − loss) / run × 100.", { loss: rc.loss, run }) : tr("No recovery column: compute Recovery % from {rec} and {run}, as recovered / run × 100.", { rec: rc.recovered, run })}</span>
            </label>); })()}
          <CoordSetsNote modal={modal} project={storeProject} />{/* #2492 */}
          <LogChannelsBox modal={modal} onChange={onChange} sel={sel} />{/* #2160 */}
          {!logChannelsFor(modal.target, modal.headers, modal.allRows || modal.sampleRows || [], modal.mapping, modal.logChannels) && <MineralPercentBox modal={modal} onChange={onChange} sel={sel} />}{/* #3205 */}
              {rowsUp && rowFilterPart}
          {/* TASKS.csv #1511 — one table per alteration style: its codes come in as 'Style: code', apart from another style's same code */}
          {modal.target === "alt" && (
            <div style={{ marginTop: 14 }}>
              <label style={label}>{tr("Alteration style (optional)")}
                <input type="text" value={modal.altStyle ?? alterationStyleFromName(modal.fileName)} placeholder={tr("e.g. Oxidation")} onChange={(e) => onChange({ ...modal, altStyle: e.target.value })}
                  style={{ display: "block", marginTop: 4, width: 220, fontSize: "var(--font-size-base)" }} aria-label={tr("Alteration style")} />
              </label>
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.4 }}>{tr("One table per logging style (oxidation, silicification…)? Name the style: its codes come in as 'Style: code' (Oxidation: Pchy). Blank keeps them as they are.")}</div>
            </div>
          )}

            </div>
          </div>
        </div>
        <AdvancedFold key={modal.fileName} summary={tr("Fine-tune… ({list})", { list: holds.join(", ") })} open={modal.localGridOn || !!modal.zShift || undefined}
          changes={changedOf([["Extra fields (optional)", customFields.length, 0], ["Per-row Source CRS column (optional)", modal.perRowEpsgCol || "", ""], ["Elevation shift", modal.zShift || "", ""], ["X/Y are on a local mine grid", !!modal.localGridOn, false]])}>
          {!rowsUp && rowFilterPart}
          {!unitsUp && unitRows}
          {modal.target === "collars" && collarExtras()}
          <div style={{ marginTop: 4, marginBottom: 14 }}>
            <div style={label}>{tr("Extra fields (optional)")}</div>
            {numbersLeft.length > 1 && ( /* #2889 */
              <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 6 }}>
                <span role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={addAllNumbers} style={{ color: "var(--color-accent-dark)", cursor: "pointer" }}>{tr("Add every number column ({n})", { n: numbersLeft.length })}</span>
                {" "}{tr("as number fields on each row: {list}", { list: numbersLeft.slice(0, 6).join(", ") + (numbersLeft.length > 6 ? " …" : "") })}
              </div>
            )}
            {customFields.map((cf, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <div style={{ flex: 1, fontSize: "var(--font-size-base)", color: "var(--color-text)" }}>{cf.column} <span style={{ color: "var(--color-text-muted)" }}>→</span> {cf.name}</div>
                <select value={cf.type || "text"} onChange={(e) => setCustomFieldType(i, e.target.value)} style={{ ...sel, fontSize: "var(--font-size-sm)", padding: "2px 4px", flexShrink: 0 }} title={tr("How this field's value is stored")}>
                  <option value="text">{tr("text")}</option>
                  <option value="number">{tr("number")}</option>
                  <option value="category">{tr("category")}</option>
                </select>
                <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Remove field \"{v}\"", { v: cf.name || cf.column })} title={tr("Remove this field")} size={14} style={{ cursor: "pointer", color: "var(--color-danger-icon)", flexShrink: 0 }} onClick={() => removeCustomField(i)} />{/* #596: was named "Close" */}
              </div>
            ))}
            <div style={{ display: "flex", gap: 6 }}>
              <select value={addColumn} onChange={(e) => { const v = e.target.value; setAddColumn(v); if (!addName.trim() || addName === addColumn) setAddName(v); /* #2341 — the name pre-filled from the column */ }} style={{ ...sel, flex: 1, minWidth: 0 }}>
                <option value="">{tr("— pick a column —")}</option>
                {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
              <input
                type="text" value={addName} onChange={(e) => setAddName(e.target.value)}
                placeholder={tr("Field name")} style={{ ...sel, width: 130 }}
              />
              <select value={addType} onChange={(e) => setAddType(e.target.value)} style={{ ...sel, width: 82, fontSize: "var(--font-size-sm)" }} title={tr("Data type")}>
                <option value="text">{tr("text")}</option>
                <option value="number">{tr("number")}</option>
                <option value="category">{tr("category")}</option>
              </select>
              <button
                onClick={addCustomField}
                disabled={!addColumn || !addName.trim()}
                className="gs-btn" style={{ width: "auto", padding: "6px 10px", fontSize: "var(--font-size-base)", opacity: (addColumn && addName.trim()) ? 1 : 0.5 }}
              >{tr("Add")}</button>
            </div>
          </div>

          {hasAbsoluteXY && (
              <div style={{ marginTop: 10 }}>
                <div style={label}>{tr("Per-row Source CRS column (optional)")}</div>
                <select
                  value={modal.perRowEpsgCol || ""}
                  onChange={(e) => onChange({ ...modal, perRowEpsgCol: e.target.value })}
                  style={{ ...sel, width: "100%" }}
                >
                  <option value="">{tr("— none, use one Source CRS for the whole file —")}</option>
                  {modal.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginTop: 4, lineHeight: 1.4 }}>{tr("Each row's own EPSG; blank rows use the Source CRS above.")}</div>
              </div>
          )}
        </AdvancedFold>
      </div>
    ) },
  ];
  const heading = tr("Import {fileName}", { fileName: modalShown(modal).replace(/\((\d+) more queued\)$/, (m, n) => tr("({n} more queued)", { n })) /* #5891 */ }) /* #4162 */;
  return <StepDialog asks title={heading} onClose={onCancel} steps={flow} at={at} onAt={setAt} inlineHint width="min(max(1200px, 73vw), 96vw)" zIndex={Z_IMPORT} /* TASKS.csv #3688 — above Data QC and the other dialogs (all 60) */
    help={<DialogHelpCard page={modal.target === "sg" ? "import-density" : "import-drillholes"} lines={[tr("Rows with no hole id, depth or value are left out: Data QC counts them.")]} />} />;
}

const label = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", marginBottom: 6 };
const head = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 4 };
// #5779 — "Azimuth (from grid north)" reads "Azimuth" in the mapping; the whole name is in the tooltip
const shortName = (s) => (s.length > 16 ? s.replace(/\s*[(（].*$/, "") : s);
const sel = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 8px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const th = { textAlign: "start", padding: "6px 8px", color: "var(--color-text-muted)", fontWeight: 500, borderBottom: "1px solid var(--color-border)" };
const td = { padding: "5px 8px", color: "var(--color-text-strong)", whiteSpace: "nowrap" };
const thMapped = { ...th, color: "var(--color-accent-dark)", fontWeight: 600, background: "#fbf1d9", borderBottom: "2px solid var(--color-accent)" };
const tdMapped = { ...td, background: "#fdf7ea" };
const mappedCaption = { fontSize: "var(--font-size-xs)", fontWeight: 400, color: "#a9873f", textTransform: "none", letterSpacing: 0, marginTop: 1 };
