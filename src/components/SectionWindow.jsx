import React, { useEffect, useId, useMemo, useState, useRef, useLayoutEffect } from "react";
import { bearingText, sectionLookText } from "../lib/layoutLinks.js"; // TASKS.csv #2308 — the side the section is seen from
import { Camera, Pencil, Check, Undo2, X, Save, Download, FileText, Crosshair } from "./icons.js";
import { drawnIntervalCount } from "../lib/sectionBars.js"; // TASKS.csv #4008 — the count includes the bars
import { unpackSectionPayload } from "../lib/sectionPack.js"; // TASKS.csv #2343 — a pushed payload's packed bulk
import { onSectionData, sendSectionSnapshot, sendSectionContacts, askSectionContacts, setSectionProject, saveFile, savePDF, canvasPngBytes, onSectionResnap } from "../lib/desktop.js"; // onSectionResnap: TASKS.csv #1485
import { solveOrientationToTarget } from "../lib/holePlanning.js"; // TASKS.csv #395
import { snapTargets, snapClick, moveVertex, deleteVertex, insertVertex, nearestSegment, setTieVertex, copyGhostString, onSectionPlane, contactsKey, sectionHasUnsaved } from "../lib/sectionDigitise.js"; // TASKS.csv #519; copyGhostString: #1059
import { relinkContacts, relinkPoints } from "../lib/projectFields.js"; // TASKS.csv #5343
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { sectionPaper } from "../lib/pageFormats.js"; // TASKS.csv #1143
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { embedFigureFont } from "../lib/svgFontEmbed.js"; // TASKS.csv #2610 — the subset Exo 2 inside the figure
import { placeLabels, namesElsewhere, namesOut /* #5940 */, leaderEnd, resolveLabels, labelWidth, shortSurfaceName, pierceLabelIndices, collarGapPx, gradeBarMax, collarLabelsCrowded, traceMidPx /* #4171 */ } from "../lib/sectionLabels.js"; // TASKS.csv #823; short pierce labels: #2705
import { groupSectionLegend, sectionAssayLegend, sectionMineralLegend, sectionModelLegend, rampRows, ribbonOrder, ribbonLayers } from "../lib/sectionLegend.js"; // TASKS.csv #1128 — the key goes to Layout, grouped; #1475
import { LAYER_META } from "../lib/layers.js"; // #1475 — the mineralization group name
import { bentPoints } from "../lib/intervalPath.js"; // TASKS.csv #5534
import { cssRgb } from "../lib/modelSection.js"; // TASKS.csv #5526
import { exportSvgMarkup, FIGURE_FONT } from "../lib/svgExport.js"; // TASKS.csv #1089 — font, size, no UI chrome
import { sectionFigureBox, reportPrintScale, SECTION_TEXT_MAX } from "../lib/sectionTextSize.js"; // #5710
import { wrapText, sectionKeyFurniture } from "../lib/figureFurniture.js"; // sectionKeyFurniture: TASKS.csv #2523
import { sectionPath, atDistance, liftedPieces, visibleEnds } from "../lib/sectionPath.js"; // TASKS.csv #3678; visibleEnds: #5595
import { sectionHeaderLayout, stackEndLabels, endRows } from "../lib/sectionHeader.js"; // TASKS.csv #3410
import { signedOffset } from "../lib/sectionCorridor.js"; // TASKS.csv #1231
import { colors, printPt, printPx, PLACED_W } from "../lib/theme.js"; // TASKS.csv #1121 — colors.planned, the planned-hole colour of every view; print scale: #1090
import { plannedStroke, plannedDash } from "../lib/plannedHoleWidth.js"; // TASKS.csv #4165
import { loadPatternTiles, patternDefs, patternFill, sectionTilePx, registerCustomRecipes } from "../lib/lithoPatterns.js"; // TASKS.csv #1995; recipes: #4320
import { flushSync } from "react-dom"; // TASKS.csv #1090 — render at print size for an export, synchronously
import { hoverTitle } from "../lib/svgLazyTitle.js"; // TASKS.csv #2210
import { gradeText } from "../lib/gradeText.js"; // TASKS.csv #2515
import { resultText } from "../lib/detectionLimit.js"; // TASKS.csv #5021
import { arrMax, arrMin } from "../lib/arrayStats.js";
import { numberChoice, withNumberSide, layoutNumbers } from "../lib/sectionNumbers.js"; // TASKS.csv #5356
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3573 — g/t for a precious metal stored in ppm in the top-grade labels
import { sectionIntercepts, sectionAssayRows, gradeBarAxis, gradeBarFrac, interceptKeyRows } from "../lib/sectionIntercepts.js"; // TASKS.csv #3860; interceptKeyRows: #4303
import { sectionSheetData } from "../lib/sectionSheetData.js"; // TASKS.csv #5705
import { defaultSectionVE, plotAspect, MAX_SECTION_VE } from "../lib/sectionVE.js"; // TASKS.csv #2363; plotAspect: #2933
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { drawnZRange } from "../lib/sectionExtent.js"; // TASKS.csv #4315
import { groundToFrame } from "../lib/sectionGround.js"; // TASKS.csv #4618
import { edgeAt, edgeValue, outlineRect, EDGE_KEY, EDGE_CURSOR } from "../lib/sectionEdgeDrag.js"; // TASKS.csv #4316
import { FIT, windowOf, normalize as normalizeZoom, zoomBy, panBy, plotFraction, zoomText, isFit, keepZoom, keptZoom, WHEEL_STEP, BUTTON_STEP } from "../lib/sectionZoom.js"; // TASKS.csv #4009 — the zoom
import { lazyPart } from "../lib/lazyModal.jsx";
import SectionMapBands from "./SectionMapBands.jsx"; // TASKS.csv #4041
import SectionReport from "./SectionReport.jsx"; // TASKS.csv #5668 — the Report look
import SectionToolbarGroup from "./SectionToolbarGroup.jsx"; // TASKS.csv #4070 — the toolbar's folded Draw / View / Export groups
import { chosenMapIds, shownMapLayers, mapKeyRows, overviewWithMaps } from "../lib/sectionMaps.js"; // TASKS.csv #4041
const SectionOverview = lazyPart(() => import("./SectionOverview.jsx")); // TASKS.csv #3977 — on use only
const CorePhotoSectionMarks = lazyPart(() => import("./CorePhotoSectionMarks.jsx"), undefined, true); // TASKS.csv #5296 phase 2 — only a section whose holes have core photos
import { LABEL_KINDS, labelShow, floatLabelKind, labelsPatch, labelsPatchAll, crowdedDefault } from "../lib/sectionLabelKinds.js"; // TASKS.csv #3968
import { sectionNoAim, moveWay } from "../lib/metresBlock.js"; // TASKS.csv #5362
// TASKS.csv #5334 — metres in one map unit, sent with the section (this window has no project): the distances along and off the line are in it, depths are metres
const unitOf = (section) => section?.unitM || 1;
const inM = (v, section) => (v == null || unitOf(section) === 1 ? v : Math.round(v * unitOf(section)));
const unitName = (section) => (unitOf(section) === 1 ? "m" : "ft");
// TASKS.csv #2933 / #2387 — the VE of the section a step (‹ ›) was taken from, for the section that step opens in the next tab of this
// window (the tabs share this module): a parallel section keeps the user's 8x instead of opening at its own automatic 3x
let stepVE = null;

const SECTION_W = 1100, SECTION_H = 660;

// TASKS.csv — cross-section contact drawing. A first pass at "let the user draw where the lith
// contacts should be" on a cross-section, so a later pass can feed those interpreted 2D contacts into
// 3D surface generation as extra control points (currently only litho/alt interval tops feed a
// surface — see gatherLithoSurfaceSpec in ViewerModule.jsx). This window is a separate Electron
// renderer (or a plain browser tab in dev) with no shared React store, so drawn contacts are held here
// locally and relayed back to the main window's store.sections via sendSectionContacts (see
// electron/main.js "section-contacts" and App.jsx's onSectionContacts) — mirrors the existing
// "Snapshot to Layout" relay pattern exactly.
const CONTACT_PALETTE = ["#c98a5a", "#4a6b4a", "#6b7a8a", "#c0392b", "#8a3a3a", "#d4b06a", "#3a8a8a", "#7a9e6a", "#e2a63c", "#7a5ac9"];
function hashColor(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return CONTACT_PALETTE[Math.abs(h) % CONTACT_PALETTE.length];
}

// TASKS.csv #1129 — the section's text fonts: the app's figure font first, then fonts every Windows / macOS machine has
const SECTION_FONTS = [
  { label: "Exo 2", stack: FIGURE_FONT },
  { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  { label: "Calibri", stack: "Calibri, Carlito, sans-serif" },
  { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  { label: "Times New Roman", stack: "'Times New Roman', Times, serif" },
  { label: "Courier New", stack: "'Courier New', Courier, monospace" },
];

// TASKS.csv #3054 (#2387, WA uranium) — the Draw button's tip names what is drawn and what is missing: an outline asked to
// 'Pick a unit first' when its body name was missing, and once named said 'Draw Lignite's upper contact'
const drawTip = (kind, pick, name, explicit) => {
  if (!pick) return kind === "outline" ? tr("Type a body name first") : kind === "fault" ? tr("Type a fault name first") : kind === "string" ? tr("Type a string name first") : tr("Pick a unit first");
  if (kind === "outline") return tr("Draw the outline of {name}", { name });
  if (kind === "fault") return tr("Draw the fault {name}", { name });
  if (kind === "string") return tr("Draw the string {name}", { name });
  return explicit ? tr("Draw a line of {name}", { name }) : tr("Draw {unitPick}'s upper contact", { unitPick: name });
};

export default function SectionWindow({ tabId = null, initial = null, onPopOut = null, onUnsaved = null }) {
  const [rawData, setData] = useState(null);
  // TASKS.csv #1700 (review #1645, Copley) — which interval layers draw as ribbons beside each hole: every built-in log unless
  // unticked, a custom layer only when ticked (a Copley hole was a fan of 12 unlabelled ribbons: 7 logs + 6 custom layers).
  // A per-user preference ({ layerKey: hidden }), kept in localStorage like the hole width.
  const [ribbonPref, setRibbonPref] = useState(() => { try { const v = JSON.parse(localStorage.getItem("geostrix.sectionRibbons") || "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; } });
  const ribbonHidden = (k) => (ribbonPref[k] != null ? !!ribbonPref[k] : k.startsWith("custom:"));
  const toggleRibbon = (k) => { const next = { ...ribbonPref, [k]: !ribbonHidden(k) }; setRibbonPref(next); try { localStorage.setItem("geostrix.sectionRibbons", JSON.stringify(next)); } catch { /* private window */ } };
  const ribbonChoices = useMemo(() => ribbonLayers(rawData?.intervals), [rawData]);
  const data = useMemo(() => (rawData?.intervals?.some((r) => ribbonHidden(r.layer || "_")) ? { ...rawData, intervals: rawData.intervals.filter((r) => !ribbonHidden(r.layer || "_")) } : rawData), [rawData, ribbonPref]);
  const [snapped, setSnapped] = useState(false);
  const [saved, setSaved] = useState(false);
  const svgRef = useRef(null);
  // TASKS.csv #3977 — the overview pane's inset on the exports while its "Show on export" is ticked (SectionOverview sets it)
  const overviewRef = useRef(null);
  const ovInset = (markup) => (overviewRef.current && svgRef.current?.viewBox?.baseVal ? overviewRef.current.inset(markup, svgRef.current.viewBox.baseVal) : markup);

  // Finished contacts + the in-progress polyline being drawn. Both keyed in section-local/world coords
  // (l = distance along the section line in meters, z = elevation, x/y = world easting/northing) — see
  // store.jsx's `sections` comment for why, in short: real-world units survive a later reopen with a
  // different visible-hole set intact, unlike screen-relative fractions would.
  const [contacts, setContacts] = useState([]);
  const [savedKey, setSavedKey] = useState(contactsKey([])); // #1323 — the lines as last loaded or saved
  // TASKS.csv #3259 (Galore review) — a section along a steep hole (694 m, dip -75) opened 1,037 x 3,009 px in a 464 px tall view: fitted to the
  // width only, never seen whole. With 'Fit to window' (on to start with) the drawing's height is capped at the window's, so it scales to fit
  // both ways at its own VE (the click mapping goes through the SVG's own transform); off, it is full width and scrolls, for detail.
  const [fitWhole, setFitWhole] = useState(() => { try { return localStorage.getItem("geostrix.sectionFit") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("geostrix.sectionFit", fitWhole ? "1" : "0"); } catch { /* storage off */ } }, [fitWhole]);
  const unsavedRef = useRef(false), draftSent = useRef(false); // draftSent: #5339
  const [drawing, setDrawing] = useState(false);
  // TASKS.csv #519 — snap clicks to the logged contacts / traces, and edit a finished string's vertices
  const outlineListId = `ge-outline-names${useId().replace(/:/g, "")}`; // #1303 — one per tab
  const [snapOn, setSnapOn] = useState(true);
  const [projectSnaps, setProjectSnaps] = useState(false); // #1231
  const [editingId, setEditingId] = useState(null);
  const [drawPoints, setDrawPoints] = useState([]);
  // TASKS.csv #395 — design a planned hole on the section: click the collar (snapped to the ground
  // profile when the section has one), then the target. holePlanning's solver turns the two world
  // points into azimuth / dip / length, and "Add planned hole" relays it to the main window's
  // plannedHoles (Targeting) over the same channel drawn contacts use.
  const [planning, setPlanning] = useState(false);
  const [planPts, setPlanPts] = useState([]); // [collar, target], each { l, z, x, y }
  const [planName, setPlanName] = useState("");
  const [planPast, setPlanPast] = useState(0); // metres drilled past the target
  const [planAdded, setPlanAdded] = useState([]); // drawn here at once; the main window has the real list

  // TASKS.csv #15 — vertical exaggeration. 1x means the vertical (elevation) scale matches the
  // horizontal (distance-along-section) scale exactly — true 1:1 — computed from the section's own
  // real-world width (SECTION_W maps to `maxL` meters) so "1x" means something real, not just
  // "however tall SectionSVG's old fixed box happened to make it look". >1 stretches the vertical axis
  // (subtle dips/steps in contacts and drillhole traces become easier to read); <1 compresses it. The
  // page height itself grows/shrinks with the exaggerated z-range rather than squeezing a fixed box,
  // since faking exaggeration inside a fixed box would just be a different, undisclosed distortion.
  // TASKS.csv #2363 — null until the section first reports its own shape (SectionSVG onAutoVE), then that value; the user's from then on
  const [handed] = useState(() => { const h = stepVE && Date.now() - stepVE.at < 30000 ? stepVE : null; stepVE = null; return h; }); // #2933 — a step's VE; #3054: and what was being drawn
  const [vExag, setVExag] = useState(() => handed?.ve ?? null);
  const [showSectionImages, setShowSectionImages] = useState(true); // TASKS.csv #631
  const [showModel, setShowModel] = useState(true); // TASKS.csv #759
  // TASKS.csv #1131 — Matt: "set thickness of drill holes on cross sections and the cross section buffer in the section
  // itself". The interval ribbons' width in px (a per-user preference, kept in localStorage), and the buffer typed here.
  const [holeWidth, setHoleWidthState] = useState(() => { try { const v = Number(localStorage.getItem("geostrix.sectionHoleWidth")); return v >= 1 && v <= 20 ? v : 5; } catch { return 5; } });
  const setHoleWidth = (v) => { const n = Math.max(1, Math.min(20, Number(v) || 5)); setHoleWidthState(n); try { localStorage.setItem("geostrix.sectionHoleWidth", String(n)); } catch { /* private window */ } };
  // TASKS.csv #3860 — the grade labels: the highest single samples (as before), or the best intercepts by Best intercepts' rule ('3.70 m @ 12.3 g/t Au'),
  // at a cut-off typed here (blank: the P90 of the section's values) and 2 m of internal dilution. A per-user preference, like the hole width.
  const [gradeLabelMode, setGradeLabelModeState] = useState(() => { try { return localStorage.getItem("geostrix.sectionGradeLabels") === "intercepts" ? "intercepts" : "samples"; } catch { return "samples"; } });
  const setGradeLabelMode = (m) => { setGradeLabelModeState(m); try { localStorage.setItem("geostrix.sectionGradeLabels", m); } catch { /* private window */ } };
  const [interceptCutoffs, setInterceptCutoffs] = useState({});
  // TASKS.csv #1995 — FGDC lithology patterns over the lithology ribbon (the strip log's per-code choice); off by default: a 5 px ribbon
  // shows a sliver of a tile, so the box says to widen the holes. A per-user preference, like the hole width.
  const [patternsOn, setPatternsOnState] = useState(() => { try { return localStorage.getItem("geostrix.sectionPatterns") === "1"; } catch { return false; } });
  const setPatternsOn = (on) => { setPatternsOnState(on); try { localStorage.setItem("geostrix.sectionPatterns", on ? "1" : "0"); } catch { /* private window */ } };
  const patternCodes = useMemo(() => { registerCustomRecipes(rawData?.patternRecipes); /* #4320 — the user's patterns, sent with the payload */ return [...new Set((rawData?.intervals || []).map((r) => r.pat).filter((c) => c != null))].sort(); }, [rawData]);
  const [patternTiles, setPatternTiles] = useState({});
  useEffect(() => {
    if (!patternsOn || !patternCodes.length) return undefined;
    let live = true;
    loadPatternTiles(patternCodes).then((t) => { if (live) setPatternTiles(t); });
    return () => { live = false; };
  }, [patternsOn, patternCodes]);
  // TASKS.csv #3926 — the Buffer box is a NumberInput: it commits on blur / Enter itself (the typed draft it kept here is gone)
  // TASKS.csv #1129 — "text font should also be editable": the section's font and text size (per user; the SVG / PNG /
  // PDF exports and the Layout snapshot carry them)
  const [textFont, setTextFontState] = useState(() => { try { const v = localStorage.getItem("geostrix.sectionFont"); return SECTION_FONTS.some((f) => f.stack === v) ? v : SECTION_FONTS[0].stack; } catch { return SECTION_FONTS[0].stack; } });
  const setTextFont = (v) => { setTextFontState(v); try { localStorage.setItem("geostrix.sectionFont", v); } catch { /* private window */ } };
  const [textScale, setTextScaleState] = useState(() => { try { const v = Number(localStorage.getItem("geostrix.sectionTextScale")); return v >= 0.7 && v <= 2 ? v : 1; } catch { return 1; } });
  const setTextScale = (v) => { const n = Math.max(0.7, Math.min(2, Number(v) || 1)); setTextScaleState(n); try { localStorage.setItem("geostrix.sectionTextScale", String(n)); } catch { /* private window */ } };
  // TASKS.csv #3304 — 'Fit to window' can shrink a tall section's labels (10 drawing units at the text size) below ~7 px on screen: said
  // beside the box. Measured from the drawn width over the viewBox's, again when the drawing is resized.
  // TASKS.csv #3574 (reopened, round 3: 'section text is 4 px high in a 1,700 x 1,000 window on two sections'; #3304 only said so beside the box) — fitted whole, a tall
  // section shrinks its labels; they are now grown (autoText, on top of the Text choice) until they read at ~7 px, never more than 3 x, and let back down when the window
  // allows. On screen only: the exports draw at print size (printScale).
  const [autoText, setAutoText] = useState(1);
  const [fitTextPx, setFitTextPx] = useState(null), [fitBase, setFitBase] = useState(null); // fitBase: the text's px at autoText 1 (the drawing's scale k x 10 x the Text choice)
  useEffect(() => {
    const svg = svgRef.current;
    if (!fitWhole || !svg || typeof ResizeObserver === "undefined") { setFitTextPx(null); return undefined; }
    const measure = () => { const vb = svg.viewBox?.baseVal, r = svg.getBoundingClientRect(), k = vb?.width && vb.height && r.width ? Math.min(r.width / vb.width, r.height / vb.height) : 0; setFitTextPx(k ? 10 * textScale * autoText * k : null); setFitBase(k ? 10 * textScale * k : null); }; // the drawing's scale inside the element: fitted to the height it is narrower than the element (#3410's live check)
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, [fitWhole, textScale, vExag, data, autoText]);
  useEffect(() => { // #3574 — the labels grown to read at ~7 px (capped at 3 x), let back down when the window allows (a small dead band, so it settles)
    if (!fitWhole || report) { if (autoText !== 1) setAutoText(1); return; }
    if (fitBase == null) return;
    const px = fitBase * autoText, want = +Math.min(3, Math.max(1, 7.2 / fitBase)).toFixed(2); // fitBase does not depend on autoText: no stale re-multiplication
    if (px < 6.8 && want > autoText + 0.04) setAutoText(want);
    else if (px > 11 && autoText > 1 && want < autoText - 0.04) setAutoText(want);
  }, [fitWhole, fitBase, autoText]);
  // TASKS.csv #1130 — "User should be able to set opacity of structures" (kept per user, like the hole width)
  const [structOpacity, setStructOpacityState] = useState(() => { try { const v = Number(localStorage.getItem("geostrix.sectionStructOpacity")); return v > 0 && v <= 1 ? v : 1; } catch { return 1; } });
  const setStructOpacity = (v) => { const n = Math.max(0.05, Math.min(1, Number(v) || 1)); setStructOpacityState(n); try { localStorage.setItem("geostrix.sectionStructOpacity", String(n)); } catch { /* private window */ } };
  // TASKS.csv #823 — hole labels: where (collar / end of hole / both / off), leader lines (auto: when a label had to move;
  // always; off) and the labels the geologist dragged ({ "<hole>|collar": { dx, dy } }, SVG units from the anchor). Saved
  // with the section (relayed to the main window like contacts), so a re-opened section and its Layout snapshot keep them.
  const [labels, setLabels] = useState({ mode: "collar", leaders: "auto", offsets: {} });
  const report = labels.look === "report"; // TASKS.csv #5668
  const [labelsLeftOut, setLabelsLeftOut] = useState({ n: 0, names: [] }); // #1536; the holes with no name: #5940
  const noteLeftOut = (n, names) => setLabelsLeftOut((p) => (p.n === n && p.names.join("\n") === names.join("\n") ? p : { n, names }));
  const [numbersLeftOut, setNumbersLeftOut] = useState(0); // #5356
  const numberKeepRef = useRef(null), compareKeepRef = useRef(null); // #5356 — the numbers chosen on screen: every export draws the same ones
  const [dxfLeftOut, setDxfLeftOut] = useState([]); // TASKS.csv #5357 — block models the last DXF could not outline
  useEffect(() => setDxfLeftOut([]), [rawData]);
  const [dxfNo, setDxfNo] = useState(""); // TASKS.csv #5393
  const holeCount = (data?.holes || []).length, labelsShown = labelShow(labels, holeCount); // TASKS.csv #3968
  const inBoxes = (k) => report && k === "offsets"; // TASKS.csv #5844: in the Report the offset is the result boxes' line
  const changeLabels = (patch) => setLabels((p) => {
    const next = { ...p, ...patch };
    if (data?.id) sendSectionContacts({ id: data.id, labels: next });
    return next;
  });

  // #5356 — a log moved on or off a side: the main window saves it with the section and sends the values
  const numbers = numberChoice(labels);
  const chooseNumbers = (key, side) => {
    const next = { ...labels, numbers: withNumberSide(numbers, key, side) };
    setLabels(next);
    if (data?.id) sendSectionContacts({ id: data.id, numberLabels: next });
  };
  // the text size exports are drawn at (atPrintSize): the numbers that have room are chosen for it
  const exportScale = Math.max(Number(textScale) || 1, (printPx(printPt.caption) * (SECTION_W / PLACED_W)) / 9);

  // Layout's "assign a scale bar" feature (mirrors the existing viewport worldHeightAtTarget pattern —
  // see LayoutModule.jsx's onSyncScaleBar) needs to know the true real-world scale of whatever gets
  // snapshotted, so a scale bar can be computed/re-derived even after the image is resized on the page.
  // SectionSVG computes hScale (px per real meter along the section, viewBox units) fresh every render
  // — mirrored into this ref (not state; a plain read at snapshot time, no need to re-render this
  // component when it changes) so snapshotToLayout below can convert the captured pixel width into a
  // real-world width in meters.
  const geomRef = useRef({ hScale: 1 });
  const compareSvgRef = useRef(null), compareGeomRef = useRef({ hScale: 1 }); // TASKS.csv #5302 — the B section of Compare
  // TASKS.csv #1323 — tell the tab host, which asks before closing
  const unsaved = useMemo(() => sectionHasUnsaved(contacts, savedKey, drawPoints), [contacts, savedKey, drawPoints]);
  unsavedRef.current = unsaved;
  const linesUnsavedRef = useRef(false); // TASKS.csv #5347 — finished lines only: a half-drawn one does not hold the others back
  linesUnsavedRef.current = sectionHasUnsaved(contacts, savedKey, []);
  useEffect(() => { if (tabId) onUnsaved?.(tabId, unsaved); }, [tabId, unsaved]);

  useEffect(() => {
    const takeLabels = (d) => { if (!d) return; setLabels(d.labels ? { mode: "collar", leaders: "auto", ...d.labels, offsets: d.labels.offsets || {} } : { mode: "collar", leaders: "auto", offsets: {} }); }; // #823 — a section without saved labels starts from the defaults
    // TASKS.csv #876 — a quiet refresh (an explicit surface was rebuilt) updates the drawing but keeps what is being drawn
    // TASKS.csv #5339 — the lines not saved when this section was last held: shown, with the saved lines still the ones to compare against
    const takeDraft = (d) => {
      const x = d.draft;
      if (!x) return;
      draftSent.current = true;
      setContacts(relinkContacts(x.contacts, d.section) || []);
      if (x.drawPoints?.length) { setKindPick(x.kind || "contact"); setUnitPick(x.unit || ""); setDrawPoints(relinkPoints(x.drawPoints, d.section)); setDrawing(true); }
    };
    const off = onSectionData((d0) => { if (!tabId || d0.id !== tabId) return; const d = unpackSectionPayload(d0); /* #2343 */ /* #1303 — other tabs share this window */ if (d.refreshOnly) { setData((prev) => ({ ...d, contacts: prev?.contacts })); if (d.history) { if (!linesUnsavedRef.current) setContacts(d.contacts || []); setSavedKey(contactsKey(d.contacts)); } if (d.history) takeLabels(d); const r = document.documentElement.dataset; r.sectionRefreshes = String((Number(r.sectionRefreshes) || 0) + 1); return; } setData(d); if (!unsavedRef.current) { setContacts(d.contacts || []); setSavedKey(contactsKey(d.contacts)); takeDraft(d); } /* #1323 — reopening the section must not wipe lines not saved yet */ takeLabels(d); });
    if (initial) { setData(initial); setContacts(initial.contacts || []); setSavedKey(initial.savedContactsKey ?? contactsKey(initial.contacts)); takeDraft(initial); takeLabels(initial); } // #1303 — from the tab host; savedContactsKey: #1323, a popped-out section keeps its unsaved state
    const params = new URLSearchParams(window.location.hash.split("?")[1] || "");
    const id = params.get("id");
    if (id) {
      const raw = sessionStorage.getItem(id);
      if (raw) { const d = JSON.parse(raw); setSectionProject(d.projectKey); /* #5723 */ setData(d); setContacts(d.contacts || []); setSavedKey(contactsKey(d.contacts)); takeDraft(d); takeLabels(d); }
    }
    return off;
  }, []);

  // The SVG's own rendered size — not the fixed SECTION_W/SECTION_H constants — since vertical
  // exaggeration (#15) makes the actual height data-dependent (see vExag above); every export needs
  // to capture whatever the page is currently showing, VE included, not the pre-#15 fixed box.
  const svgDims = () => {
    const svg = svgRef.current;
    if (!svg) return null;
    // The svg element itself is width="100%" with no fixed height attribute (its display height
    // instead falls out of the viewBox aspect ratio, which is exactly what #15's dynamic vertical
    // exaggeration needs) — so the actual pixel dimensions live in viewBox, not the width/height
    // attributes.
    const vb = svg.viewBox?.baseVal;
    if (vb && vb.width && vb.height) return { w: vb.width, h: vb.height };
    return { w: SECTION_W, h: SECTION_H };
  };

  // the legend rows for what is on screen: the model's units only while the model is shown (#759, #1043)
  // #1995 — a lithology row keeps its pattern (4th element) only while the section draws patterns
  // #1995 — and a ribbon hidden in the Ribbons list leaves the legend too (its group stayed listed, its rows drawn nowhere)
  const hiddenGroups = ribbonChoices.filter((ch) => ribbonHidden(ch.key)).map((ch) => `${ch.label}: `);
  const shownLegendItems = data?.legendItems ? data.legendItems.filter(([label]) => (showModel || !data.modelBackdrop || !label.startsWith("Model: ")) && !hiddenGroups.some((g) => String(label).startsWith(g))).map((it) => (it.length > 3 && !(patternsOn && patternTiles[it[3]]) ? [it[0], it[1]] : it)) : null;

  // TASKS.csv #1090 (review #1016, software artist) — an export is drawn at the text size that prints at printPt.caption
  // (7 pt) where Layout places it (PLACED_W page px for the 1,100 px figure); the smallest section label is fs(9). The
  // on-screen size, when larger, is kept. The figure is re-laid out at that size (labels placed for it, margins grown),
  // exported, and the screen size restored, all before the next paint.
  const [printScale, setPrintScale] = useState(null);
  const [printSpan, setPrintSpan] = useState(null); // TASKS.csv #4612 — the metres along the line a Cross-section sheet asked the snapshot to span
  // TASKS.csv #2523 (review #2486) — the section had no key in the window or its PNG / SVG / PDF (only a Layout snapshot carried one).
  // #1128 kept the legend out of the drawing so Layout can move and edit it: the drawing and the snapshot stay as they are; the key is shown
  // under the drawing (switchable, remembered) and drawn as a band in the exported copy only. models: block models are keyed by BlockModelKey.
  // TASKS.csv #3430 — the point surveys on the section: one ramp each (scatterCounts.legends, sectionScatter.js), drawn and exported as a model's
  const surveyKeys = (data?.scatterCounts?.legends || []).map((g) => ({ id: g.key, name: g.label, legend: g }));
  const mapIds = useMemo(() => chosenMapIds(labels, data?.maps), [labels, data?.maps]); // TASKS.csv #4041 — the map layers this section shows
  const ovModel = useMemo(() => overviewWithMaps(data?.overview, data?.maps, mapIds), [data?.overview, data?.maps, mapIds]);
  const cutoffRows = useMemo(() => (gradeLabelMode === "intercepts" && data?.points ? interceptKeyRows(sectionIntercepts(sectionAssayRows(data), { cutoffs: interceptCutoffs, holes: data.holes })) : []), [gradeLabelMode, interceptCutoffs, data?.points, data?.assayBelow, data?.assayWhole, data?.holes]); // TASKS.csv #4303 — the labels' cut-off in the key
  const keyRows = (withModels) => (data ? [...groupSectionLegend([...sectionAssayLegend(data.points, data.assayLegend), ...shownLegendItems, ...(data.barKeyRows || []) /* #4002 — the bars' scale */, ...mapKeyRows(data.maps, chosenMapIds(labels, data.maps)) /* #4041 */, ...sectionMineralLegend(data.intervals, data.points, LAYER_META.mnlgy.label), ...sectionModelLegend(data.surfaceTraces, withModels ? [...(data.voxelSlices || []), ...surveyKeys] : [], tr("Model surfaces"))], ribbonOrder(data.intervals)), ...cutoffRows] : []);
  const [showKey, setShowKey] = useState(() => { try { return localStorage.getItem("geostrix.sectionKey") !== "0"; } catch { return true; } });
  const toggleKey = () => setShowKey((v) => { try { localStorage.setItem("geostrix.sectionKey", v ? "0" : "1"); } catch { /* private mode */ } return !v; });
  const exportOpts = () => (showKey && !report /* #5704: the Report figure holds its own key */ ? { furniture: sectionKeyFurniture(keyRows(true)) } : {});
  // TASKS.csv #1485 — textFactor: Layout placed the snapshot narrower (a plot scale), so the labels are drawn that much larger
  // #5855: the Report's size is the one its own drawing needs (its width grows with its boxes)
  const drawReport = (scale) => { flushSync(() => setPrintScale(scale)); const el = svgRef.current; return { smallest: el ? arrMin([...el.querySelectorAll("text")].map((x) => parseFloat(x.getAttribute("font-size")))) : 0, width: el?.viewBox?.baseVal?.width || 0 }; };
  const fitReport = (textFactor) => report && reportPrintScale(Number(textScale) || 1, PLACED_W / (Number(textFactor) > 0 ? Number(textFactor) : 1), drawReport);
  const atPrintSize = (fn, textFactor = 1) => {
    const need = Math.max(Number(textScale) || 1, ((printPx(printPt.caption) * (SECTION_W / PLACED_W)) / 9) * (Number(textFactor) > 0 ? Number(textFactor) : 1));
    if (!report) flushSync(() => setPrintScale(+Math.min(SECTION_TEXT_MAX, need).toFixed(3))); // #5710
    try { fitReport(textFactor); return fn(); } finally { setPrintScale(null); }
  };
  const snapshotToLayout = ({ textFactor = 1, replaceElementId = null, round = 0, worldWidthM = null } = {}) => atPrintSize(() => {
    const svgEl = svgRef.current;
    if (!svgEl || !svgDims()) return;
    // #1089 — the same figure as the SVG / PNG export (font, size, white ground); #2604 — its print floor for the frame Layout
    // places it in (PLACED_W / textFactor page px), the one atPrintSize laid the labels out for
    const drawn = () => { const d = svgDims(), mk = ovInset(exportSvgMarkup(svgRef.current, { placedW: PLACED_W / (Number(textFactor) > 0 ? Number(textFactor) : 1) }).markup); /* ovInset: #3977 */ return { dims: d, markup: mk, figW: overviewRef.current?.width?.(mk) || d.w /* #3977 — the inset beside it widens the figure */, hScale: geomRef.current.hScale, span: geomRef.current.span }; };
    let fig = drawn();
    // TASKS.csv #4612 — a Cross-section sheet asks for a strip of worldWidthM metres (the figure's full width, margins included): the figure stays
    // SECTION_W px wide, so its metres grow with the span along the line alone; one pass measures, the second draws the span that gives them.
    // Never narrower than the section as drawn.
    const wantW = Number(worldWidthM) > 0 ? Number(worldWidthM) : null;
    if (wantW && fig.hScale > 0 && fig.span > 0) {
      const span = fig.span * (wantW / (fig.figW / fig.hScale));
      if (span > fig.span * 1.001) { flushSync(() => setPrintSpan(span)); fitReport(textFactor); fig = drawn(); }
    }
    const { dims, markup, figW, hScale } = fig;
    // #2610 — the payload is built now (at the print size); the font goes in before it is sent
    const send = (p) => embedFigureFont(markup).catch(() => markup).then((m) => sendSectionSnapshot({ ...p, src: `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(m)))}` }));
    send({
      label: `${data?.title || "Cross-section"}${data?.section ? ` · ${sectionLookText(Number(data.section.azimuth ?? ((Math.atan2(data.section.bx - data.section.ax, data.section.by - data.section.ay) * 180) / Math.PI + 360) % 360))}` : ""}`, // #2308 — page text, English
      naturalW: figW, naturalH: dims.h, // figW: #3977, widened by the overview beside it
      plotW: hScale > 0 && fig.span > 0 ? hScale * fig.span : null, // #5710: the plot's width in the figure; Layout sizes the text from it
      barDrawn: report || undefined, // #5668 — the Report figure has its own scale bar: Layout adds none
      sheetData: sectionSheetData(data, { contacts, textFont, asTable: labels.results === "table", noDistance: labels.distance === false /* #5844 */, names: labels.names /* #5858 */ }), // TASKS.csv #5705 — a Cross-section sheet draws the section itself from this
      sectionTabId: tabId, textFactor: Number(textFactor) > 0 ? Number(textFactor) : 1, replaceElementId: replaceElementId || null, resnapRound: round, // #1485 — so Layout can ask for the text at its print size
      // TASKS.csv — Layout scale-bar assignment for cross-sections: the real-world horizontal span
      // this snapshot represents at its native (naturalW) pixel width, so Layout can derive a scale
      // bar the same way it already does for viewport snapshots (worldHeightAtTarget).
      worldWidthAtCaptureM: hScale ? figW / hScale : null,
      stripWorldWidthM: wantW, // TASKS.csv #4612 — the strip the sheet asked for, sent back with each text-size retake
      verticalExaggeration: geomRef.current.ve || vExag || 1, // TASKS.csv #944 — Layout states it beside the section's plot scale
      // TASKS.csv #1489 — the section line's azimuth (start -> end), as the subtitle computes it, for 'Looking N..E' on the page
      sectionAzimuth: data?.section ? Number(data.section.azimuth ?? ((Math.atan2(data.section.bx - data.section.ax, data.section.by - data.section.ay) * 180) / Math.PI + 360) % 360) : null,
      // User request ("the legend needs to update matching the cross section"): carry the exact
      // {label,color} pairs ViewerModule's buildSectionPayload already derived from this section's
      // own visible litho/alt/vein/structure data (see that function's `legendItems`) through to the
      // Layout image element this snapshot becomes, so a legend can be bound directly to THIS
      // snapshot and show exactly what's drawn in it — a flattened image has no live data of its own
      // to sync from otherwise.
      // #759; grouped under layer headings: #1127 / #1128; #1475 — the grade classes drawn first, the mineralization last
      legendItems: report ? [] : keyRows(true), // #5668: the Report figure holds its own key; models: #1373; ribbons: #1637; one builder with the window's key: #2523
    });
    if (wantW) setPrintSpan(null);
    setSnapped(true);
    setTimeout(() => setSnapped(false), 1800);
  }, textFactor);
  // TASKS.csv #1485 — Layout's "Re-snapshot with the text at print size": the latest snapshotToLayout, through a ref
  const resnapRef = useRef(null);
  resnapRef.current = snapshotToLayout;
  useEffect(() => onSectionResnap((m) => { if (m && tabId && m.tabId === tabId) resnapRef.current?.({ textFactor: m.textFactor, replaceElementId: m.elementId, round: m.round || 0, worldWidthM: m.stripWorldWidthM || null /* #4612 */ }); }), [tabId]);

  // A drawn contact is always the UPPER contact of a specific litho unit — not a freeform-named line —
  // so the unit is picked BEFORE drawing starts, from the real litho vocabulary this property actually
  // uses (data.lithoUnits, threaded through from ViewerModule's litho_units — see launchSection's
  // comment), rather than typed in after the fact via a prompt(). That's what #98 (feed drawn contacts
  // into 3D surface generation) needs: gatherLithoSurfaceSpec already builds a unit's top surface from
  // litho interval tops, so a drawn contact tagged with the SAME unit name + "this is the upper
  // contact" slots in as an extra interface point for that exact surface, no separate matching step.
  const [unitPick, setUnitPick] = useState(() => (handed?.kind && handed.kind !== "contact" ? handed.unit || "" : "")); // #3054 — and the body / fault / string name (a unit may not be on the next section)
  // TASKS.csv #409 — what is being drawn: a unit's upper contact (feeds modelling), a fault, or a free
  // interpretation string. Faults and strings take a typed name.
  const [kindPick, setKindPick] = useState(() => handed?.kind || "contact"); // #3054 — a step keeps 'What to draw'
  const lithoUnits = data?.lithoUnits || [];
  // TASKS.csv #810 — modelling codes and lithology groups as tags too (a stack unit "X (code)" or a group matches them)
  // TASKS.csv #3876 (#3767) — a group and its Modelling codes twin (the same name, its role set there) are one unit: listed once, under Modelling codes
  const tagCodes = (data?.unitTags?.codes || []).filter((c) => !lithoUnits.includes(c)), tagGroups = (data?.unitTags?.groups || []).filter((g) => !tagCodes.includes(g) && !lithoUnits.includes(g));
  const tagExplicit = data?.unitTags?.explicit || []; // TASKS.csv #811 — a line drawn for an explicit surface is one of its hard lines
  // TASKS.csv #1193 — a surface and a logged unit can share a name: "VCL" was listed twice and both fed the explicit surface. A line now says which it is for.
  const pickName = unitPick.replace(/^e:/, ""), pickExplicit = unitPick.startsWith("e:") || (tagExplicit.includes(unitPick) && !lithoUnits.includes(unitPick));
  // TASKS.csv #5343 — the line was recut: what this window holds (saved or not) stays on its ground, the saved copy too so nothing turns unsaved by it
  const line = data?.section;
  useEffect(() => {
    if (!line) return;
    setContacts((p) => relinkContacts(p, line));
    setDrawPoints((p) => relinkPoints(p, line));
    setPlanPts((p) => relinkPoints(p, line));
    setSavedKey((k) => contactsKey(relinkContacts(JSON.parse(k), line)));
  }, [line?.ax, line?.ay, line?.bx, line?.by]);
  // TASKS.csv #5339 — the main window keeps what is not saved yet (in the project, so it is unsaved work and reaches the recovery copy)
  useEffect(() => {
    if (!data?.id || (!unsaved && !draftSent.current)) return undefined;
    const t = setTimeout(() => { draftSent.current = unsaved; sendSectionContacts({ id: data.id, draft: unsaved ? { contacts, drawPoints, kind: kindPick, unit: unitPick } : null }); }, 300);
    return () => clearTimeout(t);
  }, [unsaved, contacts, drawPoints]);
  const startDrawing = () => { if (!unitPick) return; setDrawing(true); setDrawPoints([]); };
  const cancelDrawing = () => { setDrawing(false); setDrawPoints([]); };
  const undoPoint = () => setDrawPoints((p) => p.slice(0, -1));
  const finishContact = () => {
    if (drawPoints.length < (kindPick === "outline" ? 3 : 2) || !unitPick) { cancelDrawing(); return; } // #570: an outline is a closed loop
    const id = `contact_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setContacts((p) => [...p, { id, unit: pickName, ...(tagExplicit.includes(pickName) ? { target: pickExplicit ? "explicit" : "unit" } : {}), kind: kindPick, isUpperContact: kindPick === "contact", color: kindPick === "fault" ? "#d9534f" : hashColor(pickName), points: drawPoints }]);
    setDrawing(false); setDrawPoints([]);
  };
  const removeContact = (id) => { setContacts((p) => p.filter((c) => c.id !== id)); if (editingId === id) setEditingId(null); };
  const editPoints = (id, fn) => setContacts((p) => p.map((c) => (c.id === id ? { ...c, points: fn(c.points) } : c)));
  // TASKS.csv #1059 — a neighbouring section's string copied onto this one, opened for vertex editing
  const copyGhost = (ghost) => { const c = copyGhostString(ghost, data.section); setContacts((p) => [...p, c]); setEditingId(c.id); };
  // what a click snaps to: the drawn / edited string's unit tops (contacts) or every logged boundary (faults, strings)
  const editing = contacts.find((c) => c.id === editingId) || null;
  const offHoles = (data?.holes || []).filter((h) => h.minOffset != null && Math.max(Math.abs(h.minOffset), Math.abs(h.maxOffset)) > 5).length; // TASKS.csv #897
  // #810 — a modelling code or group is not a logged label, so its contact snaps to any logged boundary (like a fault)
  // TASKS.csv #868 — an explicit surface's line snaps like its unit's upper contact when that unit is a logged one
  const snapUnit = (unit) => { const u = data?.unitTags?.explicitUnits?.[unit]; return u && lithoUnits.includes(u) ? u : unit; };
  const snapKind = (unit, kind) => (kind === "contact" && !lithoUnits.includes(snapUnit(unit)) ? "boundary" : kind);
  // TASKS.csv #3768 (Scottie Gold review) — an outline is a planar slice of a body: a vertex snapped to a hole kept the hole's real position, 41 m off the section on a fan, and
  // 'Link into a solid' refused 'self-crossing triangles'. An outline's snaps always stay on the section's plane (the offset is still said beside the vertex).
  const outlineOnPlane = editing ? (editing.kind || "contact") === "outline" : !!drawing && kindPick === "outline";
  const targets = useMemo(() => snapTargets(data?.intervals, editing ? { unit: snapUnit(editing.unit), kind: snapKind(editing.unit, editing.kind || "contact"), holes: data?.holes } : { unit: snapUnit(unitPick), kind: snapKind(unitPick, kindPick), holes: data?.holes }), [data?.intervals, data?.holes, editing, unitPick, kindPick]); // holes: #569 up-holes

  // TASKS.csv #395 — ground elevation at distance l along the section, from the terrain profile.
  const groundAt = (l) => {
    const prof = data?.elevationProfile;
    if (!prof || prof.length < 2) return null;
    if (l <= prof[0].d) return prof[0].z;
    for (let i = 1; i < prof.length; i++) {
      if (l <= prof[i].d) { const a = prof[i - 1], b = prof[i], t = (l - a.d) / ((b.d - a.d) || 1); return a.z + t * (b.z - a.z); }
    }
    return prof[prof.length - 1].z;
  };
  const addPlanPoint = (pt) => {
    setPlanPts((p) => {
      if (p.length >= 2) return p;
      if (p.length === 0) { const g = groundAt(pt.l); return [g != null ? { ...pt, z: g, snapped: true } : pt]; }
      return [...p, pt];
    });
  };
  const noAim = sectionNoAim(data); // TASKS.csv #5362
  useEffect(() => { setPlanning(false); setPlanPts([]); }, [noAim]); // the project moved to or from metres: clicks in the old one are dropped
  const planSolution = !noAim && planPts.length === 2 ? solveOrientationToTarget(planPts[0], planPts[1]) : null;
  const startPlanning = () => { setDrawing(false); setDrawPoints([]); setPlanning(true); setPlanPts([]); };
  const cancelPlanning = () => { setPlanning(false); setPlanPts([]); };
  // TASKS.csv #5723 — said and drawn as added only once the main window has answered; refused: its sentence
  const [refused, setRefused] = useState(null), asking = useRef(false);
  const accepted = async (what) => { asking.current = true; const a = await askSectionContacts({ id: data.id, ...what }), why = a ? a.refused : `${tr("Not added.")} ${tr("Try again.")}`; asking.current = false; setRefused(why); return !why; };
  const addPlannedHole = async () => {
    if (!planSolution || !data?.id || asking.current) return;
    const c = planPts[0];
    const length = Math.round((planSolution.length + Math.max(0, Number(planPast) || 0)) * 10) / 10;
    const hole = {
      ...(planName.trim() ? { name: planName.trim() } : {}), // empty -> the store names it PLAN-n
      x: Math.round(c.x * 100) / 100, y: Math.round(c.y * 100) / 100, z: Math.round(c.z * 100) / 100,
      azimuth: Math.round(planSolution.azimuth * 10) / 10, dip: Math.round(planSolution.dip * 10) / 10, length,
      notes: tr("Designed on section \"{v}\": target at {v2}E {v3}N {v4} m elev, {v5} m down-hole{v6}.", { v: data.title || "section", v2: Math.round(planPts[1].x), v3: Math.round(planPts[1].y), v4: Math.round(planPts[1].z), v5: Math.round(planSolution.length), v6: Number(planPast) > 0 ? tr(", +{v} m past it", { v: Number(planPast) }) : "" }),
    };
    if (!await accepted({ plannedHole: hole })) return;
    const rad = Math.PI / 180, dirH = Math.cos(hole.dip * rad);
    const end = { x: c.x + Math.sin(hole.azimuth * rad) * dirH * length, y: c.y + Math.cos(hole.azimuth * rad) * dirH * length, z: c.z + Math.sin(hole.dip * rad) * length };
    setPlanAdded((p) => [...p, { name: hole.name || "new plan", trace: [{ x: c.x, y: c.y, z: c.z }, end] }]);
    setPlanning(false); setPlanPts([]); setPlanName("");
  };

  const saveContacts = async () => {
    if (!data?.id || !await accepted({ contacts })) return;
    setSavedKey(contactsKey(contacts)); // #1323
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  // TASKS.csv #14 — export directly from the pop-out, rather than forcing a snapshot-to-Layout round
  // trip first. PNG/SVG mirror the export pattern already used for geochem plots (GeochemModule.jsx);
  // PDF reuses the SAME "export-pdf" IPC handler the main window's toolbar uses for the Layout page —
  // it was already written generically (BrowserWindow.getFocusedWindow() || mainWindow in
  // electron/main.js), so calling it from here just prints this window instead, no main-process
  // changes needed.
  const baseName = (data?.title || "section").replace(/[^a-z0-9_-]+/gi, "_").toLowerCase();
  const exportSVG = () => {
    const xml = atPrintSize(() => (svgRef.current ? ovInset(exportSvgMarkup(svgRef.current, exportOpts()).markup) : null)); // #1090; key: #2523; ovInset: #3977
    if (!xml) return;
    embedFigureFont(xml).catch(() => xml).then((content) => saveFile({ suggestedName: `${baseName}.svg`, filters: [{ name: "SVG", extensions: ["svg"] }], content })); // #2610
  };
  const exportPNG = () => {
    const out = atPrintSize(() => { const svg = svgRef.current, d = svgDims(); if (!svg || !d) return null; const m = exportSvgMarkup(svg, exportOpts()), vbH = svg.viewBox?.baseVal?.height || 0; const xml = ovInset(m.markup) /* #3977 */, w = overviewRef.current?.width?.(xml) || d.w; return { xml, dims: vbH && m.height > vbH ? { w, h: d.h * (m.height / vbH) } : { ...d, w } }; }); // #1090; the key band's height: #2523
    if (!out) return;
    embedFigureFont(out.xml).catch(() => out.xml).then((xml) => { // #2610 — the PNG drawn with the figure's own font
    const { dims } = out;
    const img = new Image();
    const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const scale = 2; // export at 2x the on-screen SVG resolution for print-quality output
      const canvas = document.createElement("canvas");
      canvas.width = dims.w * scale; canvas.height = dims.h * scale;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvasPngBytes(canvas).then((png) => saveFile({ suggestedName: `${baseName}.png`, filters: [{ name: "PNG", extensions: ["png"] }], content: png })); // #1040
    };
    img.src = url;
    });
  };
  const exportPDF = () => { // #1143 — the whole figure on one page, on the paper that suits its shape
    const d = svgDims();
    const undo = overviewRef.current?.pdf?.(svgRef.current); // #3977 — the inset on the printed figure, taken off after
    return Promise.resolve(savePDF(`${baseName}.pdf`, sectionPaper(d?.w || 1, d?.h || 0))).finally(() => undo?.());
  };
  // TASKS.csv #5357 — what the window shows as DXF: flat at 1:1, or stood on its line in project coordinates (lib/sectionDxf.js, loaded on use)
  const exportDXF = async (mode) => {
    // #5393 — flat or standing, the holes it draws are in the wrong place in feet or degrees
    const no = noAim ? `${noAim} ${moveWay()}` : "";
    setDxfNo(no);
    if (no) return;
    const { sectionDxf } = await import("../lib/sectionDxf.js");
    const { dxf, leftOut } = sectionDxf(planAdded.length ? { ...data, plannedHoles: [...(data.plannedHoles || []), ...planAdded] } : data,
      { mode, contacts, labels, gradeLabels: { mode: gradeLabelMode, cutoffs: interceptCutoffs }, numberKeep: numberKeepRef.current?.ids, numbersOmitted: numbersLeftOut });
    setDxfLeftOut(leftOut);
    return saveFile({ threeD: true, suggestedName: `${baseName}${mode === "3d" ? "_3d" : ""}.dxf`, filters: [{ name: "DXF", extensions: ["dxf"] }], content: dxf });
  };

  // TASKS.csv #1230 — the toolbar keeps its height while drawing: fewer controls would otherwise move the section the other way
  // TASKS.csv #2210 (review #2174, WA gold) — a step or refresh is built in the main window (0.1-0.3 s here, up to 1 s on a busy computer)
  // with nothing said meanwhile: the toolbar says it is coming, until the new section arrives (or 5 s, if it opened in another tab)
  // TASKS.csv #4009 (Matt: 'zoom on the cross section so that I can draw easily') — the zoom: wheel about the pointer, the middle button or Space + drag to pan (a plain left drag
  // stays for drawing), double-click on empty ground or Fit to return, + / - and a readout. A view only: the section's scale, VE and the exports are the fitted section's.
  // Kept per tab for the session (lib/sectionZoom.js keepZoom) and shown on the overview pane as a box.
  const [zoom, setZoomState] = useState(() => keptZoom(tabId));
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  const setZoom = (v) => { const n = normalizeZoom(v); zoomRef.current = n; setZoomState(n); keepZoom(tabId, n); };
  const [zoomWin, setZoomWin] = useState(null); // the window on the overview: { l0, l1, k } or null
  const onZoomWindow = (w) => setZoomWin((p) => (!w && !p ? p : w && p && Math.abs(p.l0 - w.l0) < 1e-6 && Math.abs(p.l1 - w.l1) < 1e-6 ? p : w));
  const bodyRef = useRef(null), spaceRef = useRef(false), panRef = useRef(null), movedRef = useRef(false);
  // TASKS.csv #4316 — a plot edge being dragged ({ edge, g, x, y, value }), the outline drawn meanwhile (screen px) and what a release sets (#4315's setExtent)
  const edgeRef = useRef(null), extentRef = useRef(null);
  const [edgeDrag, setEdgeDrag] = useState(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const modeRef = useRef(false); modeRef.current = drawing || planning || !!editingId;
  // the plot's rectangle and the drawing's size on screen, from the SVG itself (its clip path is the plot frame, in the drawing's units)
  const plotInfo = () => {
    const svg = svgRef.current, r = svg?.querySelector("clipPath rect"), vb = svg?.viewBox?.baseVal, rect = svg?.getBoundingClientRect(), ctm = svg?.getScreenCTM();
    if (!svg || !r || !vb?.width || !ctm) return null;
    return { svg, ctm, plot: { x0: +r.getAttribute("x"), y0: +r.getAttribute("y"), w: +r.getAttribute("width"), h: +r.getAttribute("height") }, unitPx: ctm.a || rect.width / vb.width };
  };
  const unitPoint = (info, e) => { const pt = info.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(info.ctm.inverse()); };
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      const info = plotInfo();
      if (!info || !info.svg.contains(e.target)) return; // outside the drawing the wheel scrolls as before
      e.preventDefault();
      const p = unitPoint(info, e), f = plotFraction(p.x, p.y, info.plot), step = Math.min(2, Math.max(0.5, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016))));
      setZoom(zoomBy(zoomRef.current, Number.isFinite(step) ? step : WHEEL_STEP, f.px, f.pz));
    };
    // TASKS.csv #4316 — the plot's edges: at Fit, with no drawing tool, pan or Space held, a pointer within 6 px of an edge resizes the section
    const edgeInfo = (e) => {
      if (modeRef.current || spaceRef.current || !isFit(zoomRef.current)) return null;
      const info = plotInfo(), g = geomRef.current?.fit;
      if (!info || !g || !info.svg.contains(e.target)) return null;
      const p = unitPoint(info, e), edge = edgeAt(p, info.plot, 6 / info.unitPx);
      return edge ? { info, g, p, edge } : null;
    };
    const hoverEdge = (e) => {
      const svg = svgRef.current, h = svg && !e.buttons ? edgeInfo(e) : null, c = h ? EDGE_CURSOR[h.edge] : "", was = svg?.dataset.edgeCursor || "";
      if (!svg || was === c) return;
      if (!was) svg.dataset.cursorWas = svg.style.cursor;
      svg.style.cursor = c || svg.dataset.cursorWas || "default"; svg.dataset.edgeCursor = c;
    };
    const showEdge = (info, ed) => { const r = outlineRect(ed.edge, ed.value, ed.g), m = info.ctm; setEdgeDrag({ left: m.a * r.x0 + m.e, top: m.d * r.y0 + m.f, width: m.a * (r.x1 - r.x0), height: m.d * (r.y1 - r.y0), edge: ed.edge, value: ed.value }); };
    const endEdge = (commit) => {
      const ed = edgeRef.current; edgeRef.current = null; setEdgeDrag(null);
      if (commit && movedRef.current && ed?.value != null) extentRef.current?.(EDGE_KEY[ed.edge], ed.value, true); // the payload is rebuilt once, on release
      setTimeout(() => { movedRef.current = false; }, 0);
    };
    const onDown = (e) => {
      if (e.button === 0 && !spaceRef.current) {
        const h = edgeInfo(e);
        if (h) { e.preventDefault(); e.stopPropagation(); edgeRef.current = { edge: h.edge, g: h.g, x: e.clientX, y: e.clientY, value: null }; movedRef.current = false; try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ } return; }
      }
      const pan = e.button === 1 || (e.button === 0 && spaceRef.current);
      if (!pan) return;
      const info = plotInfo();
      if (!info || isFit(zoomRef.current)) { if (e.button === 1) e.preventDefault(); return; }
      e.preventDefault(); e.stopPropagation();
      panRef.current = { x: e.clientX, y: e.clientY, view: zoomRef.current, plotPx: { w: info.plot.w * info.unitPx, h: info.plot.h * info.unitPx } };
      movedRef.current = false;
      try { el.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
    };
    const onMove = (e) => {
      const ed = edgeRef.current;
      if (ed) { const info = plotInfo(); if (!info) return; if (Math.abs(e.clientX - ed.x) + Math.abs(e.clientY - ed.y) > 2) movedRef.current = true; if (movedRef.current) { ed.value = edgeValue(ed.edge, unitPoint(info, e), ed.g); showEdge(info, ed); } return; }
      const d = panRef.current;
      if (!d) { hoverEdge(e); return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) movedRef.current = true;
      setZoom(panBy(d.view, dx / d.plotPx.w, -dy / d.plotPx.h));
    };
    const onUp = () => { if (edgeRef.current) { endEdge(true); return; } if (panRef.current) { panRef.current = null; setTimeout(() => { movedRef.current = false; }, 0); } };
    const onCancel = () => { if (edgeRef.current) endEdge(false); else onUp(); };
    // a pan must not draw a point: the mouse events of a Space-drag and the click after it stop here
    const swallow = (e) => { if (spaceRef.current || panRef.current || (movedRef.current && e.type === "click") || e.button === 1) { e.stopPropagation(); if (e.type !== "click") e.preventDefault(); } };
    const onDbl = (e) => {
      const h = edgeInfo(e); if (h) { extentRef.current?.(EDGE_KEY[h.edge], null); return; } // #4316 — a double-click on an edge: that value back to Auto
      if (modeRef.current || isFit(zoomRef.current)) return;
      if (e.target?.closest?.("button, [role='button'], input, select, [data-iv], [data-mb], [data-snap]")) return;
      if (plotInfo()?.svg.contains(e.target)) setZoom(FIT);
    };
    const keyDown = (e) => {
      if (e.key === "Escape" && edgeRef.current) { e.preventDefault(); e.stopPropagation(); endEdge(false); return; } // #4316 — Escape cancels an edge drag
      if (e.code !== "Space" || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target?.tagName || "") || e.target?.isContentEditable) return;
      if (!spaceRef.current) { spaceRef.current = true; setSpaceDown(true); }
      if (el.contains(e.target) || e.target === document.body) e.preventDefault(); // Space does not scroll the section while panning
    };
    const keyUp = (e) => { if (e.code === "Space") { spaceRef.current = false; setSpaceDown(false); } };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown, true); el.addEventListener("pointermove", onMove); el.addEventListener("pointerup", onUp); el.addEventListener("pointercancel", onCancel);
    for (const t of ["mousedown", "mouseup", "click", "auxclick"]) el.addEventListener(t, swallow, true);
    el.addEventListener("dblclick", onDbl);
    window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown, true); el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointercancel", onCancel);
      for (const t of ["mousedown", "mouseup", "click", "auxclick"]) el.removeEventListener(t, swallow, true);
      el.removeEventListener("dblclick", onDbl);
      window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp);
    };
  }, [rawData ? 1 : 0, tabId]);
  const [stepping, setStepping] = useState(false);
  useEffect(() => { setStepping(false); }, [rawData]);
  useEffect(() => (stepping ? onSectionData(() => setStepping(false)) : undefined), [stepping]); // the step opened in another tab of this window
  useEffect(() => { if (!stepping) return undefined; const t = setTimeout(() => setStepping(false), 5000); return () => clearTimeout(t); }, [stepping]);
  // TASKS.csv #4315 — Length / Top / Bottom (blank = Auto): saved with the section by the main window, which recuts it and sends it back; Fit then shows all of it
  const rlOffW = Number.isFinite(data?.rlOffset) ? data.rlOffset : 0;
  const setExtent = (k, v, elevation = false) => { const cur = data?.section?.[k] ?? null, next = v == null ? null : k === "lengthM" || elevation ? v : v - rlOffW; if (next === cur || !data?.id) return; setZoom(FIT); stepTo({ id: data.id, extent: { [k]: next } }); }; // elevation: #4316, a dragged edge's value (not RL)
  extentRef.current = setExtent;
  const stepTo = (msg) => { if (!msg.refresh) stepVE = { ve: vExag, kind: kindPick, unit: unitPick, at: Date.now() }; setStepping(true); sendSectionContacts(msg); }; // stepVE: #2933; kind / unit: #3054
  const toolbarRef = useRef(null), toolbarHeight = useRef(0);
  useLayoutEffect(() => { if (!drawing && toolbarRef.current) toolbarHeight.current = toolbarRef.current.offsetHeight; });
  if (!data) return <div style={{ padding: 20, color: "#55606e", fontFamily: "'Exo 2', system-ui, sans-serif" }}>{tr("Waiting for data…")}</div>;

  return (
    <div data-bent={data.bent ? "" : undefined} style={{ height: tabId ? "100%" : "100vh", background: "#ffffff", color: "#1a2028", fontFamily: "'Exo 2', system-ui, sans-serif", display: "flex", flexDirection: "column" }}>
      {/* TASKS.csv #3678 — view only so far: no drawing, planning, stepping, extent or Layout snapshot on a bent line, and what it leaves out is said */}
      {data.bent && <><style>{`[data-bent] [data-section-group-row="draw"], [data-bent] [data-bent-off] { display: none !important; } @media print { [data-bent-note] { display: none !important; } }`}</style>
        <div data-bent-note="" role="note" style={{ padding: "6px 16px", fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{tr("View only.")}</div></>}
      <div ref={toolbarRef} className="ge-section-toolbar" style={{ padding: "10px 16px", borderBottom: "1px solid #d9dce1", fontSize: "var(--font-size-lg)", color: "#8a6a1f", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, boxSizing: "border-box", ...(drawing && toolbarHeight.current ? { height: toolbarHeight.current } : null) }}>
        <span>{data.title || tr("Cross-section")} <span style={{ color: "#65717e", fontSize: "var(--font-size-sm)", marginLeft: 8 }}>{data.bent ? `±${inM(data.section?.corridor, data.section)}m` : tr("azimuth {v}° · buffer ±{v2}m", { v: data.section?.azimuth?.toFixed(0), v2: inM(data.section?.corridor, data.section) })}</span></span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "#65717e", fontSize: "var(--font-size-sm)" }}>{tr("{v} · {v2} · {v3} · {v4}{v5}{v6}", { v: countText(data.holes?.length, "{n} hole", "{n} holes"), v2: countText(drawnIntervalCount(data.intervals, data.mineralBars), "{n} interval", "{n} intervals") /* #4008 — bars count too */, v3: countText(data.points?.length, "{n} point", "{n} points"), v4: countText(data.planes?.length, "{n} structure", "{n} structures") /* #3280 — '1 holes' */, v5: data.elevationProfile?.length > 1 ? tr(" · terrain profile") : "", v6: data.voxelSlices?.length ? ` · ${data.voxelSlices.map((v) => v.name).join(", ")}` : "" })}{data.scatterCounts && (data.scatterCounts.geophys || data.scatterCounts.samples) ? tr(" · {g} geophysics points · {s} surface samples", { g: data.scatterCounts.geophys.toLocaleString(), s: data.scatterCounts.samples.toLocaleString() }) : ""}</span>
          {stepping && <span role="status" style={{ color: "#8a6a1f", fontSize: "var(--font-size-sm)" }}>{tr("Building the section…")}</span>}{/* #2210 */}
          {!(data.holes?.length > 0) && data.hiddenHoleCount > 0 && <span role="status" style={{ color: "#8a6a1f", fontSize: "var(--font-size-sm)" }}>{tr(data.hiddenHoleCount === 1 ? "No hole is drawn: {n} hole is unchecked in the Holes list (show it, or move the line)" : "No hole is drawn: {n} holes are unchecked in the Holes list (show them, or move the line)", { n: data.hiddenHoleCount })}</span>}{/* #3680 */}
          {numbersLeftOut > 0 && <span style={{ color: "#8a6a1f", fontSize: "var(--font-size-sm)" }}>{numbersOmitted(numbersLeftOut)}</span>}{/* #5356 */}
          {dxfNo && <span role="status" style={{ color: "#8a6a1f", fontSize: "var(--font-size-sm)" }}>{dxfNo}</span>}{/* #5393 */}
          {dxfLeftOut.length > 0 && <span role="status" style={{ color: "#8a6a1f", fontSize: "var(--font-size-sm)" }}>{tr("Too many blocks for DXF: {names}", { names: dxfLeftOut.join(", ") })}</span>}{/* #5357 */}
          {labelsLeftOut.n > 0 && <span data-left-out="" style={{ color: "#8a6a1f", fontSize: "var(--font-size-sm)" }} title={[tr("Narrow buffer or raise VE."), labelsLeftOut.names.join(", ")].join("\n").trim()}>{leftOutText(labelsLeftOut.n, labelsLeftOut.names, 4)}</span>}{/* #1536; #5940 */}
          {fitWhole && !report && fitTextPx != null && fitTextPx < 7 && <span role="note" style={{ fontSize: "var(--font-size-sm)", color: "#8a6a1f" }} title={tr("Lower the VE or untick Fit to window to read the labels: fitted whole, they are under 7 px tall.")}>{tr("Text under 7 px: lower the VE, or untick to scroll")}</span>}{/* #3304 */}
          <span data-section-group-row="output" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <button data-bent-off="" onClick={() => snapshotToLayout()} className="gs-btn gs-btn--sm gs-btn--primary">
            <Camera size={14} /> {snapped ? tr("Sent ✓") : tr("Snapshot to Layout")}
          </button>
            <SectionToolbarGroup id="output" summary={tr("Export")} align="right">
          {onPopOut && !drawing && <button onClick={() => onPopOut({ ...data, draft: undefined, contacts, labels, savedContactsKey: savedKey })} className="gs-btn gs-btn--sm" title={tr("Open this section in a window of its own, to compare it beside another. It uses more memory than a tab.")}>{tr("Own window")}</button>}{/* #1303 */}
          <button onClick={exportPNG} className="gs-btn gs-btn--sm" title={tr("Export section → PNG")}><Download size={14} />{" "}{tr("PNG")}</button>
          <button onClick={exportSVG} className="gs-btn gs-btn--sm" title={tr("Export section → SVG")}><Download size={14} />{" "}{tr("SVG")}</button>
          <button onClick={exportPDF} className="gs-btn gs-btn--sm" title={tr("Export section → PDF")}><FileText size={14} />{" "}{tr("PDF")}</button>
          <button onClick={() => exportDXF("section")} className="gs-btn gs-btn--sm" title={tr("Section DXF: flat drawing, 1:1")}><Download size={14} />{" "}{tr("DXF")}</button>{/* #5357 */}
          <button onClick={() => exportDXF("3d")} className="gs-btn gs-btn--sm" title={tr("3D DXF: on the section line, in project coordinates")}><Download size={14} />{" "}{tr("3D DXF")}</button>
            </SectionToolbarGroup>
          </span>
        </span>
        <div data-section-controls="" style={{ flex: "1 1 100%", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>{/* TASKS.csv #4070 — Draw / View / Output: one compact row, the rest folded per group */}
          <span data-section-group-row="draw" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          {!drawing ? (
            <>
              {/* Unit picked BEFORE drawing starts — a contact is always a specific unit's upper
                  contact, not a freeform name (see finishContact's comment). Falls back to a text box
                  if this property has no litho data loaded yet (data.lithoUnits empty) rather than
                  blocking the tool entirely. */}
              <select value={kindPick} onChange={(e) => { setKindPick(e.target.value); setUnitPick(""); }} style={{ ...selectStyle, maxWidth: 150 }} aria-label={tr("What to draw")}>
                <option value="contact">{tr("Upper contact")}</option>
                <option value="fault">{tr("Fault")}</option>
                <option value="string">{tr("String")}</option>
                <option value="outline">{tr("Outline (closed, for a solid)")}</option>{/* TASKS.csv #570 */}
              </select>
              {kindPick !== "contact" ? (
                <><input value={unitPick} onChange={(e) => setUnitPick(e.target.value)} list={kindPick === "outline" ? outlineListId : undefined} placeholder={kindPick === "fault" ? tr("Fault name") : kindPick === "outline" ? tr("Body name (same on every section)") : tr("String name")} style={{ ...selectStyle, width: 140 }} />
                {kindPick === "outline" && <datalist id={outlineListId}>{(data.outlineNames || []).map((n) => <option key={n} value={n} />)}</datalist>}{/* TASKS.csv #874 — names used on other sections */}</>
              ) : lithoUnits.length > 0 ? (
                <select value={unitPick} onChange={(e) => setUnitPick(e.target.value)} style={selectStyle} aria-label={tr("Unit")}>{/* aria-label: TASKS.csv #893 */}
                  <option value="">{tr("Unit…")}</option>
                  {lithoUnits.map((u) => <option key={u} value={u}>{u}</option>)}
                  {tagCodes.length > 0 && <optgroup label={tr("Modelling codes")}>{tagCodes.map((u) => <option key={`c:${u}`} value={u}>{u}</option>)}</optgroup>}
                  {tagGroups.length > 0 && <optgroup label={tr("Groups")}>{tagGroups.map((u) => <option key={`g:${u}`} value={u}>{u}</option>)}</optgroup>}
                  {tagExplicit.length > 0 && <optgroup label={tr("Explicit surfaces")}>{tagExplicit.map((u) => <option key={`e:${u}`} value={`e:${u}`}>{u}</option>)}</optgroup>}
                </select>
              ) : (
                <input value={unitPick} onChange={(e) => setUnitPick(e.target.value)} placeholder={tr("Unit name (no litho data loaded)")} style={{ ...selectStyle, width: 170 }} />
              )}
              <button onClick={startDrawing} disabled={!unitPick || report} className="gs-btn gs-btn--sm" style={{ opacity: unitPick && !report ? 1 : 0.5 }} title={report ? tr("Switch to Working to draw.") : drawTip(kindPick, unitPick, pickName, pickExplicit)}>
                <Pencil size={14} /> {kindPick === "contact" && pickExplicit ? tr("Draw a line of {name}", { name: pickName }) /* TASKS.csv #884 */ : kindPick === "contact" ? tr("Draw upper contact") : kindPick === "fault" ? tr("Draw fault") : kindPick === "outline" ? tr("Draw outline") : tr("Draw string")}
              </button>
            </>
          ) : (
            <>
              <button onClick={undoPoint} disabled={!drawPoints.length} className="gs-btn gs-btn--sm" style={{ opacity: drawPoints.length ? 1 : 0.5 }}><Undo2 size={14} />{" "}{tr("Undo point")}</button>
              <button onClick={finishContact} disabled={drawPoints.length < (kindPick === "outline" ? 3 : 2)} className="gs-btn gs-btn--sm" style={{ opacity: drawPoints.length >= (kindPick === "outline" ? 3 : 2) ? 1 : 0.5 }}><Check size={14} />{" "}{tr("Finish")}</button>
              <button onClick={cancelDrawing} className="gs-btn gs-btn--sm"><X size={14} />{" "}{tr("Cancel")}</button>
            </>
          )}
          <button onClick={saveContacts} disabled={!contacts.length && !drawing} className="gs-btn gs-btn--sm" style={{ opacity: contacts.length || drawing ? 1 : 0.5 }}>
            <Save size={14} /> {saved ? tr("Saved ✓") : drawing && kindPick === "fault" ? tr("Save fault") /* #4224 (14) */ : tr("Save contacts")}
          </button>
            <SectionToolbarGroup id="draw" summary={tr("Draw options")}>
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("A click within ≈ 12 px of a hole snaps to the unit's logged top (any boundary for faults / strings), else to the trace, at the hole's exact position (square marker)")}>
            <input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} />{" "}{tr("Snap to holes")}</label>
          {snapOn && <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("On: points snapped to a hole stay on this section's plane, so the cut follows what you draw. Off: they keep the hole's real position, off the section.")}>
            <input type="checkbox" checked={projectSnaps || outlineOnPlane} disabled={outlineOnPlane} onChange={(e) => setProjectSnaps(e.target.checked)} />{" "}{tr("Keep snaps on the section")}</label>}
          {/* TASKS.csv #876 — step to the parallel section beside this one, and refresh what the main window draws on it */}
              <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
          <button onClick={() => stepTo({ id: data.id, step: -1 })} title={tr("Save your contacts, then open the parallel section to the right (looking from its start); one is made at the section spacing if none exists.")} className="gs-btn gs-btn--sm">‹</button>
          <button onClick={() => stepTo({ id: data.id, step: 1 })} title={tr("Save your contacts, then open the parallel section to the left (looking from its start); one is made at the section spacing if none exists.")} className="gs-btn gs-btn--sm">›</button>
          {/* TASKS.csv #1131 — move the section by exactly ± its buffer (a new parallel section, or the saved one there) */}
          <button onClick={() => stepTo({ id: data.id, step: -1, by: "buffer" })} title={tr("Move the section {v} m to the right (one buffer width), as a new parallel section. Save your contacts first.", { v: inM(data.section?.corridor, data.section) })} className="gs-btn gs-btn--sm">−{data.section?.corridor} {unitName(data.section)}</button>
          <button onClick={() => stepTo({ id: data.id, step: 1, by: "buffer" })} title={tr("Move the section {v} m to the left (one buffer width), as a new parallel section. Save your contacts first.", { v: inM(data.section?.corridor, data.section) })} className="gs-btn gs-btn--sm">+{data.section?.corridor} {unitName(data.section)}</button>
              </span>
            </SectionToolbarGroup>
          </span>
          <span data-section-group-row="view" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("How far either side of the line holes and data are included; press Enter to redraw. Saved with the section.")}>
            {tr("Buffer ±")}
            <NumberInput min={1} step={5} value={data.section?.corridor ?? null}
              onChange={(v) => { if (v > 0 && v !== data.section?.corridor) sendSectionContacts({ id: data.id, corridor: v }); }}
              style={{ width: 52, fontSize: "var(--font-size-sm)" }} aria-label={tr("Buffer ±")} />{` ${unitName(data.section)}`}
          </label>
          {/* TASKS.csv #4315 — the drawn extent; blank (the placeholder): Auto */}
          <span data-section-extent="" data-bent-off="" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }}>
            {[["lengthM", "Length", data.section?.lengthM, 50], ["zTop", "Top", data.section?.zTop, 10], ["zBottom", "Bottom", data.section?.zBottom, 10]].map(([k, label, v, step]) => (
              <label key={k} style={{ display: "flex", alignItems: "center", gap: 4 }}>{tr(label)}
                <NumberInput allowEmpty min={k === "lengthM" ? 1 : null} step={step} value={v == null ? null : k === "lengthM" ? v : v + rlOffW} placeholder={tr("Auto")} onChange={(n) => setExtent(k, n)} style={{ width: 52, fontSize: "var(--font-size-sm)" }} />
              </label>))}{" m"}
          </span>
          <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Vertical exaggeration — 1x is true scale")}>{tr("VE")}<NumberInput min={0.1} max={MAX_SECTION_VE} step={0.5} value={vExag ?? null} onChange={(v) => setVExag(v)} style={{ width: 46, background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 4, color: "#1a2028", fontSize: "var(--font-size-sm)", padding: "3px 5px" }} />
            ×
          </label>
          <span data-zoom-controls="" style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>{/* TASKS.csv #4009 */}
            <button onClick={() => setZoom(zoomBy(zoom, 1 / BUTTON_STEP))} disabled={isFit(zoom)} className="gs-btn gs-btn--sm" style={{ padding: "2px 8px", opacity: isFit(zoom) ? 0.5 : 1 }} aria-label={tr("Zoom out")} title={tr("Zoom out")}>−</button>
            <button onClick={() => setZoom(zoomBy(zoom, BUTTON_STEP))} className="gs-btn gs-btn--sm" style={{ padding: "2px 8px" }} aria-label={tr("Zoom in")} title={tr("Zoom in (or the wheel); pan with the middle button or Space + drag")}>+</button>
            <button onClick={() => setZoom(FIT)} disabled={isFit(zoom)} className="gs-btn gs-btn--sm" style={{ padding: "2px 8px", opacity: isFit(zoom) ? 0.5 : 1 }} title={tr("Fit the whole section (or double-click empty ground)")}>{tr("Fit")}</button>
            <span data-zoom-readout="" role="status" style={{ minWidth: 34, textAlign: "center", fontSize: "var(--font-size-sm)", color: "#55606e", fontVariantNumeric: "tabular-nums" }}>{zoomText(zoom)}</span>
          </span>
            <SectionToolbarGroup id="view" summary={tr("View options")} align="right">
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Font and size of the text on the section (and in its exports)")}>
            {tr("Text")}
            <select value={textFont} onChange={(e) => setTextFont(e.target.value)} style={{ fontSize: "var(--font-size-sm)" }} aria-label={tr("Section font")}>
              {SECTION_FONTS.map((f) => <option key={f.stack} value={f.stack}>{f.label}</option>)}
            </select>
            <select value={String(textScale)} onChange={(e) => setTextScale(e.target.value)} style={{ fontSize: "var(--font-size-sm)" }} aria-label={tr("Section text size")}>
              {[0.8, 1, 1.2, 1.4, 1.6, 2].map((v) => <option key={v} value={String(v)}>{Math.round(v * 100)}%</option>)}
            </select>
          </label>
          {data.planes?.length > 0 && (
            <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Opacity of the structure symbols on the section")}>
              {tr("Structures")}
              <input type="range" min="0.05" max="1" step="0.05" value={structOpacity} onChange={(e) => setStructOpacity(e.target.value)} style={{ width: 70 }} aria-label={tr("Opacity of the structure symbols on the section")} />
            </label>
          )}
          {ribbonChoices.length > 1 && <details style={{ position: "relative", fontSize: "var(--font-size-sm)", color: "#55606e" }}>{/* #1700 */}
            <summary style={{ cursor: "pointer", listStyle: "none", padding: "4px 8px", border: "1px solid #d9dce1", borderRadius: 6, background: "#f4f5f7" }} title={tr("Which interval layers draw as ribbons beside each hole (custom layers only when ticked)")}>{tr("Ribbons {n} of {m}", { n: ribbonChoices.filter((c) => !ribbonHidden(c.key)).length, m: ribbonChoices.length })}</summary>
            <div style={{ position: "absolute", zIndex: 5, top: "100%", left: 0, marginTop: 4, background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 6, padding: "6px 10px", display: "flex", flexDirection: "column", gap: 4, minWidth: 180, boxShadow: "0 4px 14px rgba(0,0,0,0.12)" }}>
              {ribbonChoices.map((c) => <label key={c.key} style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}><input type="checkbox" checked={!ribbonHidden(c.key)} onChange={() => toggleRibbon(c.key)} />{c.label}</label>)}
            </div>
          </details>}
          {(data?.points || []).some((r) => r.assay) && <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Grade labels: the highest single samples, or best intercepts (at the cut-off typed here, or this section's P90 when blank; up to 2 m dilution)")}>
            {tr("Grade labels")}
            <select value={gradeLabelMode} onChange={(e) => setGradeLabelMode(e.target.value)} style={{ fontSize: "var(--font-size-sm)" }} aria-label={tr("Grade labels")}>
              <option value="samples">{tr("Highest samples")}</option>
              <option value="intercepts">{tr("Best intercepts (m @ grade)")}</option>
            </select>
            {gradeLabelMode === "intercepts" && [...new Set([...(data?.points || []), ...(data?.assayBelow || [])].filter((r) => r.assay && !r.assay.pxrf).map((r) => r.assay.sym))].map((sym) => <NumberInput key={sym} allowEmpty min={0} value={interceptCutoffs[sym] === "" ? null : interceptCutoffs[sym] ?? null} placeholder={tr("{sym} cut-off (P90)", { sym })} onChange={(v) => setInterceptCutoffs((c) => ({ ...c, [sym]: v == null ? "" : String(v) }))} style={{ width: 92, fontSize: "var(--font-size-sm)" }} aria-label={tr("{sym} cut-off", { sym })} />)}
          </label>}{/* TASKS.csv #3860 */}
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Width of the drillhole interval ribbons on the section, in pixels")}>
            {tr("Hole width")}
            <NumberInput min={1} max={20} step={1} value={holeWidth} onChange={(v) => setHoleWidth(v)} style={{ width: 40, fontSize: "var(--font-size-sm)" }} aria-label={tr("Hole width")} />
          </label>
          {patternCodes.length > 0 && <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("FGDC lithology patterns on the lithology ribbon, as chosen in the strip log; readable from a hole width of about 10 px.")}>
            <input type="checkbox" checked={patternsOn} onChange={(e) => setPatternsOn(e.target.checked)} />{tr("Patterns")}
          </label>}
          <button onClick={() => stepTo({ id: data.id, refresh: true })} title={tr("Redraw the surface traces, models and neighbouring sections' strings on this section from the main window (what you are drawing is kept).")} className="gs-btn gs-btn--sm">{tr("Refresh")}</button>
          {data.modelBackdrop && ( // TASKS.csv #759
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("{name}: the modelled units on this section, behind the logged holes, {source}. Grey: above the youngest modelled top (younger rock, or air where no terrain clips it).", { name: data.modelBackdrop.name, source: data.modelBackdrop.source })}>
              <input type="checkbox" checked={showModel} onChange={(e) => setShowModel(e.target.checked)} />{" "}{tr("Modelled units")}{data.modelBackdrop.cellM ? ` (${tr("{n} m cells", { n: data.modelBackdrop.cellM.toLocaleString() })})` : ""}</label>
          )}
          {data.sectionImages?.length > 0 && ( // TASKS.csv #631
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Georeferenced section image(s) on this line, drawn behind the holes and contacts: {v}", { v: data.sectionImages.map((i) => i.name).join(", ") })}>
              <input type="checkbox" checked={showSectionImages} onChange={(e) => setShowSectionImages(e.target.checked)} />{" "}{tr("Section image")}</label>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("Scale the section to fit the window, both ways, at its VE (off: full width, scroll for detail)")}><input type="checkbox" checked={fitWhole} onChange={(e) => setFitWhole(e.target.checked)} />{tr("Fit to window")}</label>{/* #3259 */}
            </SectionToolbarGroup>
          </span>
        </div>
      </div>

      {/* TASKS.csv #395 — planned-hole design bar */}
      <div className="ge-section-chips" data-bent-off="" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "6px 16px", borderBottom: "1px solid #e6e8eb", fontSize: "var(--font-size-sm)" }}>
        {!planning ? (
          <><button onClick={startPlanning} disabled={!!noAim || report} className="gs-btn gs-btn--sm" title={(report && tr("Switch to Working to draw.")) || noAim || tr("Click the collar (snapped to the ground profile when there is one), then the target — gives azimuth, dip and length for a new planned hole")}><Crosshair size={14} />{" "}{tr("Plan a hole")}</button>
          {/* TASKS.csv #5362 */}
          {noAim && <div role="note" data-metres-only="" style={{ color: "var(--color-warn-text)" }}>{noAim}</div>}</>
        ) : (
          <>
            <span style={{ color: colors.planned }}>
              {planPts.length === 0 ? tr("Click the collar position{v}…", { v: data.elevationProfile?.length > 1 ? tr(" (snaps to the ground surface)") : tr(" (no terrain here: the click's elevation is used)") }) : planPts.length === 1 ? tr("Click the target…") : null}
            </span>
            {planSolution && (
              <>
                <span style={{ color: "#1a2028" }}>{tr("Az")}{" "}<b>{planSolution.azimuth.toFixed(1)}°</b>{" "}{tr("· dip")}{" "}<b>{planSolution.dip.toFixed(1)}°</b> · <b>{Math.round(planSolution.length)} m</b>{" "}{tr("to target")}</span>
                <label style={{ display: "flex", alignItems: "center", gap: 4, color: "#55606e" }}>{tr("+ past target")}{" "}<NumberInput min={0} step={10} value={planPast} onChange={(v) => setPlanPast(String(v))} style={{ width: 52, ...selectStyle, padding: "3px 5px" }} aria-label={tr("Metres past target")} /> m</label>
                <input value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder={tr("Name (optional)")} style={{ ...selectStyle, width: 120 }} aria-label={tr("Planned hole name")} />
                <button onClick={addPlannedHole} className="gs-btn gs-btn--sm"><Check size={14} />{" "}{tr("Add planned hole")}</button>
              </>
            )}
            {planPts.length > 0 && <button onClick={() => setPlanPts((p) => p.slice(0, -1))} className="gs-btn gs-btn--sm"><Undo2 size={14} />{" "}{tr("Undo point")}</button>}
            <button onClick={cancelPlanning} className="gs-btn gs-btn--sm"><X size={14} />{" "}{tr("Cancel")}</button>
          </>
        )}
        {/* TASKS.csv #823 — hole labels */}
        <span style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: "auto", color: "#55606e" }}>
          {/* TASKS.csv #3968 — each kind of label on or off, saved with the section; a crowded section starts with offsets and depth ticks off */}
          {/* TASKS.csv #5668 — the look: today's working view, or the figure for a report; saved with the section */}
          <span role="group" data-section-look="" className="ge-ui-mode" style={{ display: "inline-flex", gap: 2 }}>
            {[["working", tr("Working")], ["report", tr("Report")]].map(([id, name]) => <button key={id} type="button" className="gs-btn gs-btn--sm" aria-pressed={(id === "report") === report} onClick={() => { cancelDrawing(); cancelPlanning(); changeLabels({ look: id }); }}>{name}</button>)}
          </span>
          {crowdedDefault(labels, holeCount) && <span style={{ fontSize: "var(--font-size-sm)" }}>{tr("{n} holes: offsets and depth ticks off.", { n: holeCount })}</span>}
          <details data-section-labels="" style={{ position: "relative", fontSize: "var(--font-size-sm)" }}>
            <summary style={{ cursor: "pointer", listStyle: "none", padding: "4px 8px", border: "1px solid #d9dce1", borderRadius: 6, background: "#f4f5f7" }}>{tr("Labels")} ▾</summary>
            <div style={{ position: "absolute", zIndex: 5, top: "100%", right: 0, marginTop: 4, background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 6, padding: "6px 10px", display: "flex", flexDirection: "column", gap: 4, whiteSpace: "nowrap" }}>
              <span style={{ display: "flex", gap: 6, marginBottom: 2 }}>
                <button type="button" onClick={() => changeLabels({ ...labelsPatchAll(labels, true), ...(report ? { distance: true } : {}) })} className="gs-btn gs-btn--sm" style={{ padding: "2px 8px" }}>{tr("All")}</button>
                <button type="button" onClick={() => changeLabels({ ...labelsPatchAll(labels, false), ...(report ? { distance: false } : {}) })} className="gs-btn gs-btn--sm" style={{ padding: "2px 8px" }}>{tr("None")}</button>
              </span>
              {LABEL_KINDS.map(([k, name]) => <label key={k} style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" data-section-distance={inBoxes(k) ? "" : undefined} checked={inBoxes(k) ? labels.distance !== false : !!labelsShown[k]} onChange={(e) => changeLabels({ ...labelsPatch(labels, holeCount, k, e.target.checked), ...(inBoxes(k) ? { distance: e.target.checked } : {}) })} />{tr(name)}</label>)}
              {data?.numberChoices?.length > 0 && <>{/* #5356 — numbers beside the holes */}
                <span style={{ marginTop: 6, fontWeight: 600, color: "#55606e" }} title={tr("Highest, lowest kept.")}>{tr("Numbers")}</span>
                {data.numberChoices.map((c) => {
                  const at = numbers.left.includes(c.key) ? "left" : numbers.right.includes(c.key) ? "right" : "off";
                  return <label key={c.key} data-section-number={c.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>{c.head}
                    <select value={at} onChange={(e) => chooseNumbers(c.key, e.target.value)} style={{ fontSize: "var(--font-size-sm)" }} aria-label={c.head}>
                      <option value="off">{tr("off")}</option>
                      {["left", "right"].map((side) => <option key={side} value={side} disabled={at !== side && numbers[side].length >= 2}>{tr(side)}</option>)}
                    </select>
                  </label>;
                })}
              </>}
              {data?.maps?.layers?.length > 0 && <>{/* TASKS.csv #4041 — the map layers along the line and on the overview: as in Maps until changed here, then saved with the section */}
                <span style={{ marginTop: 6, fontWeight: 600, color: "#55606e" }}>{tr("Map layers")}</span>
                {data.maps.layers.map((l) => <label key={l.id} data-section-map-layer={l.id} style={{ display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={mapIds.includes(l.id)} onChange={(e) => changeLabels({ maps: e.target.checked ? [...mapIds, l.id] : mapIds.filter((x) => x !== l.id) })} />{l.name}</label>)}
              </>}
            </div>
          </details>
          <label style={{ display: "flex", alignItems: "center", gap: 4 }}>{tr("Hole labels")}
            <select value={report ? labels.names || "along" : labels.mode} onChange={(e) => changeLabels({ [report ? "names" /* #5858: the Report's own */ : "mode"]: e.target.value })} style={{ ...selectStyle, padding: "3px 5px" }} aria-label={tr("Hole labels")}>
              {report && <option value="along">{tr("along the hole")}</option>}<option value="collar">{tr("at the collar")}</option><option value="end">{tr("at the end of the hole")}</option><option value="both">{tr("at both ends")}</option><option value="off">{tr("off")}</option>
            </select></label>
          <label style={{ display: "flex", alignItems: "center", gap: 4 }} title={tr("Leader lines from a label to its hole: automatic draws one when a label had to move away from its hole (crowded collars, or dragged)")}>{tr("Leaders")}
            <select value={labels.leaders} onChange={(e) => changeLabels({ leaders: e.target.value })} disabled={labels.mode === "off"} style={{ ...selectStyle, padding: "3px 5px" }} aria-label={tr("Leader lines")}>
              <option value="auto">{tr("automatic")}</option><option value="always">{tr("always")}</option><option value="off">{tr("off")}</option>
            </select></label>
          {report && <label style={{ display: "flex", alignItems: "center", gap: 4 }}>{tr("Results")}{/* TASKS.csv #5790 */}
            <select value={labels.results || "boxes"} onChange={(e) => changeLabels({ results: e.target.value })} style={{ ...selectStyle, padding: "3px 5px" }} aria-label={tr("Results")}>
              <option value="boxes">{tr("Call-outs")}</option><option value="table">{tr("Table")}</option>
            </select></label>}
          {report && <label style={{ display: "flex", alignItems: "center", gap: 4 }}>{tr("Title block")}
            {/* TASKS.csv #5704 — where the Report look puts it; each place keeps where the block was dragged to in it */}
            <select value={labels.block || "section"} onChange={(e) => changeLabels({ block: e.target.value })} style={{ ...selectStyle, padding: "3px 5px" }} aria-label={tr("Title block")}>
              <option value="section">{tr("On the section")}</option><option value="below">{tr("Below")}</option><option value="above">{tr("Above")}</option><option value="left">{tr("Left")}</option><option value="right">{tr("Right")}</option>
            </select></label>}
          <button onClick={() => changeLabels({ offsets: {} })} disabled={!Object.keys(labels.offsets).length} className="gs-btn gs-btn--sm" style={{ opacity: Object.keys(labels.offsets).length ? 1 : 0.5 }}
            title={tr("Put dragged labels back. Drag a label to move it.")}><Undo2 size={14} />{" "}{tr("Reset labels")}</button>
        </span>
        {refused && <span role="alert" style={{ color: "var(--color-warn-text)" }}>{refused}</span>}
        {planAdded.length > 0 && !planning && <span style={{ color: "#2e7d4f" }}>{tr("Added {planAdded} {v} to Targeting.", { planAdded: planAdded.length, v: tr(planAdded.length > 1 ? "planned holes" : "planned hole") })}</span>}
      </div>

      {contacts.length > 0 && (
        <div className="ge-section-chips" style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "8px 16px", borderBottom: "1px solid #e6e8eb" }}>
          {contacts.map((c) => (
            <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 8px", background: "#f4f5f7", border: "1px solid #d9dce1", borderRadius: 12, fontSize: "var(--font-size-xs)" }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: c.color, display: "inline-block" }} />
              {c.unit} <span style={{ color: "#65717e" }}>{tr("({v}, {points} pts)", { v: c.kind === "fault" ? tr("fault") : c.kind === "string" ? tr("string") : c.kind === "outline" ? tr("outline") : tr("upper contact"), points: c.points.length })}</span>
              <Pencil role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Edit the vertices of {unit}", { unit: c.unit })} size={12} style={{ cursor: "pointer", color: editingId === c.id ? "#b06a1f" : "#55606e" }} onClick={() => { setDrawing(false); setEditingId(editingId === c.id ? null : c.id); }}><title>{tr("Edit vertices: drag to move, Alt-click to delete, click the line to insert")}</title></Pencil>
              {report && (c.kind || "contact") === "contact" && [["toEdge", tr("To the edge")], ["inferred", tr("Inferred")]].map(([k, label]) => <button key={k} type="button" data-contact-mark={k} aria-pressed={!!c[k]} onClick={() => setContacts((p) => p.map((o) => (o.id === c.id ? { ...o, [k]: !o[k] } : o)))} className="gs-btn gs-btn--sm" style={{ background: c[k] ? "#e8f0fb" : undefined }}>{label}</button>)}<X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Remove {v} \"{unit}\"", { v: c.kind === "fault" ? "fault" : c.kind === "string" ? "string" : "contact", unit: c.unit })} size={12} style={{ cursor: "pointer", color: "#8a5555" }} onClick={() => removeContact(c.id)} />
            </div>
          ))}
        </div>
      )}

      {edgeDrag && <div data-edge-outline={edgeDrag.edge} style={{ position: "fixed", left: edgeDrag.left, top: edgeDrag.top, width: edgeDrag.width, height: edgeDrag.height, border: "1.5px dashed #b8860b", pointerEvents: "none", zIndex: 6, boxSizing: "border-box" }}>{/* TASKS.csv #4316 — the new extent while an edge is dragged */}
        <span style={{ position: "absolute", left: edgeDrag.edge === "right" ? "auto" : 4, right: edgeDrag.edge === "right" ? 4 : "auto", top: edgeDrag.edge === "bottom" ? "auto" : 4, bottom: edgeDrag.edge === "bottom" ? 4 : "auto", background: "#ffffff", color: "#8a6a1f", fontSize: "var(--font-size-sm)", padding: "1px 4px", borderRadius: 3 }}>{`${edgeDrag.edge === "left" || edgeDrag.edge === "right" ? edgeDrag.value : edgeDrag.value + rlOffW} m`}</span>
      </div>}
      <div ref={bodyRef} className={`ge-section-body${fitWhole ? " ge-section-fit" : ""}`} style={{ flex: 1, overflow: "auto", padding: 16, ...(spaceDown && !isFit(zoom) ? { cursor: panRef.current ? "grabbing" : "grab" } : {}) }}>
        {fitWhole && <style>{"@media screen { .ge-section-fit > svg { max-height: calc(100vh - 250px); height: auto; } }"}</style>}{/* #3259 — not in print */}
        {/* TASKS.csv #1230 — over the section's title margin, not in the toolbar: wrapping there moved the section ~23 px under the cursor as the first click was aimed */}
        {drawing && (
          <div style={{ position: "sticky", top: 0, height: 0, zIndex: 5 }}>
            <div style={{ display: "inline-block", maxWidth: "100%", boxSizing: "border-box", padding: "3px 8px", background: "rgba(255,255,255,0.94)", border: "1px solid #edd9b7", borderRadius: 4, color: "#8a6a1f", fontSize: "var(--font-size-sm)" }}>
              <div>{kindPick === "contact" && pickExplicit ? tr("Click points along the line of {name}… ({drawPoints} so far). Finish, then Save contacts to send it to the surface.", { name: pickName, drawPoints: drawPoints.length }) : kindPick === "contact" ? tr("Click points along {unitPick}'s upper contact… ({drawPoints} so far)", { unitPick, drawPoints: drawPoints.length }) : kindPick === "outline" ? tr("Click points around the {unitPick} outline; Finish closes it… ({drawPoints} so far)", { unitPick, drawPoints: drawPoints.length }) : tr("Click points along {unitPick}… ({drawPoints} so far)", { unitPick, drawPoints: drawPoints.length })}</div>
              {offHoles > 0 && <div style={{ color: "#65717e" }} title={tr("A line mixing snapped and free points kinks between them: a snapped point takes the hole's real position, off the section; a free one lies on it.") + " " + tr("(+ is away from the viewer, − towards)")}>{tr("{n} hole(s) lie over 5 m off the section (offset at the trace's end).", { n: offHoles })}</div>}{/* TASKS.csv #897 */}
            </div>
          </div>
        )}
        {editingId && <div style={{ fontSize: "var(--font-size-sm)", color: "#b06a1f", marginBottom: 6 }}>{tr("Editing \"{v}\": drag a vertex, Alt-click deletes it, click the line to add one{v2}. Save contacts keeps it.", { v: editing?.unit, v2: snapOn ? tr(" (snapping to holes)") : "" })}{editing?.kind === "outline" ? ` ${tr("Shift-click a vertex to make it the tie point: it is linked to the tie point of the outline on the next section.")}` : ""}</div>}
        {data.compare && <div style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, margin: "4px 0 2px" }}>{data.compare[0].name}</div>}
        {report ? <SectionReport data={data} svgRef={svgRef} geomRef={geomRef} vExag={vExag} onAutoVE={setVExag} contacts={contacts} labels={labels} onMoveLabel={(key, off) => changeLabels({ offsets: { ...labels.offsets, [key]: off } })} textFont={textFont} textScale={printScale ?? textScale} printing={printScale != null} printSpanM={printSpan} /> : <SectionSVG wrongPaths={data.wrongPaths} numberKeep={numberKeepRef} numberScale={exportScale} onNumbersOut={printScale == null ? setNumbersLeftOut : null} /* #5356 */ gradeLabels={{ mode: gradeLabelMode, cutoffs: interceptCutoffs }} /* #3860 */ patterns={patternsOn && Object.keys(patternTiles).length ? patternTiles : null} onLeftOut={printScale == null ? noteLeftOut : null} printing={printScale != null} printSpanM={printSpan} /* #2761 */ textFont={textFont} textScale={printScale ?? textScale * autoText} /* #1090 — the print size while an export is drawn; #3574 — the grown size of a fitted tall section on screen */ holeWidth={holeWidth} structOpacity={structOpacity} showSectionImages={showSectionImages} showModel={showModel} data={{ ...(planAdded.length ? { ...data, plannedHoles: [...(data.plannedHoles || []), ...planAdded] } : data), ...data.compare?.[0].draw }} svgRef={svgRef} zoom={zoom} onWindow={onZoomWindow} /* #4009 */ contacts={contacts} drawing={drawing || planning} drawPoints={drawPoints} onAddPoint={(pt) => (planning ? addPlanPoint(pt) : setDrawPoints((p) => [...p, pt]))} vExag={vExag} onAutoVE={(v) => setVExag((cur) => cur ?? v)} geomRef={geomRef} planPts={planning ? planPts : []}
          snap={snapOn && !planning ? targets : null} projectSnaps={projectSnaps || outlineOnPlane} editingId={editingId} onEditPoints={editPoints} onCopyGhost={drawing || planning ? null : copyGhost}
          labels={labels} onMoveLabel={(key, off) => changeLabels({ offsets: { ...labels.offsets, [key]: off } })} /* #823 */ />}
        {data.compare && <div style={{ fontSize: "var(--font-size-sm)", fontWeight: 600, margin: "4px 0 2px" }}>{data.compare[1].name}</div>}
        {data.compare?.[1] && (report ? <SectionReport data={{ ...data, ...data.compare[1].draw }} onAutoVE={null} svgRef={compareSvgRef} geomRef={compareGeomRef} vExag={vExag} contacts={contacts} labels={labels} textFont={textFont} textScale={printScale ?? textScale} printing={printScale != null} printSpanM={printSpan} /> : <SectionSVG numberKeep={compareKeepRef} numberScale={exportScale} onNumbersOut={null} gradeLabels={{ mode: gradeLabelMode, cutoffs: interceptCutoffs }} patterns={patternsOn && Object.keys(patternTiles).length ? patternTiles : null} textFont={textFont} textScale={printScale ?? textScale * autoText} holeWidth={holeWidth} structOpacity={structOpacity} showSectionImages={showSectionImages} showModel={showModel}
          data={{ ...data, ...data.compare[1].draw }} svgRef={compareSvgRef} zoom={zoom} contacts={contacts} drawing={false} drawPoints={[]} onAddPoint={() => {}} vExag={vExag} geomRef={compareGeomRef} labels={labels} />)}{/* TASKS.csv #5302 — Compare: the same line for B, under A */}
        {!report && <><BlockModelKey slices={[...(data.voxelSlices || []), ...surveyKeys]} />{/* #3430: the surveys' ramps too */}
        <SectionKey rows={keyRows(false)} shown={showKey} onToggle={toggleKey} /></>}{/* #2523; the Report look keys itself */}
      </div>
      {data.overview && data.section && <SectionOverview model={ovModel} section={data.section} zoomWindow={zoomWin} exportRef={overviewRef} busy={stepping} onMove={(off) => stepTo({ id: data.id, step: Math.sign(off), offsetM: Math.abs(off) })} />}{/* #3977 */}
    </div>
  );
}

const selectStyle = { padding: "5px 8px", background: "#f4f5f7", border: "1px solid #d9dce1", borderRadius: 6, color: "#1a2028", fontSize: "var(--font-size-sm)" };

// TASKS.csv #3280 (Galore review) — '1 holes · 60 intervals' and an offset of '-0…+6 m': singular / plural, and a sign from the rounded metre
// TASKS.csv #5021 — a sample's grade label: the result as written ('<', '>'), unit, element, pXRF
const gradeLabelOf = (a) => {
  const shown = resultText({ values: { [a.sym]: a.value }, qualifiers: { [a.sym]: a.q } }, a.sym, gradeText);
  return (a.u ? `${shown} ${gradeUnitLabel(a.sym, a.u)} ${a.sym}` : shown) + (a.pxrf ? " (pXRF)" : "");
};
const countText = (n, one, many) => tr(n === 1 ? one : many, { n: n || 0 });
const signedM = (v) => { const r = Math.round(v); return r > 0 ? `+${r}` : String(r === 0 ? 0 : r); };

// TASKS.csv #3552 — a label's drawn width in the section's font (a canvas measures it; the estimate left a short name in capitals 2-4 px past the
// frame), plus 4 px each side (the drawn text's box reaches ~3 px past its advance each side: 'TS058 (collar …)' 158 px measured, 164 drawn);
// null with no canvas (the estimate)
let measureCtx = null;
function measureLabel(size, font) {
  try { measureCtx = measureCtx || document.createElement("canvas").getContext("2d"); } catch { return null; }
  if (!measureCtx) return null;
  const memo = new Map();
  return (text) => {
    let w = memo.get(text);
    if (w == null) { measureCtx.font = `${size}px ${font}`; w = Math.ceil(measureCtx.measureText(String(text)).width) + 8; memo.set(text, w); }
    return w;
  };
}

// TASKS.csv #5940 — how many labels had no room, and which holes have no name; past `most` names, how many more (the tooltip has them all)
const leftOutText = (n, names, most) => `${n === 1 ? tr("1 label left out: no room") : tr("{n} labels left out: no room", { n })}${names.length ? ` (${names.slice(0, most).join(", ")}${names.length > most ? ` +${names.length - most}` : ""})` : ""}`;
const numbersOmitted = (n) => tr("Numbers omitted: {n}", { n }); // #5356 — the toolbar's and the figure's
function SectionSVG({ wrongPaths = null /* #5393 */, numberKeep = null, numberScale = 1, onNumbersOut = null /* #5356 */, gradeLabels = { mode: "samples", cutoffs: {} } /* #3860 */, printing = false, printSpanM = null /* #4612 */, patterns = null, textFont = SECTION_FONTS[0].stack, textScale = 1, holeWidth = 5, structOpacity = 1, showSectionImages = true, showModel = true, data, svgRef, contacts, drawing, drawPoints, onAddPoint, vExag: vExagIn, onAutoVE = null, geomRef, planPts = [], snap = null, editingId = null, onEditPoints, labels = { mode: "collar", leaders: "auto", offsets: {} }, onLeftOut = null, onMoveLabel, onCopyGhost = null, projectSnaps = false, zoom = null, onWindow = null }) { // zoom, onWindow: #4009
  const plotClipId = `sectionPlotArea${useId().replace(/:/g, "")}`, patId = `${plotClipId}p`; // patId: #1995 // #1303 — a hidden tab's clip path would hide this one's drawing
  const fs = (n) => +(n * textScale).toFixed(2); // TASKS.csv #1129 — every label at the chosen text size
  // TASKS.csv #1134 — depth / EOH / offset / planned-hole labels are collected while the holes are drawn and placed in one
  // collision pass at the very end (resolveLabels), on top of the ribbons; holeLabelBoxes: the hole names, placed first
  const floatLabels = [];
  // TASKS.csv #3552 — a float label's width in the section's own font at its own size (the 0.58 em estimate is short for capitals and digits); the estimate with no canvas
  const floatMeasures = new Map(), floatWidth = (text, size) => { let f = floatMeasures.get(size); if (f === undefined) { f = measureLabel(size, textFont); floatMeasures.set(size, f); } return f ? f(text) : labelWidth(text, size); };
  // TASKS.csv #3872 (Scottie Layout) — a label's halo is a white box behind it, not a stroke on the text: the stroke printed as a second text run, so a PDF held every
  // string of the section twice (#2738 did the same for the drill plan). Only for the labels that lie over the drawing; the titles and axes sit on the white margin.
  const haloBox = (text, x, y, size, anchor = "start", key = undefined, w0 = null) => {
    const w = Math.max(4, (w0 ?? floatWidth(String(text), size)) - 6), x0 = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
    return <rect key={key} x={x0 - 1.5} y={y - size * 0.92} width={w + 3} height={size * 1.2} fill="#ffffff" fillOpacity="0.85" />;
  };
  let holeLabelBoxes = [];
  const dragRef = useRef(null); // #519 — the vertex being dragged (before the early return: a hook)
  const labelDragRef = useRef(null); // #823 — the label being dragged: { key, ax, ay, grabDx, grabDy }
  const [labelDrag, setLabelDrag] = useState(null); // its live offset while dragging: { key, dx, dy }
  // TASKS.csv #1536 — labels left out for lack of room (hole names, EOH depths, offsets), counted while drawing, told to the toolbar after
  const leftOutRef = useRef(0);
  leftOutRef.current = 0;
  const namesOutRef = useRef([]), [namesMissing, setNamesMissing] = useState([]); // TASKS.csv #5940 — the figure says them under its title, which moves up: nothing below it moves, so one more pass settles it
  namesOutRef.current = [];
  useLayoutEffect(() => { const now = namesOutRef.current; setNamesMissing((p) => (p.join("\n") === now.join("\n") ? p : now)); });
  useEffect(() => { onLeftOut?.(leftOutRef.current, namesOutRef.current); });
  const numbersOutRef = useRef(0); // #5356
  numbersOutRef.current = 0;
  useEffect(() => { onNumbersOut?.(numbersOutRef.current); });
  const winRef = useRef(null); // #4009 — the zoom window (along-line metres), told to the overview pane
  useEffect(() => { onWindow?.(winRef.current); });
  const autoVERef = useRef(null); // #2363 — this section's opening VE, told to the toolbar once (it keeps it from then on)
  useEffect(() => { if (autoVERef.current != null && vExagIn == null) onAutoVE?.(autoVERef.current); });
  const { holes = [], section, intervals = [], points = [], planes = [], elevationProfile = null, voxelSlices = [], surfaceTraces = [], plannedHoles = [], title = "", sectionImages = [], scatter = [], rlOffset = 0, mineralBars = null } = data; // scatter: #1807; rlOffset: #2809; mineralBars: #4002
  const groundLabel = data.groundSource ? tr("Ground surface ({source})", { source: data.groundSource }) : tr("Ground surface"); // TASKS.csv #3949 — the terrain's own source, not always SRTM
  const show = labelShow(labels, (data.holes || []).length); // TASKS.csv #3968 — the kinds of label this section draws (its Labels menu)
  const rlOff = Number.isFinite(rlOffset) ? rlOffset : 0; // TASKS.csv #2809 — the mine grid's RL datum: grid RL = elevation + this; 0: the axis is elevation
  // TASKS.csv #1090 — the margin and the title / axis text positions follow the text size: at 2x (or the print size the
  // exports use) the title and subtitle, and the tick labels and coordinates under the frame, overlapped
  const ts = Math.max(1, textScale);
  const { width: W, pad: PAD } = sectionFigureBox(ts); // #5710: large text widens the figure; it no longer narrows the plot
  if (!section) return null;

  const { ax, ay, bx, by } = section;
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const along = (x, y) => (x - ax) * ux + (y - ay) * uy;
  // TASKS.csv #3678 — a bent line is drawn unrolled: the world position of a distance along it, for the two end labels
  const bent = data.bent, bentPath = bent ? sectionPath(bent.points) : null;
  const endXY = (l) => (bentPath ? atDistance(bentPath, l) : { x: ax + l * ux, y: ay + l * uy });

  let minL = 0, maxL = len, minZ = Infinity, maxZ = -Infinity;
  holes.forEach((h) => h.trace.forEach((p) => { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }));
  // TASKS.csv #2979 (#2483, WA uranium) — a hole inside an end cap but past A or B (NND5033, 90 m past B) was clipped by the frame while
  // its name floated beyond the axes. The distance axis now spans the holes' in-buffer runs too (before A: negative, past B: over the
  // line's length), and the corner coordinates are the frame's ends; a section with every hole between A and B is drawn as before.
  if (!(section.lengthM > 0)) { // TASKS.csv #4315 — a Length set in the window is the drawn width, exactly
  holes.forEach((h) => { for (const p of h.trace) { if (h.runs && !h.runs.some(([m0, m1]) => p.md >= m0 && p.md <= m1)) continue; const l = (p.x - ax) * ux + (p.y - ay) * uy; if (l < minL) minL = l; if (l > maxL) maxL = l; } });
  { const m = 0.02 * (maxL - minL); if (minL < 0) minL -= m; if (maxL > len) maxL += m; } // a widened end off the frame line
  }
  // TASKS.csv #4612 — a Cross-section sheet's snapshot spans more of the line, centred on the drawn section, at the same depth and VE: the ends
  // carry the axes, the grid and the ground (elevationProfileWide), so they read as section, not blank paper. Only while printing.
  const spanWide = printing && Number(printSpanM) > maxL - minL;
  if (spanWide) { const c = (minL + maxL) / 2; minL = c - printSpanM / 2; maxL = c + printSpanM / 2; }
  const wideGround = spanWide && data.elevationProfileWide?.length > 1 ? groundToFrame(data.elevationProfileWide, minL, maxL) : null; // #4618: to the frame's edges
  const groundPts = wideGround && elevationProfile?.length > 1 ? [...wideGround.filter((p) => p.d < elevationProfile[0].d), ...elevationProfile, ...wideGround.filter((p) => p.d > elevationProfile[elevationProfile.length - 1].d)] : elevationProfile; // the fine profile between A and B
  contacts.forEach((c) => c.points.forEach((p) => { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }));
  // TASKS.csv #112 — elevation profile from SRTM. Fold the topographic profile into the same
  // min/max-elevation pass everything else uses, so the ground surface is never clipped off the top
  // of the page just because it happens to sit above the deepest/shallowest collar.
  (elevationProfile || []).forEach((p) => { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
  // TASKS.csv — geophysics voxel/block-model slice on the cross-section (user request, reference: a
  // Rogue Geoscience section PDF showing a classified geophysics grid draped behind the drillhole
  // traces). Folded into the same min/max-elevation pass as everything else, so a voxel model that
  // extends above/below the visible collars doesn't get silently clipped off the page.
  voxelSlices.forEach((vs) => vs.rects.forEach((r) => { minZ = Math.min(minZ, r.z0); maxZ = Math.max(maxZ, r.z1); }));
  plannedHoles.forEach((h) => h.trace.forEach((p) => { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); })); // #395
  scatter.forEach((p) => { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }); // #1807 — the geophysics points and samples in the corridor
  if (showSectionImages) sectionImages.forEach((im) => [im.tl, im.tr, im.bl].forEach(([, z]) => { minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); })); // #631
  // TASKS.csv #2363 — the opening VE from the section's length and its unpadded height (before the fallback below)
  // TASKS.csv #4315 — Top / Bottom set in the window are drawn exactly (else the data's range, padded); the opening VE reads the range drawn
  const zSet = drawnZRange(minZ, maxZ, section.zTop, section.zBottom);
  if (isFinite(minZ)) { if (Number.isFinite(section.zTop)) maxZ = zSet.maxZ; if (Number.isFinite(section.zBottom)) minZ = zSet.minZ; }
  const autoVE = isFinite(minZ) ? defaultSectionVE(len, maxZ - minZ, typeof window !== "undefined" ? plotAspect(window.innerWidth, window.innerHeight, document.querySelector(".ge-section-toolbar")?.offsetHeight) : null) : null; // the window's shape: #2933
  autoVERef.current = autoVE;
  const vExag = vExagIn ?? autoVE ?? 1;
  // TASKS.csv #1256 — at a large text size the subtitle ran past the frame and the PNG cut the sentence
  const azDeg = Number(section.azimuth ?? (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360); // #2308 — and the side it is seen from: the start is on the left, so the reader faces the azimuth - 90°
  const veText = vExag && vExag * unitOf(section) !== 1 ? tr("{vExag}x vertical exaggeration", { vExag: unitOf(section) === 1 ? vExag : +(vExag * unitOf(section)).toPrecision(2) }) : tr("no vertical exaggeration");
  const nearText = section.corridor ? tr(" · data within ±{corridor} m of the line (dashed = trace projected from further away)", { corridor: inM(section.corridor, section) }) : "";
  const subtitleLines = wrapText(bent ? `${tr("Unrolled along a bent line")} · ${veText}${nearText} · ${rlOff ? tr("RL (m)") : tr("Elevation (m)")}` // #3678: no one azimuth, each leg has its own on the frame
    : tr(rlOff ? "Azimuth {v}° · looking {look} · {v2}{v3} · RL in m" : "Azimuth {v}° · looking {look} · {v2}{v3} · elevation in m", { v: azDeg.toFixed(0), look: bearingText(azDeg - 90), v2: veText, v3: nearText }),  Math.floor((W - 2 * PAD) / (0.56 * fs(10))));
  if (holes.some((h) => h.assumed?.length)) subtitleLines.push(...wrapText(tr("Pale sleeve: no survey station, path assumed."), Math.floor((W - 2 * PAD) / (0.56 * fs(10))))); // #4174
  // TASKS.csv #1637 — which ribbon is which: 5-6 parallel ribbons per hole had no key on the section itself
  { const rib = ribbonOrder(intervals); if (rib.length > 1) subtitleLines.push(...wrapText(tr("Ribbons on each hole, left to right: {list}", { list: rib.join(" · ") }), Math.floor((W - 2 * PAD) / (0.56 * fs(10))))); }
  // TASKS.csv #3860 — each element's grade bars on its own axis: log over two decades or more (vein gold, 0.004-150 g/t, drew every bar but one a pixel
  // long), else linear as before; the sheet says which are log
  const barAxis = {};
  for (const sym of new Set(points.filter((r) => r.assay && r.assay.f == null /* #4002 — the 3D view's bars: its own linear scale, keyed */).map((r) => r.assay.sym))) barAxis[sym] = gradeBarAxis(points.filter((r) => r.assay?.sym === sym).map((r) => r.assay.value));
  const logBars = Object.entries(barAxis).filter(([, a]) => a.log).map(([sym, a]) => { const u = points.find((r) => r.assay?.sym === sym)?.assay?.u; return `${sym} ${gradeText(a.lo)}–${gradeText(a.hi)}${u ? ` ${gradeUnitLabel(sym, u)}` : ""}`; });
  if (logBars.length) subtitleLines.push(...wrapText(tr("Grade bars on a log scale: {list}", { list: logBars.join(" · ") }), Math.floor((W - 2 * PAD) / (0.56 * fs(10)))));
  minZ = zSet.minZ; maxZ = zSet.maxZ;

  // TASKS.csv #15 — vertical exaggeration. hScale is the true, fixed horizontal scale (px per real
  // meter along the section) — SECTION_W's fixed width divided by the section's real length. vScale
  // is that same px/m rate times vExag, so vExag=1 genuinely means "vertical and horizontal read at
  // the same scale" rather than just "whatever ratio happened to fit a fixed box" (which is what this
  // looked like before #15 — H was a constant, so the vertical scale silently varied per section
  // depending on its elevation range, with no way to tell how exaggerated a given view already was).
  // The page's rendered height now follows from vScale rather than the other way around.
  const hScale0 = (W - 2 * PAD) / (maxL - minL);
  const vScale0 = hScale0 * (vExag || 1);
  const H = Math.max(200, Math.round((maxZ - minZ) * vScale0) + 2 * PAD);
  // TASKS.csv #4009 — the zoom is a window on this fitted drawing: the same mapping with the window's left / bottom for minL / minZ and k times the scales (both,
  // so the VE is unchanged). The drawing's size, its labels, ticks, hole width and strokes are as at fit (screen size); the exports draw the fitted section.
  const win = windowOf(printing ? null : zoom, minL, maxL, minZ, maxZ);
  const hScale = hScale0 * win.k, vScale = vScale0 * win.k;
  winRef.current = win.k > 1 ? { l0: win.L0, l1: win.L1, k: win.k } : null;
  // TASKS.csv #1396 — a depth tick, EOH or offset label is drawn only for a point inside the plot frame: #1205 clipped the
  // traces, but the labels of a hole beyond the frame (PAD18 on a Silvertip section) were still placed over the elevation axis
  const inPlot = ([x, y]) => x >= PAD - 0.5 && x <= W - PAD + 0.5 && y >= PAD - 0.5 && y <= H - PAD + 0.5;
  // Mirrored out for snapshotToLayout (see that function's comment) — a plain ref write, not state,
  // since nothing here needs to re-render when it changes.
  if (geomRef) geomRef.current = { hScale: hScale0, span: maxL - minL /* #4612 */, ve: vExag, fit: printing ? geomRef.current?.fit : { pad: PAD, H, L0: minL, L1: maxL, Z0: minZ, Z1: maxZ, hScale: hScale0, vScale: vScale0 } }; // ve: #2363, the VE drawn; the fitted scale (#4009); fit: #4316, the screen drawing's frame for the edge drags

  const sx = (l) => PAD + (l - win.L0) * hScale; // win.L0 is minL at fit (#2979)
  const sz = (z) => H - PAD - (z - win.Z0) * vScale;
  const totalH = H; // TASKS.csv #1128 — no key inside the section any more (#1043 drew one): it goes to Layout
  // TASKS.csv #2142 (review #2013, Woodjam) — the title sits above the subtitle lines, which grow with the ribbon list: with four or more lines
  // (or at a large text size) its top was above the frame and a Layout snapshot cut it in half. The drawing grows upward by what it needs.
  // TASKS.csv #3410 — and the title wraps to the frame's width at its size (a re-drawn narrow section's text factor), the band above it from its lines
  // #5356 — the headings stand above the collars and the left-out count under the subtitle: the title moves up by what they need
  const numberCols = ["left", "right"].map((side) => numberChoice(labels)[side].map((key) => (data.numberLogs || []).find((l) => l.key === key)).filter(Boolean));
  const numberHeads = numberCols.flat().map((l) => labelWidth(l.head, fs(9)));
  const numberBand = numberHeads.length ? arrMax(numberHeads) + fs(6) : 0, numberRoom = numberHeads.length ? numberBand + fs(13) : 0;
  const warned = wrongPaths ? wrapText(wrongPaths, Math.floor((W - 2 * PAD) / (0.56 * fs(10)))) : []; // #5393
  subtitleLines.unshift(...warned);
  if (printing && namesMissing.length) subtitleLines.push(...wrapText(leftOutText(namesMissing.length, namesMissing, 40), Math.floor((W - 2 * PAD) / (0.56 * fs(10))))); // #5940
  const { titleLines, titleY, subtitleY, topExtra } = sectionHeaderLayout(title || tr("Cross-section"), subtitleLines, W, PAD, fs, numberRoom);
  // Inverse of sx/sz — converts a click back to (l, z), then to world (x, y) via the section line's
  // own origin/direction, so a drawn contact point is stored as real-world coordinates, not a
  // screen-relative fraction (see store.jsx's `sections` comment).
  const invSx = (screenX) => win.L0 + (screenX - PAD) / hScale;
  const invSz = (screenY) => win.Z0 + (H - PAD - screenY) / vScale;

  const traceByHole = Object.fromEntries(holes.map((h) => [h.hole_id, h.trace]));
  // TASKS.csv #392 — ribbon offsets per interval layer (px): 0, +7, -7, +14, -14 ... in first-seen order.
  const ribbonOffset = {};
  intervals.forEach((r) => { const k = r.layer || "_"; if (!(k in ribbonOffset)) { const n = Object.keys(ribbonOffset).length; ribbonOffset[k] = n === 0 ? 0 : (n % 2 ? 1 : -1) * (holeWidth + 2) * Math.ceil(n / 2); } }); // spacing follows the width: #1131
  const ribbonReach = Math.max(3, ...Object.values(ribbonOffset).map((o) => Math.abs(o) + 3));
  // TASKS.csv #3139 (#3022, WA iron) — a grade bar was 36 px at any scale: on holes 25 m apart it ran across several neighbours. It now ends
  // within half the typical gap between collars (lib/sectionLabels.js gradeBarMax), one length for the section.
  const collarGap = collarGapPx(holes.map((h) => (h.trace?.length ? sx(along(h.trace[0].x, h.trace[0].y)) : NaN)));
  // TASKS.csv #4002 — the 3D view's mineral bars take the first lanes beyond the ribbons, the grade bars the lanes after them; every lane one length
  const mLanes = mineralBars?.lanes?.length || 0, aLanes = points.reduce((m, r) => (r.assay ? Math.max(m, (r.assay.idx || 0) + 1) : m), 0);
  const barGap = collarGapPx(traceMidPx(holes.map((h) => (h.trace || []).map((p) => sx(along(p.x, p.y)))))); // #4171 — the room between the traces, not at the collars
  const BAR_MAX = gradeBarMax(barGap, ribbonReach, Math.max(1, mLanes + aLanes)); // n lanes: no spread (#3031)
  const laneBase = (lane) => ribbonReach + 5 + lane * (BAR_MAX + 8);
  // #4002 — the 3D view's bars sit on the hole's right as drawn (as in the 3D view), one side per hole (from its collar to its end, so a hole near
  // the horizontal does not swap sides); the #392 grade bars keep their side, and keep their lanes when the 3D view's assay bars are off
  const barSide = {}, sideOf = (holeId) => { if (barSide[holeId] == null) { const tr = traceByHole[holeId] || [], p = tr[0], q = tr[tr.length - 1]; const [nx, ny] = p && q ? screenNormal(sx(along(p.x, p.y)), sz(p.z), sx(along(q.x, q.y)), sz(q.z)) : [1, 0]; barSide[holeId] = nx < -1e-6 || (Math.abs(nx) <= 1e-6 && ny > 0) ? -1 : 1; } return barSide[holeId]; };
  const assayLook = points.some((r) => r.assay?.f != null), aShift = assayLook ? mLanes : 0, aSide = (holeId) => (assayLook ? sideOf(holeId) : 1);
  // TASKS.csv #5940 — what is drawn along each hole, in px: its trace, and the middle and half width of its ribbons and bars, which a name looking for room keeps off
  const holeShapes = () => [...holes.map((h) => ({ id: h.hole_id, h })), ...plannedHoles.map((ph) => ({ id: `plan:${ph.name}`, h: ph }))].filter(({ h }) => h.trace?.length > 1).map(({ id, h }) => {
    const pts = h.trace.map((p) => [sx(along(p.x, p.y)), sz(p.z)]), a = pts[0], z = pts[pts.length - 1], [nx, ny] = screenNormal(a[0], a[1], z[0], z[1]);
    const reach = { "-1": ribbonReach + holeWidth / 2, 1: ribbonReach + holeWidth / 2 }, bars = h.hole_id == null ? 0 : laneBase(mLanes + aLanes);
    if (bars && mLanes) reach[sideOf(h.hole_id)] = bars;
    if (bars && aLanes) reach[aSide(h.hole_id)] = bars;
    const mid = (reach[1] - reach[-1]) / 2;
    return { id, pts, band: pts.map(([x, y]) => [x + nx * mid, y + ny * mid]), half: (reach[1] + reach[-1]) / 2 };
  });
  const assayMax = {};
  points.forEach((r) => { if (r.assay && Number.isFinite(r.assay.value)) assayMax[r.assay.sym] = Math.max(assayMax[r.assay.sym] || 0, r.assay.value); });
  // label the 8 highest values per element in this section, not every sample (unreadable at section scale); #3860 — or its 8 best intercepts
  const intercepts = gradeLabels?.mode === "intercepts" ? sectionIntercepts(sectionAssayRows(data), { cutoffs: gradeLabels.cutoffs || {}, holes }) : [];
  const labelledAssays = new Set();
  if (gradeLabels?.mode !== "intercepts") Object.keys(assayMax).forEach((sym) => points.filter((r) => r.assay?.sym === sym).sort((x, y) => y.assay.value - x.assay.value).slice(0, 8).forEach((r) => labelledAssays.add(r)));

  // TASKS.csv #519 — screen -> section point, snapped to a hole when snapping is on
  const localOf = (e) => {
    const svg = svgRef?.current || e.currentTarget?.ownerSVGElement || e.currentTarget;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    return ctm ? pt.matrixTransform(ctm.inverse()) : null;
  };
  // TASKS.csv #1231 — the offset beside a snapped vertex, as the hole's own trace prints it: "+67 m" says why the surface's cut is not at this point
  const pushSnapOffset = (p, key) => {
    if (!p?.hole_id || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    const o = signedOffset(p.x, p.y, { x: ax, y: ay }, { x: bx, y: by });
    if (Math.abs(o) <= 5) return;
    const x = sx(p.l), y = sz(p.z);
    floatLabels.push({ key: `snap${key}`, text: `${signedM(o)} m`, size: fs(9), fill: colors.warnText, weight: 600, prio: 3, cands: [{ x: x + 7, y: y - 5, anchor: "start" }, { x: x - 7, y: y - 5, anchor: "end" }, { x: x + 7, y: y + fs(11), anchor: "start" }, { x: x - 7, y: y + fs(11), anchor: "end" }] });
  };
  const pointAt = (local) => {
    if (snap) {
      // #4009 — the snap distance is 12 screen pixels at any zoom and window size (the drawing's units are the viewBox's: a pixel is vb.width / drawn width of them)
      const vbw = svgRef?.current?.viewBox?.baseVal, rect = svgRef?.current?.getBoundingClientRect(), pxPerUnit = vbw?.width && vbw.height && rect?.width ? Math.min(rect.width / vbw.width, rect.height / vbw.height) : 1;
      const s = snapClick({ sx: local.x, sy: local.y }, { holes, targets: snap, toScreen: (x, y, z) => [sx(along(x, y)), sz(z)], along, radius: 12 / (pxPerUnit > 0 ? pxPerUnit : 1),
        strings: contacts.map((c) => ({ id: c.id, points: c.points, closed: c.kind === "outline" })), skip: dragRef.current ? { id: dragRef.current.id, i: dragRef.current.i } : null }); // strings: #876
      if (s) return projectSnaps ? onSectionPlane(s, { ax, ay, ux, uy }) : s;
    }
    const l = Math.max(minL, Math.min(maxL, invSx(local.x)));
    const z = invSz(local.y);
    return { l, z, x: ax + l * ux, y: ay + l * uy };
  };
  const handleClick = (e) => {
    if (!drawing) return;
    const local = localOf(e);
    if (!local) return;
    onAddPoint(pointAt(local));
  };
  const handleMove = (e) => {
    const ld = labelDragRef.current; // #823
    if (ld) { const local = localOf(e); if (local && (e.buttons & 1)) setLabelDrag({ key: ld.key, dx: local.x - ld.grabDx - ld.ax, dy: local.y - ld.grabDy - ld.ay }); return; }
    const d = dragRef.current;
    if (!d || !(e.buttons & 1)) return;
    const local = localOf(e);
    if (local) { d.moved = true; const pt = pointAt(local); onEditPoints(d.id, (pts) => moveVertex(pts, d.i, pt)); }
  };
  const handleUp = () => {
    dragRef.current = null;
    if (labelDragRef.current) { // #823 — a dragged label keeps its new place
      if (labelDrag && labelDrag.key === labelDragRef.current.key) onMoveLabel?.(labelDrag.key, { dx: Math.round(labelDrag.dx * 10) / 10, dy: Math.round(labelDrag.dy * 10) / 10 });
      labelDragRef.current = null; setLabelDrag(null);
    }
  };
  const insertAt = (c, e) => {
    if (c.id !== editingId) return;
    e.stopPropagation();
    const local = localOf(e);
    if (!local) return;
    const seg = nearestSegment(c.points, (p) => [sx(p.l), sz(p.z)], { sx: local.x, sy: local.y }, 8);
    if (seg >= 0) { const pt = pointAt(local); onEditPoints(c.id, (pts) => insertVertex(pts, seg, pt)); }
  };

  // TASKS.csv #1373 (review #1352, Silvertip) — ten surfaces crossed a section as unnamed coloured lines: each is named at the end
  // of its trace inside the frame (the right end first, else the left), in a darker shade of its own colour so a pale line's name reads
  const pushSurfaceLabel = (st) => {
    const ends = [];
    for (const sg of st.segs) { ends.push([sx(sg[0]), sz(sg[1])], [sx(sg[2]), sz(sg[3])]); }
    const inside = ends.filter(inPlot);
    if (!inside.length || !st.name) return null;
    const r = inside.reduce((m, p) => (p[0] > m[0] ? p : m)), l = inside.reduce((m, p) => (p[0] < m[0] ? p : m));
    const fill = darker(st.color);
    floatLabels.push({ key: `sf${st.id}`, text: st.name, size: fs(9), fill, weight: 600, prio: 2, cands: [{ x: r[0] - 4, y: r[1] - 5, anchor: "end" }, { x: r[0] - 4, y: r[1] + fs(12), anchor: "end" }, { x: l[0] + 4, y: l[1] - 5, anchor: "start" }, { x: l[0] + 4, y: l[1] + fs(12), anchor: "start" }] });
    return null;
  };
  // #1144 — what the hole names and other labels stay off (centre-x / baseline-y, as placeLabels): the elevation numbers, the
  // title band above the frame and the distance axis band below it
  const axisLabelBoxes = [
    ...niceTicks(win.Z0 + rlOff, win.Z1 + rlOff, 8).map((rl) => { const w = labelWidth(rl.toFixed(0), fs(10)); return { x: PAD - 8 - w / 2, y: sz(rl - rlOff) + fs(3), w, h: fs(10) + 2 }; }), // rl: #2809
    { x: W / 2, y: PAD - fs(3), w: W, h: PAD - fs(3) },
    { x: W / 2, y: H, w: W, h: PAD - 3 },
    { x: fs(16), y: H / 2 + fs(60), w: fs(13), h: fs(120) }, // #1700 — the rotated "Elevation (m)" title: a grade label was drawn over it
  ];
  return (
    <svg ref={svgRef} fontFamily={textFont} viewBox={`0 ${-topExtra} ${W} ${totalH + topExtra}`} /* topExtra: #2142 */ width="100%" style={{ background: "#ffffff", borderRadius: 8, cursor: drawing ? "crosshair" : "default" }} onClick={handleClick} onMouseMove={handleMove} onMouseUp={handleUp} onMouseLeave={handleUp}>
      {/* TASKS.csv #1129 — "texts on the cross section are getting written on top or behind features": every label has a white halo, so it reads over ribbons, structures and contacts */}
      {/* TASKS.csv #3872 — no stroked halo on the text (it printed each string twice in a PDF): the labels over the drawing sit on a white box (haloBox) */}
      <defs>
        <clipPath id={plotClipId}><rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} /></clipPath>
      </defs>
      {patterns && <defs dangerouslySetInnerHTML={{ __html: patternDefs(patterns, sectionTilePx(holeWidth), patId) }} />}{/* #1995 — shapes only (lithoPatterns.sanitizeTile) */}
      <rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} fill="#ffffff" stroke="#d9dce1" />

      {/* Geophysics voxel/block-model slice — drawn first (as a background), clipped to the section's
          plot area since a cell's projected rectangle can slightly overhang the drawn extent (see
          buildSectionPayload's comment on the projection method). Cell edges are drawn (thin, low-alpha
          stroke) not just fills, matching how the reference section image shows a visible cell grid
          rather than a smooth gradient — this IS a discrete block model, not a continuous raster, so
          showing its actual cell boundaries is honest about the underlying data's resolution. */}
      {voxelSlices.length > 0 && (
        <g clipPath={`url(#${plotClipId})`}>
          {voxelSlices.map((vs) => (
            <g key={vs.id}>
              {vs.rects.map((r, i) => (
                <rect key={i} x={sx(r.l0)} y={sz(r.z1)} width={Math.max(0.5, sx(r.l1) - sx(r.l0))} height={Math.max(0.5, sz(r.z0) - sz(r.z1))} fill={r.color} stroke="#ffffff" strokeWidth="0.15" strokeOpacity="0.35">
                  <title>{r.grey ? `${vs.name}: ${tr("Not measured")}` : vs.name}</title>
                </rect>
              ))}
            </g>
          ))}
        </g>
      )}
      {/* TASKS.csv #759 — the last model's units on this section, one pixel per evaluated node, stretched over its
          (distance, elevation) box so it follows the vertical exaggeration; pixelated, not smoothed, so its spacing shows. */}
      {showModel && data.modelBackdrop && (
        <g clipPath={`url(#${plotClipId})`}>
          <image href={data.modelBackdrop.dataUrl} x={sx(0)} y={sz(data.modelBackdrop.z1)} width={Math.max(1, sx(data.modelBackdrop.len) - sx(0))} height={Math.max(1, sz(data.modelBackdrop.z0) - sz(data.modelBackdrop.z1))} preserveAspectRatio="none" opacity={0.5} style={{ imageRendering: "pixelated" }}>
            <title>{`${data.modelBackdrop.name}, ${data.modelBackdrop.source}`}</title>
          </image>
        </g>
      )}
      {/* TASKS.csv #631 — a georeferenced section image on this line (an old interpretation, a report figure), stretched
          onto its corners in (distance, elevation) — so it follows the vertical exaggeration — behind holes and contacts. */}
      {showSectionImages && sectionImages.length > 0 && (
        <g clipPath={`url(#${plotClipId})`}>
          {sectionImages.map((im) => {
            const tl = [sx(im.tl[0]), sz(im.tl[1])], trc = [sx(im.tr[0]), sz(im.tr[1])], bl = [sx(im.bl[0]), sz(im.bl[1])];
            const m = [(trc[0] - tl[0]) / im.width, (trc[1] - tl[1]) / im.width, (bl[0] - tl[0]) / im.height, (bl[1] - tl[1]) / im.height, tl[0], tl[1]];
            return <image key={im.id} href={im.dataUrl} width={im.width} height={im.height} preserveAspectRatio="none" transform={`matrix(${m.join(" ")})`} opacity={Math.min(1, im.opacity) * 0.85}><title>{im.name}</title></image>;
          })}
        </g>
      )}

      {/* TASKS.csv #393 — round-number elevation ticks (were 8 equal steps: 612 / 683 / 754 ...) and a
          distance axis with ticks, plus the section's end coordinates and title/azimuth/VE drawn INSIDE
          the figure, so an exported PNG/SVG/PDF still says where and what it is. */}
      {niceTicks(win.Z0 + rlOff, win.Z1 + rlOff, 8).filter((rl) => rl - rlOff >= win.Z0 - 1e-9 && rl - rlOff <= win.Z1 + 1e-9).map((rl, i) => { const z = rl - rlOff; return ( /* TASKS.csv #2809 — on a mine grid with an RL datum the axis reads grid RLs (elevation + the datum) */
        <g key={i}>
          <line x1={PAD} y1={sz(z)} x2={W - PAD} y2={sz(z)} stroke="#eceef1" strokeWidth="0.5" />
          <text x={PAD - 8} y={sz(z) + fs(3)} fill="#65717e" fontSize={fs(10)} textAnchor="end">{rl.toFixed(0)}</text>
        </g>
      ); })}
      {niceTicks(win.L0, win.L1, 8).filter((l) => l >= win.L0 && l <= win.L1).map((l, i) => (
        <g key={`d${i}`}>
          <line x1={sx(l)} y1={H - PAD} x2={sx(l)} y2={H - PAD + 4} stroke="#65717e" strokeWidth="0.8" />
          <text x={sx(l)} y={H - PAD + 4 + fs(10)} fill="#65717e" fontSize={fs(10)} textAnchor="middle">{l.toFixed(0)}</text>
        </g>
      ))}
      {(() => { // the frame's ends (#2979); #3410 — the right one a line lower when the two would overprint (a narrow re-drawn section)
        const zoomed = win.k > 1; // #4009 — zoomed, the corners are the window's, not the section's ends (no A / B)
        // TASKS.csv #5536 — a frame grown past the line: the letter stands at the line's own end, not at the corner
        const lineLen = bentPath ? null : Math.hypot(data.section.bx - data.section.ax, data.section.by - data.section.ay), offA = !zoomed && lineLen != null && Math.abs(win.L0) > 0.5, offB = !zoomed && lineLen != null && Math.abs(win.L1 - lineLen) > 0.5;
        const e0 = endXY(win.L0), e1 = endXY(win.L1); // #3678: along the bends too
        const left = `${zoomed || offA ? "" : "A  "}${Math.round(e0.x).toLocaleString()} E  ${Math.round(e0.y).toLocaleString()} N`, right = `${Math.round(e1.x).toLocaleString()} E  ${Math.round(e1.y).toLocaleString()} N${zoomed || offB ? "" : "  B"}`; // A / B: #3977, as the overview names the ends
        const stack = stackEndLabels(left, right, W, PAD, fs(10)), rows = endRows(stack, H, PAD, fs), y = rows.left;
        // TASKS.csv #3574 (3) (Fireweed rehearsal) — no scale on screen (the ratio came only on the Layout sheet): a bar of a round length (1, 2 or 5 x
        // 10^n m, about a seventh of the frame) between the two end labels, on screen only (Layout draws its own bound scale bar), where it fits
        const bar = (() => {
          if (printing || !(hScale > 0)) return null;
          const x0 = PAD + labelWidth(left, fs(10)) + fs(12), x1 = stack ? W - PAD : W - PAD - labelWidth(right, fs(10)) - fs(12), room = x1 - x0 - fs(9) * 4;
          const want = Math.min((W - 2 * PAD) / 7, room) / hScale;
          if (!(want > 0)) return null;
          const p10 = 10 ** Math.floor(Math.log10(want)), m = [5, 2, 1].map((k) => k * p10).find((v) => v <= want) || p10, len = m * hScale, h = Math.max(3, fs(3));
          return (<g pointerEvents="none"><rect x={x0} y={y - h - 1} width={len / 2} height={h} fill="#1a2028" stroke="#1a2028" strokeWidth="0.6" /><rect x={x0 + len / 2} y={y - h - 1} width={len / 2} height={h} fill="#ffffff" stroke="#1a2028" strokeWidth="0.6" />
            {haloBox(`${m.toLocaleString()} ${unitName(section)}`, x0 + len + fs(4), y, fs(10))}<text x={x0 + len + fs(4)} y={y} fill="#55606e" fontSize={fs(10)}>{`${m.toLocaleString()} ${unitName(section)}`}</text></g>);
        })();
        const ends = [offA && ["A", sx(0)], offB && ["B", sx(lineLen)]].filter(Boolean); // #5536
        return (<>{ends.map(([t, x]) => <text key={t} data-line-end={t} x={x} y={PAD + fs(12)} fill="#55606e" fontSize={fs(11)} fontWeight="600" textAnchor="middle">{t}</text>)}<text x={PAD} y={y} fill="#55606e" fontSize={fs(10)} textAnchor="start">{left}</text>
          <text x={W - PAD} y={rows.right} fill="#55606e" fontSize={fs(10)} textAnchor="end">{right}</text>
          <text x={W / 2} y={rows.title} fill="#55606e" fontSize={fs(11)} textAnchor="middle">{tr("Distance along section ({u})", { u: unitName(section) })}</text>{bar}</>);
      })()}
      <text x={PAD} y={titleY} fill="#1a2028" fontSize={fs(12)} fontWeight="600">{titleLines.map((l, i) => <tspan key={i} x={PAD} dy={i ? fs(14) : 0}>{l}</tspan>)}</text>{/* #3410 — wrapped */}
      <text x={PAD} y={subtitleY} fill="#55606e" fontSize={fs(10)}>{subtitleLines.map((l, i) => <tspan key={i} x={PAD} dy={i ? fs(12) : 0} fill={i < warned.length ? "#8a5a00" : undefined}>{l}</tspan>)}</text>
      {/* TASKS.csv #4172 (Kendal review) — zoomed, everything drawn in data coordinates (traces, bars, points, the ground, labels) stays inside the frame: only some
          groups carried the clip, so the bars crossed the title and the ground line ran past the frame. At Fit nothing is clipped (labels may sit in the margin). */}
      <g data-zoom-clip="" clipPath={win.k > 1 ? `url(#${plotClipId})` : undefined}>

      {/* TASKS.csv #112 — topographic ground-surface profile sampled from the loaded SRTM/DEM terrain
          along this section line (see ViewerModule.jsx's buildSectionPayload). Drawn as a filled
          profile behind the drillhole traces — the fill drops to the bottom of the page, not to 0
          elevation, so it reads as "everything above this line is above ground" regardless of how far
          the axis has been panned/exaggerated. Absent entirely (not just empty) when no terrain is
          loaded, same as before this feature existed. */}
      {/* TASKS.csv #1807 (review #1646, Kodiak) — geophysics points and placed surface samples inside the corridor, at their elevation */}
      {scatter.length > 0 && (
        <g>
          {scatter.map((p, i) => <circle key={`sc${i}`} cx={sx(p.d)} cy={sz(p.z)} r={p.kind === "sample" ? 3 : 2.2} fill={p.color} stroke={p.kind === "sample" ? "#1a2028" : "none"} strokeWidth={0.6}><title>{p.label}</title></circle>)}
        </g>
      )}
      {groundPts && groundPts.length > 1 && (
        <g>
          {/* TASKS.csv #3949 — Matt: "Let's make the DEM display as a line only on the cross section, remove the light brown fill, no fill." */}
          <polyline
            points={groundPts.map((p) => `${sx(p.d)},${sz(p.z)}`).join(" ")}
            fill="none" stroke={colors.terrainLine} strokeWidth="1.6"
          />
          {show.ground && <>{haloBox(groundLabel, W - PAD - 4, sz(groundPts[groundPts.length - 1].z) - 6, fs(9.5), "end")}<text x={W - PAD - 4} y={sz(groundPts[groundPts.length - 1].z) - 6} fill="#55606e" fontSize={fs(9.5)} textAnchor="end">{groundLabel}</text></>}{/* #3968 */}
        </g>
      )}
      {data.maps && <SectionMapBands layers={shownMapLayers(data.maps, chosenMapIds(labels, data.maps))} profile={elevationProfile} sx={sx} sz={sz} fs={fs} top={PAD} bottom={H - PAD} left={PAD} clipId={plotClipId} />}{/* TASKS.csv #4041 — the map layers along the line */}

      {(holes.some((h) => h.highlighted) ? [...holes.filter((h) => !h.highlighted), ...holes.filter((h) => h.highlighted)] : holes).map((h, hi) => { /* TASKS.csv #4319 — a highlighted hole drawn last, on top */
        const pts = h.trace.map((p) => [sx(along(p.x, p.y)), sz(p.z)]);
        // TASKS.csv #499 — solid only where the hole is inside the corridor; the rest is projected onto the
        // section from further away, so it is drawn faint and dashed (and carries no data: the main window
        // clips intervals / assays / structures to the in-corridor runs). Older payloads without runs: solid.
        const runs = h.runs;
        const at = (md) => { // trace position at a measured depth, interpolated
          const trace = h.trace;
          let i = 1; while (i < trace.length - 1 && trace[i].md < md) i++;
          const p0 = trace[i - 1], p1 = trace[i], t = p1.md === p0.md ? 0 : Math.max(0, Math.min(1, (md - p0.md) / (p1.md - p0.md)));
          return [sx(along(p0.x + t * (p1.x - p0.x), p0.y + t * (p1.y - p0.y))), sz(p0.z + t * (p1.z - p0.z))];
        };
        const solid = runs ? runs.map(([m0, m1]) => [at(m0), ...h.trace.filter((p) => p.md > m0 && p.md < m1).map((p) => [sx(along(p.x, p.y)), sz(p.z)]), at(m1)]) : [pts];
        // TASKS.csv #4174 (Kendal review) — a stretch with no survey station (the 3D view's pale sleeve, #3761) was a plain solid trace here: a pale sleeve under it
        const sleeves = (h.assumed || []).map((sp) => [at(sp.from), ...h.trace.filter((p) => p.md > sp.from && p.md < sp.to).map((p) => [sx(along(p.x, p.y)), sz(p.z)]), at(sp.to)]);
        const off = h.minOffset != null ? (Math.abs(h.maxOffset - h.minOffset) < 0.5 ? `${signedM(inM(h.minOffset, section))} m` : `${signedM(inM(h.minOffset, section))}…${signedM(inM(h.maxOffset, section))} m`) : null; // #3280 — '-0…+6 m'
        return (
          <g key={hi} clipPath={`url(#${plotClipId})`}>{/* #1205 — a hole at the start of the line ran over the elevation axis */}
            {sleeves.map((seg, si) => <polyline key={`as${si}`} data-assumed="" points={seg.map((p) => p.join(",")).join(" ")} fill="none" stroke="#c9d3df" strokeWidth={Math.max(6, holeWidth + 4)} strokeOpacity="0.8" strokeLinecap="round"><title>{`${h.hole_id}: ${tr("no survey station: {list} m, path assumed", { list: `${Math.round(h.assumed[si].from)}–${Math.round(h.assumed[si].to)}` })}`}</title></polyline>)}
            {h.highlighted && solid.map((seg, si) => <polyline key={`hl${si}`} data-highlighted="" points={seg.map((p) => p.join(",")).join(" ")} fill="none" stroke="#ff1fa8" strokeWidth={Math.max(5, holeWidth + 4)} strokeOpacity="0.6" strokeLinecap="round" />)}{/* TASKS.csv #4319 — the highlighted hole's halo, under its trace and intervals */}
            {runs && (h.breaks?.length ? liftedPieces(pts, h.trace, h.breaks) : [pts]).map((piece, pi) => <polyline key={`out${pi}`} points={piece.map((p) => p.join(",")).join(" ")} fill="none" stroke="#9aa5b3" strokeWidth="1" strokeDasharray="4 3"><title>{tr("{hole_id}: outside the ±{corridor} m buffer — projected onto the section, no data drawn here", { hole_id: h.hole_id, corridor: section.corridor })}</title></polyline>)}
            {solid.map((seg, si) => <polyline key={si} points={seg.map((p) => p.join(",")).join(" ")} fill="none" stroke="#445064" strokeWidth="1.2"><title>{`${h.hole_id}${off ? tr(": {off} from the section line", { off }) + " " + tr("(+ is away from the viewer, − towards)") /* TASKS.csv #3775 (5) — which side is plus */ : ""}`}</title></polyline>)}
            {/* TASKS.csv #897 — the offset in view, not only in the tooltip, when the hole is more than 5 m off the section */}
            {off && Math.max(Math.abs(h.minOffset), Math.abs(h.maxOffset)) > 5 && (() => { const end = solid.length ? solid[solid.length - 1].at(-1) : pts.at(-1); if (end && inPlot(end)) floatLabels.push({ key: `off${hi}`, text: off, size: fs(9), fill: "#7a8494", prio: 2, optional: true /* #1536 */, cands: [{ x: end[0] + 4, y: end[1] + fs(10), anchor: "start" }, { x: end[0] - 4, y: end[1] + fs(10), anchor: "end" }, { x: end[0] + 4, y: end[1] + fs(21), anchor: "start" }, { x: end[0] - 4, y: end[1] + fs(21), anchor: "end" }, { x: end[0] + 6, y: end[1] - 4, anchor: "start" }] }); return null; })() /* #1134 */}
          </g>
        );
      })}

      {/* TASKS.csv #357 — model surfaces / imported solids cut by the section plane. */}
      {surfaceTraces.length > 0 && (
        <g clipPath={`url(#${plotClipId})`}>
          {surfaceTraces.map((st) => (
            <g key={st.id}>
              <path d={st.segs.map((sg) => `M${sx(sg[0]).toFixed(1)},${sz(sg[1]).toFixed(1)}L${sx(sg[2]).toFixed(1)},${sz(sg[3]).toFixed(1)}`).join("")} stroke={st.color} strokeWidth="2" fill="none" strokeLinecap="round"><title>{tr("Model surface: {name}", { name: st.name })}</title></path>
              {pushSurfaceLabel(st)}
            </g>
          ))}
        </g>
      )}
      {/* TASKS.csv #392 — one ribbon per interval layer, offset to alternate sides of the trace (the first
          layer on the trace itself), instead of every layer as the same 4 px stroke on top of each other,
          where whichever layer drew last (usually alteration) hid lithology. */}
      {/* TASKS.csv #2210 (review #2174, WA gold) — a 63-hole section drew 5,800 intervals as 18,673 SVG elements: each one a <g> with its
          own clip path, a <line> and a <title>. One clipped group now holds them all, and the tooltip is written onto the hovered line
          (its text set on every hover, so a line React reuses for another interval after a step never keeps an old label). */}
      <g clipPath={`url(#${plotClipId})`} onMouseOver={(e) => { const k = e.target?.dataset?.iv; if (k != null) hoverTitle(e.target, intervals[Number(k)]?.label); }}>
      {intervals.map((row, i) => {
        const trace = traceByHole[row.hole_id];
        if (!trace) return null;
        const p1 = interpTrace(trace, row.from), p2 = interpTrace(trace, row.to);
        if (!p1 || !p2) return null;
        const x1 = sx(along(p1.x, p1.y)), y1 = sz(p1.z), x2 = sx(along(p2.x, p2.y)), y2 = sz(p2.z);
        const off = ribbonOffset[row.layer || "_"] || 0;
        const [nx, ny] = screenNormal(x1, y1, x2, y2);
        const seg = { x1: x1 + nx * off, y1: y1 + ny * off, x2: x2 + nx * off, y2: y2 + ny * off };
        const pat = patterns && row.pat != null && patterns[row.pat] ? patternFill(row.pat, row.color, patId) : null; // #1995 — white lines on a dark colour
        const mid = bentPoints(trace, row.from, row.to, (p) => [sx(along(p.x, p.y)), sz(p.z)], [x1, y1, x2, y2]); // #5534
        const Shape = mid.length ? "polyline" : "line";
        const geom = mid.length ? { points: [[x1, y1], ...mid, [x2, y2]].map(([x, y]) => `${x + nx * off},${y + ny * off}`).join(" "), fill: "none" } : seg;
        const line = <Shape key={i} data-iv={i} {...geom} stroke={row.color} strokeWidth={holeWidth} strokeLinecap="butt" />; /* holeWidth: #1131 */
        return pat ? [line, <Shape key={`${i}p`} {...geom} stroke={pat} strokeWidth={holeWidth} strokeLinecap="butt" style={{ pointerEvents: "none" }} />] : line;
      })}
      </g>

      {/* TASKS.csv #4002 — the 3D view's mineral bars (#3943): one lane per chosen mineral beyond the ribbons, perpendicular to the trace as seen,
          the bar's length its per cent on the 3D view's scale (keyed), in its legend colour; the tooltip is written on hover (#2210) */}
      {mLanes > 0 && mineralBars.bars?.length > 0 && (
        <g data-mineral-bars="" clipPath={`url(#${plotClipId})`} onMouseOver={(e) => { const k = e.target?.dataset?.mb; const b = k != null ? mineralBars.bars[Number(k)] : null; if (b) hoverTitle(e.target, `${mineralBars.lanes[b.lane]?.label}: ${+Number(b.v).toPrecision(3)} ${mineralBars.lanes[b.lane]?.unit ?? "%"} (${+Number(b.from).toFixed(2)}–${+Number(b.to).toFixed(2)} m)`); }}>
          {mineralBars.bars.map((b, i) => {
            const trace = traceByHole[b.hole_id], lane = mineralBars.lanes[b.lane];
            if (!trace || !lane) return null;
            const q1 = interpTrace(trace, b.from), q2 = interpTrace(trace, b.to);
            if (!q1 || !q2) return null;
            const x1 = sx(along(q1.x, q1.y)), y1 = sz(q1.z), x2 = sx(along(q2.x, q2.y)), y2 = sz(q2.z);
            const [nx0, ny0] = screenNormal(x1, y1, x2, y2), sd = sideOf(b.hole_id), nx = nx0 * sd, ny = ny0 * sd, base = laneBase(b.lane), len = Math.max(1, b.f * BAR_MAX);
            const qm = interpTrace(trace, (b.from + b.to) / 2), mx = sx(along(qm.x, qm.y)), my = sz(qm.z); // on the hole (#5534)
            return <line key={i} data-mb={i} x1={mx + nx * base} y1={my + ny * base} x2={mx + nx * (base + len)} y2={my + ny * (base + len)} stroke={lane.colour} strokeWidth={Math.min(Math.max(1.5, Math.hypot(x2 - x1, y2 - y1)), 6)} strokeLinecap="butt" />;
          })}
        </g>
      )}

      {/* TASKS.csv #392 — assays as grade bars perpendicular to the trace, beyond the ribbons, length
          proportional to grade (per element, to the highest value in this section); the highest values
          are labelled. Non-assay point data stay dots. */}
      {points.map((row, i) => {
        const trace = traceByHole[row.hole_id];
        if (!trace) return null;
        if (row.assay) {
          const a = row.assay;
          const q1 = interpTrace(trace, a.from), q2 = interpTrace(trace, a.to);
          if (!q1 || !q2) return null;
          const x1 = sx(along(q1.x, q1.y)), y1 = sz(q1.z), x2 = sx(along(q2.x, q2.y)), y2 = sz(q2.z);
          const [nx0, ny0] = screenNormal(x1, y1, x2, y2), sd = aSide(row.hole_id), nx = nx0 * sd, ny = ny0 * sd;
          const base = laneBase(aShift + a.idx); // #4002 — the 3D view's assay bars: after the mineral bars, on their side
          const len = a.f != null ? Math.max(1, a.f * BAR_MAX) /* #4002 — the 3D view's bar */ : assayMax[a.sym] > 0 ? Math.max(1, gradeBarFrac(a.value, barAxis[a.sym]) * BAR_MAX) : 1; // #3860 — log over two decades
          const qm = interpTrace(trace, (a.from + a.to) / 2), mx = sx(along(qm.x, qm.y)), my = sz(qm.z); // on the hole (#5534)
          const bx0 = mx + nx * base, by0 = my + ny * base, bx1 = mx + nx * (base + len), by1 = my + ny * (base + len);
          const thick = Math.max(1.5, Math.hypot(x2 - x1, y2 - y1));
          return (
            <g key={i}>
              <line x1={bx0} y1={by0} x2={bx1} y2={by1} stroke={row.color} strokeWidth={Math.min(thick, 6)} strokeLinecap="butt"><title>{`${row.label} (${+Number(a.from).toFixed(2)}–${+Number(a.to).toFixed(2)} m)` /* #2622 — a depth clipped at the buffer printed as '333.24174602201447' */}</title></line>
              {/* TASKS.csv #1700 — the grade labels go through the collision pass with the depth and hole labels (they stacked on each
                  other and ran over the elevation axis); unit: #1475 */}
              {labelledAssays.has(row) && floatLabels.push({ key: `grade_${i}`, text: gradeLabelOf(a), /* #2362; gradeText: #2515 */ size: fs(9), fill: "#1a2028", prio: 2, within: [PAD, W - PAD, PAD, H - PAD] /* #2603: inside the plot */, cands: [{ x: bx1 + nx * 3, y: by1 + ny * 3 + 3, anchor: nx >= 0 ? "start" : "end" }, { x: bx1 + nx * 3, y: by1 + ny * 3 + 3 + fs(10), anchor: nx >= 0 ? "start" : "end" }, { x: bx1 + nx * 3, y: by1 + ny * 3 - fs(8), anchor: nx >= 0 ? "start" : "end" }] }) && null}
            </g>
          );
        }
        const p = interpTrace(trace, row.md);
        if (!p) return null;
        return <circle key={i} cx={sx(along(p.x, p.y))} cy={sz(p.z)} r="3.5" fill={row.color} stroke="#ffffff" strokeWidth="0.5"><title>{row.label}</title></circle>;
      })}

      {/* TASKS.csv #3860 — the best intercepts: a bracket beyond the element's bars over the intercept's length, labelled '3.70 m @ 12.3 g/t Au' in the labels' collision pass */}
      {intercepts.map((c, i) => {
        const trace = traceByHole[c.hole_id];
        if (!trace) return null;
        const q1 = interpTrace(trace, c.shownFrom ?? c.from), q2 = interpTrace(trace, c.shownTo ?? c.to); // #5691: the part inside
        if (!q1 || !q2) return null;
        const x1 = sx(along(q1.x, q1.y)), y1 = sz(q1.z), x2 = sx(along(q2.x, q2.y)), y2 = sz(q2.z);
        const [nx0, ny0] = screenNormal(x1, y1, x2, y2), sd = aSide(c.hole_id), nx = nx0 * sd, ny = ny0 * sd; // #4002 — beside its bars
        const idx = points.find((r) => r.assay?.sym === c.sym)?.assay?.idx || 0, off = laneBase(aShift + idx) + BAR_MAX + 3; // aShift: #4002
        const ax0 = x1 + nx * off, ay0 = y1 + ny * off, ax1 = x2 + nx * off, ay1 = y2 + ny * off, mx = (ax0 + ax1) / 2, my = (ay0 + ay1) / 2;
        floatLabels.push({ key: `bi_${i}`, text: c.outside ? `${c.text} (${tr("part outside the section")})` : c.text, size: fs(9), fill: "#1a2028", prio: 2, within: [PAD, W - PAD, PAD, H - PAD], cands: [{ x: mx + nx * 3, y: my + ny * 3 + 3, anchor: nx >= 0 ? "start" : "end" }, { x: mx + nx * 3, y: my + ny * 3 + 3 + fs(10), anchor: nx >= 0 ? "start" : "end" }, { x: mx + nx * 3, y: my + ny * 3 - fs(8), anchor: nx >= 0 ? "start" : "end" }] });
        return <g key={`bi${i}`} stroke="#1a2028" strokeWidth="1.2" fill="none"><line x1={ax0} y1={ay0} x2={ax1} y2={ay1} /><line x1={ax0} y1={ay0} x2={ax0 - nx * 3} y2={ay0 - ny * 3} /><line x1={ax1} y1={ay1} x2={ax1 - nx * 3} y2={ay1 - ny * 3} /><title>{`${c.hole_id} ${+c.from.toFixed(2)}–${+c.to.toFixed(2)} m: ${c.text} (${tr("cut-off")} ${c.cutoff})`}</title></g>;
      })}

      {planes.map((row, i) => {
        const trace = traceByHole[row.hole_id];
        if (!trace) return null;
        const p = interpTrace(trace, row.depth);
        if (!p) return null;
        const cx = sx(along(p.x, p.y)), cy = sz(p.z);
        // TASKS.csv #394 — draw the apparent dip at its ON-SCREEN angle: with vertical exaggeration (or any
        // difference between the horizontal and vertical pixel scales) a 45 deg plane must display steeper
        // (63 deg at 2x). tan(screen) = tan(apparent) x (px per vertical metre / px per horizontal metre).
        const kx = Math.abs(sx(1) - sx(0)) || 1, kz = Math.abs(sz(1) - sz(0)) || 1;
        const len2 = 12;
        // TASKS.csv #1130 — a line through the pick with an arrowhead on its DOWN-DIP end (the lower one on screen)
        const dipLine = (ad, props, key) => {
          const rad = Math.atan(Math.tan((ad * Math.PI) / 180) * (kz / kx));
          const ddx = Math.cos(rad) * len2, ddy = Math.sin(rad) * len2;
          const [tx, ty, bx2, by2] = ddy >= 0 ? [cx + ddx, cy + ddy, cx - ddx, cy - ddy] : [cx - ddx, cy - ddy, cx + ddx, cy + ddy];
          const ux = (tx - bx2) / (2 * len2), uy = (ty - by2) / (2 * len2), ah = 4.5;
          return <g key={key} {...props}><line x1={bx2} y1={by2} x2={tx} y2={ty} /><path d={`M${tx},${ty}L${tx - ux * ah - uy * ah * 0.6},${ty - uy * ah + ux * ah * 0.6}L${tx - ux * ah + uy * ah * 0.6},${ty - uy * ah - ux * ah * 0.6}Z`} fill={props.stroke} stroke="none" /></g>;
        };
        // TASKS.csv #1130 — alpha-only: every possible apparent dip as a faint "penumbra", the most likely one solid
        if (row.fan) {
          return (
            <g key={i} opacity={structOpacity}>
              {row.fan.map((ad, k) => { const r2 = Math.atan(Math.tan((ad * Math.PI) / 180) * (kz / kx)); return <line key={k} x1={cx - Math.cos(r2) * len2} y1={cy - Math.sin(r2) * len2} x2={cx + Math.cos(r2) * len2} y2={cy + Math.sin(r2) * len2} stroke={row.color} strokeWidth="1" opacity="0.18" />; })}
              {dipLine(row.likely, { stroke: row.color, strokeWidth: 2, strokeDasharray: "3 1.5" }, "l")}
              <title>{tr("{label} — alpha {alpha}° only (no beta): the dashed line is the most likely one ({v})", { label: row.label, alpha: Number(row.alpha).toFixed(0), v: row.likelyFrom === "prior" ? tr("nearest the mean of the oriented picks") : tr("middle of the fan: no oriented picks of this type, or none with a preferred orientation") })}</title>
            </g>
          );
        }
        // TASKS.csv #394 — no orientation recorded and no alpha: an open ring, not an invented 45 deg line.
        if (row.apparentDip == null || !Number.isFinite(row.apparentDip)) {
          return <circle key={i} cx={cx} cy={cy} r="4" fill="none" stroke={row.color} strokeWidth="1.5" opacity={structOpacity}><title>{row.inSection ? tr("{label}: parallel to the section, no trace", { label: row.label }) /* #4790 */ : tr("{label} — orientation not recorded", { label: row.label })}</title></circle>;
        }
        const rad = Math.atan(Math.tan((row.apparentDip * Math.PI) / 180) * (kz / kx));
        return <g key={i} opacity={structOpacity}>{dipLine(row.apparentDip, { stroke: row.color, strokeWidth: 2.5 }, "d")}<title>{tr("{label} — apparent dip {v}°{v2}", { label: row.label, v: Math.abs(row.apparentDip).toFixed(0), v2: Math.abs(kz / kx - 1) > 0.01 ? tr(" (drawn at {v}° for the {v2}x vertical exaggeration)", { v: Math.abs((rad * 180) / Math.PI).toFixed(0), v2: (kz / kx).toFixed(1) }) : "" })}</title></g>;
      })}

      {/* User-drawn interpreted contacts (TASKS.csv) — rendered on top of everything else so they're
          always visible while sketching over the drillhole data. */}
      {/* TASKS.csv #519 — the nearest parallel sections' strings, ghosted (projected onto this section) */}
      {(data.ghostStrings || []).map((g) => g.strings.filter((st) => st.points.length > 1).map((st, i) => (
        <g key={`${g.sectionId}_${i}`} opacity="0.4">
          <polyline points={st.points.map((p) => `${sx(p.l)},${sz(p.z)}`).join(" ")} fill="none" stroke={st.color || colors.textMuted} strokeWidth="1.6" strokeDasharray="2 3" />
          {haloBox(`${st.unit} — ${g.sectionName} (${g.offset > 0 ? "+" : ""}${Math.round(inM(g.offset, section))} m)`, sx(st.points[st.points.length - 1].l) + 4, sz(st.points[st.points.length - 1].z), fs(9))}<text x={sx(st.points[st.points.length - 1].l) + 4} y={sz(st.points[st.points.length - 1].z)} fill={st.color || colors.textMuted} fontSize={fs(9)}>{`${st.unit} — ${g.sectionName} (${g.offset > 0 ? "+" : ""}${Math.round(inM(g.offset, section))} m)`}</text>
          {onCopyGhost && <text data-ui-only="1" role="button" tabIndex={0} x={sx(st.points[st.points.length - 1].l) + 4} y={sz(st.points[st.points.length - 1].z) + fs(11)} fill="#1a2028" fontSize={fs(9)} fontWeight="600" textDecoration="underline" style={{ cursor: "pointer" }}
            onClick={(e) => { e.stopPropagation(); onCopyGhost(st); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onCopyGhost(st); } }}>
            {tr("Copy here")}<title>{tr("Copy this string onto this section (same name, kind and vertex order) and edit its vertices")}</title></text>}{/* #1059 */}
        </g>
      )))}
      {contacts.map((c) => (
        <g key={c.id}>
          {/* a wide transparent hit line: clicking it inserts a vertex while this string is being edited */}
          {c.id === editingId && <polyline points={c.points.map((p) => `${sx(p.l)},${sz(p.z)}`).join(" ")} fill="none" stroke="transparent" strokeWidth="10" style={{ cursor: "copy" }} onClick={(e) => insertAt(c, e)} />}
          {c.kind === "outline" /* TASKS.csv #570 — a closed body outline */
            ? <polygon points={c.points.map((p) => `${sx(p.l)},${sz(p.z)}`).join(" ")} fill={c.color} fillOpacity="0.15" stroke={c.color} strokeWidth={c.id === editingId ? 3 : 2.5} pointerEvents="none" />
            : <polyline points={c.points.map((p) => `${sx(p.l)},${sz(p.z)}`).join(" ")} fill="none" stroke={c.color} strokeWidth={c.id === editingId ? 3 : 2.5} strokeDasharray="6 3" pointerEvents="none" />}
          {c.points.map((p, i) => {
            const common = { fill: c.color, stroke: c.id === editingId ? "#1a2028" : "none", strokeWidth: 1 };
            const handlers = c.id === editingId ? {
              style: { cursor: "move" },
              onMouseDown: (e) => { e.stopPropagation(); if (e.altKey) { onEditPoints(c.id, (pts) => deleteVertex(pts, i)); return; } if (e.shiftKey && c.kind === "outline") { onEditPoints(c.id, (pts) => setTieVertex(pts, i)); return; } /* #874 */ dragRef.current = { id: c.id, i }; },
              onClick: (e) => e.stopPropagation(),
            } : {};
            const r = c.id === editingId ? 4.5 : 2.5;
            if (p.tie) return <g key={i}><circle cx={sx(p.l)} cy={sz(p.z)} r={r + 3.5} fill="none" stroke={c.color} strokeWidth="2" pointerEvents="none" /><circle cx={sx(p.l)} cy={sz(p.z)} r={r} {...common} {...handlers}><title>{tr("Tie point: linked to the tie point of this body's outline on the next section")}</title></circle></g>; /* #874 */
            const tip = p.snap ? `${p.hole_id} @ ${Number(p.md).toFixed(2)} m (snapped to ${p.snap === "boundary" ? "the logged contact" : "the trace"})` : "free point";
            pushSnapOffset(p, `c${c.id}_${i}`); // #1231
            return p.snap
              ? <rect key={i} x={sx(p.l) - r} y={sz(p.z) - r} width={2 * r} height={2 * r} {...common} {...handlers}><title>{tip}</title></rect>
              : <circle key={i} cx={sx(p.l)} cy={sz(p.z)} r={r} {...common} {...handlers}><title>{tip}</title></circle>;
          })}
          {haloBox(c.unit, sx(c.points[0].l), sz(c.points[0].z) - 8, fs(10))}<text x={sx(c.points[0].l)} y={sz(c.points[0].z) - 8} fill={c.color} fontSize={fs(10)} fontWeight="600">{c.unit}</text>
        </g>
      ))}
      {/* TASKS.csv #392 — downhole depth ticks (every 50 m, labelled every 100 m) and the end-of-hole depth. #1129: drawn after the structures and contacts, so they are not hidden under them */}
      {holes.map((h, hi) => {
        const trace = h.trace;
        if (!trace?.length) return null;
        const eoh = trace[trace.length - 1].md;
        const marks = [];
        for (let md = 50; show.ticks && md < eoh - 5; md += 50) { // #3968 — Labels: Depth ticks
          const p = interpTrace(trace, md), q = interpTrace(trace, Math.min(eoh, md + 1));
          if (!p || !q) continue;
          const x = sx(along(p.x, p.y)), y = sz(p.z);
          if (!inPlot([x, y])) continue;
          const [nx, ny] = screenNormal(x, y, sx(along(q.x, q.y)), sz(q.z));
          marks.push(<line key={md} x1={x - nx * 3} y1={y - ny * 3} x2={x - nx * 7} y2={y - ny * 7} stroke={colors.textSecondary} strokeWidth="0.8" />);
          if (md % 100 === 0) floatLabels.push({ key: `dm${hi}_${md}`, text: String(md), size: fs(8), fill: "#65717e", prio: 1, cands: [{ x: x - nx * 10, y: y - ny * 10 + 3, anchor: nx >= 0 ? "end" : "start" }, { x: x + nx * (10 + ribbonReach), y: y + ny * (10 + ribbonReach) + 3, anchor: nx >= 0 ? "start" : "end" }] }); // #1134
        }
        const last = trace[trace.length - 1];
        return (
          <g key={`dt${hi}`}>
            {marks}
            {labels.mode !== "end" && labels.mode !== "both" && (() => { const ex = sx(along(last.x, last.y)), ey = sz(last.z); if (inPlot([ex, ey])) floatLabels.push({ key: `eoh${hi}`, text: tr("EOH {v} m", { v: Math.round(eoh) }), size: fs(9), fill: "#1a2028", prio: 2, optional: true /* #1536 */, cands: [{ x: ex, y: ey + fs(11), anchor: "middle" }, { x: ex + 6, y: ey + 3, anchor: "start" }, { x: ex - 6, y: ey + 3, anchor: "end" }, { x: ex, y: ey + fs(22), anchor: "middle" }] }); return null; })()}{/* #823: in the end-of-hole label otherwise; #1134: placed in the final pass */}
          </g>
        );
      })}

      {/* TASKS.csv #395 — the hole being designed */}
      {planPts.length > 0 && (
        <g>
          {planPts.length === 2 && <line x1={sx(planPts[0].l)} y1={sz(planPts[0].z)} x2={sx(planPts[1].l)} y2={sz(planPts[1].z)} stroke={colors.planned} strokeWidth="2" strokeDasharray="6 4" />}
          <circle cx={sx(planPts[0].l)} cy={sz(planPts[0].z)} r="4" fill={colors.planned} stroke="#ffffff" strokeWidth="1.2"><title>{tr("Collar")}</title></circle>
          {planPts[1] && <g><circle cx={sx(planPts[1].l)} cy={sz(planPts[1].z)} r="6" fill="none" stroke={colors.planned} strokeWidth="1.6" /><circle cx={sx(planPts[1].l)} cy={sz(planPts[1].z)} r="1.8" fill={colors.planned} /><title>{tr("Target")}</title></g>}
        </g>
      )}
      {drawing && drawPoints.length > 0 && (
        <g>
          <polyline points={drawPoints.map((p) => `${sx(p.l)},${sz(p.z)}`).join(" ")} fill="none" stroke="#e2a63c" strokeWidth="2" strokeDasharray="4 3" />
          {drawPoints.map((p, i) => (pushSnapOffset(p, `d${i}`), p.snap
            ? <rect key={i} x={sx(p.l) - 3.5} y={sz(p.z) - 3.5} width="7" height="7" fill="#e2a63c" stroke="#1a2028" strokeWidth="1"><title>{`${p.hole_id} @ ${Number(p.md).toFixed(2)} m (${tr("snapped")})`}</title></rect>
            : <circle key={i} cx={sx(p.l)} cy={sz(p.z)} r="3" fill="#e2a63c" stroke="#ffffff" strokeWidth="1" />))}
        </g>
      )}

      {!printing && <CorePhotoSectionMarks holes={holes} toPx={(x, y, z) => [sx(along(x, y)), sz(z)]} inPlot={inPlot} />}{/* TASKS.csv #5296 phase 2 — the camera marks of the holes' core photos; not in an export */}
      {/* TASKS.csv #1134 — Matt: "the planned holes should be on top of everything else": drawn after the ribbons,
          structures and contacts. TASKS.csv #395 — planned holes, dashed. #1010 — with depth ticks (every 50 m, labelled every 100 m, as the drilled
          holes), the planned end depth, and a labelled marker where the hole crosses each visible modelled surface. */}
      {plannedHoles.map((ph, i) => {
        const pts = ph.trace.map((p) => [sx(along(p.x, p.y)), sz(p.z)]);
        const t = ph.trace, hasMd = t.length > 1 && t.every((p) => Number.isFinite(p.md));
        const marks = [];
        if (hasMd) {
          const eoh = t[t.length - 1].md;
          for (let md = 50; show.ticks && md < eoh - 5; md += 50) { // #3968
            const p = interpTrace(t, md), q = interpTrace(t, Math.min(eoh, md + 1));
            if (!p || !q) continue;
            const x = sx(along(p.x, p.y)), y = sz(p.z);
            if (!inPlot([x, y])) continue; // #1396
            const [nx, ny] = screenNormal(x, y, sx(along(q.x, q.y)), sz(q.z));
            marks.push(<line key={`m${md}`} x1={x - nx * 3} y1={y - ny * 3} x2={x - nx * 7} y2={y - ny * 7} stroke={colors.planned} strokeWidth="0.8" />);
            if (md % 100 === 0) floatLabels.push({ key: `pm${i}_${md}`, text: String(md), size: fs(8), fill: colors.planned, prio: 1, cands: [{ x: x - nx * 10, y: y - ny * 10 + 3, anchor: nx >= 0 ? "end" : "start" }, { x: x + nx * 10, y: y + ny * 10 + 3, anchor: nx >= 0 ? "start" : "end" }] }); // #1134
          }
          const last = t[t.length - 1];
          { const ex = sx(along(last.x, last.y)), ey = sz(last.z); if (inPlot([ex, ey])) floatLabels.push({ key: `peoh${i}`, text: tr("planned EOH {v} m", { v: Math.round(eoh) }), size: fs(9), fill: colors.planned, prio: 2, cands: [{ x: ex, y: ey + fs(11), anchor: "middle" }, { x: ex + 6, y: ey + 3, anchor: "start" }, { x: ex - 6, y: ey + 3, anchor: "end" }, { x: ex, y: ey + fs(22), anchor: "middle" }] }); } // #1134
        }
        const labelled = pierceLabelIndices(ph.pierces); // #2705 — each surface's first and last crossing
        (ph.pierces || []).forEach((q, k) => {
          const x = sx(along(q.x, q.y)), y = sz(q.z);
          marks.push(<g key={`p${k}`}><circle cx={x} cy={y} r="3.2" fill="#fff" stroke={colors.planned} strokeWidth="1.4" /><title>{tr("{hole} crosses {surface} at {md} m downhole", { hole: ph.name, surface: q.name, md: q.md.toFixed(1) })}</title></g>);
          if (labelled.has(k) && inPlot([x, y])) floatLabels.push({ key: `pp${i}_${k}`, text: tr("{md} m · {surface}", { md: q.md.toFixed(1), surface: shortSurfaceName(q.name) }), size: fs(9), fill: colors.warnText, weight: 600, prio: 3, cands: [{ x: x + 6, y: y - 4, anchor: "start" }, { x: x - 6, y: y - 4, anchor: "end" }, { x: x + 6, y: y + fs(12), anchor: "start" }, { x: x - 6, y: y + fs(12), anchor: "end" }] }); // #1134
        });
        return (
          <g key={`ph${i}`} data-planned="" clipPath={`url(#${plotClipId})`}>{/* TASKS.csv #5595 — past the end of the line it was drawn on over the frame */}
            <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={colors.planned} strokeWidth={plannedStroke(1.6, ph.width)} strokeDasharray={plannedDash([6, 4], 1.6, ph.width)} /* #4165 */><title>{tr("Planned hole: {name}", { name: ph.name })}</title></polyline>
            {marks}
            {ph.track && (() => { // TASKS.csv #5232 — the projected trace (dotted) and the target ring, in the status colour
              const k = ph.track, tint = { ok: "#3f8f5f", amber: "#c08a3c", red: "#c0392b", passed: "#c0392b" }[k.state] || colors.planned;
              const tgt = k.target, a0 = along(tgt.x, tgt.y), cx = sx(a0), cy = sz(tgt.z);
              return (
                <g>
                  {k.proj.length > 1 && <polyline points={k.proj.map((p) => `${sx(along(p.x, p.y))},${sz(p.z)}`).join(" ")} fill="none" stroke={tint} strokeWidth="1.6" strokeDasharray="2 3" />}
                  {k.tol > 0 && <ellipse cx={cx} cy={cy} rx={Math.abs(sx(a0 + k.tol) - cx)} ry={Math.abs(sz(tgt.z + k.tol) - cy)} fill="none" stroke={tint} strokeWidth="1.4" />}
                </g>
              );
            })()}
          </g>
        );
      })}

      {/* TASKS.csv #823 — hole labels, placed so none overlap (lib/sectionLabels.js), with leader lines; drag one to move it */}
      {labels.mode !== "off" && (() => {
        const items = [];
        const offEnd = (q) => { const l = along(q.x, q.y); return l < minL ? { side: "left", m: Math.round(inM(minL - l, section)) } : l > maxL ? { side: "right", m: Math.round(inM(l - maxL, section)) } : null; };
        const beyondText = (name, off) => !off ? name : off.side === "left" ? tr("{hole} (collar {m} m beyond the left end)", { hole: name, m: off.m }) : tr("{hole} (collar {m} m beyond the right end)", { hole: name, m: off.m });
        holes.forEach((h) => {
          const t = h.trace;
          if (!t?.length) return;
          const first = t[0], last = t[t.length - 1];
          // TASKS.csv #3552 (Fireweed rehearsal, Macpass: TS18-013 collared 103 m past the line's end, drilling back into the slab) — #2979 widened the
          // frame to the holes' in-buffer runs, not to a collar outside the buffer: its name and leader dot were drawn beyond the frame, over the
          // elevation labels, and printed on the Layout sheet. A label is anchored at the first (or last) point of the hole inside the frame; a collar
          // beyond the frame says how far, and a hole with no point inside has no label.
          const at = (q) => [sx(along(q.x, q.y)), sz(q.z)];
          const firstIn = t.find((q) => inPlot(at(q))), lastIn = firstIn ? [...t].reverse().find((q) => inPlot(at(q))) : null;
          if (!firstIn) return;
          const collarOff = firstIn !== first ? offEnd(first) : null;
          const collarText = beyondText(h.hole_id, collarOff);
          if (labels.mode === "collar" || labels.mode === "both") items.push({ key: `${h.hole_id}|collar`, name: h.hole_id, line: h.hole_id, text: collarText, ax: at(firstIn)[0], ay: at(firstIn)[1], dir: -1, color: h.highlighted ? "#c8007a" : "#1a2028" /* #4319 */ });
          if (labels.mode === "end" || labels.mode === "both") items.push({ key: `${h.hole_id}|end`, name: h.hole_id, line: h.hole_id, text: show.eoh ? tr("{hole} · EOH {v} m", { hole: h.hole_id, v: Math.round(last.md ?? 0) }) : h.hole_id /* #3968 */, ax: at(lastIn)[0], ay: at(lastIn)[1], dir: 1, color: h.highlighted ? "#c8007a" : "#1a2028" });
        });
        const frame = [PAD - 0.5, PAD - 0.5, W - PAD + 0.5, H - PAD + 0.5]; // inPlot's
        plannedHoles.forEach((ph) => {
          const t = ph.trace;
          if (!t?.length) return;
          const atEnd = labels.mode === "end";
          // TASKS.csv #5595 — on the part that is drawn, as a drilled hole's name is (#3552): a collar beyond the frame says how far
          const at = (q) => [sx(along(q.x, q.y)), sz(q.z)];
          const shown = visibleEnds(t.map(at), frame);
          if (!shown) return;
          const [px, py] = shown[atEnd ? 1 : 0];
          const text = beyondText(tr("{name} (planned)", { name: ph.name }), atEnd || inPlot(at(t[0])) ? null : offEnd(t[0]));
          items.push({ key: `plan:${ph.name}|${atEnd ? "end" : "collar"}`, name: ph.name, line: `plan:${ph.name}`, text, ax: px, ay: py, dir: atEnd ? 1 : -1, color: colors.planned });
        });
        // TASKS.csv #3139 — names wider than the gap between collars stacked six tiers deep and, with no room left above the collars, ran
        // down into the data: crowded, a collar name stays above its collar and is left out where there is no room (counted, #1536)
        if (collarLabelsCrowded(collarGap, items.filter((it) => it.dir < 0).map((it) => labelWidth(it.text, fs(9))))) items.forEach((it) => { if (it.dir < 0) it.noFlip = true; });
        const fixed = { ...labels.offsets, ...(labelDrag ? { [labelDrag.key]: { dx: labelDrag.dx, dy: labelDrag.dy } } : {}) };
        const color = Object.fromEntries(items.map((it) => [it.key, it.color]));
        const near = placeLabels(items, { fontSize: fs(9), bounds: [PAD, W - PAD] /* #3552: within the frame's width (was the page's: names past either end, over the elevation labels) */, yBounds: [2, totalH - 2], fixed, avoid: axisLabelBoxes, dropCrowded: true, fixedYield: printing /* #2761 */, widthOf: measureLabel(fs(9), textFont) /* #3552 */ });
        const placed = near.length === items.length ? near : [...near, ...namesElsewhere(items, near, { fontSize: fs(9), bounds: [PAD, W - PAD], yBounds: [2, totalH - 2], avoid: axisLabelBoxes, widthOf: measureLabel(fs(9), textFont), lines: holeShapes() })]; // #5940
        namesOutRef.current = namesOut(items, placed);
        leftOutRef.current += items.length - placed.length; // #1536 // the whole drawing: holes run past the plot frame
        holeLabelBoxes = placed; // #1134 — obstacles for the other labels
        return (
          <g>
            {placed.map((b) => {
              const lead = labels.leaders === "always" ? Math.hypot(b.x - b.ax, b.y - b.ay) > 8 : labels.leaders === "auto" && b.leader;
              const [lx, ly] = leaderEnd(b);
              return (
                <g key={b.key} style={{ cursor: drawing ? "crosshair" : labelDrag?.key === b.key ? "grabbing" : "grab" }}
                  onMouseDown={(e) => {
                    if (drawing || e.button !== 0) return;
                    e.stopPropagation(); e.preventDefault();
                    const local = localOf(e);
                    if (!local) return;
                    labelDragRef.current = { key: b.key, ax: b.ax, ay: b.ay, grabDx: local.x - b.x, grabDy: local.y - b.y };
                  }}>
                  {lead && <><line x1={b.ax} y1={b.ay} x2={lx} y2={ly} stroke="#7a8494" strokeWidth="0.7" /><circle cx={b.ax} cy={b.ay} r="1.6" fill="#7a8494" /></>}
                  <rect x={b.x - b.w / 2} y={b.y - b.h + 1} width={b.w} height={b.h + 1} fill="#ffffff" fillOpacity="0.85" />{/* TASKS.csv #3872 — always: the stroked halo it replaces ran under every collar name */}
                  <text x={b.x} y={b.y - 1} fill={color[b.key]} fontSize={fs(9)} fontWeight={color[b.key] === "#c8007a" ? 700 : undefined /* #4319 — a highlighted hole */} textAnchor="middle">{b.text}<title>{tr("Drag to move this label")}</title></text>
                </g>
              );
            })}
          </g>
        );
      })()}
      {/* TASKS.csv #1134 — depth / EOH / offset / planned-hole labels: one collision pass, drawn last (over the ribbons) */}
      <g pointerEvents="none">
        {numberHeads.length > 0 && (() => { // #5356 — numbers beside the holes; after the hole names, before the other labels
          const size = fs(9), chosenAt = Math.max(size, 9 * numberScale);
          const byHole = {};
          numberCols.flat().forEach((l) => l.rows.forEach((r) => { ((byHole[r.hole_id] ||= {})[l.key] ||= []).push(r); }));
          const items = holes.filter((h) => h.trace?.length > 1) /* every hole: a number must not stand across a neighbour, with data or not */.map((h) => {
            const pts = h.trace.map((p) => ({ md: p.md, x: sx(along(p.x, p.y)), y: sz(p.z) }));
            const [nx] = screenNormal(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
            const reach = { "-1": ribbonReach, "1": ribbonReach };
            const barsOn = (s) => { const side = nx * s < 0 ? "-1" : "1"; reach[side] = Math.max(reach[side], laneBase(mLanes + aLanes)); };
            if (mLanes) barsOn(sideOf(h.hole_id));
            if (aLanes) barsOn(aSide(h.hole_id));
            const name = holeLabelBoxes.find((b) => b.key === `${h.hole_id}|collar`);
            return { id: h.hole_id, pts, reach, headBottom: Math.min(pts[0].y, name ? name.y - name.h : pts[0].y) - 3, rows: byHole[h.hole_id] || {} };
          });
          const out = layoutNumbers({ holes: items, left: numberCols[0], right: numberCols[1], size: chosenAt, widthOf: (t) => labelWidth(t, chosenAt), inside: (x, y) => inPlot([x, y]),
            avoid: [...holeLabelBoxes, ...axisLabelBoxes].map((b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: b.y - b.h, y1: b.y })),
            keep: printing && size <= (numberKeep?.current?.size || 0) * 1.05 ? numberKeep.current.ids : null }); // the screen's choice, unless this export's text is larger still
          if (!printing && !(zoom?.k > 1) && numberKeep) numberKeep.current = { ids: new Set(out.items.map((i) => i.id)), size: chosenAt };
          const lost = Object.values(out.leftOut).reduce((s, n) => s + n, 0);
          numbersOutRef.current = lost;
          const box = (x, y, w, key) => <rect key={key} x={x} y={y - size * 0.55} width={w} height={size * 1.1} fill="#ffffff" fillOpacity="0.85" />;
          holeLabelBoxes = [...holeLabelBoxes, ...out.items.map((i) => { const w = labelWidth(i.text, size); return { x: i.anchor === "end" ? i.x - w / 2 : i.x + w / 2, y: i.y + size * 0.55, w, h: size * 1.1 }; })];
          return (
            <g data-section-numbers="" fill="#1a2028" fontSize={size} style={{ pointerEvents: "none" }}>
              {out.headings.map((h) => <text key={`h${h.key}|${h.hole}`} x={h.x + size * 0.35} y={h.y} fill="#55606e" transform={`rotate(-90 ${h.x + size * 0.35} ${h.y})`}>{h.text}</text>)}
              {out.items.map((i) => { const w = labelWidth(i.text, size); return <g key={i.id}>{box(i.anchor === "end" ? i.x - w : i.x, i.y, w)}<text x={i.x} y={i.y + size * 0.35} textAnchor={i.anchor}>{i.text}</text></g>; })}
              {lost > 0 && <text x={PAD} y={subtitleY + subtitleLines.length * fs(12)} fill="#8a6a1f" fontSize={fs(10)}>{numbersOmitted(lost)}</text>}
            </g>
          );
        })()}
        {(() => { const shown = floatLabels.filter((l) => { const k = floatLabelKind(l.key); return !k || show[k]; }) /* #3968 — the kinds turned off are not placed, nor counted as left out */; const rl = resolveLabels(shown, [...holeLabelBoxes, ...axisLabelBoxes], { bounds: [PAD, W - PAD] /* #3552 — the frame's width, not the page's: an EOH / offset tag near a hole's end started left of the frame */, yBounds: [2, totalH - 2], widthOf: floatWidth, strictBounds: true }); leftOutRef.current += shown.filter((l) => l.optional).length - rl.filter((l) => l.optional).length; return rl; })().map((l) => <React.Fragment key={l.key}>{l.leaderFrom && <line x1={l.leaderFrom.x} y1={l.leaderFrom.y} x2={l.x} y2={l.y - l.size / 2} stroke="#7a8494" strokeWidth="0.5" /> /* #1144 — moved off its spot */}{haloBox(l.text, l.x, l.y, l.size, l.anchor, undefined, floatWidth(l.text, l.size))}<text x={l.x} y={l.y} fill={l.fill} fontSize={l.size} fontWeight={l.weight} textAnchor={l.anchor}>{l.text}</text></React.Fragment>)}
      </g>
      </g>{/* #4172 */}
      {/* TASKS.csv #3678 — each bend, with the azimuth of the leg that starts there */}
      {bent && [0, ...bent.bends].map((d, i) => (d >= win.L0 && d <= win.L1) && <g key={`bend${i}`} data-bend="">
        {i > 0 && <line x1={sx(d)} y1={PAD} x2={sx(d)} y2={H - PAD} stroke="#65717e" strokeWidth="1" strokeDasharray="6 4" />}
        <text x={sx(d) + 4} y={PAD + fs(10)} fill="#55606e" fontSize={fs(10)}>{`${String(Math.round(bent.azimuths[i]) % 360).padStart(3, "0")}°`}</text>
      </g>)}
      <text x={fs(16)} y={H / 2} fill="#55606e" fontSize={fs(11)} textAnchor="middle" transform={`rotate(-90 ${fs(16)} ${H / 2})`}>{rlOff ? tr("RL (m)") : tr("Elevation (m)")}</text>
    </svg>
  );
}

function interpTrace(trace, md) {
  for (let i = 0; i < trace.length - 1; i++) {
    if (md >= trace[i].md - 0.01 && md <= trace[i + 1].md + 0.01) {
      const span = trace[i + 1].md - trace[i].md, t = span <= 0 ? 0 : (md - trace[i].md) / span;
      return { x: trace[i].x + (trace[i + 1].x - trace[i].x) * t, y: trace[i].y + (trace[i + 1].y - trace[i].y) * t, z: trace[i].z + (trace[i + 1].z - trace[i].z) * t };
    }
  }
  return trace[trace.length - 1];
}
// Unit normal (in screen space) to the segment p1 -> p2, pointing to its right; (1, 0) for a degenerate one.
function screenNormal(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  return L > 1e-6 ? [-dy / L, dx / L] : [1, 0];
}

// TASKS.csv #393 — round-number ticks (1, 2, 2.5 or 5 x 10^k) covering [min, max], about `count` of them.
function niceTicks(min, max, count) {
  const span = max - min;
  if (!(span > 0)) return [min];
  const raw = span / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out;
}

// TASKS.csv #1373 — a darker shade of a surface's colour for its label (55 % of each channel), so a yellow or pale line's name reads on white
function darker(color) {
  const c = cssRgb(color);
  return c ? `rgb(${c.map((v) => Math.round(v * 0.55)).join(", ")})` : "#1a2028";
}
// TASKS.csv #2523 — the section's key under the drawing: the grouped rows a Layout snapshot carries (#1128), switchable
function SectionKey({ rows, shown, onToggle }) {
  const list = (rows || []).filter((r) => r && (r[1] != null || r[2]?.heading || r[2]?.note)); // note: #4303 (the intercepts' cut-off)
  if (!list.length) return null;
  return (
    <div style={{ marginTop: 8, fontSize: "var(--font-size-sm)", color: "#55606e" }}>
      <button data-btn-own="" type="button" onClick={onToggle} style={{ background: "none", border: "none", padding: 0, color: "#2f6db5", cursor: "pointer", fontSize: "var(--font-size-sm)" }} aria-expanded={shown}>{shown ? tr("Hide the key") : tr("Show the key")}</button>
      {shown && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", marginTop: 4 }} aria-label={tr("Section key")}>
          {list.map(([label, color, opt], i) => (opt?.heading
            ? <span key={i} style={{ flexBasis: "100%", fontWeight: 600, color: "#1a2028", marginTop: i ? 4 : 0 }}>{label}</span>
            : opt?.note ? <span key={i} style={{ fontStyle: "italic" }}>{label}</span>
            : <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 12, height: 10, borderRadius: 2, background: color, border: "1px solid #d9dce1" }} />{label}</span>))}
        </div>
      )}
    </div>
  );
}
// TASKS.csv #1373 — the block models drawn behind the section, keyed below it: classes as swatches, a continuous model as its ramp
// with the low and high values (the same key the snapshot carries to Layout)
function BlockModelKey({ slices }) {
  const shown = (slices || []).filter((vs) => vs.legend);
  if (!shown.length) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", marginTop: 8, fontSize: "var(--font-size-sm)", color: "#55606e" }}>
      {shown.map((vs) => {
        const g = vs.legend;
        return (
          <div key={vs.id} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 600, color: "#1a2028" }}>{g.label || vs.name}</span>
            {g.ramp ? (
              <>
                <span>{g.ramp.minLabel}</span>
                <span title={rampRows(g.ramp).map(([v]) => v).join(" · ")} style={{ width: 120, height: 10, borderRadius: 2, border: "1px solid #d9dce1", background: `linear-gradient(to right, ${g.ramp.colors.join(", ")})` }} />
                <span>{g.ramp.maxLabel}{g.ramp.log ? ` ${tr("(log)")}` : ""}</span>
                {(g.after || []).map(([label, color]) => <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: color, border: "1px solid #d9dce1" }} />{label}</span>)}{/* #5863 */}
              </>
            ) : (g.items || []).slice(0, 12).map(([label, color]) => (
              <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: color, border: "1px solid #d9dce1" }} />{label}</span>
            ))}
            {g.ground && <span style={{ fontStyle: "italic" }}>{g.note}</span>}{/* #5863 */}
            {!g.ramp && (g.items || []).length > 12 && <span>{tr("+{n} more", { n: g.items.length - 12 })}</span>}
          </div>
        );
      })}
    </div>
  );
}
