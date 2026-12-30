// TASKS.csv #5705 — the hole log and the intercept table in the shared frame of the one-click sheets (lib/sheetFrame.js), as the plan map and the
// cross-section already are. The log is the strip log window's own picture without its heading and colour keys, which stand in the box; the table is the
// Best intercepts table that was sent, its cells unchanged, with each hole's azimuth / dip and a small map of the holes. What does not fit one page goes
// on to the next, with the headings again. Pure: a page's items from what is given; lib/layoutSheets.js and the Layout page call it.
import { sheetFrameRects, sheetBoxElements } from "./sheetFrame.js";
import { textLines } from "./creditLine.js";
import { isTailRow, measureTableText } from "./collarTable.js";
import { arrMax } from "./arrayStats.js";
import { layoutFontStack } from "./layoutFonts.js";
import { dipPrinted, azPrinted } from "./dipText.js";
import { stripLogGeometry, splitStripLog, wholeStripLog, pageWidthDenom, sliceLabelPt } from "./stripLogPages.js";
import { M_PER_PAGE_PX } from "./captureScale.js";
import { t as tr } from "./i18n.js";
import { sheetText, sheetComma, METALS } from "./sheetText.js"; // #6046

const PAD = 14, IN = 6, LINE = 15, NOTE_GAP = 6; // page px: the box's padding, the picture inside its frame, a text line, the gap over the table's note
const NAVY = "#163747", TEAL = "#006965", GREY = "#637784";
const measureNow = () => measureTableText(layoutFontStack());
const ruled = (stamp, d) => ({ id: `sheetframe_${stamp}`, type: "rect", x: d.x, y: d.y, w: d.w, h: d.h, stroke: NAVY, strokeWidth: 1, fill: "#ffffff", fillOpacity: 0 });
// a hole's direction at its collar, to one decimal as everywhere (#3878); a vertical hole has no azimuth
const attitude = (c) => {
  const dip = c?.dip === "" || c?.dip == null ? NaN : Number(c.dip);
  if (!Number.isFinite(dip)) return null;
  const az = c.azimuth === "" || c.azimuth == null || Math.abs(dip) >= 89.5 || !Number.isFinite(Number(c.azimuth)) ? "—" : `${azPrinted(c.azimuth)}°`;
  return { az, dip: `${dipPrinted(dip, { downPositive: true })}°` };
};

// ---- a key whose swatches run on like words (el.flow): rows of [name, colour, { pattern | svg }], a heading { heading } and a line of words { note }
const SPACE = /[^\S\u00a0]+/; // a no-break space holds its words together
const words = (text, width, px, measure, bold = false) => { // -> its lines; a word wider than the room is cut into pieces, never lost
  const out = [];
  let line = "";
  for (let word of String(text ?? "").split(SPACE).filter(Boolean)) {
    if (line && measure(`${line} ${word}`, px, bold) <= width) { line += ` ${word}`; continue; }
    if (line) out.push(line);
    while (measure(word, px, bold) > width && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && measure(word.slice(0, n), px, bold) > width) n--;
      out.push(word.slice(0, n)); word = word.slice(n);
    }
    line = word;
  }
  if (line) out.push(line);
  return out.length ? out : [""];
};
const SLACK = 1.03; // the print sets text a little wider than it is measured
// The key's lines at `px` type in `w` px. -> [{ h, head | note: text, item } | { h, cells: [{ item, text, swatch }] }]
export function flowLines(items, w, px, measure, stack = false) {
  const out = [], lineH = px + 4, m = (s, p, b) => measure(s, p, b) * SLACK;
  let row = null, used = 0;
  (items || []).forEach(([name, , opt], item) => {
    if (opt?.heading || opt?.note) {
      row = null;
      words(name, w, px, m, !!opt.heading).forEach((text, k) => out.push({ h: lineH + (opt.heading && !k && out.length ? 5 : 0), [opt.heading ? "head" : "note"]: text, item }));
      return;
    }
    const lead = px + 3, texts = words(name, w - lead, px, m), cw = lead + m(texts[0], px) + 10;
    if (!row || stack || used + cw - 10 > w) { row = { h: lineH, cells: [] }; used = 0; out.push(row); }
    row.cells.push({ item, text: texts[0], swatch: true }); used += cw;
    if (texts.length > 1) { texts.slice(1).forEach((text) => out.push({ h: lineH, cells: [{ item, text }] })); row = null; }
  });
  return out;
}
const linesH = (lines) => lines.reduce((n, l) => n + l.h, 0);
// The largest type at which the whole key fits its box. -> { px, lines, left: the rows that still do not fit at the smallest }
export const FLOW_PX = 11;
export function flowFit(items, { w, h, stack = false, minPx = 6.7 /* 5 pt */, measure = measureNow() }) {
  let px = FLOW_PX, lines = flowLines(items, w, px, measure, stack);
  while (linesH(lines) > h && px > minPx) { px = Math.max(minPx, px - 0.5); lines = flowLines(items, w, px, measure, stack); }
  if (linesH(lines) <= h) return { px, lines, left: 0 };
  let n = 0, used = px + 4; // the line that says how many are left out
  while (n < lines.length && used + lines[n].h <= h) used += lines[n++].h;
  while (n > 0 && lines[n - 1].head != null) n--;
  const first = lines[n]?.item ?? lines[n]?.cells?.[0].item ?? 0;
  return { px, lines: lines.slice(0, n), left: items.slice(first).filter((it) => !it[2]?.heading && !it[2]?.note).length };
}
// The key cut into parts that each fit `h` at a readable size (6 pt): a group that goes on repeats its name. -> [items]
const KEY_MIN_PX = 8;
function keyParts(items, w, h, measure) {
  if (!items.length || linesH(flowLines(items, w, KEY_MIN_PX, measure)) <= h) return [items];
  const parts = [], room = h - 2 * (KEY_MIN_PX + 4); // the line that sends the reader on
  let part = [], heading = null;
  for (const it of items) {
    if (it[2]?.heading) heading = it;
    const next = [...part, it];
    if (part.length && linesH(flowLines(next, w, KEY_MIN_PX, measure)) > room) {
      const tail = part[part.length - 1]?.[2]?.heading ? part.pop() : null;
      if (part.length) parts.push(part);
      part = it[2]?.heading ? [it] : [...(tail ? [tail] : heading ? [[sheetText("{name} (continued)", { name: heading[0] }), null, { heading: true, again: true }]] : []), it];
    } else part = next;
  }
  if (part.length) parts.push(part);
  return parts;
}

// ---- the hole log
const LOG_STRIP = 260; // a portrait log's box: its keys need more than the plan map's 210
const READABLE_PT = 6;
const partsH = (parts) => parts.reduce((n, [a, b]) => n + (b - a), 0);
// one page: the picture as large as the frame lets it be, the box with the hole's facts and its key
export function framedLogPage({ format, credit = "", stamp, logo = null, projectName = null, pic, figure, facts = "", key = [] }) {
  const at = { credit, project: projectName, minStrip: LOG_STRIP }, { drawing: d, box, strip } = sheetFrameRects(format, at);
  const px = pic?.slice?.parts ? partsH(pic.slice.parts) : pic?.naturalH || 0, aspect = pic ? (px > 0 && pic.naturalW > 0 ? pic.naturalW / px : pic.aspect || 0.3) : 1;
  const h = Math.min(d.h - 2 * IN, (d.w - 2 * IN) / aspect), w = h * aspect;
  const els = [ruled(stamp, d)];
  if (pic) els.push({ ...pic, id: `image_${stamp}`, x: Math.round(d.x + (d.w - w) / 2), y: d.y + IN, w, h, aspect, boundTo: undefined, sheetCopy: true, framed: 2 });
  const items = sheetBoxElements({ format, credit, stamp, logo, project: projectName, figure, north: false, scale: false, minStrip: LOG_STRIP });
  const by = (id) => items.find((e) => e.id === `${id}_${stamp}`), column = by("sheetname").w;
  const area = strip ? { x: box.x + 2 * PAD + column, y: box.y + PAD, w: 2 * column + PAD - (logo ? by("sheetlogo").w + 8 : 0), end: box.y + box.h - PAD } : { x: box.x + PAD, y: by("sheetrule1").y + 10, w: column, end: by("sheetrule2").y - 8 };
  if (facts) {
    els.push({ id: `sheetlog_${stamp}`, type: "text", x: Math.round(area.x), y: Math.round(area.y), w: Math.round(area.w), fontSize: 11, text: facts, made: facts /* #6089 */ });
    area.y += facts.split("\n").reduce((n, l) => n + textLines(l, area.w, 11), 0) * LINE + 6;
  }
  if (key.length) els.push({ id: `legend_${stamp}`, type: "legend", flow: true, items: key, frameWidth: 0, x: Math.round(area.x), y: Math.round(area.y), w: Math.floor(area.w), h: Math.floor(area.end - area.y) });
  return { stamp, elements: [...els, ...items], keyBox: { w: Math.floor(area.w), h: Math.floor(area.end - area.y) } };
}
const m1 = (v) => Number(v).toFixed(1);
const depthText = (v) => (Math.abs(v) < 0.05 ? "0" : m1(v));
// the log's pages. source: the newest strip log on a page; holes: the collars with their direction; crop: the picture cut to each page's part of it
// -> { pages: [{ elements }] }
export function framedLog({ format, credit = "", source, stamp = 0, logo = null, projectName = null, holes = [], crop = null, measure = measureNow() }) {
  const whole = wholeStripLog(source), info = whole.logSheet || null, geo = info ? stripLogGeometry(whole) : null; // an older picture, an atlas page's or several logs side by side keep their heading and keys in the picture
  const named = /^Strip log — (.+?)(?:,\s*-?[\d.]+--?[\d.]+ m)?\s*$/.exec(String(whole.label || "")), figure = info || named ? `${sheetText("Hole log")} ${info?.holeId ?? named[1]}` : String(whole.label || sheetText("Hole log"));
  const base = { format, credit, logo, projectName, figure };
  if (!geo) return { pages: [framedLogPage({ ...base, stamp, pic: whole, key: whole.keyDrawn ? [] : (whole.legendItems || []).map(([n, c, o, pattern]) => [n, c, pattern != null ? { pattern } : o || undefined]) })] };
  const { drawing: d, page } = sheetFrameRects(format, { credit, project: projectName, minStrip: LOG_STRIP });
  const body = whole.naturalH - geo.bandPx, k1 = Math.min((d.w - 2 * IN) / geo.naturalW, (d.h - 2 * IN) / body);
  let slices = [{ parts: [[geo.bandPx, whole.naturalH]], from: geo.d0, to: geo.d1 }];
  if (source.slice?.of > 1 || sliceLabelPt(k1) < READABLE_PT) { // too deep to be read on one page, or already split by the user: over pages, at that depth scale
    const own = source.slice?.of > 1 && source.w > 0 ? source.w / geo.naturalW : null, widest = pageWidthDenom(whole, d.w - 2 * IN);
    const denom = own && own * geo.naturalW <= d.w - 2 * IN ? whole.depthHeightAtCaptureM / (own * geo.naturalH * M_PER_PAGE_PX) : widest;
    const r = denom ? splitStripLog(whole, { pageW: page.w, pageH: page.h, denom, x: d.x + IN, y: d.y + IN, top: d.y + IN, bottom: page.h - (d.y + d.h) + IN, right: page.w - (d.x + d.w) + IN, band: false }) : null;
    if (r?.pages?.length > 1) slices = r.pages;
  }
  const n = slices.length, dir = attitude((holes || []).find((c) => String(c.hole_id) === String(info.holeId))), f = info.facts || {};
  const factsOf = (s, i) => [f.at ? `${sheetText("Collar")} ${f.at}` : sheetText("Collar position not loaded"),
    [dir && sheetText("Azimuth {az}, dip {dip}", dir), f.eoh != null && sheetText("EOH {d} m", { d: m1(f.eoh) })].filter(Boolean).join(sheetComma()),
    sheetText("Depth {a}–{b} m along the hole", { a: depthText(s.from), b: m1(s.to) }), `${sheetText("Page {n} of {m}", { n: i + 1, m: n })} · GeoStrix`].filter(Boolean).join("\n");
  const pics = n > 1 && crop ? crop(whole.src, slices.map((s) => s.parts)) : null, per = whole.naturalH / whole.depthHeightAtCaptureM; // px per metre
  const { h, w, aspect, depthHeightAtCaptureM, src } = whole;
  const picOf = (s, i) => ({ ...whole, ...(pics?.[i] ? { src: pics[i] } : {}), depthHeightAtCaptureM: partsH(s.parts) / per, slice: { parts: s.parts, page: i + 1, of: n, from: s.from, to: s.to, batch: `sheet_${stamp}`, whole: { h, w, aspect, depthHeightAtCaptureM, ...(pics?.[i] && !i ? { src } : {}) } } });
  const key = info.key || [], make = (i, keyItems) => framedLogPage({ ...base, stamp: n > 1 ? `${stamp}_${i + 1}` : stamp, pic: picOf(slices[i], i), facts: factsOf(slices[i], i), key: keyItems });
  const pages = slices.map((s, i) => make(i, key)), parts = keyParts(key, pages[0].keyBox.w, pages.reduce((a, p) => Math.min(a, p.keyBox.h), Infinity), measure);
  if (parts.length === 1) return { pages };
  // more codes than the box holds at a size that can be read: the key goes on in the next pages' boxes, or on a page of its own
  const say = (text) => [text, null, { note: true }];
  if (parts.length <= n) return { pages: slices.map((s, i) => make(i, [...parts[i % parts.length], say(i + 1 < parts.length ? sheetText("The key continues on the next page.") : i < parts.length ? sheetText("The key starts on page 1.") : sheetText("The rest of the key: pages 1 to {n}.", { n: parts.length }))])) };
  const first = slices.map((s, i) => make(i, [...parts[0], say(sheetText("The rest of the key is on the last page."))])), last = `${stamp}_key`, { drawing } = sheetFrameRects(format, { credit, project: projectName, minStrip: LOG_STRIP });
  const rest = framedLogPage({ ...base, stamp: last, pic: null, facts: "" }).elements;
  return { pages: [...first, { stamp: last, elements: [...rest, { id: `legend_${last}`, type: "legend", flow: true, items: parts.slice(1).flatMap((p, i) => (i && p[0][2]?.again ? p.slice(1) : p)), frameWidth: 0, x: drawing.x + PAD, y: drawing.y + PAD, w: drawing.w - 2 * PAD, h: drawing.h - 2 * PAD }] }] };
}

// ---- the intercept table
export const TABLE_PT = 9;
const TABLE_MIN_PX = (5 * 96) / 72;
const headWords = (h) => String(h ?? "").split(SPACE);
const unitWhole = (h) => String(h ?? "").replace(/\([^()]{1,14}\)/g, (u) => u.replace(/ /g, "\u00a0")); // "(% × m)" stays on one line
// the narrowest a heading may be to stand on `n` lines, px at `m`
const headRoom = (h, n, m) => {
  const s = headWords(h), tries = s.flatMap((_, i) => s.slice(i).map((__, k) => m(s.slice(i, i + k + 1).join(" ")))).sort((p, q) => p - q);
  return tries.find((w) => words(h, w + 0.01, 1, m).length <= n) ?? tries[tries.length - 1];
};
// The table's own layout, the same for the page's planner and for the page: the columns share the width by what they need, the headings wrap.
// need: each column's widest cell at 1 px type. -> { px, widths, headLines, headH, rowH, fits }
export function sheetTableFit({ columns: heads = [], need = [], fontPt = TABLE_PT, widthPx, measure = measureNow() }) {
  const columns = heads.map(unitWhole);
  const at = (px) => { const pad = 2 * Math.round(px * 0.6); return columns.map((h, j) => Math.max((need[j] || 0) * px * SLACK, arrMax(headWords(h).map((s) => measure(s, px, true))) * SLACK) + pad); };
  let px = (fontPt * 96) / 72, least = at(px);
  const sum = (a) => a.reduce((n, v) => n + v, 0);
  while (sum(least) > widthPx && px > TABLE_MIN_PX) { px = Math.max(TABLE_MIN_PX, px - 0.25); least = at(px); }
  const pad = 2 * Math.round(px * 0.6);
  // the spare width: first so that no heading takes more lines than it must (all on one, else two, else three), then to every column alike
  const head = (n) => columns.map((h, j) => Math.max(least[j], headRoom(h, n, (t) => measure(t, px, true) * SLACK) + pad + 1)), wide = [1, 2, 3, 4].map(head).find((w) => sum(w) <= widthPx) || least;
  const even = Math.max(0, widthPx - sum(wide)) / Math.max(1, columns.length), widths = wide.map((w) => w + even);
  const headLines = columns.map((h, j) => words(h, widths[j] - pad + 0.5, px, (s, p, b) => measure(s, p, b) * SLACK, true).map((l) => l.replace(/\u00a0/g, " ")));
  return { px, pad: pad / 2, widths, headLines, headH: Math.round(arrMax(headLines.map((l) => l.length)) * px * 1.25 + px * 0.9), rowH: Math.round(Math.max(14, px * 2)), fits: sum(least) <= widthPx + 0.5 };
}
const mark = (shape) => ({ svg: `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">${shape}</svg>` });
const inTable = () => [sheetText("Hole in this table"), TEAL, mark(`<circle cx="6" cy="6" r="4.5" fill="${TEAL}"/>`)], other = () => [sheetText("Other hole"), GREY, mark(`<circle cx="6" cy="6" r="3.2" fill="none" stroke="${GREY}"/>`)];
// the holes of the project as dots in w x h px, those of the table filled; north up the page
export function holeMapSvg(holes, picked, w, h) {
  const at = (holes || []).filter((c) => c.x !== "" && c.y !== "" && c.x != null && c.y != null && Number.isFinite(Number(c.x)) && Number.isFinite(Number(c.y)));
  if (!at.length || !(w > 20) || !(h > 20)) return null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const c of at) { const x = Number(c.x), y = Number(c.y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const k = Math.min(x1 > x0 ? (w - 16) / (x1 - x0) : Infinity, y1 > y0 ? (h - 16) / (y1 - y0) : Infinity), s = Number.isFinite(k) ? k : 0, seen = new Set();
  const dots = (chosen) => at.filter((c) => picked.has(String(c.hole_id)) === chosen).map((c) => {
    const x = (w / 2 + (Number(c.x) - (x0 + x1) / 2) * s).toFixed(1), y = (h / 2 - (Number(c.y) - (y0 + y1) / 2) * s).toFixed(1), id = `${chosen}${x},${y}`;
    if (seen.has(id)) return "";
    seen.add(id);
    return chosen ? `<circle cx="${x}" cy="${y}" r="4" fill="${TEAL}"/>` : `<circle cx="${x}" cy="${y}" r="2.4" fill="none" stroke="${GREY}"/>`;
  }).join("");
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${dots(false)}${dots(true)}</svg>`, others: at.some((c) => !picked.has(String(c.hole_id))) };
}
const noteOf = ({ from, note, ranked, first, shown, total, more, cut = 0 }) => [
  from && `${from}.`,
  ranked && first === 1 ? tr("Top {n} of {total} by grade × length.", { n: shown, total }) : tr("Rows {a}–{b} of {n}.", { a: first, b: first + shown - 1, n: total }),
  cut > 0 && tr("Next {n} not shown.", { n: cut }), // a smaller paper that does not hold the page's rows
  more && !cut && `${tr("Continued on the next page")}.`,
  note].filter(Boolean).join(" ");
// one page of the table; the rows that do not fit it stay with it (allRows) and are counted in the note. shrink: smaller type first, so that a page made
// for other paper keeps its rows (the next page starts after them)
export function framedInterceptPage({ format, credit = "", stamp, logo = null, projectName = null, holes = [], figure, table, rows, first = 1, total, more = false, batch, shrink = false, measure = measureNow() }) {
  const { drawing: d, box, strip } = sheetFrameRects(format, { credit, project: projectName });
  const said = { from: table.from, note: table.sheetNote, ranked: table.ranked, first, total, more };
  const roomAt = (fontPt, cut) => { const fit = sheetTableFit({ columns: table.columns, need: table.need, fontPt, widthPx: d.w - 2, measure }), noteH = textLines(noteOf({ ...said, shown: rows.length, cut }), d.w, 11) * LINE + NOTE_GAP; return Math.max(1, Math.floor((d.h - 2 - fit.headH - noteH) / fit.rowH)); };
  let fontPt = shrink ? TABLE_PT : table.fontPt, room = roomAt(fontPt, 0);
  while (shrink && room < rows.length && fontPt > 5) { fontPt -= 0.5; room = roomAt(fontPt, 0); }
  if (shrink && room < rows.length) room = roomAt(fontPt, rows.length);
  const kept = rows.slice(0, room), cut = shrink ? rows.length - kept.length : 0;
  const el = { ...table, fontPt, id: `table_${stamp}`, type: "table", source: "static", look: "sheet", x: d.x, y: d.y, w: d.w, frameWidth: 1, frameColor: NAVY, title: "", rows: kept, allRows: kept.length < rows.length ? rows : undefined, note: noteOf({ ...said, shown: kept.length, cut }), sheetRows: { first, total, more, batch }, sheetCopy: true };
  const items = sheetBoxElements({ format, credit, stamp, logo, project: projectName, figure, north: false, scale: false });
  const by = (id) => items.find((e) => e.id === `${id}_${stamp}`), column = by("sheetname").w, x = box.x + PAD;
  const key = strip ? { x: x + column + PAD, y: box.y + PAD } : { x, y: by("sheetrule1").y + 12 };
  const mapAt = strip ? { x: Math.round(x + 2 * (column + PAD)), y: box.y + PAD, w: column - (logo ? by("sheetlogo").w + 8 : 0), h: box.h - 2 * PAD } : { x, y: key.y + 44, w: column, h: by("sheetrule2").y - 8 - key.y - 44 };
  const map = holeMapSvg(holes, new Set(kept.map((r) => String(r[0]))), Math.round(mapAt.w), Math.round(mapAt.h));
  const extra = map ? [
    { id: `legend_${stamp}`, type: "legend", flow: true, stack: true, items: map.others ? [inTable(), other()] : [inTable()], frameWidth: 0, x: Math.round(key.x), y: Math.round(key.y), w: Math.round(column), h: 36 },
    { id: `sheetmap_${stamp}`, type: "image", made: true /* #6089 */, label: "Holes", src: `data:image/svg+xml;base64,${btoa(map.svg)}`, ...mapAt, x: Math.round(mapAt.x), y: Math.round(mapAt.y), w: Math.round(mapAt.w), h: Math.round(mapAt.h), aspect: mapAt.w / mapAt.h }] : [];
  return { stamp, elements: [el, ...items, ...extra], room };
}
const DIGITS = /\d+/;
const tailCount = (rows) => { const last = rows?.[rows.length - 1]; return isTailRow(last) ? Number(DIGITS.exec(String(last[0]).replace(/[,\u00a0\u202f](?=\d{3})/g, ""))?.[0]) || 0 : 0; };
const numberIn = (text) => Number(/[\d.]+/.exec(String(text))?.[0]);
// the table prints its digits at one width, which a canvas cannot measure: each counts as a 4, Exo 2's widest ("17.65 (17.25 sampled)" was cut by 4 px)
const sameDigits = (text) => String(text).replace(/[0-9]/g, "4");
// the sheet's pages. source: the table sent from Best intercepts; rest: the rows of the pages it was continued on
export function framedIntercepts({ format, credit = "", source, rest = [], stamp = 0, logo = null, projectName = null, holes = [], measure = measureNow() }) {
  const again = source.look === "sheet", sent = again ? source.allRows || source.rows || [] : source.rows || [], columns = source.columns || [];
  const data = [...sent, ...rest].filter((r) => !isTailRow(r)), total = again ? source.sheetRows?.total ?? data.length : data.length + tailCount(rest.length ? rest : sent);
  const dirs = new Map((holes || []).map((c) => [String(c.hole_id), attitude(c)]));
  const rows = again ? data : data.map((r) => { const a = dirs.get(String(r[0])); return [...r, a ? `${a.az} / ${a.dip}` : "—"]; });
  const heads = again ? columns : [...columns, tr("Az / dip")];
  const gl = columns.findIndex((h) => String(h).split("×").length > 2 /* 'Grade × length (g/t × m)', in any language */), falls = gl >= 0 && data.every((r, i) => !i || numberIn(r[gl]) <= numberIn(data[i - 1][gl])); // best first, unless the table was sorted another way
  const symbol = String(source.from || "").split(" ≥")[0].trim(), grade = again ? source.bold : columns.findIndex((h) => String(h).startsWith(`${symbol} (`));
  const table = {
    ...source, columns: heads, need: heads.map((_, j) => arrMax(rows.map((r) => measure(sameDigits(r[j] ?? ""), 1, j === grade)))), bold: grade, ranked: again ? source.ranked : falls,
    align: heads.map((_, j) => (j && (source.align?.[j] ?? "right") === "right" ? "right" : "left")), fontPt: TABLE_PT, sheetNote: again ? source.sheetNote : source.note || "", boundTo: undefined, continues: undefined, fitPt: undefined, wrapHead: undefined, fitFails: undefined,
  };
  const figure = symbol ? sheetText("Best {metal} intercepts", { metal: METALS[symbol] ? sheetText(METALS[symbol]) : symbol }) : sheetText("Best intercepts");
  const args = { format, credit, logo, projectName, holes, figure, table, total, batch: `sheet_${stamp}`, measure }, page = (stampOf, a, b) => framedInterceptPage({ ...args, stamp: stampOf, rows: rows.slice(a, b), first: a + 1, more: b < rows.length });
  const one = framedInterceptPage({ ...args, stamp, rows, first: 1 });
  if (one.room >= rows.length) return { pages: [one] };
  const room = Math.max(1, framedInterceptPage({ ...args, stamp, rows, first: 1, more: true }).room), cuts = [];
  for (let a = 0; a < rows.length; a += room) cuts.push([a, Math.min(rows.length, a + room)]);
  const [pa, pb] = cuts.slice(-2), few = Math.min(5, Math.ceil(room / 3)); // #3866 — a last page of two rows: the page before gives it some
  if (pb[1] - pb[0] < few) { pb[0] = pb[1] - few; pa[1] = pb[0]; }
  return { pages: cuts.map(([a, b], i) => page(`${stamp}_${i + 1}`, a, b)) };
}
