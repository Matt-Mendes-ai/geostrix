// TASKS.csv #1639 — the Layout's drill-hole location plan (lib/drillPlan.js has the geometry): a white map frame with each hole's
// trace (0.3 mm), a collar symbol (1.6 mm), labels that do not overlap, and, when coloured (by series, a collar field or a grade:
// #2473), a key. North is up.
import React, { useMemo } from "react";
import { drillPlanPlanned, planTraces, traceCaption } from "../lib/drillPlan.js"; // TASKS.csv #2259; planTraces / traceCaption: #3367
import { drillPlanGeometry, placeLabels, drillPlanGrid, drillPlanColouring, colourByKind, emptiestCorner, labelBackdrop, drillPlanShapes, symbolPath, crossPath /* #3375 */, planPoints, wrapKeyText /* #3376 */, bestInterceptGT, bestInterceptRows, interceptLabel, traceBetween /* #3858 */, p90Cutoff, capPlanKey, hiddenEastings, bottomEastings /* #3412 */, applyKeyEdits /* #3415 */ } from "../lib/drillPlan.js"; // capPlanKey: #3026 // best intercept: #2685; // shapes: #2686; // labelBackdrop: #2738; // drillPlanGrid: #2301; colouring: #2473
import { planResultPaths, planResultsChoice, nameWidth, planLines } from "../lib/drillPlan.js"; // TASKS.csv #5705; planLines: #5732
import { placeCaptions, numberAside, scaleBoxAt } from "../lib/planCaptions.js"; // TASKS.csv #6095; scaleBoxAt: #6092
import { frameScaleText } from "../lib/layoutGeometry.js";
import { planInsets, INSET_HEAD, NAME_SPACE } from "../lib/planInset.js";
import { planSectionLines, letterBox, SECTION_INK } from "../lib/planSections.js"; // TASKS.csv #5705
import { resolvedSegments, gradeUnitLabel, computeBestIntercepts } from "../lib/geochem.js"; // TASKS.csv #2473; computeBestIntercepts: #2685
import { assayLegendGroups, legendGroupsToItems } from "../lib/legendGroups.js"; // TASKS.csv #5705
import { excludeQAQC } from "../lib/qaqc.js"; // TASKS.csv #2685 — QC inserts are not intercepts
import { CATEGORICAL_SAFE_COLORS } from "../lib/layers.js";
import { printPx, printPt, colors } from "../lib/theme.js"; // colors.planned: #2259
import { isPlainUnit, toDisplay } from "../lib/displayUnits.js"; // TASKS.csv #3382 — the element's chosen display unit (#3236)
import { sheetTextOf } from "../lib/sheetText.js"; // #6046
import { t as tr, currentLanguage } from "../lib/i18n.js"; // TASKS.csv #2686 — the shape key's circle row
import { across } from "../lib/metreUnits.js"; // TASKS.csv #5592
import { holeVisibilityNow } from "../lib/holeVisibilityShare.js"; // TASKS.csv #3605

import { layoutFontStack } from "../lib/layoutFonts.js"; // TASKS.csv #2144
import { collarSpacing } from "../lib/planDots.js"; // TASKS.csv #3017 — the Maps plan's rule (#2989)
import { planLayerDrawing, PATH_SCALE, T as PATH_T, POINT_PX } from "../lib/planLayers.js"; // TASKS.csv #5247 — the visible map layers and boundaries the Plan map sheet carries
const INK = "#1a2028";
// TASKS.csv #2611 — the categorical palette without its yellow (#F0E442 with a white outline vanished on the white map)
const ON_WHITE = CATEGORICAL_SAFE_COLORS.filter((c) => String(c).toUpperCase() !== "#F0E442");
const MM = 96 / 25.4, MM_PX = MM;

// TASKS.csv #2685 — the best intercept per hole (grade × length) at the plan's own cut-off / dilution / minimum length, cached per assay
// list and rule: a drag of the frame redraws the plan without running the intercepts again
const biCache = new WeakMap();
export function drillPlanBiRule(el, assays, key) {
  const typed = Number(el?.biCutoff);
  // TASKS.csv #5131 (Codex audit 39, GS-468) — the default cut-off is the P90 of the rows the intercepts use (QC inserts, pXRF and rows excluded in QAQC > Totals are out)
  const cutoff = el?.biCutoff !== "" && el?.biCutoff != null && Number.isFinite(typed) ? typed : p90Cutoff((assays?.length ? excludeQAQC(assays) : []).map((a) => a.values?.[key]));
  const dilution = Number.isFinite(Number(el?.biDilution)) && el?.biDilution !== "" && el?.biDilution != null ? Number(el.biDilution) : 2; // computeBestIntercepts' own default
  const minLength = Number.isFinite(Number(el?.biMinLength)) && el?.biMinLength !== "" && el?.biMinLength != null ? Number(el.biMinLength) : 0;
  return { cutoff, dilution, minLength, defaulted: !(el?.biCutoff !== "" && el?.biCutoff != null && Number.isFinite(typed)) };
}
function bestInterceptInput(el, assays, key, unit, units) {
  const r = drillPlanBiRule(el, assays, key);
  if (r.cutoff == null) return { perHole: new Map(), biRows: new Map(), biRule: "" };
  const ck = `${key}|${unit}|${r.cutoff}|${r.dilution}|${r.minLength}`;
  let m = biCache.get(assays);
  if (!m) biCache.set(assays, (m = new Map()));
  const eligible = excludeQAQC(assays); // #5131 — one eligible set for the cut-off, the intercepts and the assayed status
  if (!m.has(ck)) { const comps = computeBestIntercepts(eligible, key, unit, units, { cutoff: r.cutoff, maxInternalDilution: r.dilution, minLength: r.minLength }); m.set(ck, { gt: bestInterceptGT(comps), rows: bestInterceptRows(comps) /* #3858 */ }); }
  const u = gradeUnitLabel(key, unit);
  return { perHole: m.get(ck).gt, biRows: m.get(ck).rows, biRule: `cut-off ${r.cutoff} ${u}${r.defaulted ? " (the P90)" : ""}, at most ${r.dilution} m internal dilution${r.minLength ? `, at least ${r.minLength} m` : ""}`, assayed: assayedHoles(resolvedSegments(eligible, key, unit, units)) /* #3375; #5131 — eligible rows only */ };
}
const unitsOf = (assayElements) => Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit || "ppm"]));
// TASKS.csv #3375 — the holes with a result for the element (kept per segment list): the others were never assayed for it
const assayedCache = new WeakMap();
function assayedHoles(segs) {
  if (!segs) return new Set();
  let s = assayedCache.get(segs);
  if (!s) { s = new Set(); for (const g of segs) if (Number.isFinite(Number(g.value))) s.add(String(g.hole_id ?? "")); assayedCache.set(segs, s); }
  return s;
}

// TASKS.csv #2473 — the resolved assay segments and unit label a grade colouring needs (resolvedSegments is cached per assay list)
// displayUnits (TASKS.csv #3382): project.displayUnits, the unit an element is shown in (#3236, Best intercepts / Grade stats 'Show in'): a
// copper plan's key read '1,531,044 – 2,046,822 m × ppm' (153 – 205 m × %). Values and the cut-off are given in it; classes are unchanged.
const shownSegCache = new WeakMap();
export function drillPlanGradeInput(el, assays, assayElements, displayUnits = null) {
  const { kind, key } = colourByKind(el?.colourBy);
  if ((kind !== "max" && kind !== "gt" && kind !== "bi") || !key || !assays?.length) return { segs: null, unit: "" };
  const units = Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit || "ppm"]));
  const unit = units[key] || "ppm";
  const chosen = displayUnits?.[key], shown = isPlainUnit(unit) && isPlainUnit(chosen) && chosen !== unit ? chosen : null;
  const conv = (v) => (shown ? toDisplay(v, unit, shown) : v);
  if (kind === "bi") {
    const r = bestInterceptInput(el, assays, key, unit, units);
    if (!shown) return { ...r, unit: gradeUnitLabel(key, unit) }; // #2685
    return { ...r, perHole: new Map([...(r.perHole || new Map())].map(([id, v]) => [id, conv(v)])), biRows: new Map([...(r.biRows || new Map())].map(([id, row]) => [id, { ...row, grade: conv(row.grade) }])) /* #3858 */, biRule: shownCutoffRule(r.biRule, unit, shown, key), unit: gradeUnitLabel(key, shown) };
  }
  const segs = resolvedSegments(excludeQAQC(assays), key, unit, units); // TASKS.csv #5156 — the same eligible rows as the best intercept (#5131): no pXRF, QC inserts or rows excluded in QAQC > Totals
  if (!shown || !segs) return { segs, unit: gradeUnitLabel(key, unit) };
  let byUnit = shownSegCache.get(segs);
  if (!byUnit) shownSegCache.set(segs, (byUnit = new Map()));
  if (!byUnit.has(shown)) byUnit.set(shown, segs.map((s) => ({ ...s, value: conv(Number(s.value)) })));
  return { segs: byUnit.get(shown), unit: gradeUnitLabel(key, shown) };
}
// the best-intercept rule's cut-off in the display unit ('cut-off 7000 ppm (the P90)' -> 'cut-off 0.7 % (the P90)'); the rest as it is
function shownCutoffRule(rule, unit, shown, key) {
  const from = gradeUnitLabel(key, unit), to = gradeUnitLabel(key, shown);
  return String(rule || "").replace(/^cut-off ([-\d.]+) (\S+)/, (m, v, u) => (u === from ? `cut-off ${+toDisplay(Number(v), unit, shown).toPrecision(6)} ${to}` : m));
}

// traces (#3367): planTraces' Map, the surveyed holes' plan paths; method: the project's desurvey method (for the caption)
export function drillPlanDrawing(el, collars, assays = null, assayElements = null, plannedHoles = null, traces = null, method = null, displayUnits = null, sections = null, gridCaption = "") { // displayUnits: #3382; gridCaption: #6095
  const g = drillPlanGeometry(el, collars, traces);
  const planned = drillPlanPlanned(el, plannedHoles); // TASKS.csv #2259 — dashed, in the planned colour, labelled '(planned)'
  const plannedKey = planned.length ? [{ label: tr("Planned hole") }] : [];
  const gradeIn = drillPlanGradeInput(el, assays, assayElements, displayUnits);
  const colouringRaw = drillPlanColouring(el, g.holes, collars, { ...gradeIn, palette: ON_WHITE, ink: INK });
  // TASKS.csv #3858 — 'Label with: the id and its best intercept' ('DH-23-001 3.70 m @ 12.3 g/t Au'), and the intercept marked on the trace; only with
  // 'Colour the holes by: best intercept', whose rule (cut-off, dilution, minimum) the colour key states
  const biKey = colourByKind(el.colourBy).kind === "bi" ? colourByKind(el.colourBy).key : null;
  const biRows = biKey && el.labelWith === "bi" ? gradeIn.biRows || new Map() : null;
  const labelText = (id) => { const row = biRows?.get(id); return row ? `${id} ${interceptLabel(row, gradeIn.unit, biKey)}` : id; };
  const marks = biRows ? g.holes.map((hh) => ({ id: hh.id, pts: biRows.has(hh.id) ? traceBetween(hh, biRows.get(hh.id).from, biRows.get(hh.id).to) : [] })).filter((m) => m.pts.length > 1) : [];
  const colouring0 = applyKeyEdits(colouringRaw, el.keyEdits); // TASKS.csv #3415 — the key's lines as the user worded them
  const shapes = drillPlanShapes(collars, el.shapeBy, g.holes.map((hh) => hh.id)); // #2686 — a symbol shape by a collar field
  const shapeKey = shapes.key.map((k) => ({ ...k, label: `${el.shapeBy}: ${k.shape === "circle" ? (k.label === "not recorded" ? tr("not recorded") : tr("other / not recorded")) : k.label}` }));
  const fontPx = printPx(el.fontPt || printPt.caption);
  // TASKS.csv #3026 — a key of 125 series ran 1,672 px down an 800 px frame: it lists the rows the frame holds and says how many it left out
  const colouring = { ...colouring0, key: capPlanKey(colouring0.key, { frameH: g.h, rowPx: fontPx + 4, keyLines: [colouring0.title, colouring0.note].filter(Boolean).length, extra: shapeKey.length, moreLabel: (n) => tr("+ {n} more, not listed", { n }) }) };
  const f = String(el.labelFilter || "").trim().toLowerCase();
  const toLabel = el.labels === "none" ? [] : [...g.holes, ...planned].filter((hh) => hh.inside && (!f || hh.id.toLowerCase().includes(f))).map((hh) => ({ id: hh.planned ? tr("{name} (planned)", { name: hh.id }) : labelText(hh.id), hole: hh.id, x: hh.ax, y: hh.ay, dx: hh.bx - hh.ax, dy: hh.by - hh.ay })); // planned: #2259; dx, dy: #5732
  // the key's box (top left), which no hole label may run under (#2473)
  const framed = el.framed === 2; // #5705 — the sheet's box holds the key and the notes: nothing of either over the map
  const keyRows = colouring.key.length + shapeKey.length + plannedKey.length; // #2686 — the shapes listed under the colours; #2259 — then the planned hole
  // TASKS.csv #3376 (review #3195) — the title and note wrap to min(45 % of the frame, 70 mm) (the note set a 503 px key in a 480 px frame,
  // over a hole and every easting label); the corner is chosen by the holes' traces as well as their collars, and when every corner still
  // holds a hole the key's text goes one size down. under: the holes it still covers, for the sidebar.
  const maxKeyW = Math.max(150, Math.min(g.w * 0.45, 70 * MM_PX));
  const keyAt = (fp) => {
    const titleLines = wrapKeyText(colouring.title, maxKeyW - 16, fp * 0.56), noteLines = wrapKeyText(colouring.note, maxKeyW - 16, (fp - 1) * 0.5);
    const lines = [...titleLines, ...noteLines], row = fp + 4;
    return { x: 6, y: 6, lines, bold: titleLines.length, row, fontPx: fp,
      w: Math.max(0, ...[...colouring.key, ...shapeKey, ...plannedKey].map((k) => k.label.length * fp * 0.56 + 26), ...lines.map((t, i) => t.length * (i < titleLines.length ? fp * 0.56 : (fp - 1) * 0.5) + 16)),
      h: (lines.length + keyRows) * row + 6 };
  };
  let keyBox = null;
  const scaleText = el.scaleCaption ? frameScaleText({ ...el, type: "drillplan" }) : null, scaleBox = scaleText ? scaleBoxAt(scaleText, { h: g.h, fontPx: printPx(printPt.small), family: el.fontFamily }) : null; // #6092
  if (keyRows && !framed) {
    const pts = planPoints([...g.holes, ...planned]);
    // TASKS.csv #3864 — the key's bottom-right corner stops above the plan's own captions: the traces line and the room for the unlabelled-holes note (#3858), at the captions' size
    const capFont = Math.max(6, fontPx - 1), capLines = (traceCaption({ surveyed: g.holes.filter((hh) => hh.bent).length, one: g.holes.filter((hh) => hh.surveyed && !hh.bent).length /* #4299 */, straight: g.holes.filter((hh) => !hh.surveyed).length, planned: planned.length, plannedDeviated: planned.filter((hh) => hh.deviated).length, method }) ? 1 : 0) + 1;
    const bottomClear = Math.ceil(GRID_INSET + capLines * (capFont + 4) + capFont + 2);
    const place = (b) => ({ ...b, ...emptiestCorner([...g.holes, ...planned], g.w, g.h, b.w, b.h, pts, { bottomClear, leftClear: scaleBox ? g.h - scaleBox.y0 + 6 : 6 }) });
    keyBox = place(keyAt(fontPx));
    if (keyBox.under > 0 && fontPx > printPx(5)) { const small = place(keyAt(Math.max(printPx(5), fontPx - 1.5))); if (small.under < keyBox.under) keyBox = small; }
  }
  // TASKS.csv #2611 — labels keep off the other holes' collars as well as each other
  const r = (el.collarMm || 0.8) * MM_PX + 1;
  const collarBoxes = [...g.holes, ...planned].filter((hh) => hh.inside).map((hh) => ({ x0: hh.ax - r, y0: hh.ay - r, x1: hh.ax + r, y1: hh.ay + r }));
  // TASKS.csv #5705 — the project's section lines on a framed plan: their letters are placed first, clear of collars and grid numbers, and names keep off them
  const drawnLines = planLines([...g.holes, ...planned]); // #5732
  const sectionLines = framed ? planSectionLines(sections, el, [...collarBoxes, ...gridNumberBoxes(el, fontPx), ...(scaleBox ? [scaleBox] : [])], drawnLines) : [], letterBoxes = sectionLines.flatMap((s) => s.letters.map(letterBox));
  const labelAvoid = [...(keyBox ? [{ x0: keyBox.x, y0: keyBox.y, x1: keyBox.x + keyBox.w, y1: keyBox.y + keyBox.h }] : []), ...(scaleBox ? [scaleBox] : []), ...letterBoxes, ...collarBoxes];
  const placeOpts = { fontPx, w: g.w, h: g.h, leaders: el.labels !== "room" /* #3858 — 'Only holes with room beside the collar' keeps the old rule */, ...(framed ? { widthOf: nameWidth, space: NAME_SPACE, maxLeader: 12 * MM_PX } /* #5705 — names never touch; #5732: a leader of 12 mm at most */ : null), lines: drawnLines, lineRoom: el.results ? 2.3 : 0.8 /* #5732 — no name over a trace or the results on it */ };
  let labels = placeLabels(toLabel, { ...placeOpts, avoid: labelAvoid });
  // TASKS.csv #5705 — drilling too crowded to name is drawn again, larger, in room the map has free (lib/planInset.js)
  let insets = [];
  if (framed && el.labels !== "none") {
    const ticks = drillPlanGrid(el), keepOut = ticks ? [{ x0: 0, y0: 0, x1: g.w, y1: fontPx + 10 }, { x0: 0, y0: 0, x1: GRID_INSET + ticks.ys.reduce((m, t) => Math.max(m, t.label.length), 0) * fontPx * 0.55 + 6, y1: g.h }] : [];
    keepOut.push(...letterBoxes, ...(scaleBox ? [scaleBox] : [])); // an inset covers no letter, nor the scale
    ({ insets, labels } = planInsets({ holes: [...g.holes, ...planned], w: g.w, h: g.h, scale: el.scale, fontPx, r: Math.max(r, 1.35 * MM + 1) /* an inset's collars are drawn full size */, toLabel, labels, keepOut, lines: sectionLines, traces: drawnLines, lineRoom: placeOpts.lineRoom, maxLeader: placeOpts.maxLeader, markAvoid: [...labelAvoid, ...gridNumberBoxes(el, fontPx)], place: (boxes, points) => placeLabels(points, { ...placeOpts, avoid: [...labelAvoid, ...boxes] }) }));
  }
  // TASKS.csv #3367 — the sheet says how the traces were drawn: along the surveys, straight, or both
  const caption = traceCaption({ surveyed: g.holes.filter((hh) => hh.bent).length, one: g.holes.filter((hh) => hh.surveyed && !hh.bent).length /* #4299 */, straight: g.holes.filter((hh) => !hh.surveyed).length, planned: planned.length, plannedDeviated: planned.filter((hh) => hh.deviated).length /* #3602 */, method }, sheetTextOf(el));
  const keyOriginal = { title: colouringRaw.title || "", note: colouringRaw.note || "", rows: (colouringRaw.key || []).map((k) => k.label) }; // #3415 — the plan's own wording, for the sidebar's boxes
  // TASKS.csv #3858 — the holes left with no label are named on the sheet (the count was in the panel only): at most six ids, then how many more. The note,
  // the trace caption and the grid's are one block (#6095, lib/planCaptions.js), and the labels are placed again clear of it
  const noteOf = (lb) => { const ids = lb.missed.map((t) => toLabel.find((q) => q.id === t)?.hole || t); return ids.length ? sheetTextOf(el)("{n} hole(s) without a label: {ids}", { n: ids.length, ids: `${ids.slice(0, 6).join(", ")}${ids.length > 6 ? `, ${sheetTextOf(el)("+{n} more", { n: ids.length - 6 })}` : ""}` }) : ""; };
  let notes = null;
  if (!framed) {
    const grid = drillPlanGrid(el), gridText = grid ? `Grid ${across(grid.spacing.toLocaleString("en-US")) /* #5592: the grid is in the map's unit */}` : "", gf = Math.max(6, fontPx - 1), bare = labels;
    ({ labels, notes } = placeCaptions((lb) => [noteOf(lb), caption, gridText && gridCaption ? `${gridText}, ${gridCaption}` : gridText], (boxes) => (boxes.length ? placeLabels(toLabel, { ...placeOpts, avoid: [...labelAvoid, ...boxes] }) : bare), {
      w: g.w, h: g.h, fontPx: gf, minPx: Math.min(gf, printPx(5)), family: el.fontFamily, holes: [...g.holes, ...planned], r, numbers: gridNumberBoxes(el, fontPx), taken: [...(keyBox ? [{ x0: keyBox.x, y0: keyBox.y, x1: keyBox.x + keyBox.w, y1: keyBox.y + keyBox.h }] : []), ...(scaleBox ? [scaleBox] : [])], inset: GRID_INSET, corner: scaleBox,
    }));
  }
  const unlabelledNote = noteOf(labels);
  // TASKS.csv #5705 — a framed plan's results along its traces, from the rows the grade colouring uses
  const resultSegs = el.results && assays?.length ? resolvedSegments(excludeQAQC(assays), el.results.sym, unitsOf(assayElements)[el.results.sym] || "ppm", unitsOf(assayElements)) : null;
  const results = planResultPaths(el.results, g.holes, resultSegs);
  return { ...g, insets, results, sectionLines, planned, plannedKey, caption, colouring, shapes, shapeKey, fontPx, labels, labelled: toLabel.length, keyBox, keyOriginal, marks, notes, scaleBox, unlabelledNote, biLabels: !!biRows };
}

// the boxes of the grid's numbers along the top and left edges, which a section's letter keeps off
function gridNumberBoxes(el, fontPx) {
  const grid = drillPlanGrid(el), gf = Math.max(6, fontPx - 1);
  const box = (axis) => (t) => { const p = gridLabelPlace(t, axis, gf, el.w || 600, el.h || 400), b = labelBackdrop(t.label, p.x, p.y, gf, p.anchor); return { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }; };
  return grid ? [...grid.xs.map(box("x")), ...grid.ys.map(box("y"))] : [];
}

// TASKS.csv #3182 (#3028 (8), review #2876) — the grid caption and the first northing label touched the frame ('...(EPSG:28350' looked cut): a
// northing label whose text would rise past the top edge sits below its line, an easting label that would run off the right edge ends at
// its line, and the caption keeps GRID_INSET px from the corner. t: drillPlanGrid's { px, label }; axis "x" (eastings) or "y" (northings)
export const GRID_INSET = 6;
export function gridLabelPlace(t, axis, fontPx, w, h) {
  const width = String(t.label).length * fontPx * 0.55;
  if (axis === "y") return { x: GRID_INSET, y: t.px - 2 - fontPx < GRID_INSET ? Math.min(h - GRID_INSET, t.px + fontPx + 1) : t.px - 2, anchor: "start" };
  return t.px + 2 + width > w - GRID_INSET ? { x: t.px - 2, y: fontPx + GRID_INSET - 2, anchor: "end" } : { x: t.px + 2, y: fontPx + GRID_INSET - 2, anchor: "start" };
}

// gridCaption (#2301): what the grid's numbers are ('local mine grid', the CRS name), from the page
export default function DrillPlanElement({ el, collars, gridCaption = "", assays = null, assayElements = null, plannedHoles = null, survey = null, desurveyMethod = null, displayUnits = null, mapLayers = null, boundaries = null /* #5247 */, sectionSource = null /* #5705 */ }) { // plannedHoles: #2259; survey / desurveyMethod: #3367; displayUnits: #3382
  const FONT = layoutFontStack(el?.fontFamily); // TASKS.csv #2144 — the element's typeface (none: Exo 2)
  const d = useMemo(() => planDrawingOf(el, collars, assays, assayElements, plannedHoles, survey, desurveyMethod, displayUnits, sectionSource, gridCaption), [el, collars, assays, assayElements, plannedHoles, survey, desurveyMethod, displayUnits, sectionSource, gridCaption, across("")]); // traces: #3367
  const grid = useMemo(() => drillPlanGrid(el), [el]);
  // TASKS.csv #5247 — only a sheet that listed layers in its legend (el.layers, set by the Plan map sheet) draws them, and only those still visible: vector paths, one per class, under the grid and the holes
  const layerDrawing = useMemo(() => (el.layers && (mapLayers?.length || boundaries?.length) ? planLayerDrawing({ mapLayers, boundaries, ids: el.layers, el }) : []), [el.layers, el.w, el.h, el.scale, el.centre?.x, el.centre?.y, mapLayers, boundaries]);
  // TASKS.csv #3599 (Fireweed rehearsal) — a hole never assayed and an assayed hole below the cut-off were both a plain black trace the key did not list:
  // a reader took the black line through the zone as 'tested, nothing'. Never assayed: a dashed grey trace; assayed, nothing at the cut-off: a solid grey one;
  // the key lines say so. A graded hole keeps its class colour.
  const traceInk = (s) => (s.cross ? "#8a8f98" : s.hollow ? "#5f6670" : s.colour);
  const line = 0.3 * MM, { colouring, keyBox } = d; // keyBox: placed in drillPlanDrawing (#2611)
  const styles = useMemo(() => new Map(d.holes.map((hh) => [hh.id, d.colouring.styleOf(hh.id, hh.series)])), [d]);
  // TASKS.csv #3017 (review #2876, WA iron) — at 1:100,000 holes 25 m apart are 0.9 px apart: each collar's white outline painted over the one
  // before and the drilled blocks printed as pale blotches. Maps' rule (lib/planDots.js, #2989): a symbol no wider than 0.8 of the holes'
  // spacing on the sheet (at least 0.75 px), its outline only when they are 6 px apart or more, and a no-value ring left unfilled when dense
  const dense = useMemo(() => {
    const gap = collarSpacing(d.holes.filter((hh) => hh.inside).map((hh) => ({ x: hh.ax, y: hh.ay })));
    // #3599 (reopened round 3: 'collar symbols are 0.7 mm dots') — a symbol keeps a printable 0.5 mm radius (1 mm across) unless the holes are under 1.5 px apart (#3017's blotches at 1:100,000)
    return { halo: !(gap < 6), cap: gap > 0 ? Math.max(0.75, 0.4 * gap, gap >= 1.5 ? 0.5 * MM : 0) : Infinity };
  }, [d]);
  const rOf = (s, den = dense) => Math.min(s.rMm * MM, den.cap);
  const styleFor = (hh) => styles.get(hh.id) || d.colouring.styleOf(hh.id, hh.series);
  // #5705 — a framed plan writes its lines to a tenth of a px: fifteen figures a number were a quarter of the time of a 559-hole sheet
  const pointsOf = (path) => path.map(el.framed === 2 ? ([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}` : ([x, y]) => `${x},${y}`).join(" ");
  const traceOf = (hh) => (hh.path /* #3367 — along the survey */
    ? <polyline key={`t${hh.id}`} points={pointsOf(hh.path)} fill="none" stroke={traceInk(styles.get(hh.id))} strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={styles.get(hh.id).cross ? `${3 * line} ${2 * line}` : undefined} />
    : <line key={`t${hh.id}`} x1={hh.ax} y1={hh.ay} x2={hh.bx} y2={hh.by} stroke={traceInk(styles.get(hh.id))} strokeWidth={line} strokeLinecap="round" strokeDasharray={styles.get(hh.id).cross ? `${3 * line} ${2 * line}` : undefined} />);
  const collarOf = (hh, den = dense) => {
    const s = styleFor(hh), r = rOf(s, den), path = symbolPath(d.shapes.shapeOf(hh.id), hh.ax, hh.ay, r); /* #2686; r: #3017 */
    const hollowFill = den.halo ? "#ffffff" : "none";
    return path
      ? <g key={`c${hh.id}`}><path d={path} fill={s.hollow ? hollowFill : s.colour} stroke={s.hollow ? s.colour : den.halo ? "#ffffff" : "none"} strokeWidth={s.hollow ? 0.9 : 0.6} />{s.cross && <path d={crossPath(hh.ax, hh.ay, r)} stroke={s.colour} strokeWidth={0.8} fill="none" /> /* #3375 */}</g>
      : s.cross /* #3375 — not assayed: a crossed ring */
        ? <g key={`c${hh.id}`}><circle cx={hh.ax} cy={hh.ay} r={r} fill={hollowFill} stroke={s.colour} strokeWidth={0.9} /><path d={crossPath(hh.ax, hh.ay, r)} stroke={s.colour} strokeWidth={0.8} fill="none" /></g>
        : s.hollow
          ? <circle key={`c${hh.id}`} cx={hh.ax} cy={hh.ay} r={r} fill={hollowFill} stroke={s.colour} strokeWidth={0.9} />
          : <circle key={`c${hh.id}`} cx={hh.ax} cy={hh.ay} r={r} fill={s.colour} stroke={den.halo ? "#ffffff" : "none"} strokeWidth={0.6} />;
  };
  const plannedTraceOf = (hh) => (hh.path /* TASKS.csv #5128 — a planned hole with lift / drift along its planned trace, as the caption says */
    ? <polyline key={`pt${hh.id}`} points={pointsOf(hh.path)} fill="none" stroke={colors.planned} strokeWidth={line} strokeLinejoin="round" strokeDasharray={`${0.9 * MM} ${0.6 * MM}`} />
    : <line key={`pt${hh.id}`} x1={hh.ax} y1={hh.ay} x2={hh.bx} y2={hh.by} stroke={colors.planned} strokeWidth={line} strokeDasharray={`${0.9 * MM} ${0.6 * MM}`} />);
  const plannedRing = (hh) => <circle key={`pc${hh.id}`} cx={hh.ax} cy={hh.ay} r={(el.collarMm || 0.8) * MM} fill="#ffffff" stroke={colors.planned} strokeWidth={0.9} />;
  // #5705 — section lines under the holes, their letters over everything
  const sectionsOf = (lines) => lines.map((s) => <polyline key={`sl${s.letter}`} points={pointsOf(s.pts)} fill="none" stroke={SECTION_INK} strokeWidth={1.1} strokeDasharray="7 3" data-plan-section />);
  const lettersOf = (lines) => lines.flatMap((s) => s.letters).map((l) => { const b = letterBox(l); return <g key={`sx${l.text}`} data-plan-letter><rect x={b.x0 + 1} y={b.y0 + 1} width={b.x1 - b.x0 - 2} height={b.y1 - b.y0 - 2} fill="#ffffff" fillOpacity="0.9" /><text x={l.x} y={l.y + 4} textAnchor="middle" fontSize={d.fontPx + 2} fontWeight="700" fill={SECTION_INK} fontFamily={FONT}>{l.text}</text></g>; });
  const marksOf = (results, z = 1) => results.map((r) => <path key={`r${r.colour}`} d={r.d} fill="none" stroke={r.colour} strokeWidth={(4 * line) / z} strokeLinecap="butt" strokeLinejoin="round" data-plan-result />);
  const leadersOf = (placed) => placed.filter((l) => l.leader).map((l) => <line key={`ld${l.id}`} x1={l.leader.x1} y1={l.leader.y1} x2={l.leader.x2} y2={l.leader.y2} stroke="#55606e" strokeWidth={0.6} />);
  const backdropOf = (l) => { // #5705 — as wide as the name itself on a framed plan
    const b = labelBackdrop(l.id, l.x, l.y, d.fontPx, l.anchor);
    if (el.framed !== 2) return b;
    const w = nameWidth(l.id, d.fontPx) + 2;
    return { ...b, w, x: l.anchor === "end" ? l.x - w + 1 : l.anchor === "middle" ? l.x - w / 2 : l.x - 1 };
  };
  const namesOf = (placed) => placed.map((l) => { const b = backdropOf(l); return <g key={`l${l.id}`}><rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#ffffff" fillOpacity="0.85" /><text x={l.x} y={l.y} textAnchor={l.anchor} fontSize={d.fontPx} fill={INK} fontFamily={FONT}>{l.id}</text></g>; });
  // TASKS.csv #5705 — an inset: its holes drawn larger, with every collar at full size, and on the map the outline of what it shows
  const roomy = { halo: true, cap: Infinity };
  // the outlines first, so none lies over another inset
  const windowOf = (ins, i) => (
    <g key={`win${i}`}>
      <rect x={ins.win.x} y={ins.win.y} width={ins.win.w} height={ins.win.h} fill="none" stroke={INK} strokeWidth={0.8} strokeDasharray="4 3" data-plan-window />
      {ins.mark && <text x={(ins.mark.x0 + ins.mark.x1) / 2} y={ins.mark.y1 - 3} textAnchor="middle" fontSize={d.fontPx + 2} fill={INK} fontFamily={FONT} data-window-mark>{"①②"[i]}</text>}
    </g>
  );
  const insetOf = (ins, i) => {
    const { rect } = ins, mark = d.insets.length > 1 ? "①②"[i] : "", clip = `dp_${el.id}_in${i}`, drilled = ins.holes.filter((hh) => !hh.planned), later = ins.holes.filter((hh) => hh.planned);
    return (
      <g key={`in${i}`}>
        <g transform={`translate(${rect.x},${rect.y})`} data-plan-inset>
          <clipPath id={clip}><rect x="0" y="0" width={rect.w} height={rect.h} /></clipPath>
          <rect x="0" y="0" width={rect.w} height={rect.h} fill="#ffffff" />
          <g clipPath={`url(#${clip})`}>
            {sectionsOf(ins.sections)}
            {drilled.map(traceOf)}
            {d.results.length > 0 && <g transform={`translate(${-ins.win.x * ins.z},${INSET_HEAD - ins.win.y * ins.z}) scale(${ins.z})`}>{marksOf(d.results, ins.z)}</g> /* the map's marks, larger */}
            {drilled.filter((hh) => hh.inside).map((hh) => collarOf(hh, roomy))}
            {later.map(plannedTraceOf)}
            {later.filter((hh) => hh.inside).map(plannedRing)}
            {leadersOf(ins.labels)}
            {namesOf(ins.labels)}
            {lettersOf(ins.sections)}
          </g>
          <rect x="0" y="0" width={rect.w} height={rect.h} fill="none" stroke={INK} strokeWidth={1} />
          <text x="5" y={INSET_HEAD - 5} fontSize={d.fontPx + 2} fontWeight="700" fill={INK} fontFamily={FONT}>{`${mark ? `${mark} ` : ""}1 : ${ins.scale.toLocaleString("en-US")}`}</text>
        </g>
      </g>
    );
  };
  return (
    <svg width={d.w} height={d.h} style={{ display: "block", background: "#ffffff" }} aria-label={tr("Drill plan")}>
      <defs><clipPath id={`dp_${el.id}`}><rect x="0" y="0" width={d.w} height={d.h} /></clipPath></defs>
      <g clipPath={`url(#dp_${el.id})`}>
        {layerDrawing.length > 0 && <g transform={`scale(${PATH_SCALE})`} data-plan-layers>{layerDrawing.map((p, i) => p.kind === "fill"
          ? <path key={i} d={p.d} fill={p.colour} fillOpacity={p.opacity} stroke={p.edge || "none"} strokeWidth={p.width * PATH_T} strokeLinejoin="round" />
          : <path key={i} d={p.d} fill="none" stroke={p.colour} strokeOpacity={p.opacity} strokeWidth={(p.kind === "point" ? POINT_PX : p.width) * PATH_T} strokeLinecap="round" strokeLinejoin="round" />)}</g>}{/* #5247 — d is in tenths of a px */}
        {grid && <g stroke="#d5dae1" strokeWidth={0.6}>{grid.xs.map((t) => <line key={`gx${t.px}`} x1={t.px} y1={0} x2={t.px} y2={d.h} />)}{grid.ys.map((t) => <line key={`gy${t.px}`} x1={0} y1={t.px} x2={d.w} y2={t.px} />)}</g>}{/* #2301 */}
        {grid && (() => { /* #2738 — a white box behind each label, not a stroked halo (one text per label in the PDF) */
          const gf = Math.max(6, d.fontPx - 1);
          const boxed = (key, text, x, y, anchor = "start") => { const b = labelBackdrop(text, x, y, gf, anchor); return <g key={key}><rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#ffffff" fillOpacity="0.85" /><text x={x} y={y} textAnchor={anchor}>{text}</text></g>; };
          // TASKS.csv #3412 — the eastings the key hides along the top are labelled along the bottom edge, clear of the captions
          const hidden = hiddenEastings(grid.xs, keyBox, d.fontPx), hiddenPx = new Set(hidden.map((t) => t.px));
          const nameBoxes = d.labels.placed.map((l) => { const b = labelBackdrop(l.id, l.x, l.y, d.fontPx, l.anchor); return { x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h }; }).concat(d.holes.map((q) => ({ x0: q.ax - 4, x1: q.ax + 4, y0: q.ay - 4, y1: q.ay + 4 })));
          const n = d.notes?.box, capBoxes = n ? [{ x: n.x0, y: n.y0, w: n.x1 - n.x0, h: n.y1 - n.y0 }] : [];
          return <g fontSize={gf} fill="#55606e" fontFamily={FONT}>
            {grid.xs.filter((t) => !hiddenPx.has(t.px)).map((t) => { const p = gridLabelPlace(t, "x", gf, d.w, d.h); return boxed(`lx${t.px}`, t.label, p.x, p.y, p.anchor); })}
            {bottomEastings(hidden, { gf, w: d.w, h: d.h, inset: GRID_INSET, boxes: capBoxes, corner: d.scaleBox && { x: d.scaleBox.x0, y: d.scaleBox.y0, w: d.scaleBox.x1 - d.scaleBox.x0, h: d.scaleBox.y1 - d.scaleBox.y0 } }).map((p) => boxed(`lb${p.label}`, p.label, p.x, p.y, p.anchor))}
            {grid.ys.filter((t) => !(keyBox && keyBox.x < 2 + t.label.length * d.fontPx * 0.5 && t.px - d.fontPx < keyBox.y + keyBox.h && t.px > keyBox.y)).map((t) => { const p = numberAside(gridLabelPlace(t, "y", gf, d.w, d.h), t.label, { fontPx: gf, w: d.w, boxes: [n, d.scaleBox].filter(Boolean), names: nameBoxes, inset: GRID_INSET }); return boxed(`ly${t.px}`, t.label, p.x, p.y, p.anchor); })}{/* #2611 — not under the key; #3182 — inside the frame */}
          </g>;
        })()}
        {d.scaleBox && <g fontFamily={FONT} data-plan-scale=""><rect x={d.scaleBox.x0 + 0.5} y={d.scaleBox.y0 + 0.5} width={d.scaleBox.x1 - d.scaleBox.x0 - 1} height={d.scaleBox.y1 - d.scaleBox.y0 - 1} fill="#ffffff" fillOpacity="0.92" stroke="#c9ced4" /><text x={(d.scaleBox.x0 + d.scaleBox.x1) / 2} y={(d.scaleBox.y0 + d.scaleBox.y1) / 2 + d.scaleBox.fs * 0.36} textAnchor="middle" fontSize={d.scaleBox.fs} fill={INK}>{d.scaleBox.text}</text></g>}{/* #6092 — under the holes: it hides none */}
        {d.notes && ( /* #3858, #3367, #2301 — the holes with no label, how the traces were drawn, the grid and its CRS; #6095 — wrapped, in the frame */
          <g fontSize={d.notes.fs} fill="#55606e" fontFamily={FONT} data-plan-notes="">{d.notes.rows.map((q, i) => <g key={i}><rect x={q.anchor === "end" ? q.x - q.w - 1 : q.x - 1} y={q.y - d.notes.fs + 1} width={q.w + 2} height={d.notes.fs + 1} fill="#ffffff" fillOpacity="0.85" /><text x={q.x} y={q.y} textAnchor={q.anchor}>{q.text}</text></g>)}</g>
        )}
        {sectionsOf(d.sectionLines)}
        {d.holes.map(traceOf)}
        {marksOf(d.results)}{/* #5705 */}
        {d.marks.map((m) => <polyline key={`m${m.id}`} points={m.pts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke={traceInk(styles.get(m.id))} strokeWidth={4 * line} strokeLinecap="butt" strokeLinejoin="round" />) /* #3858 — the best intercept along the trace, three times the trace's width */}
        {/* #2473 — a hole with no value is a hollow ring; higher grade classes are drawn last, on top */}
        {d.holes.filter((hh) => hh.inside).sort((a, b) => styleFor(a).rMm - styleFor(b).rMm).map((hh) => collarOf(hh))}
        {/* TASKS.csv #2259 — planned holes: a dashed trace and a hollow ring in the planned colour, over the drilled ones */}
        {d.planned.map(plannedTraceOf)}
        {d.planned.filter((hh) => hh.inside).map(plannedRing)}
        {leadersOf(d.labels.placed)}{/* #3858 — leaders */}
        {namesOf(d.labels.placed)}{/* #2738 — boxed, not haloed */}
        {lettersOf(d.sectionLines)}
        {d.insets.map(windowOf)}{/* #5705 */}
        {d.insets.map(insetOf)}
      </g>
      {keyBox && (
        <g transform={`translate(${keyBox.x},${keyBox.y})`}>
          <rect x="0" y="0" width={keyBox.w} height={keyBox.h} fill="rgba(255,255,255,0.9)" stroke="#c9ced4" />
          {keyBox.lines.map((t, i) => <text key={`kt${i}`} x="8" y={8 + i * keyBox.row + keyBox.fontPx - 1} fontSize={i >= keyBox.bold ? keyBox.fontPx - 1 : keyBox.fontPx} fontWeight={i >= keyBox.bold ? 400 : 600} fill={i >= keyBox.bold ? "#55606e" : INK} fontFamily={FONT}>{t}</text>) /* #3376 — the title's wrapped lines bold */}
          {colouring.key.map((k, i) => (
            <g key={`k${i}`} transform={`translate(8,${8 + (keyBox.lines.length + i) * keyBox.row})`}>
              {k.trace && <line x1="-2" y1={keyBox.fontPx / 2 - 1} x2="10" y2={keyBox.fontPx / 2 - 1} stroke={k.trace === "dashed" ? "#8a8f98" : "#5f6670"} strokeWidth={line} strokeLinecap="round" strokeDasharray={k.trace === "dashed" ? `${3 * line} ${2 * line}` : undefined} />}{/* #3599 (reopened round 3) — the grey trace each of the two no-value classes is drawn with, in the key beside its ring */}
              {k.note ? null /* #3026 — the '+ n more' line */ : k.cross ? <g><circle cx="4" cy={keyBox.fontPx / 2 - 1} r={k.rMm * MM} fill="#ffffff" stroke={k.colour} strokeWidth={0.9} /><path d={crossPath(4, keyBox.fontPx / 2 - 1, k.rMm * MM)} stroke={k.colour} strokeWidth={0.8} fill="none" /></g> /* #3375 */ : k.hollow ? <circle cx="4" cy={keyBox.fontPx / 2 - 1} r={k.rMm * MM} fill="#ffffff" stroke={k.colour} strokeWidth={0.9} /> : <circle cx="4" cy={keyBox.fontPx / 2 - 1} r={k.rMm * MM} fill={k.colour} />}
              <text x="14" y={keyBox.fontPx - 1} fontSize={keyBox.fontPx} fill={INK} fontFamily={FONT}>{k.label}</text>
            </g>
          ))}
          {d.plannedKey.map((k, i) => ( /* TASKS.csv #2259 */
            <g key={`kp${i}`} transform={`translate(8,${8 + (keyBox.lines.length + colouring.key.length + d.shapeKey.length + i) * keyBox.row})`}>
              <line x1="-2" y1={keyBox.fontPx / 2 - 1} x2="10" y2={keyBox.fontPx / 2 - 1} stroke={colors.planned} strokeWidth={line} strokeDasharray={`${0.9 * MM} ${0.6 * MM}`} />
              <circle cx="4" cy={keyBox.fontPx / 2 - 1} r={(el.collarMm || 0.8) * MM} fill="#ffffff" stroke={colors.planned} strokeWidth={0.9} />
              <text x="14" y={keyBox.fontPx - 1} fontSize={keyBox.fontPx} fill={INK} fontFamily={FONT}>{k.label}</text>
            </g>
          ))}
          {d.shapeKey.map((k, i) => { const cy = keyBox.fontPx / 2 - 1, r = (el.collarMm || 0.8) * MM, path = symbolPath(k.shape, 4, cy, r); /* #2686 */ return (
            <g key={`ks${i}`} transform={`translate(8,${8 + (keyBox.lines.length + colouring.key.length + i) * keyBox.row})`}>
              {path ? <path d={path} fill="#ffffff" stroke={INK} strokeWidth={0.9} /> : <circle cx="4" cy={cy} r={r} fill="#ffffff" stroke={INK} strokeWidth={0.9} />}
              <text x="14" y={keyBox.fontPx - 1} fontSize={keyBox.fontPx} fill={INK} fontFamily={FONT}>{k.label}</text>
            </g>
          ); })}
        </g>
      )}
    </svg>
  );
}

// TASKS.csv #5705 — the drawing of a plan element, kept per element: the page draws it and its box's notes read it
const drawn = new WeakMap();
export { planResultsChoice };
export function planDrawingOf(el, collars, assays = null, assayElements = null, plannedHoles = null, survey = null, desurveyMethod = null, displayUnits = null, sections = null, gridCaption = "") {
  const deps = [collars, assays, assayElements, plannedHoles, survey, desurveyMethod, displayUnits, sections, gridCaption, across("") /* the map's unit, in the grid's note */, el.onlyChecked ? holeVisibilityNow() : null, currentLanguage()];
  const kept = drawn.get(el);
  if (kept && deps.every((v, i) => v === kept.deps[i])) return kept.d;
  const d = drillPlanDrawing(el, collars, assays, assayElements, plannedHoles, planTraces(collars, survey, desurveyMethod), desurveyMethod, displayUnits, sections, gridCaption);
  drawn.set(el, { deps, d });
  return d;
}
// the notes a framed plan prints in its box (a plan saved before draws them on its map): the grid's spacing, how the traces were drawn, the holes left without a name
export function planNotes(el, d) {
  const grid = drillPlanGrid(el);
  return [grid ? sheetTextOf(el)("Grid {v}", { v: across(grid.spacing.toLocaleString("en-US")).replace(/ m$/, ` ${sheetTextOf(el)("m")}`) }) : "", d.caption, d.unlabelledNote].filter(Boolean).join("\n");
}
// {plannotes}: the notes of the page's framed plan. ctx: the page's text context
export function planNotesFor(ctx) {
  const el = ctx?.els?.find((e) => e.type === "drillplan" && e.framed === 2);
  return el ? planNotes(el, planDrawingOf(el, ctx.collars || [], ctx.assays || null, ctx.assayElements || null, ctx.plannedHoles || null, ctx.survey || null, ctx.desurveyMethod || null, ctx.displayUnits || null, ctx.sectionSource || null)) : "";
}

// TASKS.csv #5705 — the key's lines for the section lines and the results (worded as the 3D View's legend); nothing for what the plan does not show
export function planSheetItems(el, d, assays, assayElements, displayUnits = null) {
  const sections = d?.sectionLines?.length ? [[sheetTextOf(el)("Section"), SECTION_INK, { svg: `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><line x1="0" y1="8" x2="16" y2="8" stroke="${SECTION_INK}" stroke-width="1.4" stroke-dasharray="6 3"/></svg>` }]] : [];
  if (!el?.results || !d?.results?.length) return sections;
  return [...legendGroupsToItems(assayLegendGroups({ assays, assayElements, assayVisible: true, assayDisplayElements: [el.results.sym], assayStyle: { [el.results.sym]: el.results }, displayUnits })), ...sections];
}
