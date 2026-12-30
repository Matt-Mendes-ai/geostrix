// TASKS.csv #130 — Atlas (one Layout page per drillhole, QGIS-style batch report generation). Each
// generated hole page can embed a strip-log image, which needs to exist as a plain PNG data URL (the
// same shape every other Layout `image` element already uses) rather than a live mounted component —
// there's no way to "screenshot" React output for N holes in a batch pass without actually mounting
// and unmounting N off-screen StripLog instances, which is slow and fragile compared to just building
// the same kind of SVG directly as a string and rasterizing it once per hole.
//
// Deliberately a SEPARATE, smaller implementation from components/StripLog.jsx's interactive modal,
// not a shared extraction — StripLog.jsx is working, already-shipped code with its own JSX-based
// rendering (assay track, zoom slider, element picker); reusing it here would mean either mounting it
// off-screen per hole (slow, and it renders straight to the DOM) or refactoring its JSX into a second
// string-building code path, which risks the same "silent behavior change" the #238 design-system
// pass explicitly avoided when it found real per-file variance not worth force-unifying. This covers
// litho/alteration/vein/geotech — the always-available columns — and skips the assay track (which
// StripLog's interactive version needs a user-picked element for anyway, not meaningful to default
// per-hole in an unattended batch run).
import { LAYER_META, lithoLabel, colorForAlteration, colorForVein, colorForBreccia, colorForStructZone, colorForWeathering, colorForFormation, rqdColor } from "./layers.js"; // weathering: #2162; formation: #5278
import { headerLines, sigText } from "./stripHeader.js"; // TASKS.csv #2481
import { gradeUnitLabel } from "./geochemColumns.js"; // TASKS.csv #3586 — g/t for Au / Ag / Pt / Pd stored in ppm
import { arrMax } from "./arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { FIGURE_FONT } from "./svgExport.js"; // TASKS.csv #1089
import { embedFigureFont } from "./svgFontEmbed.js"; // TASKS.csv #2610
import { valueIn } from "./geochem.js"; // TASKS.csv #1480 — assay tracks, in each element's own unit
import { isBelowDetection } from "./assayFlags.js"; // TASKS.csv #2605
import { customCodeColour } from "./customColour.js"; // TASKS.csv #2477
import { stackFields, stackParts, stackText } from "./mineralLog/stack.js"; // TASKS.csv #5677 — a mineral log as one stacked bar a length
import { isMineralLog, UNIT as READINGS, LAYER as MINERAL_LOG } from "./mineralLog/average.js";
import { lithoPatternMap, loadPatternTiles, patternDefs, patternFill } from "./lithoPatterns.js"; // TASKS.csv #1995 — FGDC lithology patterns

const TRACK_W = 90;
const DEPTH_COL_W = 50;
export const PAD_TOP = 36; // exported: multiStripLog reads a hole's depth back from the figure's height (#3900)
export const PAD_BOTTOM = 42; // #3024 — room for an assay track's tick labels and its "same axis on all pages" line (was 20); #3900: 10 px text, a caption on two lines
// TASKS.csv #3900 T2 (Matt: a 10 px floor for figure text, on screen and in the export alike) — the captions under a track were 7 and 8 px. At 10 px a
// long one ("same axis on all pages", "log 0.004–150, all pages") is wider than the track: it wraps onto a second line (tspans), never into the next track.
const CAPTION_PX = 10;
function captionText(cx, y, text, maxW) {
  const words = String(text).split(" "), lines = [];
  for (const w of words) { const cur = lines[lines.length - 1]; if (cur != null && (cur + " " + w).length * CAPTION_PX * 0.55 <= maxW) lines[lines.length - 1] = cur + " " + w; else lines.push(w); }
  return `<text x="${cx}" y="${y}" font-size="${CAPTION_PX}" text-anchor="middle" fill="#65717e">${lines.slice(0, 2).map((l, k) => `<tspan x="${cx}" dy="${k ? CAPTION_PX + 1 : 0}">${esc(l)}</tspan>`).join("")}</text>`;
}

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

// TASKS.csv #1080 — the in-block label is cut to 14 characters BEFORE escaping: cutting after it left "&a" of "&amp;",
// malformed XML the <img> rasterizer rejects ("Quartz vein & alteration")
function fillTrack(rows, x, sy, colorFn, nameFn, patternOf = null) { // patternOf: #1995 — an FGDC pattern over the colour
  return rows.map((r) => {
    const y0 = sy(r.from), y1 = sy(r.to);
    const h = Math.max(1, y1 - y0);
    const color = colorFn ? colorFn(r.value) : "#8a94a3";
    const label = nameFn ? nameFn(r.value) : r.value;
    const pat = patternOf ? patternOf(r.value) : null;
    return `<rect x="${x}" y="${y0}" width="${TRACK_W - 6}" height="${h}" fill="${color}" stroke="#ffffff" stroke-width="0.5"><title>${esc(label)} (${r.from}-${r.to} m)</title></rect>`
      + (pat ? `<rect x="${x}" y="${y0}" width="${TRACK_W - 6}" height="${h}" fill="${patternFill(pat, color)}" pointer-events="none"/>` : "") // white lines on a dark colour
      + (h > 12 ? `<text x="${x + 4}" y="${y0 + h / 2 + 3.5}" font-size="10" fill="#1a2028" stroke="#ffffff" stroke-width="2.5" paint-order="stroke" stroke-linejoin="round">${esc(String(label).slice(0, 14))}</text>` : "");
  }).join("");
}
function tickTrack(rows, x, sy, colorFn) {
  return rows.map((r) => {
    const y = sy((r.from + r.to) / 2);
    const color = colorFn ? colorFn(r.value) : "#8a94a3";
    return `<line x1="${x}" y1="${y}" x2="${x + TRACK_W - 6}" y2="${y}" stroke="${color}" stroke-width="2.5"><title>${esc(r.value)} (${r.from}-${r.to} m)</title></line>`;
  }).join("");
}
// TASKS.csv #1480 (review #1352, Silvertip) — 'PAD34-003 with Zn' could not be built: an assay track per chosen element, the lab
// assays only (pXRF screening readings are not assays, #1695), bars on a log scale over this hole's own range, as the strip-log
// window draws them by default; the range is printed under the track
// TASKS.csv #2605 (review #2486) — in an atlas every hole had its own unlabelled axis (a barren 0.011-0.014 % hole drew bars as long as a
// 5.5 % one) and below-detection results were full bars ('log 0.00041-0.00041'): `range` ({ lo, hi }, the atlas's holes together) fixes
// the axis; a '<' result is a hollow tick at the left, not a bar, and never sets the range; all below detection is said under the track
export function assayTrackRange(rows, sym, unit, elementUnits) {
  let lo = Infinity, hi = -Infinity;
  for (const r of rows || []) { if (isBelowDetection(r, sym)) continue; const v = valueIn(r, sym, unit, elementUnits); if (v > 0 && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  return Number.isFinite(lo) ? { lo, hi } : null;
}
function assayTrack(rows, x, sy, sym, unit, elementUnits, bottom, range = null) {
  const vals = rows.map((r) => valueIn(r, sym, unit, elementUnits)).filter((v) => v != null && Number.isFinite(v));
  if (!vals.length) return captionText(x + (TRACK_W - 6) / 2, bottom + 14, tr("no {sym} assays", { sym }), TRACK_W - 8);
  const own = assayTrackRange(rows, sym, unit, elementUnits);
  const ticks = rows.filter((r) => isBelowDetection(r, sym) && valueIn(r, sym, unit, elementUnits) != null).map((r) => `<rect x="${x + 2}" y="${sy(r.from)}" width="3" height="${Math.max(0.5, sy(r.to) - sy(r.from))}" fill="none" stroke="#8a95a3" stroke-width="0.6"><title>${r.from}-${r.to} m: ${esc(tr("below detection"))}</title></rect>`).join("");
  // TASKS.csv #5106 — a measured 0 is not a result below detection
  if (!own && !range) return ticks + captionText(x + (TRACK_W - 6) / 2, bottom + 14, rows.every((r) => valueIn(r, sym, unit, elementUnits) == null || isBelowDetection(r, sym)) ? tr("all below detection") : tr("all zero"), TRACK_W - 8);
  const { lo, hi } = range || own;
  // TASKS.csv #3024 (review #2876, WA iron) — Fe in per cent (14-59) was drawn on a log axis with only 'log 14-58.9' under it: 55 % could not
  // be read off a bar. Values spanning under two decades take a linear axis from 0 with labelled ticks (0 / 20 / 40 / 60); wider, log as before
  const axis = assayAxis(lo, hi);
  const frac = axis.linear ? (v) => (!(v > 0) ? 0 : Math.max(0.03, Math.min(1, v / axis.max))) : (v) => (!(v > 0) ? 0 : hi > lo ? Math.max(0.03, Math.min(1, (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)))) : 1);
  const tickMarks = axis.linear ? axis.ticks.map((t) => { const tx = x + 2 + (t / axis.max) * (TRACK_W - 10); return `<line x1="${tx}" y1="${PAD_TOP - 2}" x2="${tx}" y2="${bottom}" stroke="#e1e4e8" stroke-width="0.6"/><text x="${tx}" y="${bottom + 14}" font-size="10" text-anchor="middle" fill="#65717e">${t}</text>`; }).join("")
    : logAxisTicks(lo, hi, { widthPx: TRACK_W - 10, fontPx: 10 }).map((t) => { const tx = x + 2 + t.f * (TRACK_W - 10); return `<line x1="${tx}" y1="${PAD_TOP - 2}" x2="${tx}" y2="${bottom}" stroke="#e1e4e8" stroke-width="0.6"/>${t.label ? `<text x="${tx}" y="${bottom + 14}" font-size="10" text-anchor="${t.anchor}" fill="#65717e">${esc(t.label)}</text>` : ""}`; }).join(""); // #3859 — the decades
  // TASKS.csv #3859 — the highest values written at their bars
  const peaks = peakValueLabels(rows.map((r) => { const v = valueIn(r, sym, unit, elementUnits); return v == null || !Number.isFinite(v) || isBelowDetection(r, sym) ? null : { v, y: (sy(r.from) + sy(r.to)) / 2, f: frac(v) }; }).filter(Boolean), { gapPx: 13 } /* #3900: 12 px labels */).map((pk) => { const t = sigText(pk.v, 3), tw = t.length * 10 * 0.62 + 5, tx = x + TRACK_W - 7.5; /* #6046: over the bar's end */ return `<rect x="${tx - tw}" y="${pk.y - 7}" width="${tw}" height="12" fill="#ffffff" fill-opacity="0.85"/><text x="${tx - 3}" y="${pk.y + 3.5}" font-size="10" text-anchor="end" fill="#1a2028">${esc(t)}</text>`; }).join("");
  return ticks + tickMarks + rows.map((r) => { // #3024 — the gridlines under the bars
    const v = valueIn(r, sym, unit, elementUnits);
    if (v == null || !Number.isFinite(v) || isBelowDetection(r, sym)) return "";
    const w = frac(v) * (TRACK_W - 10);
    if (!(w > 0)) return "";
    return `<rect x="${x + 2}" y="${sy(r.from)}" width="${w}" height="${Math.max(0.5, sy(r.to) - sy(r.from))}" fill="#c9863d" opacity="0.85"><title>${r.from}-${r.to} m: ${esc(String(v))} ${esc(unit)}</title></rect>`;
  }).join("") + peaks + (axis.linear ? (range ? captionText(x + (TRACK_W - 6) / 2, bottom + 26, tr("same axis on all pages"), TRACK_W - 8) : "") : captionText(x + (TRACK_W - 6) / 2, bottom + 26, range ? tr("log {minPos}–{max}, all pages", { minPos: sigText(lo, 2), max: sigText(hi, 2) }) : tr("log {minPos}–{max}", { minPos: sigText(lo, 2), max: sigText(hi, 2) }) /* no exponents: #2481 */, TRACK_W - 8));
}
// TASKS.csv #3859 (Scottie Gold review) — a log assay track was captioned with its two ends only ('log 0.004–150', 5.6 pt): no tick or grid line, so a
// bar halfway across (0.5 g/t) or three quarters (8 g/t) could not be read. The decades between lo and hi (with 2 and 5 between them when fewer than
// two decades show), each at its fraction of the track; a label where it does not run into the one before or off the track (set inside at an end).
// -> [{ v, f (0-1 across the track), label (text, or null: a grid line only), anchor }]
export function logAxisTicks(lo, hi, { widthPx = 80, fontPx = 8 } = {}) {
  if (!(lo > 0) || !(hi > lo)) return [];
  const a = Math.log10(lo), b = Math.log10(hi), vals = [];
  for (let k = Math.ceil(a - 1e-9); k <= Math.floor(b + 1e-9); k++) vals.push(10 ** k);
  if (vals.length < 2) { vals.length = 0; for (let k = Math.floor(a) ; k <= Math.ceil(b); k++) for (const m of [1, 2, 5]) { const v = m * 10 ** k; if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) vals.push(v); } }
  let lastRight = -Infinity, lastAt = -1, prevRight = -Infinity;
  const out = [];
  vals.forEach((raw, i) => {
    const v = +raw.toPrecision(6), f = (Math.log10(v) - a) / (b - a), text = logTickText(v), w = text.length * fontPx * 0.55, px = f * widthPx;
    const anchor = px - w / 2 < -2 ? "start" : px + w / 2 > widthPx + 2 ? "end" : "middle", left = anchor === "start" ? px : anchor === "end" ? px - w : px - w / 2; // at an end of the track: set inside it
    let fits = left >= -2 && left + w <= widthPx + 2 && left >= lastRight + 2;
    // the highest decade is the one a reader looks for: it takes the place of the label before it when the two would touch
    if (!fits && i === vals.length - 1 && lastAt >= 0 && left >= -2 && left + w <= widthPx + 2 && left >= prevRight + 2) { out[lastAt].label = null; fits = true; }
    if (fits) { prevRight = lastRight; lastRight = left + w; lastAt = i; }
    out.push({ v, f, label: fits ? text : null, anchor });
  });
  return out;
}
const logTickText = (v) => (v >= 1000 ? v.toLocaleString("en-US") : String(v));
// TASKS.csv #3859 — the highest values of a track, written at their bars: the two highest samples (a 150 and a 90 g/t) were the two longest bars with no value. Bars that reach
// at least 85 % of the track, highest first, at most `max`, none within `gapPx` of one already written. items: [{ v, y, f }] -> the chosen items
export function peakValueLabels(items, { max = 2, gapPx = 10, minFrac = 0.85 } = {}) {
  const out = [];
  for (const it of [...(items || [])].filter((q) => q.f >= minFrac && Number.isFinite(q.v)).sort((p, q) => q.v - p.v)) {
    if (out.length >= max) break;
    if (out.every((o) => Math.abs(o.y - it.y) >= gapPx)) out.push(it);
  }
  return out;
}

// #3024 — the axis of an assay track: linear from 0 with 3-5 round ticks when the values span under two decades, else log
export function assayAxis(lo, hi) {
  if (!(hi > 0) || !(lo > 0) || hi / lo >= 100) return { linear: false };
  const raw = hi / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  const max = Math.ceil(hi / step - 1e-9) * step, ticks = [];
  for (let t = 0; t <= max + 1e-9; t += step) ticks.push(+t.toPrecision(6));
  return { linear: true, max, ticks };
}

// #5677 — a length's minerals side by side over the whole track; paler where it has few readings
const KEY_W = 150, KEY_LINE = 13;
const fitText = (s, w) => { const n = Math.floor(w / 5.8); return s.length > n ? `${s.slice(0, n - 1)}…` : s; }; // 10 px text
const stackTrack = (rows, x, sy) => rows.map((r) => `<g${r.few_readings ? ' opacity="0.45"' : ""}><title>${esc(stackText(r, r.parts))}</title>${r.parts.map((p) => `<rect x="${(x + p.x * (TRACK_W - 6)).toFixed(2)}" y="${sy(r.from)}" width="${(p.w * (TRACK_W - 6)).toFixed(2)}" height="${Math.max(0.5, sy(r.to) - sy(r.from))}" fill="${p.color}"/>`).join("")}</g>`).join("");

function barTrack(rows, x, sy, max) {
  return rows.map((r) => {
    const y0 = sy(r.from), y1 = sy(r.to);
    const h = Math.max(1, y1 - y0);
    const v = Number(r.value);
    const w = Number.isFinite(v) ? Math.max(0, Math.min(1, v / max)) * (TRACK_W - 10) : 0;
    return `<rect x="${x}" y="${y0}" width="${w}" height="${h}" fill="${rqdColor(v)}"><title>${Number.isFinite(v) ? sigText(v, 4) /* #5107 — 2.63 t/m³ read 3 */ : "?"} (${r.from}-${r.to} m)</title></rect>`;
  }).join("");
}

// Builds the strip-log SVG markup (a string, not a DOM element) for one hole. Returns null if the hole
// has no collar or no depth to show — same "nothing to draw" case StripLog.jsx's own maxDepth guard
// handles, just returned instead of rendered as an empty page.
// TASKS.csv #1092 (review #1016) — legendOverride: the viewer's legend edits ({ layerKey: { value: { color, label } } },
// the store's viewerUiState.legendOverride), so an Atlas strip log draws the colours and names the 3D legend and the
// map viewport on the same page use. #402 did this for the strip-log modal only.
// assays / assaySymbols / elementUnits (#1480): the project's assays and up to three elements to draw as tracks after the logs
// lithoPatterns (#1995): { byCode: { code: FGDC code | null }, tiles } — the lithology column drawn with its patterns
export function buildStripLogSvgMarkup({ holeId, collars, layers, legendOverride = null, assays = [], assaySymbols = [], elementUnits = {}, lithoPatterns = null, assayRanges = null, customTracks = [], pxPerMeter: forcedPx = null, logTracks = false, depthStep: forcedStep = null }) { // depthStep: #3764 — the one tick step of side-by-side logs; logTracks: #3710 — the logged susceptibility and density, as the strip-log window draws them // forcedPx: #3560 A1 — several holes on one depth scale; customTracks: #2477 // assayRanges: #2605 — one axis per element for an atlas
  const ov = (key, v) => legendOverride?.[key]?.[v];
  const colorOf = (key, fallback) => (v) => ov(key, v)?.color || fallback(v);
  const nameOf = (key, fallback) => (v) => ov(key, v)?.label || (fallback ? fallback(v) : v);
  const collar = collars.find((c) => c.hole_id === holeId);
  const litho = (layers.litho || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from);
  const alt = (layers.alt || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from);
  const vein = (layers.vein || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from);
  const breccia = (layers.breccia || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); // #608
  const structzone = (layers.structzone || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); // #604
  const weath = (layers.weath || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); // #2162
  const formation = (layers.formation || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); // #5278
  const geotech = (layers.geotech || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from);
  const recovery = (layers.recovery || []).filter((r) => r.hole_id === holeId && Number.isFinite(Number(r.from)) && Number.isFinite(Number(r.to))).sort((a, b) => a.from - b.from); // #3024 — core recovery on atlas logs
  const mnlgy = (layers.mnlgy || []).filter((r) => r.hole_id === holeId).sort((a, b) => a.from - b.from); // #684
  const syms = (assaySymbols || []).filter(Boolean).slice(0, 5); // #1480; five: #3024 (Fe, SiO2, Al2O3, P, LOI fit an A4 page)
  const holeAssays = syms.length ? (assays || []).filter((a) => a.hole_id === holeId && a.source !== "pXRF" && Number.isFinite(a.from) && Number.isFinite(a.to)).sort((a, b) => a.from - b.from) : [];
  const tracks = [
    { label: "Litho", rows: litho, kind: "fill", colorFn: colorOf("litho", LAYER_META.litho.colorFn), nameFn: nameOf("litho", lithoLabel) },
    { label: "Alt.", rows: alt, kind: "fill", colorFn: colorOf("alt", colorForAlteration), nameFn: nameOf("alt") },
    { label: "Vein", rows: vein, kind: "tick", colorFn: colorOf("vein", colorForVein) },
    { label: "Bx", rows: breccia, kind: "fill", colorFn: colorOf("breccia", colorForBreccia), nameFn: nameOf("breccia") }, // #608
    ...(structzone.length ? [{ label: "SZ", rows: structzone, kind: "fill", colorFn: colorOf("structzone", colorForStructZone), nameFn: nameOf("structzone") }] : []), // #604
    ...(weath.length ? [{ label: "Wx", rows: weath, kind: "fill", colorFn: colorOf("weath", colorForWeathering), nameFn: nameOf("weath") }] : []), // #2162
    ...(formation.length ? [{ label: "Fm", rows: formation, kind: "fill", colorFn: colorOf("formation", colorForFormation), nameFn: nameOf("formation", LAYER_META.formation.nameFn) }] : []), // #5278
    { label: "Min.", rows: mnlgy, kind: "fill", colorFn: colorOf("mnlgy", LAYER_META.mnlgy.colorFn), nameFn: nameOf("mnlgy") }, // #684 — intervals as blocks, from = to as a line
    { label: "RQD%", rows: geotech, kind: "bar", max: 100 },
    { label: "Rec.%", rows: recovery, kind: "bar", max: 100 }, // #3024 — a hole without recovery gets no track (the filter below)
  ].filter((t) => t.rows.length);
  // #1480 — the chosen assay elements, always drawn (a hole with none says so under its track, so every page has the same columns)
  syms.forEach((sym) => tracks.push({ label: `${sym} (${gradeUnitLabel(sym, elementUnits[sym])})`, rows: holeAssays, kind: "assay", sym, unit: elementUnits[sym] || "ppm" }));
  // TASKS.csv #2477 (review #2325) — custom-layer tracks (a stratigraphic unit, a gamma log) as the strip-log window's '+ track' gives them:
  // [{ layer, numeric, max }] — a category as coloured blocks (the 3D view's colours, #2476), a numeric log as bars over `max` (the atlas's
  // holes together, so every page has the same scale)
  for (const ct of customTracks || []) {
    const rows = (ct.layer?.rows || []).filter((r) => r.hole_id === holeId && Number.isFinite(Number(r.from)) && Number.isFinite(Number(r.to)) && r.value != null && r.value !== "").map((r) => ({ ...r, from: Number(r.from), to: Number(r.to), value: ct.numeric ? Number(r.value) : r.value })).sort((a, b) => a.from - b.from);
    const label = `${ct.layer.name}${ct.layer.unit ? ` (${ct.layer.unit})` : ""}`;
    if (!ct.numeric && isMineralLog(ct.layer?.rows?.[0])) { // #5677
      const fields = stackFields(ct.layer), rs = rows.map((r) => ({ ...r, parts: stackParts(r, fields, READINGS) }));
      tracks.push({ label: `${label.replace(MINERAL_LOG, "")}, % of readings`, rows: rs, kind: "stack", name: label.replace(MINERAL_LOG, ""), key: fields }); // the whole layer's key, so every page has the same
      continue;
    }
    if (ct.numeric) tracks.push({ label, rows: rows.filter((r) => Number.isFinite(r.value)), kind: "bar", max: ct.max > 0 ? ct.max : Math.max(1e-9, arrMax(rows.map((r) => r.value).filter(Number.isFinite))) });
    else tracks.push({ label, rows, kind: "fill", colorFn: (v) => customCodeColour(ct.layer, "value", v), nameFn: null });
  }
  // TASKS.csv #3710 — the strip-log window's own logged tracks (density, susceptibility) on an atlas page: on a project whose only downhole data are assays and densities the page was empty
  if (logTracks) for (const [k, label] of [["magsusc", "Mag. susc."], ["sg", "Density (t/m³)"]]) {
    const rows = (layers[k] || []).filter((r) => r.hole_id === holeId && Number.isFinite(Number(r.value))).map((r) => ({ ...r, value: Number(r.value), ...(Number.isFinite(Number(r.from)) && Number.isFinite(Number(r.to)) ? { from: Number(r.from), to: Number(r.to) } : Number.isFinite(Number(r.depth)) ? { from: Number(r.depth) - 0.25, to: Number(r.depth) + 0.25 } : { from: NaN, to: NaN }) })).filter((r) => Number.isFinite(r.from) && Number.isFinite(r.to)).sort((a, b) => a.from - b.from);
    if (rows.length) tracks.push({ label, rows, kind: "bar", max: rows.reduce((m, r) => Math.max(m, r.value), 0) || 1 });
  }
  if (!tracks.length) return null;
  // TASKS.csv #5104 — the depth of the log is that of every track drawn (recovery, custom, density), not only the logged geology
  const maxDepth = tracks.reduce((d, t) => Math.max(d, arrMax(t.rows.map((r) => Number(r.to)).filter(Number.isFinite))), Math.max(collar?.length || 0, 0)); // holeAssays: #1480
  if (!(maxDepth > 0)) return null;
  const pxPerMeter = forcedPx > 0 ? forcedPx : Math.max(1, Math.min(8, 900 / maxDepth));
  const sy = (d) => PAD_TOP + d * pxPerMeter;
  const H = sy(maxDepth) + PAD_BOTTOM;
  // #5677 — the keys of the stacked tracks stand right of the log (its height is the depth scale's), in as many columns as they need
  const keyLines = tracks.filter((t) => t.kind === "stack" && t.rows.length).flatMap((t) => [{ head: t.name }, ...t.key]), perCol = Math.max(4, Math.floor((H - PAD_TOP) / KEY_LINE));
  const keyX = DEPTH_COL_W + tracks.length * TRACK_W + 4, W = keyX + 6 + Math.ceil(keyLines.length / perCol) * KEY_W;

  let body = "";
  // Depth gridlines/labels every ~10 rendered pixels' worth of meters, same idea StripLog uses.
  const depthStep = forcedStep > 0 ? forcedStep : Math.max(5, Math.ceil(maxDepth / 20 / 5) * 5); // #3764 — side by side: one step for every column
  for (let d = 0; d <= maxDepth; d += depthStep) {
    const y = sy(d);
    body += `<line x1="${DEPTH_COL_W}" y1="${y}" x2="${keyX}" y2="${y}" stroke="#e6e8eb" stroke-width="1"/>`;
    body += `<text x="4" y="${y + 3.5}" font-size="10" fill="#5a6472">${d}</text>`; // #3900: 10 px
  }
  let x = DEPTH_COL_W;
  tracks.forEach((t) => {
    // TASKS.csv #2481 — a name too long for its track ran into the next one: sized to fit (down to 7 px), and on two lines when even that is too wide
    const hl = headerLines(t.label, TRACK_W - 8), hs = Math.max(7, Math.min(10, (TRACK_W - 8) / (hl.reduce((p, l) => Math.max(p, l.length), 1) * 0.62)));
    body += hl.length > 1
      ? `<text x="${x + 2}" y="${16 - hs - 1}" font-size="${hs.toFixed(1)}" font-weight="600" fill="#1a2028">${hl.map((l, k) => `<tspan x="${x + 2}" dy="${k ? hs + 1 : 0}">${esc(l)}</tspan>`).join("")}<title>${esc(t.label)}</title></text>`
      : `<text x="${x + 2}" y="16" font-size="${hs === 10 ? 10 : hs.toFixed(1)}" font-weight="600" fill="#1a2028">${esc(t.label)}</text>`;
    body += `<rect x="${x}" y="${PAD_TOP - 2}" width="${TRACK_W - 6}" height="${sy(maxDepth) - PAD_TOP + 2}" fill="none" stroke="#c7ccd3" stroke-width="1"/>`;
    if (t.kind === "fill") body += fillTrack(t.rows, x, sy, t.colorFn, t.nameFn, t.label === "Litho" && lithoPatterns ? (v) => (lithoPatterns.tiles[lithoPatterns.byCode[v]] ? lithoPatterns.byCode[v] : null) : null);
    else if (t.kind === "stack") body += stackTrack(t.rows, x, sy);
    else if (t.kind === "tick") body += tickTrack(t.rows, x, sy, t.colorFn);
    else if (t.kind === "bar") body += barTrack(t.rows, x, sy, t.max);
    else if (t.kind === "assay") body += assayTrack(t.rows, x, sy, t.sym, t.unit, elementUnits, sy(maxDepth), assayRanges?.[t.sym] || null); // #1480; assayRanges: #2605
    x += TRACK_W;
  });
  keyLines.forEach((k, i) => {
    const kx = keyX + Math.floor(i / perCol) * KEY_W, ky = PAD_TOP + (i % perCol) * KEY_LINE;
    body += k.head ? `<text x="${kx}" y="${ky + 9}" font-size="10" font-weight="600" fill="#1a2028">${esc(fitText(k.head, KEY_W - 6))}</text>`
      : `<rect x="${kx}" y="${ky + 1}" width="8" height="8" fill="${k.color}" stroke="#c7ccd3" stroke-width="0.5"/><text x="${kx + 12}" y="${ky + 9}" font-size="10" fill="#1a2028">${esc(fitText(k.name, KEY_W - 18))}</text>`;
  });

  const title = `${esc(holeId)}${collar ? ` — ${maxDepth.toFixed(0)} m` : ""}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 20}" width="${W}" height="${H + 20}" font-family="${FIGURE_FONT.replace(/"/g, "&quot;")}">` // #1089
    + `<rect x="0" y="0" width="${W}" height="${H + 20}" fill="#ffffff"/>`
    + (lithoPatterns ? `<defs>${patternDefs(lithoPatterns.tiles)}</defs>` : "") // #1995
    + `<text x="4" y="20" font-size="12" font-weight="700" fill="#1a2028">${title}</text>`
    + `<g transform="translate(0,20)">${body}</g>`
    + `</svg>`;
  return { svg, width: W, height: H + 20, pxPerMeter }; // pxPerMeter: #1480, Layout's depth scale
}

// Rasterizes buildStripLogSvgMarkup's output into a PNG data URL, the same SVG->canvas->PNG technique
// StripLog.jsx's own exportPNG button already uses. Returns null if the hole had nothing to draw.
export async function buildStripLogDataUrl({ holeId, collars, layers, legendOverride = null, assays = [], assaySymbols = [], elementUnits = {}, lithoPatterns = false, assayRanges = null, customTracks = [], logTracks = false }) { // lithoPatterns: #1995; assayRanges: #2605; logTracks: #3710
  let pats = null;
  if (lithoPatterns && (layers.litho || []).length) { // #1995 — the project's codes (the same pattern on every page), then this hole's tiles
    const byCode = lithoPatternMap(layers.litho, (v) => legendOverride?.litho?.[v]?.label || lithoLabel(v), legendOverride?.litho);
    const here = [...new Set((layers.litho || []).filter((r) => r.hole_id === holeId).map((r) => byCode[r.value]).filter((c) => c != null))];
    pats = { byCode, tiles: await loadPatternTiles(here) };
  }
  const built = buildStripLogSvgMarkup({ holeId, collars, layers, legendOverride, assays, assaySymbols, elementUnits, lithoPatterns: pats, assayRanges, customTracks, logTracks }); // legendOverride: #1092; assays: #1480
  if (!built) return null;
  const { width, height, pxPerMeter } = built;
  const svg = await embedFigureFont(built.svg).catch(() => built.svg); // #2610 — the atlas page's log in the sheet's Exo 2
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(tr("Couldn't rasterize the strip log for \"{holeId}\".", { holeId })));
      el.src = url;
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale; canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL("image/png"), aspect: width / height, height, depthHeightAtCaptureM: height / pxPerMeter }; // height: #1478, for the printed text size; depth: #1480
  } finally {
    URL.revokeObjectURL(url);
  }
}
