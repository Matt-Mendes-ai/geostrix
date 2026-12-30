// TASKS.csv #3912 (platform redesign, P9) — one-click sheets in Layout: Plan map, Cross-section, Hole log, Intercepts table. Each is a NEW page laid
// out from what the project holds, with the existing Layout items only (a drill plan, a section or strip-log picture already sent to Layout, a Best
// intercepts table), so it prints and exports as any page does: no new export path. A sheet carries a title, its map or picture, a legend, the
// scale (a bar tied to the map, or the picture's own depth axis), a north arrow on a map (a section gets its 'looking' label, lib/layoutLinks.js) and
// the data credit (the store's addLayoutPages adds it to every new page, #3854). Text stays page-scaled, as on any page. Pure: the page module
// passes what it holds and adds the pages.
import { pagePx } from "./pageFormats.js";
import { starterLayout } from "./layoutCredits.js";
import { fitDrillPlan, nameWidth, holePlan } from "./drillPlan.js";
import { pxPerMetre } from "./pagePxScale.js";
import { printPx } from "./theme.js";
import { centreForInset } from "./planInset.js"; // #5788
import { legendBoxSize, legendRowH, legendBoxFit, legendLabelW } from "./legendFit.js"; // legendRowH: #4281
import { roundScaleSize, isSectionImage, isDepthImage } from "./layoutGeometry.js";
import { tieStarterFurniture, bearingText } from "./layoutLinks.js";
import { sheetText, sheetEnglish, sheetTextOf } from "./sheetText.js"; // #6046
import { sheetFlip, flipSectionSheet, sheetSectionFit, sheetSectionKey, sheetColour, SHEET_PAD, SHEET_TEXT } from "./sectionSheetData.js"; // #5705: the sheet's own section
import { sheetTable } from "./sectionResultTable.js";
import { sectionAzimuth, compassName } from "./sectionReport.js";
import { mapUnitMetres } from "./metreUnits.js";
import { M_PER_PAGE_PX } from "./captureScale.js"; // TASKS.csv #4612
import { sheetFrameRects, sheetBoxElements, FRAME_SIDE_TEXT } from "./sheetFrame.js"; // TASKS.csv #5705
import { framedLog, framedLogPage, framedIntercepts, framedInterceptPage } from "./layoutFramedSheets.js"; // #5705
import { isTailRow } from "./collarTable.js"; // 'Continued on the next page' / '… and n more' (moved there by #4302)

export const SHEET_KINDS = ["plan", "section", "log", "intercepts"];
const keyMark = (shape) => ({ svg: `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">${shape}</svg>` });
export const plainPlanKey = (sheetText = sheetEnglish) => [ // printed page text, English on a page saved before #6046. #5705: the collar's dot and the hole's line, not a square
  [sheetText("Collar"), "#1a2028", keyMark(`<circle cx="8" cy="8" r="3.6" fill="#1a2028"/>`)],
  [sheetText("Drill hole"), "#1a2028", keyMark(`<line x1="1" y1="8" x2="15" y2="8" stroke="#1a2028" stroke-width="1.6" stroke-linecap="round"/>`)],
];
const M = 40, TOP = 90, GAP = 16; // the page margin, the frame's top (under the title), the gap before a legend

// TASKS.csv #5818 — how many rows a table's own last line says are left out ('… and 337 more', in any language; 'Continued on the next page' has no number)
const DIGITS = /\d+/;
const tailCount = (rows) => { const last = rows?.[rows.length - 1]; return isTailRow(last) ? Number(DIGITS.exec(last[0])?.[0]) || 0 : 0; };

// #5705 — the second and later pages of one sheet: its first page is the source
const laterPage = (el, first) => { const at = (e) => e?.sheetRows || (e?.framed === 2 ? e.slice : null), a = at(el), b = at(first); return !!(a?.batch && a.batch === b?.batch && (a.first || a.page) > 1); };
// the newest picture or table of each kind on any page (the last page, then the last element): what Cross-section, Hole log and Intercepts table lay out
// TASKS.csv #4268 (Kendal review) — a continued table or a split log is one send in several pieces: the walk kept the LAST piece (the 26 weakest of
// 98 intercepts, the log's 400-605 m). Now a split log is laid out from its first page (at its depth scale; `logEnd`: the deepest page's end, for the
// sheet's note), and a Best intercepts table from its first piece (the best rows and the caveat note); `interceptsMore` counts the rows its
// continuation pages hold.
// #5705 — interceptsRest: those rows themselves, for the sheet that prints them all.
export function sheetSources(pages) {
  const out = { section: null, log: null, logEnd: null, intercepts: null, interceptsMore: 0, interceptsRest: [] };
  const firstSlice = new Map(), logEnd = new Map(), tables = new Map(), contRows = new Map(), rest = new Map(), copies = {}; let copyRest = [];
  for (const pg of pages || []) for (const el of pg?.elements || []) {
    if (el?.sheetCopy) { const k = isSectionImage(el) ? "section" : isDepthImage(el) ? "log" : el.type === "table" ? "intercepts" : null; if (k && !laterPage(el, copies[k])) { copies[k] = el; if (k === "intercepts") copyRest = []; } else if (k === "intercepts") copyRest.push(...(el.allRows || el.rows || [])); continue; } // a sheet's own copy: the source only when no original is left (#4268)
    if (isSectionImage(el) && !el.planMap) out.section = el;
    else if (isDepthImage(el)) {
      const key = el.slice?.batch;
      if (key != null && el.slice.page === 1) firstSlice.set(key, el);
      if (key != null) logEnd.set(key, Math.max(logEnd.get(key) || 0, Number(el.slice.to) || 0));
      out.log = key != null ? firstSlice.get(key) || el : el; // #4268 (Main) — the first page, readable at its depth scale, not the whole log shrunk to one page
      out.logEnd = key != null ? logEnd.get(key) : null;
    } else if (el?.type === "table" && el.source === "static" && !el.report /* #6001: the project report's tables are no intercepts */) {
      tables.set(el.id, el);
      const base = el.continues || (/^(.+)_\d+$/.exec(String(el.id)) || [])[1]; // a continuation: its first table's id (`continues`, or the id before '_k')
      if (base && tables.has(base) && base !== el.id) { contRows.set(base, (contRows.get(base) || 0) + (el.rows || []).filter((r) => !isTailRow(r)).length + tailCount(el.rows)); rest.set(base, [...(rest.get(base) || []).filter((r) => !isTailRow(r)), ...(el.rows || [])]); continue; }
      out.intercepts = el;
    }
  }
  if (out.intercepts) { out.interceptsMore = contRows.get(out.intercepts.id) || 0; out.interceptsRest = rest.get(out.intercepts.id) || []; }
  if (!out.intercepts) out.interceptsRest = copyRest;
  for (const k of ["section", "log", "intercepts"]) if (!out[k] && copies[k]) out[k] = copies[k];
  return out;
}

// TASKS.csv #4268 — the title's lines at 26 px bold across the page's width (about 0.6 em a character; {project} counted as 16): a title that wraps
// pushes the frame down instead of running under the table or picture
const TITLE_LINE = 34;
export const titleLines = (text, w) => Math.max(1, Math.ceil((String(text || "").replace(/\{project\}/g, "x".repeat(16)).length * 26 * 0.6) / Math.max(100, w)));
// the frame a sheet's main item may use on a page, with room on the right for a legend of `legendW`, above the scale bar and credit; under the title
function frameOf(format, legendW, credit, title = "") {
  const { w, h } = pagePx(format), s = starterLayout(format, credit);
  const right = legendW > 0 ? legendW + GAP : 0, top = TOP + (titleLines(title, w - 2 * M) - 1) * TITLE_LINE;
  return { page: { w, h }, s, x: M, y: top, w: w - 2 * M - right, h: s.scale.y - 12 - top };
}
// TASKS.csv #4301 (Kendal review, #4292 7; design note 1.4) — 'Fill the page' took the page inside 10 mm margins, so the title ran along the frame's top line and the north arrow sat on the plan's easting labels.
// The frame is now the room the page's furniture leaves: the sheets' own frame (under the title, above the scale bar and credit, beside a legend at the right), and an arrow in the frame's top band moves
// just under the easting labels. A page with no title keeps the 10 mm rule (null). `legend`: a legend at the right-hand side narrows the frame by its width. -> { frame: { x, y, w, h }, north: { x, y } } | null
export const NORTH_W = 54, NORTH_H = 70, EASTING_BAND = 24; // the arrow's fixed size (LayoutModule), and the plan's easting labels along the frame's top (DrillPlanElement)
export function fillFrame({ format = null, credit = "", elements = [], selectedId = null }) {
  const title = (elements || []).find((e) => e?.type === "title");
  if (!title) return null;
  const { w: pageW } = pagePx(format);
  const legend = (elements || []).find((e) => e?.type === "legend" && e.id !== selectedId && (Number(e.x) || 0) >= pageW / 2 && Number(e.w) > 0);
  const f = frameOf(format, legend ? Number(legend.w) : 0, credit, String(title.text || ""));
  const frame = { x: f.x, y: f.y, w: Math.round(f.w), h: Math.round(f.h) };
  return { frame, north: { x: Math.round(frame.x + frame.w - NORTH_W - 8), y: Math.round(frame.y + EASTING_BAND + 2) } };
}
// the arrow that sits in the frame's top band (over the easting labels) -> true: it is moved to fillFrame's north
export const northInBand = (el, frame) => el?.type === "north" && (Number(el.x) || 0) + NORTH_W > frame.x && (Number(el.x) || 0) < frame.x + frame.w && (Number(el.y) || 0) < frame.y + EASTING_BAND && (Number(el.y) || 0) + NORTH_H > frame.y;

const titleEl = (text, frame) => ({ id: "title", type: "title", x: M, y: 30, text, w: frame ? frame.page.w - 2 * M : 600, ...(/^\{project\}: (drill plan|best intercepts)$/i.test(text) ? {} : { made: text }) /* #6089: a section's or a hole's name */ }); // #4268 — the page's width (was 600 px)
// TASKS.csv #5300 — a Plan map's key is held to this share of the page's width inside its margins (at least 260 px): a map layer with 100-character class names gave the key
// 760 px of A4 landscape's 1,043 and the plan 110, its caption running off the sheet's left edge. A long label wraps in the key's box, and its rows take a second column.
export const PLAN_KEY_SHARE = 0.36;
const planKeyW = (items, pageW) => Math.min(legendBoxSize(items).w, Math.max(260, Math.round(PLAN_KEY_SHARE * (pageW - 2 * M))));
const legendEl = (items, frame, idSuffix, maxW = Infinity) => {
  if (!items?.length) return null;
  const box = { ...legendBoxSize(items), w: Math.min(legendBoxSize(items).w, maxW) }, x = frame.page.w - M - box.w, y = Math.max(TOP + 40, frame.y); // under the north arrow
  // #5247 — a sized box keeps 40 px for its head over its rows (legendFit.js legendBoxFit): with the map layers' group headings the key lost its last rows to the bare legendBoxSize height
  const h = Math.max(box.h, 40 + 8 + items.reduce((n, it) => n + legendRowH(it), 0));
  return { id: `legend_${idSuffix}`, type: "legend", made: true /* #6089: rows from the data, never in a template */, items, x, y, w: box.w, h: Math.min(h, frame.s.scale.y - 12 - y) };
};
// the starter's north arrow and 100 m bar, at the starter's places, for tieStarterFurniture to tie to the map or picture
const furniture = (frame) => [{ id: "north", type: "north", x: frame.s.north.x, y: frame.s.north.y }, { id: "scale", type: "scale", x: M, y: frame.s.scale.y, meters: 100 }];

// Plan map: every hole (collars, planned holes as collars) on a drill plan at the largest round scale that holds them, its key as the legend,
// the north arrow and a scale bar tied to it. -> { elements } | null (no hole to show)
export function planSheet({ format = null, credit = "", collars, traces = null, legendItems: key = [], presets, stamp = 0, onlyChecked = false, layers = null, framed = 0, results = null, logo = null, projectName = null }) { // layers (#5247): { mapIds, boundaryIds }, the map layers and boundaries the key lists and the plan draws
  const legendItems = key.length ? key : plainPlanKey(framed === 2 ? sheetText : sheetEnglish); // a plan whose holes are not coloured by anything has no key of its own: the sheet still says what the symbols are
  if (framed === 2) return framedPlan({ format, credit, collars, traces, legendItems, presets, stamp, onlyChecked, layers, results, logo, projectName }); // #5705
  const title = "{project}: drill plan", legendW = legendItems.length ? planKeyW(legendItems, pagePx(format).w) : 0, frame = frameOf(format, legendW, credit, title); // #5300 — the key at most its share
  const fit = fitDrillPlan(collars, frame.w, frame.h, presets, traces);
  if (!fit) return null;
  const plan = { id: `drillplan_${stamp}`, type: "drillplan", x: frame.x, y: frame.y, w: Math.round(frame.w), h: Math.round(frame.h), labels: "all", fontPt: 7, frameWidth: 1, scale: fit.scale, centre: fit.centre, ...(onlyChecked ? { onlyChecked: true } : {}), ...(layers && (layers.mapIds?.length || layers.boundaryIds?.length) ? { layers } : {}) };
  const els = [titleEl(title, frame), plan, ...furniture(frame), legendEl(legendItems, frame, stamp, legendW || Infinity)].filter(Boolean);
  return { elements: tieStarterFurniture(els, plan) };
}

// TASKS.csv #5705 — the plan map in the shared frame (lib/sheetFrame.js): the plan fills the drawing's room, its key and furniture stand in the box
const planSettings = (onlyChecked, layers, results) => ({ ...(results ? { results } : {}), ...(onlyChecked ? { onlyChecked: true } : {}), ...(layers && (layers.mapIds?.length || layers.boundaryIds?.length) ? { layers } : {}) });
// #5788 — the map's centre on a new plan sheet, with room beside crowded holes for their close-up
function roomForInset(fit, collars, traces, { w, h }) {
  const shown = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y)), fontPx = printPx(7);
  const paths = shown.flatMap((c) => { const t = c.isPlanned ? c.planPath : traces?.get(String(c.hole_id)); if (t) return t; const p = holePlan(c); return [[p.x0, p.y0], [p.x1, p.y1]]; });
  return centreForInset({ points: paths, collars: shown.map((c) => [c.x, c.y]), names: shown.map((c) => String(c.hole_id ?? "")), w: Math.round(w), h: Math.round(h), ppm: pxPerMetre(fit.scale), centre: fit.centre, fontPx, gutter: 12 * fontPx * 0.55, maxLeader: (12 * 96) / 25.4 });
}
function framedPlan({ format, credit, collars, traces, legendItems, presets, stamp, onlyChecked, layers, results, logo, projectName }) {
  const { drawing } = sheetFrameRects(format, { credit, project: projectName }), fit = fitDrillPlan(collars, drawing.w, drawing.h, presets, traces);
  if (!fit) return null;
  const plan = { id: `drillplan_${stamp}`, type: "drillplan", x: drawing.x, y: drawing.y, w: Math.round(drawing.w), h: Math.round(drawing.h), labels: "all", letters: "project", leftFirst: true /* #6046 */, framed: 2, fontPt: 7, frameWidth: 1, scale: fit.scale, centre: roomForInset(fit, collars, traces, drawing), ...planSettings(onlyChecked, layers, results) };
  const [box, ...items] = sheetBoxElements({ format, credit, stamp, figure: `${sheetText("Drill plan")} {scale}`, project: projectName, notes: true, logo, key: legendItems, keyHeight: 40 + 8 + legendItems.reduce((n, it) => n + legendRowH(it), 0) });
  return { elements: tieStarterFurniture([box, plan, ...items], plan) };
}

// Cross-section: the newest section picture at the largest round scale that fits the frame, its own legend, its 'looking' label (in the north
// arrow's place) and a scale bar tied to it. -> { elements } | null
// TASKS.csv #4281 (Kendal review) — the sheet printed its labels at 4.9 pt: a 411 px key beside the picture left it 1 : 7,500 in the page's top left, and
// the copy could not be drawn again. A wide key now goes under the picture when that gives the larger round scale; the copy keeps its section
// window (sectionTabId), so the page module asks for it again at the sheet's width (LayoutModule makeSheet); the title is the section's name once
// (its 'Looking ...' is the label in the north arrow's place).
export const SHEET_KEY_MAX = 260; // #4281 — page px
export const sheetSectionTitle = (label) => String(label || "cross-section").replace(/\s*·\s*Looking [^·]*$/, "");
// letters: "project" on a new sheet (its ends named as on the plan, its box in the reader's language: #6046); a sheet laid out again keeps its own.
// leftFirst: the line's A at the end a new sheet has on its left, whichever end it was drawn from (Matt, 2026-12-29); a sheet without it: A where the line starts
export function sectionSheet({ format = null, credit = "", source, presets, stamp = 0, framed = 0, logo = null, projectName = null, letters = "project", leftFirst = true }) {
  if (!isSectionImage(source)) return null;
  if (framed === 2) return framedSection({ format, credit, source: { ...source, letters, leftFirst }, presets, stamp, logo, projectName }); // #5705
  const title = `{project}: ${sheetSectionTitle(source.label)}`, items = source.legendItems || [], box = items.length ? legendBoxSize(items) : null;
  // a key beside the picture is at most KEY_MAX wide: a long group heading (a layer's file name) wraps in its box instead of taking the picture's room;
  // the box is as tall as the wrapped heading lines need
  const keyW = box ? Math.min(box.w, SHEET_KEY_MAX) : 0;
  // a sized box (legendFit.js legendBoxFit) keeps 40 px for its head over its rows, and each wrapped heading line takes about 16 px more
  const keyH = box ? 40 + 8 + items.reduce((a, it) => a + legendRowH(it), 0) + items.filter((it) => it?.[2]?.heading).reduce((a, it) => a + Math.max(0, Math.ceil((legendBoxSize([it]).w - 26) / Math.max(40, keyW - 50)) - 1) * 16, 0) : 0;
  const aspect = source.aspect || (source.naturalW && source.naturalH ? source.naturalW / source.naturalH : 16 / 9);
  const layoutFor = (under) => {
    const frame = frameOf(format, under ? 0 : keyW, credit, title), room = { w: frame.w, h: under && box ? frame.h - box.h - GAP : frame.h };
    return { frame, under, fit: room.h > 0 ? roundScaleSize({ worldWidthAtCaptureM: source.worldWidthAtCaptureM, aspect }, presets, room.w, room.h) : null, room };
  };
  const beside = layoutFor(false), under = box ? layoutFor(true) : null;
  const L = under?.fit && (!beside.fit || under.fit.n < beside.fit.n) ? under : beside, frame = L.frame;
  const w = L.fit ? L.fit.w : Math.min(L.room.w, L.room.h * aspect), h = L.fit ? L.fit.h : w / aspect;
  const pic = { ...source, id: `image_${stamp}`, x: frame.x, y: frame.y, w, h, aspect, boundTo: undefined, sheetCopy: true };
  const keyY = Math.max(TOP + 40, frame.y);
  const key = !box ? null : L.under ? { id: `legend_${stamp}`, type: "legend", made: true, items, x: M, y: Math.round(frame.y + h + GAP), w: box.w, h: Math.min(box.h, frame.s.scale.y - 12 - Math.round(frame.y + h + GAP)) }
    : { id: `legend_${stamp}`, type: "legend", made: true, items, x: frame.page.w - M - keyW, y: keyY, w: keyW, h: Math.min(keyH, frame.s.scale.y - 12 - keyY) };
  const els = [titleEl(title, frame), pic, ...furniture(frame), key].filter(Boolean);
  // TASKS.csv #4612 — a tall section at the largest round scale its height allows left half the frame's width empty (1 : 5,000 because 1 : 2,500
  // was too tall). widen: the strip of section, in metres, that fills the frame's width at that same scale; the page module asks the section window
  // to draw that much of the line (the same depth and VE), and the picture that comes back keeps the scale and spans the frame
  const widen = L.fit && L.room.w - L.fit.w > SHEET_WIDEN_MIN * L.room.w ? { worldWidthM: L.room.w * L.fit.n * M_PER_PAGE_PX, w: L.room.w, n: L.fit.n } : null;
  return { elements: tieStarterFurniture(els, pic), widen };
}
export const SHEET_WIDEN_MIN = 0.05; // #4612 — under 5 % of the frame spare, the picture stays as it is

// TASKS.csv #5705 — the cross-section in the shared frame: the picture in the drawing's room at the largest round scale, the title, scale bar,
// look direction, vertical exaggeration and rock key in the box. A picture narrower than the room is asked for again, wider (#4612).
const FRAME_IN = 6; // the picture inside the drawing's frame
function framedSection({ format, credit, source, presets, stamp, logo, projectName }) {
  const { drawing } = sheetFrameRects(format, { credit, project: projectName }), room = { w: drawing.w - 2 * FRAME_IN, h: drawing.h - 2 * FRAME_IN };
  const drawn = sectionFigure(source, room.w, room.h, presets);
  if (drawn) return sheetAround({ format, credit, stamp, logo, projectName, drawing, widen: null, pic: { ...drawn, id: `image_${stamp}`, x: drawing.x + FRAME_IN, y: drawing.y + FRAME_IN, boundTo: undefined, sheetCopy: true, framed: 2 } });
  const aspect = source.aspect || (source.naturalW && source.naturalH ? source.naturalW / source.naturalH : 16 / 9);
  const fit = roundScaleSize({ worldWidthAtCaptureM: source.worldWidthAtCaptureM, aspect }, presets, room.w, room.h);
  const w = fit ? fit.w : Math.min(room.w, room.h * aspect), h = fit ? fit.h : w / aspect;
  const widen = fit && source.sectionTabId /* no window to ask: the picture stays centred */ && room.w - fit.w > SHEET_WIDEN_MIN * room.w ? { worldWidthM: room.w * fit.n * M_PER_PAGE_PX, w: room.w, n: fit.n } : null;
  // framed: its scale bar and key have their own place in the box and do not follow its edges (lib/layoutPlace.js followResize)
  const pic = { ...source, id: `image_${stamp}`, x: Math.round(widen ? drawing.x + FRAME_IN : drawing.x + (drawing.w - w) / 2), y: Math.round(drawing.y + (drawing.h - h) / 2), w, h, aspect, boundTo: undefined, sheetCopy: true, framed: 2, ...(fit ? { autoFit: { w, maxW: room.w, maxH: room.h } } : {}) };
  return sheetAround({ format, credit, stamp, logo, projectName, drawing, widen, pic });
}
// the box, the ruled drawing and the picture as one sheet
function sheetAround({ format, credit, stamp, logo, projectName, drawing, widen, pic }) {
  const items = pic.legendItems || [];
  // the look stands over the key, the rest of the drawing's notes at the foot (in a portrait strip, under the look)
  const [lookLine, ...noteLines] = sectionFactsText([pic]).split("\n"), looks = Number.isFinite(pic.sectionAzimuth);
  const tall = (lines, size) => lines.reduce((n, l) => n + Math.max(1, Math.ceil(nameWidth(l, size) / FRAME_SIDE_TEXT)), 0);
  const [box, ...rest] = sheetBoxElements({ format, credit, stamp, logo, project: projectName, figure: sheetSectionName(pic.label, sheetTextOf(pic)), north: false, look: looks ? "{sectionlook}" : null, lookLines: tall([lookLine], 12), more: looks ? "{sectionnotes}" : null, moreLines: tall(noteLines, 11), key: items, keyHeight: 40 + 8 + items.reduce((n, it) => n + legendRowH(it), 0) });
  const ruled = { id: `sheetframe_${stamp}`, type: "rect", x: drawing.x, y: drawing.y, w: drawing.w, h: drawing.h, stroke: box.stroke, strokeWidth: 1, fill: "#ffffff", fillOpacity: 0 };
  return { elements: tieStarterFurniture([ruled, pic, box, ...rest], pic), widen };
}
// {sectionfacts}: which way the sheet's section is seen and how much it is stretched, from the picture on the page (a retaken one says its own)
export function sectionFactsText(els) {
  const pic = (els || []).find((e) => e?.type === "image" && e.framed === 2 && Number.isFinite(e.sectionAzimuth));
  if (!pic) return "";
  const sheetText = sheetTextOf(pic), wind = (s) => s.replaceAll("W", sheetText("W"));
  const k = mapUnitMetres(), ve = k === 1 ? Number(pic.verticalExaggeration) || 1 : +((Number(pic.verticalExaggeration) || 1) * k).toPrecision(2); // #5334: heights are metres
  const look = (((pic.sectionAzimuth - 90) % 360) + 360) % 360;
  const lines = [sheetText("Looking {dir}", { dir: pic.figure ? `${wind(compassName(look))} (${Math.round(look) % 360}°)` /* the names at the drawing's ends */ : wind(bearingText(look)) }), ve === 1 ? sheetText("no vertical exaggeration") : sheetText("{vExag}x vertical exaggeration", { vExag: +ve.toPrecision(2) })];
  if (pic.figure) {
    const { section, holes } = pic.sheetData, guessed = holes.filter((h) => h.assumed?.length).length;
    if (section.corridor) lines.push(sheetText("holes within ±{n} m", { n: Math.round(section.corridor * (section.unitM || 1)) }));
    if (guessed) lines.push(guessed === 1 ? sheetText("{n} hole with an assumed path", { n: 1 }) : sheetText("{n} holes with an assumed path", { n: guessed }));
  }
  return lines.join("\n");
}
// a new sheet's name for a section: "Cross-section at A-1" for "Section through A-1 (az 270°)"; the person's own name as they gave it
export const sheetSectionName = (label, sheetText = sheetEnglish) => { const title = sheetSectionTitle(label), hole = /^Section through (.+?)(?: \(az [\d.]+°\))?$/.exec(title)?.[1]; return hole ? sheetText("Cross-section at {name}", { name: hole }) : title; };

// The page's elements with a sheet's section turned or recoloured (its place and size stay): the picture and its key; boxes dragged go back when it turns
export function redrawnFigure(els, id, patch, presets) {
  const el = els.find((e) => e.id === id);
  if (!el?.figure) return els;
  const next = sectionFigure(el, el.figW, el.figH, presets, { ...el.figureOpts, ...patch, ...("flip" in patch ? { offsets: {} } : {}) });
  if (!next) return els;
  const keyId = `legend_${String(id).replace(/^image_/, "")}`;
  return els.map((e) => (e.id === id ? { ...next, x: el.x, y: el.y, w: el.w, h: el.h } : e.id === keyId && e.type === "legend" ? withColumns({ ...e, items: next.legendItems }) : e));
}
const withColumns = ({ legendCols, ...key }) => (legendBoxFit(key.items, { boxW: key.w, boxH: key.h, rowH: legendRowH, labelW: legendLabelW }).left > 0 ? { ...key, legendCols: 2 } : key);

// TASKS.csv #5705 — the sheet's own drawing of a section, from what the section window sent with its picture: a drawing w x h px at a round
// scale, looking and coloured as chosen. -> the picture's element without its place, or null (no data, or no scale fits: the picture as sent)
export function sectionFigure(source, w, h, presets, opts = source.figureOpts) {
  const sd = source.sheetData;
  if (!sd || !(w > 0) || !(h > 0)) return null;
  const flip = opts?.flip ?? sheetFlip(sd.section), shown = flip ? flipSectionSheet(sd) : sd, colour = sheetColour(sd, opts?.colour);
  const results = opts?.results ?? (sd.asTable ? "table" : "boxes"), table = results === "table" ? sheetTable(shown.results?.rows || [], { width: w - 2 * SHEET_PAD.x, height: h, fs: (n) => n * 1.12 * SHEET_TEXT }) : null; // #5790
  const ve = Number(source.verticalExaggeration) || 1, fit = sheetSectionFit(shown, w, h - (table?.h || 0), presets, ve);
  if (!fit) return null;
  return {
    ...source, figure: true, figureOpts: { ...opts, flip, colour, results }, figFit: fit, figTable: table || undefined, figW: w, figH: h, w, h, aspect: w / h, naturalW: w, naturalH: h,
    worldWidthAtCaptureM: w * fit.n * M_PER_PAGE_PX, sectionAzimuth: sectionAzimuth(shown.section), verticalExaggeration: ve,
    legendItems: sheetSectionKey(shown, colour, sheetTextOf(source)), autoFit: undefined, plotW: undefined, stripWorldWidthM: undefined,
  };
}

// Hole log: the newest strip-log picture filling the page's height (its depth axis is its scale; nothing on it is a map, so no north arrow or
// map scale bar), its legend beside it. Portrait paper. -> { elements, portrait: true } | null
// #4268 (Main) — a log split over pages: its first page at the size it was split at (its depth scale; made smaller only to fit the frame), and one
// line under it saying what the sheet leaves out ('0-175 m of 604.7 m: the rest on the strip log's split pages'). `end`: the log's last depth.
export const LOG_NOTE_PX = 24;
const mFmt = (d) => String(Number(Number(d).toFixed(1)));
export function logSheet({ format = null, credit = "", source, stamp = 0, end = null, framed = 0, ...frame2 /* logo, projectName, holes, crop (#5705) */ }) {
  if (!isDepthImage(source)) return null;
  if (framed === 2) return framedLog({ format, credit, source, stamp, ...frame2 }); // -> { pages } #5705
  const title = `{project}: ${String(source.label || "hole log").replace(/,\s*-?[\d.]+--?[\d.]+ m\s*$/, "")}`, items = source.legendItems || [], legendW = items.length ? legendBoxSize(items).w : 0, frame = frameOf(format, legendW, credit, title);
  const aspect = source.aspect || (source.naturalW && source.naturalH ? source.naturalW / source.naturalH : 0.3);
  let key = legendEl(items, frame, stamp);
  const part = source.slice && Number(source.w) > 0 && Number(source.h) > 0, roomH = part ? frame.h - LOG_NOTE_PX : frame.h;
  const k = part ? Math.min(1, roomH / source.h, frame.w / source.w) : 1;
  const h = part ? source.h * k : Math.min(frame.h, frame.w / aspect), w = part ? source.w * k : h * aspect;
  const pic = { ...source, id: `image_${stamp}`, x: frame.x, y: frame.y, w, h, aspect, boundTo: undefined, sheetCopy: true };
  const more = part && Number(end) > Number(source.slice.to) + 0.05;
  const note = more ? { id: `lognote_${stamp}`, type: "text", x: frame.x, y: Math.round(frame.y + h + 6), w: Math.max(200, frame.w), text: `${mFmt(source.slice.from)}–${mFmt(source.slice.to)} m of ${mFmt(end)} m: the rest on the strip log's split pages.` } : null; // English: printed page text, as the slices' own captions
  // #5841: a key too long for one column takes two where the page has the width and the log keeps its size; else the rows left out are counted
  const wide = 2 * Math.max(150, key ? key.w - 26 : 0) + 18 + 24; // legendBoxFit: two columns, their gap and the padding
  if (key && legendBoxFit(items, { boxW: key.w, boxH: key.h, rowH: legendRowH, labelW: legendLabelW }).left > 0 && frame.w - (wide - key.w) >= w) key = { ...key, x: key.x + key.w - wide, w: wide };
  return { elements: [titleEl(title, frame), pic, note, key].filter(Boolean) };
}

// TASKS.csv #4305 (Kendal review, #4292 5; design note docs/ideas/layout-sheet-fitting.md 1.2) — a Plan map made on A4 and switched to Letter kept its plan and legend where A4 put them. A one-click sheet page now carries
// page.sheet = { kind, stamp[, end] } (saved with the page; an older page has none and keeps today's behaviour), and a paper change lays the sheet's own elements out again: the pure builders above are run
// for the OLD paper and the NEW one from the same sources, and an element the sheet made (known by its id) whose box still equals what the old paper gave moves to what the new paper gives. One the user moved,
// sized or changed stays where it is. The north arrow, bar and credit are the starter furniture: refitStarterOf (layoutCredits.js) moves those. Only geometry is taken: no row, text or picture changes.
export const SHEET_FURNITURE = new Set(["north", "scale", "credits"]);
const BOX_KEYS = ["x", "y", "w", "h"];
const sameBox = (el, was) => BOX_KEYS.every((k) => was[k] == null || Math.abs((Number(el[k]) || 0) - Number(was[k])) <= 1);
const sameFit = (el, was) => Number(el.scale) === Number(was.scale) && Math.abs((el.centre?.x ?? 0) - (was.centre?.x ?? 0)) < 0.5 && Math.abs((el.centre?.y ?? 0) - (was.centre?.y ?? 0)) < 0.5;
// the sheet's elements for `format`, from the page's own elements (a picture or table copy is its own source) -> [element] | null (the source is gone)
export function sheetLayout(sheet, { format, credit = "", elements = [], collars = [], traces = null, presets = [], projectName = null }) {
  const stamp = sheet?.stamp, by = (id) => (elements || []).find((e) => e?.id === id), logo = by(`sheetlogo_${stamp}`)?.src || null; // #5705: its place shapes the box
  if (sheet?.kind === "plan") {
    const plan = by(`drillplan_${stamp}`);
    return plan ? planSheet({ format, credit, collars, traces, legendItems: by(`legend_${stamp}`)?.items || [], presets, stamp, onlyChecked: !!plan.onlyChecked, framed: sheet.frame, logo, projectName })?.elements || null : null;
  }
  if (sheet?.kind === "section") { const src = by(`image_${stamp}`); return src ? sectionSheet({ format, credit, source: src, presets, stamp, framed: sheet.frame, logo, projectName, letters: src.letters, leftFirst: src.leftFirst ?? false })?.elements || null : null; }
  if (sheet?.kind === "log" && sheet.frame === 2) { // #5705: the page's own picture, words and key, in the new paper's frame
    const pic = by(`image_${stamp}`), key = by(`legend_${stamp}`);
    return pic ? framedLogPage({ format, credit, stamp, logo, projectName, pic, figure: by(`sheetname_${stamp}`)?.text || "", facts: by(`sheetlog_${stamp}`)?.text || "", key: key?.items || [] }).elements : null;
  }
  if (sheet?.kind === "intercepts" && sheet.frame === 2) {
    const table = by(`table_${stamp}`), at = table?.sheetRows;
    return at ? framedInterceptPage({ format, credit, stamp, logo, projectName, holes: collars, figure: by(`sheetname_${stamp}`)?.text || "", table, rows: table.allRows || table.rows, ...at, shrink: true }).elements : null;
  }
  if (sheet?.kind === "log") { const src = by(`image_${stamp}`); return src ? logSheet({ format, credit, source: src, stamp, end: sheet.end ?? null })?.elements || null : null; }
  if (sheet?.kind === "intercepts") { const src = by(`table_${stamp}`); return src ? interceptsSheet({ format, credit, source: src, stamp })?.elements || null : null; }
  return null;
}
// TASKS.csv #5797 — where call-outs were dragged to are places in page px of one drawing size (and one way of looking): each size keeps its own in
// figureOpts.kept, and a paper change takes the new size's (none: the automatic places) and puts the old size's away
function offsetsFor(el, w, h) {
  const { kept, offsets, flip } = el.figureOpts || {}, key = (a, b) => `${flip ? 1 : 0}:${Math.round(a)}x${Math.round(b)}`;
  const was = key(el.figW, el.figH), now = key(w, h), next = { ...kept };
  if (offsets && Object.keys(offsets).length) next[was] = offsets; else delete next[was];
  const mine = next[now] || {};
  delete next[now];
  return { offsets: mine, kept: next };
}
// -> { elements, refitted } (refitted: how many moved; `elements` itself when none did, so a state setter given it as an updater leaves the state alone)
export function refitSheet(elements, sheet, oldFormat, newFormat, ctx = {}) {
  if (!sheet?.kind) return { elements, refitted: 0 };
  const was = sheetLayout(sheet, { ...ctx, format: oldFormat, elements }), now = sheetLayout(sheet, { ...ctx, format: newFormat, elements });
  if (!was || !now) return { elements, refitted: 0 };
  const wasBy = new Map(was.map((e) => [e.id, e])), nowBy = new Map(now.map((e) => [e.id, e]));
  // #5802: a portrait sheet saved by v0.2.44 has its foot strip at one height however long the credit: what still stands as laid then moves too
  const fixed = oldFormat && sheetLayout(sheet, { ...ctx, format: { ...oldFormat, fixedStrip: true }, elements }), fixedBy = new Map((fixed || []).map((e) => [e.id, e]));
  let refitted = 0;
  const out = (elements || []).map((el) => {
    const w = wasBy.get(el?.id), n = nowBy.get(el?.id);
    // #5705: a framed page's arrow, bar and credit stand in its box, not where the starter page puts them: the sheet moves them itself
    // #5798: a sheet saved by v0.2.44 may still have its lower rule over the facts, above the upper one: it moves with the sheet too
    const crossed = /^sheetrule2_/.test(el?.id) && w ? { ...w, y: (wasBy.get(el.id.replace("sheetrule2", "sheetfacts"))?.y ?? NaN) - 8 } : null;
    if ((SHEET_FURNITURE.has(el?.id) && sheet.frame !== 2) || !w || !n || !(sameBox(el, w) || (crossed && sameBox(el, crossed)) || (fixedBy.has(el.id) && sameBox(el, fixedBy.get(el.id))))) return el;
    const geo = { x: n.x, y: n.y, ...(n.w != null ? { w: n.w } : {}), ...(n.h != null ? { h: n.h } : {}) };
    if (n.maxPx) { geo.maxPx = n.maxPx; if (el.meters * el.pxPerMeter > n.maxPx) geo.meters = n.meters; } // #5842: the bar's column on the new paper
    // #5705: the sheet's own section is drawn again for the new paper, looking and coloured as it was; dragged boxes are kept by size (#5797)
    const again = el.figure && n.figure ? sectionFigure(el, n.w, n.h, ctx.presets, { ...el.figureOpts, ...offsetsFor(el, n.w, n.h) }) : null;
    if (again) { if (Math.abs(el.figW - n.w) < 0.5 && Math.abs(el.figH - n.h) < 0.5 && Math.abs(el.x - n.x) < 0.5 && Math.abs(el.y - n.y) < 0.5) return el; refitted++; return { ...again, x: n.x, y: n.y }; }
    if (el.type === "drillplan" && n.scale != null && (sameFit(el, w) || (fixedBy.has(el.id) && sameFit(el, fixedBy.get(el.id))))) { geo.scale = n.scale; geo.centre = n.centre; } // a scale the user chose stays: only the frame moves
    if (el.type === "table" && n.sheetRows && el.note === w.note && el.rows.length === w.rows.length) { geo.rows = n.rows; geo.allRows = n.allRows; geo.note = n.note; if (el.fontPt === w.fontPt) geo.fontPt = n.fontPt; } // #5705: the rows the new paper holds, and the note that counts them
    if (/^sheetmap_/.test(el.id) && el.src === w.src) { geo.src = n.src; geo.aspect = n.aspect; }
    if (el.framed === 2 && el.depthHeightAtCaptureM > 0) geo.aspect = n.aspect;
    if (n.fit?.h) geo.fit = n.fit; // #6046: the notes' room on the new paper
    if (el.type === "legend" && el.legendCols === w.legendCols && n.legendCols !== w.legendCols) geo.legendCols = n.legendCols; // #5705: the new paper's columns, unless the user chose
    if (BOX_KEYS.every((k) => geo[k] == null || Math.abs((Number(el[k]) || 0) - Number(geo[k])) < 0.5) && (geo.scale == null || sameFit(el, geo)) && !("legendCols" in geo) && (geo.rows == null || (geo.note === el.note && (geo.fontPt == null || geo.fontPt === el.fontPt))) && (geo.src == null || geo.src === el.src)) return el; // already there: no change, no new object
    refitted++;
    return { ...el, ...geo };
  });
  return refitted ? { elements: out, refitted } : { elements, refitted: 0 };
}

// TASKS.csv #5711 — the body rows of a text table that fit in h page px at width w, by the sizes the page draws it with (LayoutModule): its text at
// fitPt (else fontPt, 8), cells padded a quarter of it, a title, one heading line (three when headings wrap) and the note under it
const ptPx = (pt) => (pt * 96) / 72;
export function tableRoomRows(table, h, w = Number(table?.w) || 520) {
  const base = Number(table?.fontPt) || 8, fs = ptPx(Number(table?.fitPt) > 0 ? Number(table.fitPt) : base), rowH = 1.2 * fs + 2 * Math.round(fs * 0.25) + 1;
  const noteFs = ptPx(Math.max(5, base - 1)), noteH = table?.note ? Math.ceil((String(table.note).length * 0.5 * noteFs) / Math.max(100, w - 14)) * 1.35 * noteFs + 4 : 0;
  const titleH = table?.title ? ptPx(base + 2) * 1.35 + 4 : 0, headH = rowH * (table?.wrapHead ? 3 : 1);
  return Math.max(1, Math.floor((h - 14 /* padding and border */ - titleH - headH - noteH) / rowH));
}

// Intercepts table: the newest Best intercepts table at the top of the page, as wide as it was; no map, so no north arrow or scale bar. -> { elements } | null
// #4268 — a short title (the table's own heading carries the cut-off); a first piece whose last row said 'Continued on the next page' says instead
// how many rows the sheet leaves out (`more`, worded by `moreText(n)`: the page module's language), as a table that did not fit does
export function interceptsSheet({ framed = 0, ...o }) {
  if (o.source?.type !== "table" || o.source.source !== "static") return null;
  return framed === 2 ? framedIntercepts(o) /* -> { pages } #5705 */ : plainIntercepts(o);
}
function plainIntercepts({ format = null, credit = "", source, stamp = 0, more = 0, moreText = (n) => `… and ${n} more intercept(s), not shown on this sheet` }) {
  const title = "{project}: best intercepts", frame = frameOf(format, 0, credit, title);
  let rows = source.rows;
  const own = tailCount(rows), left = more || own; // #5818: a table sent whole says itself how many it left out; one continued on other pages does not
  const moreRow = (n) => [own && !more ? rows[rows.length - 1][0].replace(DIGITS, n) : moreText(n), ...(source.columns || rows[0] || []).slice(1).map(() => "")];
  if (more > 0 && Array.isArray(rows)) {
    const last = rows[rows.length - 1], tail = moreRow(left);
    rows = isTailRow(last) ? [...rows.slice(0, -1), tail] : [...rows, tail];
  }
  const table = { ...source, id: `table_${stamp}`, x: frame.x, y: frame.y, w: Math.min(Number(source.w) || frame.w, frame.w), boundTo: undefined, sheetCopy: true, ...(rows !== source.rows ? { rows } : {}) };
  delete table.continues;
  // #5711 — a table longer than the room above the data credit keeps its best rows and counts the rest
  const room = tableRoomRows(table, frame.s.credits.y - 8 - frame.y);
  if (Array.isArray(table.rows) && table.rows.length > room) {
    const data = table.rows.filter((r) => !isTailRow(r)), kept = data.slice(0, Math.max(1, room - 1));
    table.rows = [...kept, moreRow(data.length - kept.length + left)];
  }
  return { elements: [titleEl(title, frame), table] };
}
