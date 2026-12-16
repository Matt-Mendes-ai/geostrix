// TASKS.csv #5220 — how wide a figure label is, without a browser: Help diagrams are static SVG (the app's Help and the manual), and CI has no browser to measure text. The estimate is deliberately on
// the WIDE side: test/figureLabels5220.test.mjs holds real widths measured in the app's font (Exo 2; Arabic falls back to the system's font) and the estimate must not be under any of them.
// Widths are in ems per character; a label is laid out at the text size it is drawn in (the manual and the PDF use the default, Large).

// the px of each size a figure's text may name, at a text-size bump of 0 / 2 / 4 px (app.css: --font-size-* and the two figure sizes)
export const figurePx = (bump) => ({ "var(--fig-note-size)": 10 + bump, "var(--fig-label-size)": 12 + bump, "var(--font-size-sm)": 11 + bump, "var(--font-size-base)": 12 + bump, "var(--font-size-lg)": 14 + bump, "var(--font-size-xl)": 17 + bump });
const SAFETY = 1.05; // a few single signs measured within a hair of the table
const ARABIC_WORD = 0.5;

const NARROW = new Set("ijlI'’.,:;|!"), SLIM = new Set("frt()[]-/\\\"“”"), BRACE = new Set("{}+*="), WIDE = new Set("mw"), WIDEST = new Set("MW@%"), SYMBOL = new Set("↔↕→←↑↓↺×≥≤≈°²³µ…—");
const isArabic = (c) => c >= "؀" && c <= "ۿ";
const isMark = (c) => (c >= "ً" && c <= "ٟ") || c === "ٰ" || (c >= "̀" && c <= "ͯ"); // harakat and combining accents take no width
export function charEm(c) {
  if (c === " " || c === " " || c === " ") return 0.27;
  if (isMark(c)) return 0;
  if (isArabic(c)) return 0.62;
  if (NARROW.has(c)) return 0.3;
  if (SLIM.has(c)) return 0.42;
  if (BRACE.has(c)) return 0.66;
  if (c === "N") return 0.77;
  if (WIDE.has(c)) return 0.88;
  if (WIDEST.has(c)) return 0.96;
  if (SYMBOL.has(c)) return 0.9;
  if (c >= "0" && c <= "9") return 0.62;
  if (c.toLowerCase() !== c) return 0.68; // a capital
  return c.toUpperCase() !== c ? 0.57 : 0.65;
}
export function estimateWidth(text, size, weight = 400, mono = false) {
  if (mono) return String(text).length * 0.62 * size * SAFETY;
  let em = 0;
  for (const c of String(text).normalize("NFD")) em += charEm(c);
  em += ARABIC_WORD * (String(text).match(/[\u0600-\u06ff]+/g) || []).length; // the isolated and final forms of a word are wider than its joined letters
  return em * size * SAFETY * (Number(weight) >= 600 ? 1.07 : 1);
}

// Where a label goes so that it stays inside its column. box = the room it has; returns null when it already fits, else { x, y, lines }.
// First choice: a small nudge along the line (a label over by a fifth of its width or less); next: wrap it at its spaces where it stands; last: move it in (and wrap to the whole figure).
import { struck } from "./figureStrokes.js";

export const LINE_EM = 1.15;
const widest = (items, width) => items.reduce((m, t) => Math.max(m, width(t)), 0);
const PAD = 1;
const wrap = (words, max, width) => words.reduce((lines, w) => { const last = lines[lines.length - 1]; if (lines.length && width(`${last} ${w}`) <= max) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); return lines; }, []);

export function placeLabel({ text, x, y, anchor = "start", size, weight = 400, mono = false, max = 0, box }) {
  const width = (t) => estimateWidth(t, size, weight, mono);
  const x0 = box.x + PAD, x1 = box.x + box.w - PAD;
  const W = width(text), limit = Math.min(max || x1 - x0, x1 - x0);
  const leftOf = (cx, w) => (anchor === "middle" ? cx - w / 2 : anchor === "end" ? cx - w : cx);
  const over = Math.max(x0 - leftOf(x, W), leftOf(x, W) + W - x1, 0);
  const top = Math.max(y, box.y + size);
  if (!over && W <= limit && top === y) return null;
  const nudge = (w) => { const l = Math.min(Math.max(leftOf(x, w), x0), x1 - w); return anchor === "middle" ? l + w / 2 : anchor === "end" ? l + w : l; };
  const words = String(text).split(" ").filter(Boolean);
  let lines = [text], at = x;
  if (W <= limit && over <= Math.min(0.2 * W, 30)) at = over ? nudge(W) : x;
  else {
    const room = Math.min(limit, anchor === "start" ? x1 - x : anchor === "end" ? x - x0 : 2 * Math.min(x - x0, x1 - x));
    const longest = widest(words, width);
    const here = words.length > 1 && room >= longest ? wrap(words, room, width) : null;
    if (here && here.length <= 3) lines = here;
    else {
      lines = W <= limit ? [text] : wrap(words, Math.max(limit, longest), width);
      at = nudge(Math.min(widest(lines, width), x1 - x0));
    }
  }
  return { x: at, y: top, lines };
}

// Every label of one figure at once: a label keeps to the room its row's neighbours leave it (columns), then a label that now runs into one above is moved down, and the figure grows to hold them.
// labels: [{ text, x, y, anchor, size, weight, mono, max }]; box: the viewBox. Returns { placed: [{ x, y, lines }], height }.
export function layoutLabels(labels, box, strokes = [], frames = []) {
  const x0 = box.x + PAD, x1 = box.x + box.w - PAD;
  const nat = labels.map((l) => { const w = estimateWidth(l.text, l.size, l.weight, l.mono), left = l.anchor === "middle" ? l.x - w / 2 : l.anchor === "end" ? l.x - w : l.x; return { ...l, w, left, right: left + w, c: left + w / 2 }; });
  const sameRow = (a, b) => Math.abs(a.y - b.y) < 0.6 * Math.max(a.size, b.size);
  // a label written inside a box (a button, a card, a page) keeps to that box's width
  const home = nat.map((a) => frames.filter((f) => a.c > f.l && a.c < f.r && a.y - 0.3 * a.size > f.t && a.y - 0.3 * a.size < f.b && f.r - f.l > 24).sort((m, n) => (m.r - m.l) * (m.b - m.t) - (n.r - n.l) * (n.b - n.t))[0]);
  const placed = nat.map((a, i) => {
    let lo = x0, hi = x1;
    nat.forEach((b, j) => {
      if (j === i || !sameRow(a, b)) return;
      if (b.c > a.c) { const edge = b.anchor === "start" ? b.left - 3 : (a.c + b.c) / 2 - 2; if (a.right > edge) hi = Math.min(hi, edge); }
      else if (b.c < a.c) { const edge = b.anchor === "end" ? b.right + 3 : (a.c + b.c) / 2 + 2; if (a.left < edge) lo = Math.max(lo, edge); }
    });
    const longest = widest(String(a.text).split(" "), (t) => estimateWidth(t, a.size, a.weight, a.mono));
    if (hi - lo < longest) { lo = Math.max(x0, Math.min(a.c - longest / 2, x1 - longest)); hi = lo + longest; } // no column that narrow holds the word: the column is that word's width
    return placeLabel({ ...a, max: home[i] ? Math.min(a.max || Infinity, home[i].r - home[i].l - 4) : a.max, box: { x: lo - PAD, w: hi - lo + 2 * PAD, y: box.y, h: box.h } }) || { x: a.x, y: a.y, lines: [a.text] };
  });
  // downwards only, row by row in reading order: a label that would run into one above moves down, and its whole row with it (a name keeps its value beside it)
  const blocks = [], rows = [];
  for (const i of [...nat.keys()].sort((a, b) => nat[a].y - nat[b].y || a - b)) {
    const last = rows[rows.length - 1];
    if (last && sameRow(nat[last[0]], nat[i])) last.push(i); else rows.push([i]);
  }
  let bottom = box.y + box.h;
  for (const row of rows) {
    const shape = row.map((i) => {
      const a = nat[i], p = placed[i];
      const w = widest(p.lines, (t) => estimateWidth(t, a.size, a.weight, a.mono));
      return { a, p, w, l: a.anchor === "middle" ? p.x - w / 2 : a.anchor === "end" ? p.x - w : p.x, tall: (p.lines.length - 1) * LINE_EM * a.size };
    });
    let down = 0;
    for (const b of [...blocks].sort((m, n) => m.t - n.t)) {
      for (const { a, p, w, l, tall } of shape) {
        const y = p.y + down;
        if (l < b.r - 1 && l + w > b.l + 1 && y - 0.9 * a.size < b.b - 1 && y + tall + 0.25 * a.size > b.t + 1) down = Math.max(down, b.b + 0.9 * a.size + 1 - p.y);
      }
    }
    for (const { a, p, w, l, tall } of shape) {
      p.y += down;
      blocks.push({ l, r: l + w, t: p.y - 0.9 * a.size, b: p.y + tall + 0.25 * a.size });
      bottom = Math.max(bottom, p.y + tall + 0.3 * a.size + 1);
    }
  }
  bottom = keepOffStrokes(nat, placed, home, { x0, x1, y0: box.y, bottom }, strokes);
  return { placed, height: Math.ceil(bottom - box.y) };
}

// TASKS.csv #5224 — a label a line runs through is moved off it: the nearest place, a little up, down or sideways (and, if need be, wrapped), that is clear of every line and every other label
function keepOffStrokes(nat, placed, home, { x0, x1, y0, bottom }, strokes) {
  const widthOf = (a, t) => estimateWidth(t, a.size, a.weight, a.mono);
  const rowsOf = (a, p) => p.lines.map((t, k) => { const w = widthOf(a, t), l = a.anchor === "middle" ? p.x - w / 2 : a.anchor === "end" ? p.x - w : p.x; return { l, r: l + w, y: p.y + k * LINE_EM * a.size, size: a.size, anchor: a.anchor }; });
  const crossed = (rows, clear = true) => rows.some((row) => strokes.some((s) => struck(s, row, clear)));
  const meets = (rows, others) => rows.some((m) => others.some((n) => Math.min(m.r, n.r) - Math.max(m.l, n.l) > 2 && Math.min(m.y + 0.25 * m.size, n.y + 0.25 * n.size) - Math.max(m.y - 0.95 * m.size, n.y - 0.95 * n.size) > 1));
  const steps = [];
  for (const dy of [0, -0.3, 0.3, -0.6, 0.6, -0.9, 0.9, -1.2, 1.2, -1.6, 1.6, -2.1, 2.1, -2.7, 2.7]) for (const dx of [0, -5, 5, -10, 10, -16, 16, -24, 24, -34, 34, -46, 46, -60, 60]) steps.push({ dx, dy, cost: Math.abs(dy) * 14 + Math.abs(dx) * 0.7 });
  steps.sort((m, n) => m.cost - n.cost);
  let low = bottom;
  nat.forEach((a, i) => {
    const p = placed[i];
    if (!crossed(rowsOf(a, p))) return;
    const others = nat.flatMap((b, j) => (j === i ? [] : rowsOf(b, placed[j])));
    const words = String(a.text).split(" ").filter(Boolean), longest = widest(words, (t) => widthOf(a, t));
    const shapes = [p.lines];
    if (words.length > 1) for (const f of [0.75, 0.55]) { const lines = wrap(words, Math.max(longest, f * widthOf(a, a.text)), (t) => widthOf(a, t)); if (lines.length <= 3 && lines.join("|") !== shapes[shapes.length - 1].join("|")) shapes.push(lines); }
    const f = home[i];
    let best = null;
    for (const clear of [true, false]) if (!best && (clear || crossed(rowsOf(a, p), false))) shapes.forEach((lines, k) => {
      for (const s of steps) {
        const cost = s.cost + k * 12;
        if (best && cost >= best.cost) break;
        const at = { x: p.x + s.dx, y: p.y + s.dy * a.size, lines }, rows = rowsOf(a, at), tail = rows[rows.length - 1].y + 0.3 * a.size + 1;
        if (rows.some((m) => m.l < x0 || m.r > x1) || at.y - a.size < y0 || tail > bottom + 18) continue;
        if (f && rows.some((m) => m.l < f.l || m.r > f.r || m.y - 0.75 * m.size < f.t || m.y + 0.15 * m.size > f.b)) continue;
        if (crossed(rows, clear) || meets(rows, others)) continue;
        best = { ...at, cost, tail };
        break;
      }
    });
    if (best) { placed[i] = { x: best.x, y: best.y, lines: best.lines }; low = Math.max(low, best.tail); }
  });
  return low;
}
