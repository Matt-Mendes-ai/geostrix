// TASKS.csv #6095 — a drill plan's own notes (the holes left without a label, how the traces were drawn, the grid and its CRS) inside its frame: each was one line from the lower right corner, so in a
// frame about 260 px wide the traces note was cut at the left and ran over the holes. They wrap, and where a collar or a grid number stands under them they take a narrower block, another corner or a
// smaller size. Where one line each has room, they stay as they were. Pure.
import { nameWidth, planPoints } from "./drillPlan.js";

const WIDE = { "Courier New": 0.61, Verdana: 0.6 }; // ems a character, at least
export const noteWidth = (text, fontPx, family = null) => Math.max(nameWidth(text, fontPx), String(text).length * fontPx * (WIDE[family] || 0.56));
export const boxesMeet = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const inside = (a, b) => a.x0 >= b.x0 - 0.01 && a.x1 <= b.x1 + 0.01 && a.y0 >= b.y0 - 0.01 && a.y1 <= b.y1 + 0.01;
function wrap(text, width, wide) {
  const out = [];
  for (const word of String(text).split(/\s+/).filter(Boolean)) { const next = out.length ? `${out.at(-1)} ${word}` : word; if (out.length && wide(next) <= width) out[out.length - 1] = next; else out.push(word); }
  return out;
}

const SHARES = [1, 0.75, 0.6, 0.48, 0.38], CORNERS = [[true, true], [false, true], [true, false], [false, false]]; // [right, low]
// the notes as one block in one place -> { at, fs, box, rows: [{ text, x, y, anchor, w }], cost, plain } or null where it does not fit. rows: the notes, top to bottom; at: { step (px smaller), share (of the
// frame's width), corner }. opts: { w, h, fontPx, family, holes: drillPlanGeometry's, r: a collar's radius, numbers: the grid numbers' boxes, taken: boxes no note may touch, inset: the margin, corner: the scale's box, lower left (#6092): the notes on that side stand above it }
function captionAt(rows, { w, h, fontPx, family = null, holes = [], r = 3, numbers = [], taken = [], inset = 6, corner = null, points = planPoints(holes) }, at) {
  const fs = fontPx - at.step, pitch = fs + 4, room = w - 2 * inset, wide = (t) => noteWidth(t, fs, family), [right, low] = CORNERS[at.corner];
  const lines = rows.flatMap((t) => (wide(t) <= room * at.share ? [t] : wrap(t, room * at.share, wide))), bw = lines.reduce((m, t) => Math.max(m, wide(t)), 0), bh = lines.length * pitch - 3;
  const x = right ? w - inset : inset, y0 = low ? (corner && !right ? corner.y0 - 3 : h - inset) - (lines.length - 1) * pitch - fs + 1 : fontPx + inset + 4, box = { x0: right ? x - bw - 1 : x - 1, x1: right ? x + 1 : x + bw + 1, y0, y1: y0 + bh };
  if (bw > room + 0.01 || y0 < 0 || box.y1 > h || taken.some((b) => boxesMeet(b, box))) return null;
  const under = holes.filter((q) => q.inside && boxesMeet({ x0: q.ax - r, x1: q.ax + r, y0: q.ay - r, y1: q.ay + r }, box)).length, hidden = numbers.filter((b) => boxesMeet(b, box)).length;
  const plain = !at.step && !at.corner && lines.length === rows.length && !under && !hidden;
  const crossed = plain ? 0 : new Set(points.filter((p) => p.x > box.x0 && p.x < box.x1 && p.y > box.y0 && p.y < box.y1).map((p) => p.id)).size;
  return { at, fs, box, plain, cost: plain ? -1 : 10 * under + 4 * hidden + crossed + 0.3 * lines.length + 2.5 * at.step + 0.5 * at.corner, rows: lines.map((text, i) => ({ text, x, y: y0 + i * pitch + fs - 1, anchor: right ? "end" : "start", w: wide(text) })) };
}
// every place the notes fit, best first; minPx: the smallest size they may take
export function captionPlaces(rows, given) {
  const opts = { ...given, points: planPoints(given.holes || []) };
  const texts = rows.filter(Boolean), out = [];
  if (!texts.length) return out;
  for (let step = 0; step === 0 || opts.fontPx - step >= (opts.minPx ?? opts.fontPx); step++)
    for (const share of SHARES) for (let corner = 0; corner < CORNERS.length; corner++) { const p = captionAt(texts, opts, { step, share, corner }); if (p?.plain) return [p]; if (p) out.push(p); }
  return out.sort((a, b) => a.cost - b.cost);
}

// The notes and the names together: no name under the notes, and none lost to them where another place keeps it. place(boxes): the names, clear of the boxes -> { placed, missed }; rowsOf(names): the
// notes, which name the holes left without one -> { labels, notes: a place, or null with no notes }
export function placeCaptions(rowsOf, place, opts) {
  const alone = place([]), tried = captionPlaces(rowsOf(alone), opts);
  let best = null;
  for (const first of tried.slice(0, alone.placed.length + alone.missed.length > 150 ? 3 : 40)) {
    let labels = alone, notes = first, box = first.box, fits = false;
    for (let i = 0; i < 4 && notes && !fits; i++) {
      labels = place([box]);
      notes = captionAt(rowsOf(labels).filter(Boolean), opts, first.at);
      fits = !!notes && inside(notes.box, box);
      if (notes && !fits) box = { x0: Math.min(box.x0, notes.box.x0), x1: Math.max(box.x1, notes.box.x1), y0: Math.min(box.y0, notes.box.y0), y1: Math.max(box.y1, notes.box.y1) }; // the note of the unnamed holes grew
    }
    if (!fits) continue;
    if (!best || labels.missed.length < best.labels.missed.length) best = { labels, notes };
    if (labels.missed.length <= alone.missed.length) break;
  }
  return best || { labels: alone, notes: tried[0] || null };
}

// TASKS.csv #6092 — the plan's own scale in the box a view's has, in the lower left corner (the notes are on the right). -> { x0, y0, x1, y1, fs, text }
export function scaleBoxAt(text, { h, fontPx, family = null }) {
  const bh = Math.round(fontPx * 1.25) + 4;
  return { x0: 4, x1: 4 + Math.ceil(noteWidth(text, fontPx, family)) + 12, y0: h - 4 - bh, y1: h - 4, fs: fontPx, text };
}

// a northing's number that would stand under one of the boxes (the notes, the scale) moves along its line to the nearest place clear of them, and of the hole names where there is one. p: { x, y, anchor: "start" }
export function numberAside(p, text, { fontPx, w, boxes, names = [], inset = 6 }) {
  const tw = String(text).length * fontPx * 0.56, clear = (x, list) => !list.some((o) => boxesMeet(o, { x0: x - 1, x1: x + tw + 1, y0: p.y - fontPx + 1, y1: p.y + 2 }));
  if (clear(p.x, boxes)) return p;
  const xs = [];
  for (let x = p.x + 4; x + tw <= w - inset; x += 4) xs.push(x);
  const x = xs.find((q) => clear(q, [...boxes, ...names])) ?? xs.find((q) => clear(q, boxes));
  return x == null ? p : { ...p, x };
}
