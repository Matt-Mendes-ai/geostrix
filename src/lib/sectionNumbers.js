// TASKS.csv #5356 — numbers beside the holes on sections (RQD, UCS, SPT-N, Cu or any numeric log), up to two columns a side, a heading above
// the collar. User-sourced (Alexandrin Dicu). Pure: the choice saved with the section, and which numbers have room. Loaded with the section window.
export const NUMBERS_PER_SIDE = 2;
const list = (v) => (Array.isArray(v) ? v.filter((k) => typeof k === "string").slice(0, NUMBERS_PER_SIDE) : []);
export const numberChoice = (labels) => ({ left: list(labels?.numbers?.left), right: list(labels?.numbers?.right) });

// side: "left" | "right" | "off"; a full side leaves things as they are
export function withNumberSide(numbers, key, side) {
  const out = { left: numbers.left.filter((k) => k !== key), right: numbers.right.filter((k) => k !== key) };
  if (side !== "off") { if (out[side].length >= NUMBERS_PER_SIDE) return numbers; out[side].push(key); }
  return out;
}

import { arrMax, arrMin } from "./arrayStats.js";

const GAP = 4;
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// the trace's point at a measured depth, with its normal turned towards `side` (-1 left, 1 right); null: not on this trace
function pointAt(pts, md, side) {
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    if (md < p.md - 1e-6 || md > q.md + 1e-6) continue;
    const t = q.md > p.md ? (md - p.md) / (q.md - p.md) : 0, dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len, ny = dx / len;
    if (Math.abs(nx) < 0.05 ? (side < 0 ? ny > 0 : ny < 0) : nx * side < 0) { nx = -nx; ny = -ny; }
    return { x: p.x + dx * t, y: p.y + dy * t, nx, ny };
  }
  return null;
}
// where a trace crosses the height y (null: it does not reach it)
function xAt(pts, y) {
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; if (y >= Math.min(p.y, q.y) && y <= Math.max(p.y, q.y)) return q.y === p.y ? p.x : p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y); }
  return null;
}
// how far apart two traces usually are across the page where they stand side by side (Infinity: never at the same height). The middle value,
// not the least: a fan from one collar, or two holes that cross, have room further down
function acrossGap(a, b) {
  const gaps = [...a, ...b].map((p) => { const xa = xAt(a, p.y), xb = xAt(b, p.y); return xa != null && xb != null ? Math.abs(xb - xa) : null; }).filter((v) => v != null).sort((p, q) => p - q);
  return gaps.length ? gaps[gaps.length >> 1] : Infinity;
}

// holes: [{ id, pts: [{ md, x, y }], reach: { "-1", "1" } (ribbons and bars), headBottom, rows: { key: [{ md, value, text }] } }]
// left / right: the chosen columns [{ key, head }], inner first. keep: the ids to draw, chosen at the screen's layout (exports draw the same set).
// -> { items: [{ id, hole, key, x, y, anchor, text }], headings: [{ hole, key, x, y, text }], leftOut: { key: n } }
export function layoutNumbers({ holes, left = [], right = [], size, widthOf, inside = () => true, avoid = [], keep = null }) {
  const sides = [[-1, left], [1, right]];
  const plan = holes.map((h) => {
    const cols = { "-1": [], "1": [] };
    for (const [side, chosen] of sides) for (const c of chosen) {
      const rows = [];
      (h.rows[c.key] || []).forEach((r, i) => {
        const p = pointAt(h.pts, r.md, side);
        if (p && inside(p.x, p.y)) rows.push({ ...r, i, p });
      });
      if (rows.length) cols[side].push({ key: c.key, head: c.head, rows, w: Math.max(size * 1.3, arrMax(rows.map((r) => widthOf(r.text)))), all: rows.length });
    }
    return { h, cols, dropped: [], x: h.pts.length ? h.pts[0].x : 0 };
  });
  const need = (q, side) => q.h.reach[side] + q.cols[side].reduce((s, c) => s + c.w + GAP, 0);
  // across: a pair of holes that cannot hold what faces each other loses the outer column of the fuller side, until it can
  const order = [...plan].sort((a, b) => a.x - b.x);
  for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
    const a = order[i], b = order[j], gap = acrossGap(a.h.pts, b.h.pts);
    if (gap === Infinity) continue;
    while ((a.cols[1].length || b.cols[-1].length) && need(a, 1) + need(b, -1) > gap) {
      const [q, side] = a.cols[1].length > b.cols[-1].length ? [a, 1] : [b, -1];
      q.dropped.push(q.cols[side].pop());
    }
    break; // the nearest one standing beside it
  }
  const leftOut = {};
  const lose = (key, n = 1) => { if (n) leftOut[key] = (leftOut[key] || 0) + n; };
  plan.forEach((q) => q.dropped.forEach((c) => lose(c.key, c.all)));
  const cand = [], heads = [], boxes = [...avoid];
  for (const q of plan) for (const [side] of sides) {
    let off = q.h.reach[side] + GAP;
    for (const c of q.cols[side]) {
      const at = off; off += c.w + GAP;
      const collar = q.h.pts[0], hx = collar.x + side * (at + c.w / 2), len = widthOf(c.head);
      heads.push({ hole: q.h.id, key: c.key, x: hx, y: q.h.headBottom, text: c.head });
      boxes.push({ x0: hx - size * 0.6, x1: hx + size * 0.6, y0: q.h.headBottom - len, y1: q.h.headBottom });
      const values = c.rows.map((r) => r.value).filter(Number.isFinite), hi = arrMax(values), lo = arrMin(values);
      const first = new Set([c.rows.find((r) => r.value === hi), c.rows.find((r) => r.value === lo)].filter(Boolean));
      // another hole between this one and its number, or under it: nobody could tell whose it is
      const crowded = (p, box) => plan.some((o) => {
        if (o === q) return false;
        const x = xAt(o.h.pts, (box.y0 + box.y1) / 2);
        return x != null && x > Math.min(p.x, box.x0) - o.h.reach[-1] && x < Math.max(p.x, box.x1) + o.h.reach[1];
      });
      for (const r of c.rows) {
        const x = r.p.x + r.p.nx * at, y = r.p.y + r.p.ny * at;
        const box = { x0: side < 0 ? x - c.w : x, x1: side < 0 ? x : x + c.w, y0: y - size * 0.575, y1: y + size * 0.575 };
        cand.push({ crowded: crowded(r.p, box), box, id: `${c.key}|${q.h.id}|${r.i}`, hole: q.h.id, key: c.key, x, y, anchor: side < 0 ? "end" : "start", text: r.text, pri: first.has(r) ? 0 : 1, md: r.md });
      }
    }
  }
  const items = [];
  cand.sort((a, b) => a.pri - b.pri || a.md - b.md);
  for (const c of cand) {
    if (keep ? !keep.has(c.id) : c.crowded || boxes.some((b) => overlaps(b, c.box))) { lose(c.key); continue; }
    boxes.push(c.box);
    items.push({ id: c.id, hole: c.hole, key: c.key, x: c.x, y: c.y, anchor: c.anchor, text: c.text });
  }
  return { items, headings: heads.filter((h) => items.some((i) => i.hole === h.hole && i.key === h.key)), leftOut };
}
