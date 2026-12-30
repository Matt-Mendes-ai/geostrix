// TASKS.csv #5705 — the project's section lines on a framed drill plan, each with its letters (A at the end a new section sheet has on its left, A′ at its other; on a sheet made before leftFirst, A where the line starts).
// Pure. A line is { letter, pts: [[x, y], ...] } in the map's px; the letters stand at the first and last points that show in the frame.
import { visibleEnds } from "./sectionPath.js";
import { pxPerMetre, segmentOnBox } from "./drillPlan.js";
import { sheetFlip } from "./sectionSheetData.js";

export const SECTION_INK = "#8a5a2b";
const MOST = 8; // a fence series can have thousands of lines
const HALF = 8; // half the box a letter keeps to itself
const NAMED = /^\s*(?:section\s+)?([A-Z]{1,2})\s*[-–—]\s*\1\s*['′’]/i; // a section already called "B-B'" keeps its B

const points = (s) => (s.vertices?.length > 1 ? s.vertices.map((v) => [v.x, v.y]) : [[s.ax, s.ay], [s.bx, s.by]]);

// sections (straight) and bentSections -> [{ name, at: [[x, y], ...] in project units, fence }], the ones drawn by hand first
export function planSectionSource(sections, bentSections) {
  const out = [];
  for (const s of [...(sections || []).filter((x) => !x.groupId), ...(bentSections || [])]) out.push({ id: s.id, name: s.name || "", at: points(s) });
  for (const s of sections || []) if (s.groupId) out.push({ id: s.id, name: s.name || "", at: points(s), fence: true });
  return lettered(out.filter((s) => s.at.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))));
}

// #6046 — every line's letter, whatever part of them a sheet shows: the plan and the line's own section sheet say the same. A fence's lines that a
// plan of them all shows come first
const spreadOf = (fence, room) => (fence.length <= room ? fence : Array.from({ length: room }, (_, i) => fence[Math.floor(((i + 0.5) * fence.length) / room)]));
function lettered(lines) {
  const drawn = lines.filter((s) => !s.fence), fence = lines.filter((s) => s.fence), first = new Set(spreadOf(fence, Math.max(0, MOST - drawn.length)));
  lettersFor([...drawn, ...first, ...fence.filter((s) => !first.has(s))]).forEach(([s, letter]) => { s.letter = letter; });
  return lines;
}
// a line called "B-B'" keeps its B (the first of that name), the others take the next free letters
function lettersFor(lines) {
  const used = new Set(), own = new Map();
  for (const s of lines) { const letter = NAMED.exec(s.name)?.[1].toUpperCase(); if (letter && !used.has(letter)) { used.add(letter); own.set(s, letter); } }
  let next = 0;
  const free = () => { while (used.has(letterAt(next))) next++; used.add(letterAt(next)); return letterAt(next); };
  return lines.map((s) => [s, own.get(s) || free()]);
}
// a new section sheet turns the line round, so its left end is where the line stops
const turns = ({ at }) => { const [a, b] = [at[0], at[at.length - 1]]; return sheetFlip({ ax: a[0], ay: a[1], bx: b[0], by: b[1] }); };
// what stands at the left and right end of a section's drawing: section: { ax, ay, bx, by }, left to right; id: the project's section it was cut on
// -> ["A", "A′"] or ["A′", "A"], null for a line the project does not have
export function sectionEndNames(source, section, id = null, leftFirst = false) {
  const off = (s) => { const [a, b] = [s.at[0], s.at[s.at.length - 1]], d = (p, x, y) => Math.hypot(p[0] - x, p[1] - y), { ax, ay, bx, by } = section; return [d(a, ax, ay) + d(b, bx, by), d(b, ax, ay) + d(a, bx, by)]; };
  const line = (source || []).find((s) => id != null && s.id === id) || (source || []).find((s) => s.at.length === 2 && off(s).some((d) => d < 1));
  if (!line) return null;
  const [same, turned] = off(line), names = [line.letter, `${line.letter}′`];
  return (turned < same) !== (!!leftFirst && turns(line)) ? names.reverse() : names;
}

const letterAt = (i) => (i < 26 ? String.fromCharCode(65 + i) : letterAt(Math.floor(i / 26) - 1) + letterAt(i % 26));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const halfOf = (text) => HALF + [0, 0, 2, 5][Math.min(3, text.length)]; // "AB′": #6046
export const letterBox = ({ x, y, text }) => ({ x0: x - halfOf(text), y0: y - HALF, x1: x + halfOf(text), y1: y + HALF });
// clear of the boxes, and of the traces (#5732: a letter's white box hides what it stands on)
const clear = (a, boxes, traces) => !boxes.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0) && !traces.some((t) => t.some((p, i) => i && segmentOnBox(t[i - 1], p, a, 1)));

// the letters at the two ends that show in the frame: a step inward along the line, further while one lies on a collar or a grid number
export function sectionLetters(pts, letter, frame, blocked = [], traces = []) {
  const [x0, y0, x1, y1] = frame, ends = visibleEnds(pts, frame);
  if (!ends) return null;
  const [a, b] = ends, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 40) return null;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const at = ([x, y], dir, text) => {
    const side = text.length > 2 ? halfOf(text) + 1 : HALF + 1;
    const put = (d) => ({ x: clamp(x + ux * d * dir, x0 + side, x1 - side), y: clamp(y + uy * d * dir, y0 + HALF + 1, y1 - HALF - 1), text });
    for (let d = HALF + 2; d < Math.min(120, len / 3); d += 7) if (clear(letterBox(put(d)), blocked, traces)) return put(d);
    return put(HALF + 2);
  };
  return [at(a, 1, letter), at(b, -1, `${letter}′`)];
}

// source (planSectionSource) -> the lines that show on the plan element's map: [{ letter, pts, letters: [first, last] }]. A plan saved before #6046
// (no `letters`) counts its letters over the lines it shows, as it did
export function planSectionLines(source, el, blocked = [], traces = []) {
  const w = el.w || 600, h = el.h || 400, ppm = pxPerMetre(el.scale), cx = el.centre?.x ?? 0, cy = el.centre?.y ?? 0, frame = [0, 0, w, h];
  const toPx = ([x, y]) => [w / 2 + (x - cx) * ppm, h / 2 - (y - cy) * ppm], inView = [];
  for (const s of source || []) {
    const pts = s.at.map(toPx);
    if (sectionLetters(pts, "A", frame)) inView.push({ ...s, pts });
  }
  const drawn = inView.filter((s) => !s.fence), fence = inView.filter((s) => s.fence), room = Math.max(0, MOST - drawn.length);
  const chosen = [...drawn.slice(0, MOST), ...spreadOf(fence, room)];
  return (el.letters === "project" ? chosen.map((s) => [s, s.letter]) : lettersFor(chosen)).map(([s, letter]) => ({ letter, pts: s.pts, letters: sectionLetters(el.leftFirst && turns(s) ? [...s.pts].reverse() : s.pts, letter, frame, blocked, traces), back: !!el.leftFirst && turns(s) }));
}

// the same lines in an inset's px (toLocal), with their letters where they show in it
export function insetSectionLines(lines, toLocal, frame, blocked, traces = []) {
  return (lines || []).map((s) => { const pts = s.pts.map(toLocal); return { letter: s.letter, pts, letters: sectionLetters(s.back ? [...pts].reverse() : pts, s.letter, frame, blocked, traces) || [] }; });
}
