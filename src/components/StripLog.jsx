import BoldValue from "./BoldValue.jsx";
import { fillLanes } from "../lib/stripLanes.js"; // TASKS.csv #1254
import { keyLayout } from "../lib/stripKeyLayout.js"; // TASKS.csv #4189
import { isCalculatedMethod, densityLo, fitPxPerMetre, openRange, FIT_MIN_PX, FIT_MAX_PX } from "../lib/stripDensity.js"; // TASKS.csv #3558 / #3559
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { lithoPatternMap, loadPatternTiles, patternDefs, patternFill, patternForUnit } from "../lib/lithoPatterns.js"; // TASKS.csv #1995
import StripLogPatterns from "./StripLogPatterns.jsx"; // TASKS.csv #4320
import { X } from "./icons.js";
import { LAYER_META, lithoLabel, colorForAlteration, colorForVein, colorForBreccia, colorForStructZone, colorForStructure, colorForWeathering, colorForFormation } from "../lib/layers.js"; // weathering: #2162; formation: #5278
import { logFrac, valueRange, recoveryMax, alphaTick, holeStructures } from "../lib/stripTracks.js"; // TASKS.csv #1400
import { valueIn } from "../lib/geochem.js";
import { saveFile } from "../lib/desktop.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { overlay, backdropProps } from "../lib/modalStyles.js";
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1698 — the custom layers
import { filterLogRows } from "../lib/numericSources.js"; // TASKS.csv #3288
import StripLogPhotos from "./StripLogPhotos.jsx"; // TASKS.csv #5296 — the Photos track
import CorePhotoViewer, { PhotoAccessBar } from "./CorePhotoViewer.jsx";
import { photosOfHole } from "../lib/corePhotos/records.js";
import { customColour } from "../lib/customColour.js"; // #1698 — the 3D view's colour of a custom code
import { useHoleSpectra, SpectrumPanel, likelyText, depthText } from "./SpectraView.jsx"; // TASKS.csv #5634 — the Spectra track and its graph
import { codeMeaning } from "../lib/viewer/codeMeaning.js"; // TASKS.csv #2821 — a code's meaning in this project (#2816's rule)
import { numericLayerFields } from "../lib/evidenceSources.js"; // #1698 — the numeric fields of a custom layer

// TASKS.csv #133 — "Downhole strip logs (single-hole 1D graphic log: litho/alt/vein/assay columns
// side by side)". A classic drill-logging display: one hole, depth running down the page, several
// parallel tracks reading the same depth axis — lithology and alteration as colored fill blocks,
// veins as tick marks (they're usually thin/discrete, a fill block would misrepresent their width),
// geotech RQD% as a bar reading left-to-right, and a user-picked assay element as a bar track with its
// own grade axis. Pure SVG, one long scrollable page — pxPerMeter controls how tall it renders (a deep
// hole logged at high resolution needs to scroll, not squeeze onto one screen).
const TRACK_W = 90;
// TASKS.csv #3141 — a track header's size: 10.5 px, smaller for a long name so it stays inside its track (0.62 em a bold letter)
// #3141 — label every tick, or every other one when their text would not fit the track (P 0 / 0.01 / … / 0.04 ran together)
const tickStride = (ticks) => (ticks.reduce((w, t) => w + String(t).length * 4.8 + 4, 0) > TRACK_W - 8 ? 2 : 1);
const headerSize = (label) => Math.max(7, Math.min(10.5, (TRACK_W - 8) / (String(label).length * 0.62)));

import { arrMin, arrMax } from "../lib/arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { sheetText, LOG_WORDS } from "../lib/sheetText.js";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { fmtSig3 as fmtLegendValue } from "../lib/numberFormat.js"; // TASKS.csv #3713 - the 3D legend's number words
import { distinctBoundFormat } from "../lib/legendScale.js"; // TASKS.csv #5646
import { exportSvgMarkup } from "../lib/svgExport.js"; // TASKS.csv #1089 — font, size, no UI chrome
import { embedFigureFont } from "../lib/svgFontEmbed.js"; // TASKS.csv #2610 — the subset Exo 2 inside the figure
import { localDate } from "../lib/localDate.js";
import { stripLogFurniture, stripLogFacts /* #5705 */, pngScaleFor } from "../lib/figureFurniture.js"; // TASKS.csv #1048
import { stripLogTextPt } from "../lib/atlas.js"; // TASKS.csv #1480 — the size its labels print at
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3586 — g/t for Au / Ag / Pt / Pd stored in ppm
import { lazyModal } from "../lib/lazyModal.jsx"; // TASKS.csv #3560 A1
const MultiStripLogModal = lazyModal(() => import("./MultiStripLogModal.jsx"));
import { assayAxis, logAxisTicks, peakValueLabels } from "../lib/striplogSvg.js"; // TASKS.csv #3141 — the Atlas's linear / log axis rule (#3024); log ticks, peak values: #3859
import { suspectIdsOf, collarAttrLine, holeTypeChip } from "../lib/collarTable.js"; // TASKS.csv #3131 — #3004's rule, cached per collar list (the Layout collar table's)
import { elevationTrust } from "../lib/collarElevationTrust.js";
import { headerLines, sigText } from "../lib/stripHeader.js"; // TASKS.csv #2481
import { rowAt, someWhere, rowsWhere } from "../lib/layerColumns.js"; // TASKS.csv #3140 — a log layer may be held as columns
import { rowsRefOf } from "../lib/tableFields.js"; // TASKS.csv #3140 step 2
import { stackFields, stackParts, stackText } from "../lib/mineralLog/stack.js"; // TASKS.csv #5677 — a mineral log as one stacked bar a length
import { isMineralLog, UNIT as READINGS, LAYER as MINERAL_LOG } from "../lib/mineralLog/average.js";
import { Field, MoreMenu } from "./toolParts.jsx"; // TASKS.csv #5779
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import { openHelp } from "../lib/help.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
// TASKS.csv #2481 — a value at n significant figures without exponent notation ('7460', not '7.46e+3'), for the printed axes
const DEPTH_COL_W = 50;
const PAD_TOP = 40;

export default function StripLog({ holeId, assumedSpans = null /* #4174 */, collars, layers, assays, assayElements, colorFor, labelFor, assayColor, onClose, modelledLayers = [], onAddToLayout = null, onAdvice = null /* #1641 */, shownElements = [], patternOverride = null, onPatternChange = null, onOpenFence = null, legendOverride = null, initial = null, replaceElementId = null, assayClasses = null }) { // assayClasses: #3713 — (sym) -> the 3D View's class breaks [{ max, color }] or null // initial / replaceElementId: TASKS.csv #3873 (a) — the choices it was sent with, and the Layout element a new send replaces // onOpenFence: #3560 A0; legendOverride: A1
  const [sideBySide, setSideBySide] = useState(!!initial?.sideBySide); // #3560 A1; initial: #4282 // shownElements: TASKS.csv #1698; pattern*: #1995
  useEscapeKey(onClose); // TASKS.csv #238
  useFocusTrap(); // TASKS.csv #238
  const svgRef = useRef(null);
  const [pxPerMeter, setPxPerMeter] = useState(initial?.pxPerMeter > 0 ? initial.pxPerMeter : 6);
  const scrollRef = useRef(null); // TASKS.csv #3559 — the drawing's pane: its height is what a long hole is fitted to
  const symbols = assayElements.map((e) => e.symbol);
  // TASKS.csv #1698 (review #1645, Copley) — the log opened on the first element of the file (Ag) while Cu and Au were on in 3D:
  // the elements shown in 3D come first, in their order
  const shownFirst = shownElements.filter((s) => symbols.includes(s));
  const [assaySymbol, setAssaySymbol] = useState(initial && symbols.includes(initial.assaySymbol) ? initial.assaySymbol : shownFirst[0] || symbols[0] || "");
  // TASKS.csv #402 — up to two more element tracks, and a log scale (default): one 30 g/t sample on a
  // linear bar scaled to the hole maximum used to flatten every other sample to nothing.
  const [extraSymbols, setExtraSymbols] = useState(initial ? (initial.extraSymbols || []).filter((s) => symbols.includes(s)) : shownFirst.slice(1, 5)); // #1698 — the other elements on in 3D; #3141: up to four more
  // TASKS.csv #3141 (#3024, WA iron) — null: each element's own axis (linear with ticks under two decades, as the Atlas's assayAxis; log over
  // that); the box forces one or the other. A log axis for Fe 14-59 % gave a bar no one could read 55 % off.
  const [logScale, setLogScale] = useState(initial?.logScale ?? null);
  const logOn = logScale ?? true; // the mag susc track keeps its log default (#1400)
  // TASKS.csv #1480 — a depth range: a 1,300 m hole cannot print readably on one page, an interval of it can
  // TASKS.csv #1995 — FGDC lithology patterns over the litho colours: the choice is remembered on this computer
  const [patternsOn, setPatternsOn] = useState(() => { try { return localStorage.getItem("geostrix.stripLog.patterns") !== "0"; } catch { return true; } });
  const setPatterns = (on) => { setPatternsOn(on); try { localStorage.setItem("geostrix.stripLog.patterns", on ? "1" : "0"); } catch { /* private window */ } };
  const lithoName = (v) => (labelFor ? labelFor("litho", v) : lithoLabel(v));
  const patternByCode = useMemo(() => lithoPatternMap(layers.litho || [], lithoName, patternOverride), [layers.litho, patternOverride, labelFor]); // lithoName reads labelFor
  const [tiles, setTiles] = useState({});
  useEffect(() => {
    if (!patternsOn) return undefined;
    let live = true;
    loadPatternTiles(Object.values(patternByCode).filter((c) => c != null)).then((t) => { if (live) setTiles(t); });
    return () => { live = false; };
  }, [patternsOn, patternByCode]);
  const patternOf = (v) => (patternsOn && tiles[patternByCode[v]] ? patternByCode[v] : null);
  const lithoCodes = useMemo(() => Object.keys(patternByCode), [patternByCode]); // #4320 — a pattern set applies to every code of the project
  const [rangeFrom, setRangeFrom] = useState(initial?.rangeFrom ?? "");
  const [rangeTo, setRangeTo] = useState(initial?.rangeTo ?? "");
  const shownSymbols = [assaySymbol, ...extraSymbols].filter(Boolean).filter((s, i, a) => a.indexOf(s) === i).slice(0, 5); // #3141 — five, as the Atlas (#3024)
  const elementUnits = useMemo(() => Object.fromEntries(assayElements.map((e) => [e.symbol, e.unit])), [assayElements]);

  const litho = useMemo(() => (layers.litho || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.litho, holeId]);
  const alt = useMemo(() => (layers.alt || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.alt, holeId]);
  const vein = useMemo(() => (layers.vein || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.vein, holeId]);
  const breccia = useMemo(() => (layers.breccia || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.breccia, holeId]); // #608
  const weath = useMemo(() => (layers.weath || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.weath, holeId]); // #2162
  const formation = useMemo(() => (layers.formation || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.formation, holeId]); // #5278
  const structzone = useMemo(() => (layers.structzone || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.structzone, holeId]); // #604
  const mnlgy = useMemo(() => (layers.mnlgy || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.mnlgy, holeId]); // #684
  const geotech = useMemo(() => (layers.geotech || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from), [layers.geotech, holeId]);
  const recovery = useMemo(() => (layers.recovery || []).filter((r) => r.hole_id === holeId && Number.isFinite(Number(r.value))).sort((a, b) => a.from - b.from), [layers.recovery, holeId]); // #1400
  const structs = useMemo(() => holeStructures(layers.structure, holeId), [layers.structure, holeId]); // #1400
  // TASKS.csv #1698 — custom layers as tracks on request ("+ track"): a text layer as a colour column (the 3D view's colours of its
  // codes), a numeric field (a SWIR wavelength, a chalcopyrite %) as a bar; a depth-only row is drawn 0.5 m tall at its depth
  const { customLayers: allCustom = [], codeDictionary, project: stripProject } = useStore(); // stripProject: the logs' valid range and despike (#3288)
  const spec = useHoleSpectra(stripProject?.spectra, holeId, allCustom), [specOpen, setSpecOpen] = useState(null); // #5634 — the reading whose graph is beside the log
  const specAt = specOpen ? spec.rows.findIndex((r) => r.reading.set.id === specOpen.id && r.reading.i === specOpen.i) : -1;
  const openSpec = (r) => setSpecOpen({ id: r.reading.set.id, i: r.reading.i });
  // TASKS.csv #2821 (split from #2816) — what a logged code means in this project's code dictionary, beside the code: in each interval's
  // hover, the lithology pattern list and the figure's key. A track's key is its layer's (litho, alt, vein ...); null when the dictionary
  // has nothing for the code, says no more than the code, or the shown name already says it (codeMeaning)
  const meaningOf = (t, v, shown = "") => (codeDictionary ? codeMeaning(codeDictionary, t.key, v, shown) : null);
  const customChoices = useMemo(() => {
    const out = [];
    for (const l of allCustom) {
      const rows = rowsRefOf(l) || []; // #3140 step 2
      if (rowAt(rows, 0)?.modelled || !someWhere(rows, "hole_id", (h) => h === holeId)) continue; // #3140: rows or a Table
      const numFields = numericLayerFields(rows, { min: 3 }).filter((f) => f !== "from" && f !== "to" && f !== "modelColor");
      if (!numFields.includes("value")) out.push({ key: `${l.id}:value`, layer: l, field: "value", numeric: false, label: String(l.name) });
      for (const f of numFields) out.push({ key: `${l.id}:${f}`, layer: l, field: f, numeric: true, label: f === "value" ? String(l.name) : `${l.name} › ${f}` });
    }
    return out;
  }, [allCustom, holeId]);
  // TASKS.csv #4282 (Kendal review) — 'Draw it again' reopened a log WITHOUT its custom-layer tracks (three SWIR tracks gone, and its Add to Layout
  // replaced the sheet's picture with the rest): they are in the spec it was sent with (layer id : field) and come back; one whose layer or field
  // is gone is named in the pane before the picture is replaced
  const [customTracks, setCustomTracks] = useState(() => (Array.isArray(initial?.customTracks) ? initial.customTracks.filter((k) => typeof k === "string") : []));
  const lostTracks = useMemo(() => customTracks.filter((k) => !customChoices.some((c) => c.key === k)).map((k) => { const [id, f] = k.split(":"); const l = allCustom.find((x) => x.id === id); return l ? (f === "value" ? String(l.name) : `${l.name} › ${f}`) : k; }), [customTracks, customChoices, allCustom]);
  const customTrackDefs = useMemo(() => customTracks.map((k) => customChoices.find((c) => c.key === k)).filter(Boolean).map((c) => {
    const depthOf = (r) => (Number.isFinite(Number(r.depth)) ? Number(r.depth) : Number(r.from));
    const holeRows = rowsWhere(rowsRefOf(c.layer), "hole_id", (h) => h === holeId); // #3140: this hole's rows only (a Table builds just these)
    const rows = (c.numeric && c.field === "value" ? filterLogRows(holeRows, { range: c.layer.validRange, despikeM: c.layer.despikeM }).rows /* #3288 */ : holeRows).map((r) => (Number(r.to) > Number(r.from) ? { ...r, from: Number(r.from), to: Number(r.to) } : { ...r, from: depthOf(r) - 0.25, to: depthOf(r) + 0.25 })).filter((r) => Number.isFinite(r.from) && Number.isFinite(r.to)).sort((a, b) => a.from - b.from);
    const name = c.field === "value" ? String(c.layer.name).replace(MINERAL_LOG, "") : c.field, short = name.length > 14 ? "…" + name.slice(-13) : name; // the tail: "Copley_2023_DH_SWIR_Halo" -> "...2023_DH_SWIR_Halo"
    if (c.numeric) {
      const rs = rows.filter((r) => Number.isFinite(Number(r[c.field]))).map((r) => ({ ...r, value: Number(r[c.field]) }));
      const vals = rs.map((r) => r.value), pos = vals.filter((v) => v > 0);
      const max = vals.length ? arrMax(vals) : 0, minPos = pos.length ? arrMin(pos) : 0;
      // a narrow band (a white-mica wavelength, 2,195-2,215 nm) is drawn over its own min-max; a decade or more can take the log scale
      const lo = minPos > 0 && max / minPos < 2 && max > minPos ? minPos : null;
      return { key: `custom_${c.key}`, label: short, title: c.label, rows: rs, kind: "bar", max, minPos, lo, logOk: lo == null && pos.length > 0 && max / minPos >= 10, scaleLabel: true, colorOf: () => "#6b8e23" };
    }
    if (c.field === "value" && isMineralLog(rowAt(rowsRefOf(c.layer), 0))) { // #5677
      const fields = stackFields(c.layer), rs = rows.map((r) => ({ ...r, parts: stackParts(r, fields, READINGS) }));
      const codes = fields.filter((f) => rs.some((r) => r.parts.some((p) => p.name === f.name))), colour = new Map(fields.map((f) => [f.name, f.color]));
      return { key: `custom_${c.key}`, label: short, title: `${c.label}, % of readings`, rows: rs, kind: "stack", codes: codes.map((f) => f.name), colorFn: (v) => colour.get(v), nameFn: null };
    }
    const sty = { [`custom:${c.layer.id}`]: { colourBy: "value" } };
    return { key: `custom_${c.key}`, label: short, title: c.label, rows: rows.filter((r) => r.value != null && r.value !== ""), kind: "fill", colorFn: (v) => customColour(c.layer, sty, { value: v }), nameFn: null };
  }), [customTracks, customChoices, holeId]);
  // TASKS.csv #1695 (review #1645, Copley) — the bars are the lab assays; the pXRF readings (zero-length screening points, drawn as 1 px
  // hairlines in the same colour before) get a track of their own, as dots
  const holeAssays = useMemo(() => assays.filter((a) => a.hole_id === holeId && a.source !== "pXRF" && Number.isFinite(a.from) && Number.isFinite(a.to)).sort((a, b) => a.from - b.from), [assays, holeId]); // finite: #1661 (a QC insert without depths)
  const pxrfAssays = useMemo(() => assays.filter((a) => a.hole_id === holeId && a.source === "pXRF").sort((a, b) => a.from - b.from), [assays, holeId]);
  const pxrfRange = useMemo(() => Object.fromEntries(shownSymbols.map((sym) => { const vals = pxrfAssays.map((a) => valueIn(a, sym, elementUnits[sym] || "ppm", elementUnits)).filter((v) => v != null && Number.isFinite(v)); return [sym, vals.length ? arrMax(vals) : 0]; })), [pxrfAssays, shownSymbols.join("|"), elementUnits]);

  const collar = collars.find((c) => c.hole_id === holeId);
  // TASKS.csv #3131 (#3023) — an RL the import filled in, or one in the file that is probably a missing value, is said so (as the collar table marks it)
  const rlTrust = collar ? elevationTrust(collar, suspectIdsOf(collars)) : "measured";
  const holeType = useMemo(() => holeTypeChip(collar), [collar]); // #5779
  const attrLine = useMemo(() => collarAttrLine(collar && { ...collar, attrs: holeType.rest }), [collar, holeType]); // #3408
  const rlNote = rlTrust === "assumed" ? tr("filled at import, not in the collar file") : rlTrust === "suspect" ? tr("in the collar file, but probably a missing value") : "";
  const maxDepth = Math.max(
    collar?.length || 0,
    arrMax(litho.map((r) => r.to)), arrMax(alt.map((r) => r.to)), arrMax(vein.map((r) => r.to)), arrMax(geotech.map((r) => r.to)), arrMax(recovery.map((r) => r.to)), arrMax(structs.map((s) => s.depth)), arrMax(breccia.map((r) => r.to)), arrMax(weath.map((r) => r.to)), arrMax(formation.map((r) => r.to)), arrMax(structzone.map((r) => r.to)), arrMax(mnlgy.map((r) => r.to)), arrMax(spec.rows.map((r) => r.to)),
    arrMax(holeAssays.map((a) => a.to)),
    1);

  // Per element: min positive value and max, for the linear or log axis of its track.
  const assayRange = useMemo(() => Object.fromEntries(shownSymbols.map((sym) => {
    const vals = holeAssays.map((a) => valueIn(a, sym, elementUnits[sym] || "ppm", elementUnits)).filter((v) => v != null && Number.isFinite(v));
    const pos = vals.filter((v) => v > 0);
    return [sym, { max: vals.length ? arrMax(vals) : 0, minPos: pos.length ? arrMin(pos) : 0 }];
  })), [holeAssays, shownSymbols.join("|"), elementUnits]);
  const axisOf = (sym) => { const r = assayRange[sym]; const a = r ? assayAxis(r.minPos, r.max) : { linear: false }; return logScale === true ? { linear: false } : logScale === false && !a.linear ? { linear: true, max: r?.max || 0, ticks: null } : a; }; // #3141
  const barFrac = (sym, v) => {
    const r = assayRange[sym];
    if (!r || !(r.max > 0) || v == null) return 0;
    const ax = axisOf(sym);
    if (ax.linear) return Math.max(0, Math.min(1, v / (ax.max || r.max)));
    if (!(v > 0)) return 0;
    const lo = Math.log10(r.minPos), hi = Math.log10(r.max);
    return hi > lo ? Math.max(0.03, Math.min(1, (Math.log10(v) - lo) / (hi - lo))) : 1; // 3% floor so the lowest value is still visible
  };
  const fill = (key, fallbackFn, v) => (colorFor ? colorFor(key, v) : fallbackFn(v)); // #402 — legend overrides
  const nameOf = (key) => (labelFor ? (v) => labelFor(key, v) : null);

  // #1480 — the depths drawn: the whole hole, or the range typed (at least 1 m, inside the hole)
  const d0 = Math.max(0, Math.min(maxDepth - 1, Number(rangeFrom) || 0));
  const d1 = rangeTo === "" || !Number.isFinite(Number(rangeTo)) ? maxDepth : Math.max(d0 + 1, Math.min(maxDepth, Number(rangeTo)));
  const ranged = d0 > 0 || d1 < maxDepth;
  const sy = (d) => PAD_TOP + (d - d0) * pxPerMeter;
  const H = sy(d1) + 34; // TASKS.csv #3900 T2 — the captions under the tracks at 10 px (the figure-text floor), was + 30
  // TASKS.csv #3559 (Fireweed rehearsal) — a 1,000 m hole at 6 px/m was ten screens of mostly empty tracks, with no way under 1 px/m: Fit, the sampled stretch, the whole hole, and the log opens fitted
  // #5779 — on screen the figure is scaled up to the window's width (1 to 2 times); heights to fit are reckoned in the figure's own pixels
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const keyHRef = useRef(0); // the key's height under the tracks; the fit's 110 allows 78 for the rest of the figure
  const paneH = () => ((scrollRef.current?.clientHeight || 560) - 32 /* the pane's padding */) / zoomRef.current + 32 - keyHRef.current;
  const fit = () => setPxPerMeter(fitPxPerMetre(d1 - d0, paneH()));
  const sampled = holeAssays.length ? { from: holeAssays[0].from, to: arrMax(holeAssays.map((a) => a.to)) } : null;
  const showSampled = () => { if (!sampled) return; const pad = Math.max(5, 0.03 * maxDepth); const a = Math.max(0, Math.floor(sampled.from - pad)), b = Math.min(Math.ceil(maxDepth), Math.ceil(sampled.to + pad)); setRangeFrom(String(a)); setRangeTo(String(b)); setPxPerMeter(fitPxPerMetre(b - a, paneH())); };
  const wholeHole = () => { setRangeFrom(""); setRangeTo(""); setPxPerMeter(fitPxPerMetre(maxDepth, paneH())); };

  const photoRows = useMemo(() => photosOfHole(stripProject?.corePhotos?.items, holeId), [stripProject?.corePhotos?.items, holeId]); // #5296
  const allTracks = [
    // TASKS.csv #3557 (Fireweed rehearsal) — a project with no lithology log drew a blank "Litho" column on every hole; as for Alt. / Vein / Rec.% (#3141) it is drawn when the project has the log
    ...(litho.length || (layers.litho || []).length ? [{ key: "litho", label: "Litho", rows: litho, kind: "fill", colorFn: (v) => fill("litho", LAYER_META.litho.colorFn, v), nameFn: (v) => (labelFor ? labelFor("litho", v) : lithoLabel(v)) }] : []),
    // TASKS.csv #356 — the implicit model's unit at each logged interval, right beside the logged litho.
    ...modelledLayers.filter((ml) => !ml.rows?.[0]?.numeric).map((ml, i, arr) => { const rows = (ml.rows || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); const col = Object.fromEntries(rows.map((r) => [r.value, r.modelColor])); return { key: `modelled_${ml.id}`, label: arr.length > 1 ? `Model ${i + 1}` : "Modelled", title: ml.name, rows, kind: "fill", colorFn: (v) => col[v] || "#d9dce1", nameFn: (v) => v }; }).filter((t) => t.rows.length),
    // TASKS.csv #323 — logged susceptibility / SG and a numeric model evaluated onto the hole, side by side
    ...[["magsusc", "Mag. susc."], ["sg", "Density (t/m³)"]].map(([k, label]) => { const rows = filterLogRows((layers[k] || []).filter((r) => r.hole_id === holeId), stripProject?.logValidRange?.[k]).rows /* #3288 — range and despike, as Downhole logs and Estimation read it */.filter((r) => r.hole_id === holeId && Number.isFinite(Number(r.value))).map((r) => (Number.isFinite(r.depth) && !Number.isFinite(r.to) ? { ...r, from: r.depth - 0.25, to: r.depth + 0.25 } : r)).sort((a, b) => a.from - b.from); const vmax = rows.reduce((m, r) => Math.max(m, Number(r.value)), 0); return { key: `log_${k}`, label, title: `${label} as logged`, rows, kind: "bar", max: vmax, scaleLabel: true, ...(k === "magsusc" ? { logOk: true, minPos: valueRange(rows).minPos } : { lo: densityLo(rows.map((r) => r.value)) /* TASKS.csv #3558 — from the data's low end, not 0 */, unit: LAYER_META.sg.unit, methodOf: (r) => (typeof r.method === "string" ? r.method.trim() : "") }) }; }).filter((t) => t.rows.length), // logOk: #1400 — mag susc follows the Log scale box
    ...modelledLayers.filter((ml) => ml.rows?.[0]?.numeric).map((ml) => { const rows = (ml.rows || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); const pos = rows.map((r) => Number(r.value)).filter((v) => v > 0); return { key: `modelledN_${ml.id}`, label: "Model", title: `${ml.name}${ml.unit ? ` (${ml.unit})` : ""}`, rows, kind: "bar", max: rows.reduce((m, r) => Math.max(m, r.value), 0), scaleLabel: true, colorOf: (r) => r.modelColor, ...(ml.defaultRampScale === "log" && pos.length ? { logOk: true, minPos: pos.reduce((a, b) => Math.min(a, b)) } : {}) }; }).filter((t) => t.rows.length), // #3813 — on the model's scale (a log model: a log bar; the 'Log scale' box turns it off)
    // TASKS.csv #3141 — a built-in track only when this hole has rows (an iron hole drew empty Alt. / Vein / Rec.% columns on every log)
    ...(alt.length ? [{ key: "alt", label: "Alt.", rows: alt, kind: "fill", colorFn: (v) => fill("alt", colorForAlteration, v), nameFn: labelFor ? (v) => labelFor("alt", v) : null }] : []),
    ...(vein.length ? [{ key: "vein", label: "Vein", rows: vein, kind: "tick", colorFn: (v) => fill("vein", colorForVein, v), nameFn: nameOf("vein") }] : []), // #1289 — renamed categories on every track
    ...(weath.length ? [{ key: "weath", label: "Wx", title: "Weathering", rows: weath, kind: "fill", colorFn: (v) => fill("weath", colorForWeathering, v), nameFn: nameOf("weath") }] : []), // #2162
    ...(formation.length ? [{ key: "formation", label: "Fm", title: "Formation", rows: formation, kind: "fill", colorFn: (v) => fill("formation", colorForFormation, v), nameFn: labelFor ? nameOf("formation") : LAYER_META.formation.nameFn }] : []), // #5278
    ...(breccia.length ? [{ key: "breccia", label: "Bx", title: "Breccia", rows: breccia, kind: "fill", colorFn: (v) => fill("breccia", colorForBreccia, v), nameFn: nameOf("breccia") }] : []), // #608 — only in projects with breccia logs
    ...(structzone.length ? [{ key: "structzone", label: "SZ", title: "Structural zones", rows: structzone, kind: "fill", colorFn: (v) => fill("structzone", colorForStructZone, v), nameFn: nameOf("structzone") }] : []), // #604
    // TASKS.csv #684 — the mineralisation log: an interval row is a block over its depths (Woodjam: up to 69 m), a
    // point-style row (from = to) a thin line at its depth
    ...(mnlgy.length ? [{ key: "mnlgy", label: "Min.", title: "Mineralization", rows: mnlgy, kind: "fill", colorFn: (v) => fill("mnlgy", LAYER_META.mnlgy.colorFn, v), nameFn: nameOf("mnlgy") }] : []),
    ...(structs.length ? [{ key: "structure", label: "Struct.", title: "Structure picks: each a tick at its alpha to the core axis (horizontal = 90°), a short mark at the edge without one", rows: structs, kind: "struct", colorFn: (v) => fill("structure", colorForStructure, v), nameFn: nameOf("structure") }] : []), // #1400
    ...(geotech.length ? [{ key: "geotech", label: "RQD%", rows: geotech, kind: "bar", max: 100 }] : []), // #1698 — only when the hole has RQD rows
    ...customTrackDefs, // #1698
    ...(spec.rows.length ? [{ key: "spectra", label: "Spectra", title: "Spectra: likely mineral of each reading", rows: spec.rows, kind: "spectra", colorFn: spec.colorOf }] : []), // #5634
    ...(photoRows.length ? [{ key: "photos", label: "Photos", title: "Core photos", rows: photoRows, kind: "photo" }] : []), // TASKS.csv #5296 — only when this hole has photos
    ...(recovery.length ? [{ key: "recovery", label: "Rec.%", title: "Recovery %", rows: recovery, kind: "bar", max: recoveryMax(recovery), scaleLabel: true, colorOf: () => "#5aa469" }] : []), // #1400 — beside RQD, over 100 % kept
    ...(shownSymbols.length ? shownSymbols : [""]).map((sym) => ({ key: `assay_${sym}`, sym, label: sym ? `${sym} (${gradeUnitLabel(sym, elementUnits[sym])})` /* #3586 */ : "Assay", rows: holeAssays, kind: "assaybar" })),
    ...shownSymbols.filter((sym) => pxrfRange[sym] > 0).map((sym) => ({ key: `pxrf_${sym}`, sym, label: `${sym} pXRF`, rows: pxrfAssays, kind: "pxrfdots" })), // #1695
  ];

  // #1480 — each track's rows inside the range, an interval cut at its ends; a structure pick or a point row kept when inside
  const clip = (rows) => rows.filter((r) => r.to >= d0 && r.from <= d1).map((r) => (r.from < d0 || r.to > d1 ? { ...r, from: Math.max(d0, r.from), to: Math.min(d1, r.to) } : r));
  const noData = allTracks.every((t) => t.rows.length === 0); // TASKS.csv #3557 — nothing to draw: the message stands in place of empty tracks
  const tracks = ranged ? allTracks.map((t) => ({ ...t, rows: t.kind === "struct" ? t.rows.filter((s) => s.depth >= d0 && s.depth <= d1) : clip(t.rows) })) : allTracks;

  // TASKS.csv #3713 — the sheet explains its own hatch: a density bar drawn from a regression (hatched) against a measured one (solid) has a two-line key under the tracks, in the figure itself (so Add to Layout and the exports carry it)
  const calcBars = tracks.filter((t) => t.kind === "bar" && t.methodOf), hasCalc = calcBars.some((t) => t.rows.some((r) => isCalculatedMethod(t.methodOf(r)))), hasMeasured = calcBars.some((t) => t.rows.some((r) => !isCalculatedMethod(t.methodOf(r))));
  // TASKS.csv #3713 — each assay bar's colour classes, as the 3D View's legend words them: 'Au (ppm): ≤ 0.1 | 0.1–0.5 | > 0.5', one key row per element, in the figure
  const classKeys = (assayClasses ? tracks.filter((t) => t.kind === "assaybar" && t.sym) : []).flatMap((t) => { const br = assayClasses(t.sym); if (!br?.length) return []; const u = gradeUnitLabel(t.sym, elementUnits[t.sym]); /* #5779: the unit of the column's head */ const word = distinctBoundFormat(br.map((b) => b.max), fmtLegendValue); /* #5646 — close limits stay apart, as in the 3D View */ return [{ sym: t.sym, label: `${t.sym} (${u})`, classes: br.map((b, i) => ({ color: b.color, text: i === 0 ? `≤ ${word(b.max)}` : i === br.length - 1 ? `> ${word(br[i - 1].max)}` : `${word(br[i - 1].max)}–${word(b.max)}` })) }]; });
  // TASKS.csv #4189 (Kendal review) — with two element tracks an element's key ran past the drawing, its last classes cut off: the classes wrap
  // at the figure's width (keyLayout), each key taking as many 16 px rows as it needs
  const figW = DEPTH_COL_W + tracks.length * TRACK_W + 40;
  classKeys.forEach((k) => { const at = keyLayout(k.classes.map((c) => c.text), DEPTH_COL_W + 2 + 60, figW - 4, DEPTH_COL_W + 2); k.classes.forEach((c, i) => Object.assign(c, at.places[i])); k.rows = at.rows; });
  const keyRowsBefore = (ki) => classKeys.slice(0, ki).reduce((t, k) => t + k.rows, 0);
  const figureW = DEPTH_COL_W + tracks.length * TRACK_W + 40;
  useLayoutEffect(() => {
    const el = scrollRef.current, size = () => { const k = Math.max(1, Math.min(2, ((el?.clientWidth || 0) - 32) / figureW, (el?.clientHeight || 0) / 430)); zoomRef.current = k; setZoom(k); };
    size();
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(size); ro.observe(el); // #5832: the window resized, the drawing follows
    return () => ro.disconnect();
  }, [figureW, specAt >= 0]);
  const openedRef = useRef(false);
  useLayoutEffect(() => { // once, when the pane has its height; after the zoom above, which it fits to
    if (openedRef.current) return;
    openedRef.current = true;
    if (initial) return; // #3873 (a) — reopened at the scale Layout asked for: not fitted to the pane
    const h = paneH();
    if (!(maxDepth * 6 + 110 > h)) return; // it fits at the default scale
    const r = sampled ? openRange(maxDepth, sampled.from, sampled.to, h) : null;
    if (r) { setRangeFrom(String(r.from)); setRangeTo(String(r.to)); setPxPerMeter(fitPxPerMetre(r.to - r.from, h)); } else setPxPerMeter(fitPxPerMetre(maxDepth, h));
  }, []);
  const keyH = (hasCalc ? 38 : 0) + keyRowsBefore(classKeys.length) * 16; // #3900: the key rows at 10 px
  keyHRef.current = keyH;
  // a bar track's scale caption: its own range, or the log range
  const barCaption = (t) => (t.lo != null ? `${sigText(t.lo, 4)}–${sigText(t.max, 4)}` : t.logOk && logOn && t.minPos > 0 ? tr("log {minPos}–{max}", { minPos: sigText(t.minPos, 2), max: sigText(t.max, 3) }) : `0–${sigText(t.max, 3)}`);

  const baseName = `striplog_${holeId}`.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase();
  const svgDims = () => {
    const svg = svgRef.current;
    if (!svg) return null;
    const vb = svg.viewBox?.baseVal;
    return vb && vb.width ? { w: vb.width, h: vb.height } : { w: DEPTH_COL_W + tracks.length * TRACK_W + 40, h: H + keyH };
  };
  // TASKS.csv #1048 — hole, collar, attitude, depth, scale and a key of the codes in each colour track, drawn into the file
  const [pngNote, setPngNote] = useState("");
  const [photoOpen, setPhotoOpen] = useState(null), [photoPending, setPhotoPending] = useState(false); // #5296 — the viewer, and photos still loading (the exports wait for them)
  const furniture = () => stripLogFurniture({ holeId, collar, fromDepth: d0, maxDepth: d1, rlNote /* #3131 */, pxPerMeter, date: localDate() /* the local day, not UTC's (#2703's rule) */, tracks: keyTracks() });
  const keyTracks = () => tracks.filter((t) => t.kind === "fill" || t.kind === "struct" || t.kind === "stack" || t.kind === "spectra" /* #5634 */).map((t) => { // struct: #1400
      const seen = t.codes || [...new Set(t.rows.map((r) => r.value).filter((v) => v != null && v !== ""))];
      const named = (v) => (t.nameFn ? `${v} ${t.nameFn(v) !== v ? `(${t.nameFn(v)})` : ""}`.trim() : String(v));
      const withMeaning = (v) => { const n = named(v), m = meaningOf(t, v, n); return m ? `${n} — ${m}` : n; }; // #2821
      return { title: t.title || t.label, items: seen.map((v) => ({ label: withMeaning(v), color: t.colorFn(v), ...(t.key === "litho" && patternOf(v) ? { pattern: patternFill(patternOf(v), t.colorFn(v)), code: patternOf(v) } : {}) })) }; // pattern: #1995
    });
  // TASKS.csv #5705 — the heading and the keys as words and rows, all of them, for the Hole log sheet, whose box carries them; a title's words after its first ": " say how the track is drawn
  const forSheet = () => ({ holeId, facts: stripLogFacts({ collar, rlNote }), key: keyTracks().filter((t) => t.items.length).flatMap((t) => {
    const [name, ...how] = String(t.title).split(": "), said = (s) => (LOG_WORDS.includes(s) && !/^(custom|model)/.test(t.key) ? sheetText(s) : s); // #6046
    return [[said(name), null, { heading: true }], ...(how.length ? [[said(capital(how.join(": "))), null, { note: true }]] : []), ...t.items.map((it) => [it.label, it.color, ...(it.code != null ? [{ pattern: it.code }] : [])])];
  }) });
  // TASKS.csv #1480 (review #1352) — the strip log to Layout, as the section window, level plan and Best intercepts do: the same
  // figure as the SVG export (the chosen assay tracks, the depth axis and its metres, the collar caption and the colour-track
  // key), and its colour tracks as the bound Layout legend. Layout fits it to the sheet; when that would print its 9.5 px labels
  // under 6 pt the window says so (a lower vertical scale gives a shorter, readable log).
  const addToLayout = () => {
    const svg = svgRef.current;
    if (!svg || !onAddToLayout) return;
    const { markup, width: fw, height: fh } = exportSvgMarkup(svg, { furniture: furniture() });
    const legendItems = tracks.filter((t) => t.kind === "fill" || t.kind === "struct" || t.kind === "stack" || t.kind === "spectra").flatMap((t) => {
      const seen = t.codes || [...new Set(t.rows.map((r) => r.value).filter((v) => v != null && v !== ""))];
      const group = String(t.title || t.label).split(": ")[0]; // the legend splits a heading at its first ": " (the structure track's title has one)
      return seen.map((v) => (t.key === "litho" && patternOf(v) ? [`${group}: ${t.nameFn ? t.nameFn(v) : v}`, t.colorFn(v), null, patternOf(v)] : [`${group}: ${t.nameFn ? t.nameFn(v) : v}`, t.colorFn(v)])); // the pattern (4th): #1995
    });
    // TASKS.csv #1641 (review #1497, Lawyers) — a depth range is part of the label: two sends of 21AGBDD007 (whole hole, 100-250 m) were both 'Strip log — 21AGBDD007'
    const rangeText = ranged ? `, ${Number(d0.toFixed(1))}-${Number(d1.toFixed(1))} m` : "";
    const addTo = onAddToLayout;
    embedFigureFont(markup).catch(() => markup).then((m) => addTo({ label: `Strip log — ${holeId}${rangeText}` /* project data stays English */, src: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(m)))}` /* #2610 — with the subset Exo 2 */, naturalW: fw, naturalH: fh, legendItems, depthHeightAtCaptureM: fh / pxPerMeter /* #1480 — Layout's depth scale */, logSheet: forSheet(), keyDrawn: legendItems.length > 0 /* #2739 — the image draws its colour key: Layout need not add a second legend */, stripFootPx: H + keyH - sy(d1) /* #4291 — the captions and keys under the last metre: a split page copies them whole */, stripSpec: { holeId, assaySymbol, extraSymbols, logScale, rangeFrom, rangeTo, pxPerMeter, customTracks: customTracks.filter((k) => customChoices.some((c) => c.key === k)), sideBySide } /* #3873 (a) — what Layout reopens it with; custom tracks, side by side: #4282 */, ...(replaceElementId ? { replaceElementId } : {}) }));
    const ptAt = (h) => stripLogTextPt(h, Math.min(700 * (h / fw), 794 - 160)); // Layout: 700 px wide, at most the sheet height less margins (A4 landscape)
    const pt = ptAt(fh), pt1 = ptAt(fh - (d1 - d0) * (pxPerMeter - 1)); // the same log drawn at 1 px/m
    const wide = 700 * (fh / fw) <= 794 - 160; // Layout's 700 px width, not the sheet height, sets its size: many tracks
    const advice = (pt == null || pt >= 6 ? "" : wide
      ? tr("Sent to Layout. Drag its corner larger, or draw fewer tracks: labels print at about {pt} pt.", { pt: pt.toFixed(1) })
      : pt1 >= 6
      ? tr("Sent to Layout. Labels print at about {pt} pt: lower Scale (px/m) and send it again.", { pt: pt.toFixed(1) })
      : tr("Sent to Layout. Use a shorter depth range, or the SVG or PNG: labels print at about {pt} pt.", { m: Math.round(d1 - d0), pt: pt.toFixed(1), pt1: pt1.toFixed(1) }));
    // #1641 — the window closes after a send (it stayed open behind Layout and was still there on the next visit to the 3D View); the
    // advice about the printed text size goes with the image to Layout, as a notice there
    onAdvice?.(advice);
    onClose?.();
  };
  const exportSVG = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = exportSvgMarkup(svg, { furniture: furniture() }).markup;
    embedFigureFont(xml).catch(() => xml).then((content) => saveFile({ suggestedName: `${baseName}.svg`, filters: [{ name: "SVG", extensions: ["svg"] }], content })); // #2610
  };
  const exportPNG = () => {
    const svg = svgRef.current;
    const dims = svgDims();
    if (!svg || !dims) return;
    const { markup: xml0, width: fw, height: fh } = exportSvgMarkup(svg, { furniture: furniture() });
    const { scale, reduced } = pngScaleFor(fw, fh); // #1048 — under the canvas size limit
    setPngNote(reduced ? tr("Saved at {s}× instead of 2×: the log is too tall for a full PNG.", { s: scale.toFixed(2) }) : "");
    embedFigureFont(xml0).catch(() => xml0).then((xml) => { // #2610
    const img = new Image();
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(fw * scale); canvas.height = Math.round(fh * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const b64 = canvas.toDataURL("image/png").split(",")[1];
      saveFile({ suggestedName: `${baseName}.png`, filters: [{ name: "PNG", extensions: ["png"] }], content: b64, encoding: "base64" });
    };
    img.src = url;
    });
  };

  return (
    <div style={overlay} {...backdropProps(onClose)}>
      {sideBySide && <MultiStripLogModal holeId={holeId} collars={collars} layers={layers} assays={assays} assayElements={assayElements} legendOverride={legendOverride} onAddToLayout={onAddToLayout ? (img) => { onAddToLayout(img); onClose?.(); } : null} onClose={() => setSideBySide(false)} />}
      <div style={specAt >= 0 ? { ...panel, width: "min(1220px, 98vw)" } : panel} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div style={header}>
          <div style={{ fontSize: "var(--font-size-lg)", color: "#8a6a1f", fontWeight: 600 }}>{tr("Strip log — {holeId}", { holeId })}</div>
          <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button type="button" onClick={() => setSideBySide(true)} title={tr("This log beside other holes' on one depth scale")} className="gs-btn gs-btn--sm">{tr("Side by side…")}</button>{/* TASKS.csv #3560 A1 */}
            {onOpenFence && <button type="button" onClick={onOpenFence} title={tr("Several holes side by side: the Fence diagram, with correlation bands.")} className="gs-btn gs-btn--sm">{tr("Several holes: Fence diagram")}</button>}{/* TASKS.csv #3560 A0 */}
            <button type="button" className="gs-btn gs-btn--icon ge-pane-help" onClick={() => openHelp("strip-log")} aria-label={tr("Help")} title={tr("Help for this tool (F1, works offline)")}>?</button>
            <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "#55606e" }} onClick={onClose} />
          </span>
        </div>

        {/* TASKS.csv #5779 — one row of choices under small headings; log scale and patterns in the fold; the figures and the warnings as chips */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 16px", borderBottom: "1px solid #d9dce1" }}>
          <div style={{ display: "flex", gap: 14, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={group}>
              <Field label={tr("Assay")}>
                <select value={assaySymbol} onChange={(e) => setAssaySymbol(e.target.value)} style={selStyle} aria-label={tr("Assay element")}>
              <option value="">{tr("— none —")}</option>
              {symbols.map((s) => <option key={s} value={s}>{s} ({gradeUnitLabel(s, elementUnits[s])})</option>)}
            </select>
              </Field>
          {[0, 1, 2, 3].map((k) => (k <= extraSymbols.length) && ( /* #3141 — up to four more, one empty select at a time */
            <select key={k} value={extraSymbols[k] || ""} onChange={(e) => setExtraSymbols((p) => { const n = [...p]; n[k] = e.target.value; return n.filter(Boolean); })} style={selStyle} aria-label={tr("Additional assay track {v}", { v: k + 1 })}>
              <option value="">{tr("+ element")}</option>
              {symbols.filter((s) => s !== assaySymbol).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          ))}
            </div>
            <Field label={tr("Depth (m)")} title={tr("Depths to draw and export (blank: the whole hole)")}>
              <span style={group}><NumberInput allowEmpty min={0} value={rangeFrom === "" ? null : rangeFrom} placeholder="0" onChange={(v) => setRangeFrom(v == null ? "" : String(v))} style={{ ...selStyle, width: 64 }} aria-label={tr("Depth range from (m)")} />–<NumberInput allowEmpty min={0} value={rangeTo === "" ? null : rangeTo} placeholder={String(+maxDepth.toFixed(1))} onChange={(v) => setRangeTo(v == null ? "" : String(v))} style={{ ...selStyle, width: 64 }} aria-label={tr("Depth range to (m)")} /></span>
            </Field>
            <div style={group}>
              <Field label={tr("Scale (px/m)")}><NumberInput min={FIT_MIN_PX} max={FIT_MAX_PX} value={pxPerMeter} onChange={(v) => setPxPerMeter(v)} style={{ ...selStyle, width: 70 }} /></Field>
          <button type="button" onClick={fit} className="gs-btn" style={{ padding: "4px 8px", fontSize: "var(--font-size-sm)" }} title={tr("Scale the depths drawn to fit this window")}>{tr("Fit")}</button>{/* TASKS.csv #3559 */}
          {sampled && <button type="button" onClick={showSampled} className="gs-btn" style={{ padding: "4px 8px", fontSize: "var(--font-size-sm)" }} title={tr("Draw the sampled depths ({from}–{to} m) only, fitted", { from: +sampled.from.toFixed(1), to: +sampled.to.toFixed(1) })}>{tr("Sampled")}</button>}
          {ranged && <button type="button" onClick={wholeHole} className="gs-btn" style={{ padding: "4px 8px", fontSize: "var(--font-size-sm)" }} title={tr("Draw the whole hole, fitted")}>{tr("Whole hole")}</button>}
            </div>
            <Field label={tr("Tracks")}>
          <select disabled={!customChoices.length} value="" onChange={(e) => { const k = e.target.value; if (k) setCustomTracks((p) => (p.includes(k) ? p : [...p, k])); }} style={selStyle} aria-label={tr("Add a custom-layer track")} title={customChoices.length ? tr("Custom layers: codes as colours, numbers as bars") : tr("No custom layers to add")}>{/* #1698 */}
            <option value="">{tr("+ track")}</option>
            {customChoices.filter((c) => !customTracks.includes(c.key)).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
            </Field>
          {customTracks.map((k) => { const c = customChoices.find((x) => x.key === k); return c ? <span key={k} style={{ fontSize: "var(--font-size-sm)", color: "#55606e", display: "inline-flex", alignItems: "center", gap: 3, border: "1px solid #d9dce1", borderRadius: 4, padding: "2px 6px" }}>{c.label}<X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Remove track {v}", { v: c.label })} size={11} style={{ cursor: "pointer" }} onClick={() => setCustomTracks((p) => p.filter((x) => x !== k))} /></span> : null; })}
          {lostTracks.length > 0 && <span role="note" style={{ fontSize: "var(--font-size-sm)", color: "#8a6a1f" }}>{tr("Not restored: {names}", { names: lostTracks.join(", ") })}</span>}{/* #4282 */}
          </div>
          <AdvancedFold summary={tr("Fine-tune… (log scale, patterns, pattern per code)")} changes={changedOf([["Log scale", logScale, null], ["Patterns", litho.length > 0 ? patternsOn : true /* #5833: no lithology, no box */, true]])}>
            <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", margin: "6px 0" }}>
          <label style={{ fontSize: "var(--font-size-sm)", color: "#55606e", display: "flex", alignItems: "center", gap: 5 }} title={tr("Log scale spreads trace-element grades and mag susc; linear is proportional.")}>
            <input type="checkbox" checked={logScale ?? shownSymbols.some((s) => !axisOf(s).linear)} onChange={(e) => setLogScale(e.target.checked)} />{" "}{tr("Log scale")}</label>
          {litho.length > 0 && <label style={{ fontSize: "var(--font-size-sm)", color: "#55606e", display: "flex", alignItems: "center", gap: 5 }} title={tr("FGDC lithology patterns over the lithology colours, as on printed logs")}>
            <input type="checkbox" checked={patternsOn} onChange={(e) => setPatterns(e.target.checked)} />{" "}{tr("Patterns")}</label>}{/* TASKS.csv #1995 */}
            </div>
        {patternsOn && litho.length > 0 && ( /* TASKS.csv #1995 — each code's pattern, and a way to change it (saved with the project's legend) */
            <StripLogPatterns style={{ fontSize: "var(--font-size-sm)", color: "#55606e" }} allCodes={lithoCodes} override={patternOverride} onChange={(v, p) => onPatternChange?.(v, p)} rows={[...new Set(litho.map((r) => r.value))].map((v) => ({ /* TASKS.csv #4320 — the whole chart, searchable, and the user's own patterns */
              v, colour: fill("litho", LAYER_META.litho.colorFn, v), auto: patternForUnit(v, lithoName(v), (layers.litho || []).find((r) => r.value === v && r.description)?.description),
              label: <span title={lithoName(v)}>{v}{(() => { const m = meaningOf({ key: "litho" }, v, lithoName(v)); return m ? <span style={{ color: "var(--color-text-muted)" }}>{` ${m}`}</span> : null; })()}</span> /* #2821 */ }))} />
        )}
          </AdvancedFold>
          {logScale == null && (() => { const lin = shownSymbols.filter((s) => axisOf(s).linear), lg = shownSymbols.filter((s) => !axisOf(s).linear); return lin.length && lg.length ? <span role="note" style={{ fontSize: "var(--font-size-xs)", color: "#8a6a1f" }}>{tr("Automatic: {lin} on a linear axis (their values span under two decades), {log} on a log axis.", { lin: lin.join(", "), log: lg.join(", ") })}</span> : null; })() /* TASKS.csv #3775 (7) */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "#55606e" }}>
            <span className="ge-stat"><BoldValue text={tr("{maxDepth} m total depth", { maxDepth: "\u0001" })} value={+maxDepth.toFixed(1)} /></span>
            {holeType.text && <span className="ge-stat" title={holeType.title}>{holeType.text}</span>}
            {attrLine.text && <span className="ge-stat" title={attrLine.all} style={{ maxWidth: 520, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{attrLine.text}</span>}{/* TASKS.csv #3408 — the per-hole values joined onto this hole */}
            {assumedSpans?.length > 0 && <span data-assumed-note="" className="ge-stat" style={warnChip}>{capital(tr("no survey station: {list} m, path assumed", { list: assumedSpans.map((sp) => `${Math.round(sp.from)}–${Math.round(sp.to)}`).join(", ") }))}</span>}{/* #4174 */}
            {rlNote && <span className="ge-stat" style={warnChip}>{capital(tr("collar RL {rl} m: {note}", { rl: Number(collar.z).toFixed(1), note: rlNote }))}</span>}{/* #3131 */}
          </div>
        </div>
        {pngNote && <div role="status" style={{ padding: "6px 16px", fontSize: "var(--font-size-sm)", color: "#7a4a1f", background: "#fdf4e6", borderBottom: "1px solid #edd9b7" }}>{pngNote}</div>}

        {photoRows.length > 0 && <div style={{ padding: "6px 16px 0" }}><PhotoAccessBar roots={(stripProject?.corePhotos?.roots || []).filter((r) => photoRows.some((p) => p.root === r.id))} /></div>}{/* #5296 */}
        {tracks.filter((t) => t.kind === "stack").map((t) => ( // #5677 — the stacked track's key, in view while the log scrolls
          <div key={t.key} data-stack-key="" style={{ display: "flex", flexWrap: "wrap", columnGap: 12, rowGap: 2, padding: "6px 16px 0", fontSize: "var(--font-size-sm)", color: "#55606e" }}>
            {t.codes.map((c) => <span key={c} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 10, height: 10, background: t.colorFn(c), border: "1px solid #c7ccd3" }} />{tr(c)}</span>)}
          </div>
        ))}
        <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <div ref={scrollRef} style={{ flex: 1, overflow: "auto", padding: 16, scrollbarGutter: "stable" /* #5832: a scroll bar coming and going would resize the drawing for ever */ }}>
          {noData && <div style={{ fontSize: "var(--font-size-base)", color: "#65717e", marginBottom: 12 }}>{tr("{holeId} has no samples or logs ({length} m).", { holeId, length: +maxDepth.toFixed(1) }) /* TASKS.csv #3557 — said plainly, at the top */}</div>}
          <div style={{ zoom, width: "fit-content", marginInline: "auto" }}>{!noData && <svg ref={svgRef} viewBox={`0 0 ${DEPTH_COL_W + tracks.length * TRACK_W + 40} ${H + keyH}`} width={DEPTH_COL_W + tracks.length * TRACK_W + 40} height={H + keyH} style={{ background: "#ffffff" }}>
            {patternsOn && Object.keys(tiles).length > 0 && <defs dangerouslySetInnerHTML={{ __html: patternDefs(tiles) }} />}{/* #1995 — shapes only (lithoPatterns.sanitizeTile) */}
            <defs><pattern id="sl-calc-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="#4a9be0" strokeWidth="1" /></pattern></defs>{/* TASKS.csv #3558 follow-up — the hatch of a calculated density bar: a colour-blind and black-and-white print reads it, not only the paler fill */}
            {/* depth ticks */}
            {depthTicks(d0, d1, pxPerMeter).map((d, i) => (
              <g key={i}>
                <line x1={DEPTH_COL_W - 4} y1={sy(d)} x2={DEPTH_COL_W} y2={sy(d)} stroke="#94a1b0" strokeWidth="1" />
                <text x={DEPTH_COL_W - 7} y={sy(d) + 3.5} fontSize="10" textAnchor="end" fill="#55606e">{d}</text>
              </g>
            ))}
            <line x1={DEPTH_COL_W} y1={sy(d0)} x2={DEPTH_COL_W} y2={sy(d1)} stroke="#94a1b0" strokeWidth="1" />

            {tracks.map((t, ti) => {
              const x0 = DEPTH_COL_W + ti * TRACK_W;
              return (
                <g key={t.key}>
                  {(() => { const hl = headerLines(t.label, TRACK_W - 8), hs = headerSize(hl.reduce((p, l) => (l.length > p.length ? l : p))) /* the longer line sets the size */; return <text x={x0 + TRACK_W / 2} y={PAD_TOP - 17 /* #6046: clear of the range under it */ - (hl.length - 1) * (hs + 1)} fontSize={hs} fontWeight="600" textAnchor="middle" fill="#1a2028">{hl.map((l, k) => <tspan key={k} x={x0 + TRACK_W / 2} dy={k ? hs + 1 : 0}>{l}</tspan>)}<title>{t.title || t.label}</title></text>; })() /* two lines: #2481 */}{/* #3141 — sized to its track (a 14-letter custom name ran under the next header) */}
                  <rect x={x0} y={sy(d0)} width={TRACK_W - 6} height={sy(d1) - sy(d0)} fill="none" stroke="#dde1e6" />
                  {t.kind === "photo" && <StripLogPhotos x0={x0} w={TRACK_W - 6} sy={sy} rows={t.rows} roots={stripProject?.corePhotos?.roots || []} scrollRef={scrollRef} zoom={zoom} onOpen={setPhotoOpen} onPending={setPhotoPending} />}
                  {t.kind === "bar" && t.scaleLabel && t.max > 0 && <text x={x0 + TRACK_W / 2} y={PAD_TOP - 5} /* #4291 — above the header strip a split page copies (lib/stripLogPages.js HEAD_PX) */ fontSize="10" textAnchor="middle" fill="#65717e">{barCaption(t)}</text> /* TASKS.csv #3558 — the scale where the track starts, not only 3,000 px down */}
                  {t.kind === "fill" && (() => { // #1254 — rows on the same depths side by side, with their percent where the log gives one
                    const { rows, lanes } = t.key === "mnlgy" ? fillLanes(t.rows) : { rows: t.rows, lanes: 1 };
                    const w = (TRACK_W - 6) / lanes;
                    return rows.map((r, i) => (
                      <g key={i}>
                        <rect x={x0 + (r.lane || 0) * w} y={sy(r.from)} width={w} height={Math.max(0.5, sy(r.to) - sy(r.from))} fill={t.colorFn(r.value)} stroke={lanes > 1 ? "#fff" : undefined} strokeWidth={lanes > 1 ? 0.5 : undefined}>
                          {(() => { // #2821 — every interval names its code (and its meaning); a lane's percent as before (#1254)
                            const n = t.nameFn ? t.nameFn(r.value) : r.value, m = meaningOf(t, r.value, String(n)), name = String(n) !== String(r.value) ? ` (${n})` : "";
                            const d = typeof r.description === "string" && r.description.trim() ? `\n${r.description.trim()}` : ""; // TASKS.csv #3308 — the interval's own description, as logged
                            return (lanes > 1 || m || d) ? <title>{`${r.value}${name}${m ? ` — ${m}` : ""}${Number.isFinite(r.extra) ? ` ${r.extra} %` : ""}, ${r.from}–${r.to} m${d}`}</title> : null;
                          })()}
                        </rect>
                        {t.key === "litho" && patternOf(r.value) && <rect x={x0} y={sy(r.from)} width={w} height={Math.max(0.5, sy(r.to) - sy(r.from))} fill={patternFill(patternOf(r.value), t.colorFn(r.value))} style={{ pointerEvents: "none" }} />}{/* #1995 — white lines on a dark colour */}
                        {(sy(r.to) - sy(r.from)) > 12 && (
                          <text x={x0 + (r.lane || 0) * w + w / 2} y={(sy(r.from) + sy(r.to)) / 2 + 3.5} fontSize="10" textAnchor="middle" fill="#1a2028" stroke="#ffffff" strokeWidth="2.5" paintOrder="stroke" strokeLinejoin="round" style={{ pointerEvents: "none" }}>{/* #1298 — 8 px on saturated fills */}
                            {String(t.nameFn ? t.nameFn(r.value) : r.value).slice(0, lanes > 1 ? 3 : 10)}
                          </text>
                        )}
                      </g>
                    ));
                  })()}
                  {t.kind === "stack" && t.rows.map((r, i) => ( // #5677 — a length with few readings is paler
                    <g key={i} opacity={r.few_readings ? 0.45 : undefined}>
                      {r.parts.map((p) => <rect key={p.name} x={x0 + p.x * (TRACK_W - 6)} y={sy(r.from)} width={p.w * (TRACK_W - 6)} height={Math.max(0.5, sy(r.to) - sy(r.from))} fill={p.color} />)}
                      <rect x={x0} y={sy(r.from)} width={TRACK_W - 6} height={Math.max(0.5, sy(r.to) - sy(r.from))} fill="transparent"><title>{`${stackText(r, r.parts, tr)}\n${tr("{n} readings", { n: r.readings })}`}</title></rect>
                    </g>
                  ))}
                  {t.kind === "spectra" && t.rows.map((r, i) => { // #5634 — one tick a reading (its interval when it has one); a click opens its graph
                    const h = Math.max(4, sy(r.to) - sy(r.from)), y = (sy(r.from) + sy(r.to)) / 2 - h / 2;
                    return <rect key={i} x={x0} y={y} width={TRACK_W - 6} height={h} fill={t.colorFn(r.value)} stroke="#55606e" strokeWidth={specAt >= 0 && spec.rows[specAt].reading === r.reading ? 1.5 : 0.3} role="button" tabIndex={0} onKeyDown={activateOnKey} onClick={() => openSpec(r)} style={{ cursor: "pointer" }}><title>{`${depthText(r.reading)}: ${r.match ? likelyText(r.match) : ""}`}</title></rect>;
                  })}
                  {t.kind === "tick" && t.rows.map((r, i) => (
                    <rect key={i} x={x0} y={sy(r.from)} width={TRACK_W - 6} height={Math.max(1.5, sy(r.to) - sy(r.from))} fill={t.colorFn(r.value)} opacity="0.85" />
                  ))}
                  {t.kind === "bar" && t.rows.map((r, i) => {
                    const lg = t.logOk && logOn; // #1400; logOn: #3141
                    const w = (t.lo != null ? Math.max(0, Math.min(1, (Number(r.value) - t.lo) / (t.max - t.lo || 1))) : lg ? logFrac(Number(r.value), t.minPos, t.max) : t.max > 0 ? Math.max(0, Math.min(1, (Number(r.value) || 0) / t.max)) : 0) * (TRACK_W - 8); // t.lo: #1698
                    const meth = t.methodOf ? t.methodOf(r) : "", calc = isCalculatedMethod(meth); // TASKS.csv #3558 — a calculated value is paler with a dashed edge, and its tip says so
                    return <rect key={i} x={x0 + 2} y={sy(r.from)} width={w} height={Math.max(0.5, sy(r.to) - sy(r.from))} fill={(t.colorOf && t.colorOf(r)) || "#4a9be0"} opacity={calc ? 0.3 : 0.75} stroke={calc ? "#4a9be0" : undefined} strokeDasharray={calc ? "2 1.5" : undefined} strokeWidth={calc ? 0.8 : undefined}><title>{`${r.from}-${r.to} m: ${sigText(Number(r.value), 3)}${t.unit ? ` ${t.unit}` : ""}${meth ? ` (${meth}${calc ? tr(": calculated, not measured") : ""})` : ""}`}</title></rect>;
                  })}
                  {t.kind === "bar" && (() => { // TASKS.csv #3660 — ONE hatch rect per track, clipped to its calculated bars: a hatch rect per interval wrote a pattern picture per interval into the PDF (32 MB, 18.9 s for REG densities)
                    const calcRows = t.methodOf ? t.rows.filter((r) => isCalculatedMethod(t.methodOf(r))) : [];
                    if (!calcRows.length) return null;
                    const lg = t.logOk && logOn, cid = `sl-calc-clip-${ti}`;
                    const wOf = (r) => (t.lo != null ? Math.max(0, Math.min(1, (Number(r.value) - t.lo) / (t.max - t.lo || 1))) : lg ? logFrac(Number(r.value), t.minPos, t.max) : t.max > 0 ? Math.max(0, Math.min(1, (Number(r.value) || 0) / t.max)) : 0) * (TRACK_W - 8);
                    return <g pointerEvents="none"><clipPath id={cid}>{calcRows.map((r, i) => { const w = wOf(r); return w > 0 ? <rect key={i} x={x0 + 2} y={sy(r.from)} width={w} height={Math.max(0.5, sy(r.to) - sy(r.from))} /> : null; })}</clipPath><rect x={x0 + 2} y={sy(d0)} width={TRACK_W - 8} height={sy(d1) - sy(d0)} fill="url(#sl-calc-hatch)" opacity="0.6" clipPath={`url(#${cid})`} /></g>;
                  })()}
                  {t.kind === "bar" && t.scaleLabel && t.max > 0 && ( // #323 — each bar track's own full-scale value
                    <text x={x0 + TRACK_W / 2} y={sy(d1) + 15} fontSize="10" textAnchor="middle" fill="#65717e">{barCaption(t)}</text>
                  )}
                  {t.kind === "struct" && <clipPath id={`sl-struct-clip-${ti}`}><rect x={x0} y={sy(d0)} width={TRACK_W - 6} height={sy(d1) - sy(d0)} /></clipPath>}{/* #5779 */}
                  {t.kind === "struct" && <g clipPath={`url(#sl-struct-clip-${ti})`}>{t.rows.map((s, i) => { // #1400
                    const cx = x0 + (TRACK_W - 6) / 2, y = sy(s.depth), tk = alphaTick(s.alpha, (TRACK_W - 6) / 2 - 4), c = t.colorFn(s.value);
                    const oriented = Number.isFinite(Number(s.dip)) && Number.isFinite(Number(s.azimuth)) && s.dip !== null && s.azimuth !== null;
                    const tip = `${t.nameFn ? t.nameFn(s.value) : s.value} at ${s.depth} m${tk ? `, alpha ${s.alpha}°` : ""}${oriented ? `, dip ${Math.round(s.dip)}° to ${Math.round(s.azimuth)}°` : ""}`;
                    return tk
                      ? <line key={i} x1={cx - tk.dx} y1={y - tk.dy} x2={cx + tk.dx} y2={y + tk.dy} stroke={c} strokeWidth="1.6" strokeLinecap="round"><title>{tip}</title></line>
                      : <line key={i} x1={x0} y1={y} x2={x0 + 10} y2={y} stroke={c} strokeWidth="2"><title>{tip}</title></line>;
                  })}</g>}
                  {t.kind === "assaybar" && t.sym && !axisOf(t.sym).linear && logAxisTicks(assayRange[t.sym]?.minPos, assayRange[t.sym]?.max, { widthPx: TRACK_W - 8, fontPx: 8 }).map((tk) => <line key={`lg${tk.v}`} x1={x0 + 2 + tk.f * (TRACK_W - 8)} y1={sy(d0)} x2={x0 + 2 + tk.f * (TRACK_W - 8)} y2={sy(d1)} stroke="#eef0f3" strokeWidth="1" />)}{/* TASKS.csv #3859 — a log axis's decades, under the bars */}
                  {t.kind === "assaybar" && t.sym && axisOf(t.sym).ticks?.map((tk) => <line key={`g${tk}`} x1={x0 + 2 + (tk / axisOf(t.sym).max) * (TRACK_W - 8)} y1={sy(d0)} x2={x0 + 2 + (tk / axisOf(t.sym).max) * (TRACK_W - 8)} y2={sy(d1)} stroke="#eef0f3" strokeWidth="1" />)}{/* #3141 — the linear axis's gridlines, under the bars */}
                  {t.kind === "assaybar" && t.sym && t.rows.map((r, i) => {
                    const v = valueIn(r, t.sym, elementUnits[t.sym] || "ppm", elementUnits);
                    if (v == null) return null;
                    const w = barFrac(t.sym, v) * (TRACK_W - 8);
                    if (!(w > 0)) return null;
                    return <rect key={i} x={x0 + 2} y={sy(r.from)} width={w} height={Math.max(0.5, sy(r.to) - sy(r.from))} fill={assayColor ? assayColor(t.sym, v) : "#c9863d"} opacity="0.85"><title>{`${r.from}-${r.to} m: ${v} ${gradeUnitLabel(t.sym, elementUnits[t.sym])}`}</title></rect>;
                  })}
                  {t.kind === "assaybar" && t.sym && peakValueLabels(t.rows.map((r) => { const v = valueIn(r, t.sym, elementUnits[t.sym] || "ppm", elementUnits); return v == null || !Number.isFinite(v) ? null : { v, y: (sy(r.from) + sy(r.to)) / 2, f: barFrac(t.sym, v) }; }).filter(Boolean), { gapPx: 13 }).map((pk) => { const txt = sigText(pk.v, 3), tw = txt.length * 10 * 0.62 + 5, tx = x0 + TRACK_W - 6.5; /* #6046: over the bar's end */ return <g key={`pk${pk.y}`} pointerEvents="none"><rect x={tx - tw} y={pk.y - 7} width={tw + 0.5} height={12} fill="#ffffff" fillOpacity="0.85" /><text x={tx - 3} y={pk.y + 3.5} fontSize="10" textAnchor="end" fill="#1a2028">{txt}</text></g>; })}{/* TASKS.csv #3859 — the highest values written at their bars */}
                  {t.kind === "pxrfdots" && t.sym && t.rows.map((r, i) => { // #1695 — a pXRF reading: a dot at its depth, scaled to the pXRF readings' own maximum
                    const v = valueIn(r, t.sym, elementUnits[t.sym] || "ppm", elementUnits);
                    if (v == null || !Number.isFinite(v) || !(pxrfRange[t.sym] > 0)) return null;
                    return <circle key={i} cx={x0 + 2 + Math.max(0, Math.min(1, v / pxrfRange[t.sym])) * (TRACK_W - 8)} cy={sy(r.from)} r="2" fill="#6b4fa0" opacity="0.9"><title>{`${r.from} m: ${v} ${elementUnits[t.sym] || "ppm"} (pXRF)`}</title></circle>;
                  })}
                  {t.kind === "pxrfdots" && t.sym && pxrfRange[t.sym] > 0 && (
                    <text x={x0 + TRACK_W / 2} y={sy(d1) + 15} fontSize="10" textAnchor="middle" fill="#65717e">{`pXRF 0–${sigText(pxrfRange[t.sym], 3)}`}</text>
                  )}
                  {t.kind === "assaybar" && t.sym && assayRange[t.sym]?.max > 0 && (() => { const ax = axisOf(t.sym); return ax.ticks // #3141 — a linear axis: its round ticks under the track
                    ? ax.ticks.map((tk, k) => (k % tickStride(ax.ticks) === 0 || k === ax.ticks.length - 1) && <text key={`t${tk}`} x={x0 + 2 + (tk / ax.max) * (TRACK_W - 8)} y={sy(d1) + 13} fontSize="10" textAnchor={k === 0 ? "start" : k === ax.ticks.length - 1 ? "end" : "middle"} fill="#65717e">{tk}</text>) /* the end ticks inside the track: "80" and the next track's "0" read "800" */
                    : !ax.linear ? <>{logAxisTicks(assayRange[t.sym].minPos, assayRange[t.sym].max, { widthPx: TRACK_W - 8, fontPx: 10 }).filter((tk) => tk.label).map((tk) => <text key={`lt${tk.v}`} x={x0 + 2 + tk.f * (TRACK_W - 8)} y={sy(d1) + 13} fontSize="10" textAnchor={tk.anchor} fill="#65717e">{tk.label}</text>)}{/* TASKS.csv #3859 — the decades, then the axis's ends under them */}
                      <text x={x0 + TRACK_W / 2} y={sy(d1) + 26} fontSize="10" textAnchor="middle" fill="#65717e">{tr("log {minPos}–{max}", { minPos: sigText(assayRange[t.sym].minPos, 2), max: sigText(assayRange[t.sym].max, 3) })}</text></>
                    : <text x={x0 + TRACK_W / 2} y={sy(d1) + 15} fontSize="10" textAnchor="middle" fill="#65717e">{!ax.linear ? tr("log {minPos}–{max}", { minPos: sigText(assayRange[t.sym].minPos, 2), max: sigText(assayRange[t.sym].max, 3) }) : `0–${sigText(assayRange[t.sym].max, 3)}`}</text>; })()}
                </g>
              );
            })}
            {classKeys.map((k, ki) => { const y0 = sy(d1) + 30 + (hasCalc ? 38 : 0) + keyRowsBefore(ki) * 16; /* #3900: 10 px rows; #4189: the rows of the keys above */ return ( /* TASKS.csv #3713 — the colour classes of an assay bar */
              <g key={`ck${k.sym}`}>
                <text x={DEPTH_COL_W + 2} y={y0 + 9} fontSize="10" fill="#55606e">{k.label}</text>
                {k.classes.map((c, ci) => { const x0 = c.x, yr = y0 + c.row * 16; return <g key={ci}><rect x={x0} y={yr} width={12} height={10} fill={c.color} opacity="0.85" stroke="#8a929c" strokeWidth="0.4" /><text x={x0 + 16} y={yr + 9} fontSize="10" fill="#55606e">{c.text}</text></g>; })}
              </g>
            ); })}
            {hasCalc && (() => { const y0 = sy(d1) + 30, x0 = DEPTH_COL_W + 2; return ( /* TASKS.csv #3713 — the key of the hatch */
              <g>
                <rect x={x0} y={y0} width={14} height={10} fill="#4a9be0" opacity="0.3" stroke="#4a9be0" strokeDasharray="2 1.5" strokeWidth="0.8" /><rect x={x0} y={y0} width={14} height={10} fill="url(#sl-calc-hatch)" />
                <text x={x0 + 19} y={y0 + 9} fontSize="10" fill="#55606e">{tr("hatched = calculated (regression)")}</text>
                {hasMeasured && <><rect x={x0} y={y0 + 16} width={14} height={10} fill="#4a9be0" opacity="0.75" /><text x={x0 + 19} y={y0 + 25} fontSize="10" fill="#55606e">{tr("solid = measured")}</text></>}
              </g>
            ); })()}
          </svg>}</div>
        </div>
        {specAt >= 0 && <div style={{ width: 460, maxWidth: "48%", overflow: "auto", padding: 12, borderInlineStart: "1px solid #d9dce1" }}><SpectrumPanel reading={spec.rows[specAt].reading} onStep={(d) => openSpec(spec.rows[Math.max(0, Math.min(spec.rows.length - 1, specAt + d))])} onClose={() => setSpecOpen(null)} /></div>}{/* #5634 */}
        </div>

        {/* TASKS.csv #5779 — Close, the two file formats under "⋯", Add to Layout the one gold button */}
        <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "10px 16px", borderTop: "1px solid #d9dce1" }}>
          <button type="button" onClick={onClose} className="gs-btn" style={{ width: 140 }}>{tr("Close")}</button>
          <span style={{ flex: 1 }} />
          <MoreMenu title={tr("More")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }} onClick={(e) => { e.currentTarget.closest("details").open = false; }}>
              <button type="button" onClick={exportSVG} disabled={photoPending} className="gs-btn gs-btn--sm">{tr("Save as SVG")}</button>
              <button type="button" onClick={exportPNG} disabled={photoPending} className="gs-btn gs-btn--sm">{tr("Save as PNG")}</button>
            </div>
          </MoreMenu>
          {onAddToLayout && <button type="button" onClick={addToLayout} disabled={photoPending} className="gs-btn gs-btn--primary" style={{ width: 220 }} title={tr("This log on the Layout page, with its legend")}>{tr("Add to Layout")}</button>}
        </div>
      </div>
      {photoOpen && <CorePhotoViewer holeId={holeId} initial={photoOpen} onClose={() => setPhotoOpen(null)} />}{/* TASKS.csv #5296 */}
    </div>
  );
}

function depthTicks(from, to, pxPerMeter) { // from / to: #1480
  // aim for roughly one label every ~24px so ticks don't crowd at high pxPerMeter or thin out at low
  const targetPx = 24;
  const rawStep = targetPx / pxPerMeter;
  const niceSteps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500];
  const step = niceSteps.find((s) => s >= rawStep) || niceSteps[niceSteps.length - 1];
  const ticks = [];
  for (let d = Math.ceil(from / step) * step; d <= to + 1e-9; d += step) ticks.push(d);
  return ticks;
}

const group = { display: "flex", alignItems: "flex-end", gap: 6, flexWrap: "wrap" };
const warnChip = { color: "#8a6a1f", borderColor: "#d9c28a", background: "#fdf8ec" };
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const panel = { width: "min(max(960px, 62.5vw), 95vw)", height: "92vh", minWidth: 480, minHeight: 360, maxWidth: "98vw", maxHeight: "98vh", resize: "both" /* TASKS.csv #3559 — the log can be made as big as the window */, background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden" };
const header = { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid #d9dce1" };
const selStyle = { background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 5, padding: "5px 7px", color: "#1a2028", fontSize: "var(--font-size-sm)", fontFamily: "inherit" };
