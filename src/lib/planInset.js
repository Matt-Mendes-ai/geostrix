// TASKS.csv #5705 — a plan map's inset: drilling too crowded to name is drawn again at a round larger scale in room the map has free (never over
// a hole), with an outline on the map round what it shows. No free room, or too few names to gain: no inset. All from the holes' positions. Pure.
import { insetSectionLines, letterBox } from "./planSections.js";
import { placeLabels, nameWidth, segmentOnBox } from "./drillPlan.js";

export const INSET_SCALES = [50000, 25000, 20000, 10000, 5000, 2500, 2000, 1000, 500]; // round scales, coarsest first
export const NAME_SPACE = 4; // px between two names on a framed plan
export const INSET_HEAD = 18; // the inset's line with its scale
const SIDES_COST = 3; // names that may go unwritten so none runs over a window's dashed side
const CELL = 8, MIN_W = 150, MIN_H = 110, FEW = 4, WORTH = 3;

// The largest rectangle of the map (w x h px) no hole comes near. keepOut: rectangles also taken (other insets, the grid's labels) -> { x, y, w, h } | null
export function freeRect(w, h, holes, keepOut = []) {
  const nx = Math.floor(w / CELL), ny = Math.floor(h / CELL);
  if (nx * CELL < MIN_W || ny * CELL < MIN_H) return null;
  const used = new Uint8Array(nx * ny);
  const take = (x0, y0, x1, y1) => {
    for (let cy = Math.max(0, Math.floor(y0 / CELL)); cy <= Math.min(ny - 1, Math.floor(y1 / CELL)); cy++)
      for (let cx = Math.max(0, Math.floor(x0 / CELL)); cx <= Math.min(nx - 1, Math.floor(x1 / CELL)); cx++) used[cy * nx + cx] = 1;
  };
  let lx = -1e9, ly = -1e9; // a surveyed path has a station every few metres: a point by the last one adds nothing
  const near = (x, y) => { if (Math.abs(x - lx) < 4 && Math.abs(y - ly) < 4) return; lx = x; ly = y; take(x - 10, y - 10, x + 10, y + 10); };
  for (const hole of holes) {
    const line = hole.path || [[hole.ax, hole.ay], [hole.bx, hole.by]];
    near(hole.ax, hole.ay);
    for (let i = 1; i < line.length; i++) {
      const [x0, y0] = line[i - 1], [x1, y1] = line[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / CELL));
      for (let k = 0; k <= n; k++) near(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
    }
  }
  for (const b of keepOut) take(b.x0, b.y0, b.x1 - 0.01, b.y1 - 0.01);
  // the biggest all-free rectangle, row by row: each column's run of free cells, then the widest span at each height
  const run = new Int32Array(nx);
  let best = null, area = 0;
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = 0; cx < nx; cx++) run[cx] = used[cy * nx + cx] ? 0 : run[cx] + 1;
    const stack = [];
    for (let cx = 0; cx <= nx; cx++) {
      const height = cx < nx ? run[cx] : 0;
      let start = cx;
      while (stack.length && stack[stack.length - 1][1] >= height) {
        const [at, tall] = stack.pop();
        start = at;
        const rw = (cx - at) * CELL, rh = tall * CELL;
        if (rw >= MIN_W && rh >= MIN_H && rw * rh > area) { area = rw * rh; best = { x: at * CELL, y: (cy + 1 - tall) * CELL, w: rw, h: rh }; }
      }
      stack.push([start, height]);
    }
  }
  if (!best) return null;
  // no more than a little over half the map, against the nearer edge; beside the holes it may use the map's height (#5788)
  const cw = Math.min(best.w, Math.floor(w * 0.62)), ch = Math.min(best.h, Math.floor(h * (best.w < w * 0.75 ? 0.94 : 0.6)));
  const x = best.x + best.w / 2 > w / 2 ? best.x + best.w - cw : best.x, y = best.y + best.h / 2 > h / 2 ? best.y + best.h - ch : best.y;
  return { x, y, w: cw, h: ch };
}

// the window of ww x wh map px that holds the most of the wanted points (x, y: the collar; tx, ty: the toe, shown too where it costs no name)
function bestWindow(want, ww, wh, margin) {
  const inside = (x, y) => want.filter((p) => p.x > x + margin && p.x < x + ww - margin && p.y > y + margin && p.y < y + wh - margin);
  let best = null;
  const step = Math.max(1, Math.ceil(want.length / 50)); // some fifty places to try are enough
  for (let i = 0; i < want.length; i += step) {
    const p = want[i];
    let x = p.x - ww / 2, y = p.y - wh / 2, got = inside(x, y);
    if (best && got.length * 2 < best.n) continue;
    if (got.length) { // centred on what it holds
      const mx = got.reduce((s, q) => s + q.x, 0) / got.length, my = got.reduce((s, q) => s + q.y, 0) / got.length, again = inside(mx - ww / 2, my - wh / 2);
      if (again.length >= got.length) { x = mx - ww / 2; y = my - wh / 2; got = again; }
    }
    if (!best || got.length > best.n) best = { x, y, w: ww, h: wh, n: got.length, got };
  }
  if (!best?.got.length) return best;
  const xs = best.got.flatMap((q) => [q.x, q.tx]), ys = best.got.flatMap((q) => [q.y, q.ty]);
  const mx = (xs.reduce((a, b) => Math.min(a, b)) + xs.reduce((a, b) => Math.max(a, b))) / 2, my = (ys.reduce((a, b) => Math.min(a, b)) + ys.reduce((a, b) => Math.max(a, b))) / 2;
  if (inside(mx - ww / 2, my - wh / 2).length >= best.n) return { ...best, x: mx - ww / 2, y: my - wh / 2 };
  return best;
}

// an inset no bigger than what it shows, against the side of the map it stood by
function cropped(trial, rect, z, mapW, mapH, holes, redo) {
  const xs = [], ys = [], add = (x, y) => { if (x >= 0 && x <= rect.w && y >= INSET_HEAD && y <= rect.h) { xs.push(x); ys.push(y); } };
  for (const hole of localHoles(trial, holes)) for (const [x, y] of hole.path || [[hole.ax, hole.ay], [hole.bx, hole.by]]) add(x, y);
  for (const l of trial.labels) {
    const tw = nameWidth(l.id, trial.fontPx), x0 = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - tw : l.x - tw / 2;
    add(Math.max(0, x0), Math.max(INSET_HEAD, l.y - trial.fontPx)); add(Math.min(rect.w, x0 + tw), Math.min(rect.h, l.y + 3));
  }
  if (!xs.length) return trial;
  const min = (a) => a.reduce((p, q) => Math.min(p, q)), max = (a) => a.reduce((p, q) => Math.max(p, q));
  const left = Math.max(0, min(xs) - 8), top = Math.max(INSET_HEAD, min(ys) - 8) - INSET_HEAD;
  const w = Math.round(Math.min(rect.w, Math.max(MIN_W, max(xs) + 8 - left))), h = Math.round(Math.min(rect.h, Math.max(MIN_H, max(ys) + 8 - top)));
  if (w > rect.w - 16 && h > rect.h - 16) return trial;
  const next = { x: rect.x + rect.w / 2 > mapW / 2 ? rect.x + rect.w - w : rect.x, y: rect.y + rect.h / 2 > mapH / 2 ? rect.y + rect.h - h : rect.y, w, h };
  const smaller = redo(next, { x: trial.win.x + left / z, y: trial.win.y + top / z, w: w / z, h: (h - INSET_HEAD) / z });
  return smaller.named >= trial.named ? smaller : trial;
}

// #5788 — where a new sheet's map is centred: drilling too crowded to name stands to one side (left, or up when that leaves more room), so its
// close-up gets the room beside it and covers none of the map's holes. points: [x, y] of the collars and paths; names: the hole ids; ppm: px per
// metre; centre: the holes' own. -> { x, y }: the same centre when the holes can be named where they stand, or no side gains
export function centreForInset({ points, collars, names, w, h, ppm, centre, fontPx, gutter, maxLeader = 0 }) {
  if (!points.length || !names.length) return centre;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of points) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const at = collars.map(([x, y], i) => ({ id: names[i], x: w / 2 + (x - centre.x) * ppm, y: h / 2 - (y - centre.y) * ppm }));
  if (placeLabels(at, { fontPx, w, h, avoid: [], leaders: true, widthOf: nameWidth, space: NAME_SPACE, maxLeader }).missed.length < FEW) return centre;
  const longest = names.reduce((m, n) => Math.max(m, nameWidth(n, fontPx)), 0), left = gutter + longest + 12, top = fontPx * 3 + 12, sw = (x1 - x0) * ppm, sh = (y1 - y0) * ppm;
  const beside = (w - left - sw - 12) * h, below = (h - top - sh - 12) * w, now = Math.max(((w - sw) / 2) * h, ((h - sh) / 2) * w);
  const side = sw < w / 2 && beside > now * 1.2, under = sh < h / 2 && below > now * 1.2; // drilling over most of the map gains nothing by moving
  if (!side && !under) return centre;
  return side && (!under || beside >= below) ? { x: x0 + (w / 2 - left) / ppm, y: centre.y } : { x: centre.x, y: y1 - (h / 2 - top) / ppm };
}

// one trial inset: the window drawn z times larger in rect, its holes named (the ones still without a name first). Collars only: the holes'
// lines are worked out for the one that is kept (localHoles)
function trialInset(rect, win, z, scale, holes, toLabel, missed, fontPx, r, lines, room) {
  const at = new Map();
  for (const hole of holes) {
    const x = (hole.ax - win.x) * z, y = (hole.ay - win.y) * z + INSET_HEAD;
    if (x >= 0 && x <= rect.w && y >= INSET_HEAD && y <= rect.h) at.set(hole.id, { x, y });
  }
  const points = toLabel.filter((p) => at.has(p.hole)).map((p) => ({ id: p.id, hole: p.hole, ...at.get(p.hole), dx: (p.dx || 0) * z, dy: (p.dy || 0) * z })).sort((a, b) => missed.has(b.id) - missed.has(a.id));
  // #5732 — the traces through the window, in the inset's px: its names keep off them too
  const through = room.traces.filter((t) => t.x0 <= win.x + win.w && t.x1 >= win.x && t.y0 <= win.y + win.h && t.y1 >= win.y).map((t) => t.line.map(([x, y]) => [(x - win.x) * z, (y - win.y) * z + INSET_HEAD]));
  const collars = [...at.values()].map(({ x, y }) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r }));
  const sections = insetSectionLines(lines, ([x, y]) => [(x - win.x) * z, (y - win.y) * z + INSET_HEAD], [0, INSET_HEAD, rect.w, rect.h], collars, through); // #5705
  const avoid = [{ x0: 0, y0: 0, x1: 96, y1: INSET_HEAD }, ...collars, ...sections.flatMap((s) => s.letters.map(letterBox))];
  const holeOf = new Map(points.map((p) => [p.id, p.hole]));
  const labels = placeLabels(points, { fontPx, w: rect.w, h: rect.h, avoid, leaders: true, widthOf: nameWidth, space: NAME_SPACE, lines: through, lineRoom: room.lineRoom, maxLeader: room.maxLeader }).placed.map((l) => ({ ...l, hole: holeOf.get(l.id) }));
  return { rect, win, z, scale, fontPx, labels, sections, named: labels.filter((l) => missed.has(l.id)).length };
}
// the holes a trial inset shows, in its own px
function localHoles({ rect, win, z }, holes) {
  const X = (x) => (x - win.x) * z, Y = (y) => (y - win.y) * z + INSET_HEAD, out = [];
  for (const hole of holes) {
    const line = hole.path || [[hole.ax, hole.ay], [hole.bx, hole.by]];
    if (!line.some(([x, y]) => x >= win.x && x <= win.x + win.w && y >= win.y && y <= win.y + win.h) && !(hole.ax >= win.x && hole.ax <= win.x + win.w && hole.ay >= win.y && hole.ay <= win.y + win.h)) continue;
    const ax = X(hole.ax), ay = Y(hole.ay);
    out.push({ ...hole, ax, ay, bx: X(hole.bx), by: Y(hole.by), path: hole.path ? hole.path.map(([x, y]) => [X(x), Y(y)]) : null, inside: ax >= 0 && ax <= rect.w && ay >= INSET_HEAD && ay <= rect.h });
  }
  return out;
}
// a trace with the box it lies in, so a window takes only those that cross it
const boxed = (line) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of line) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { line, x0, x1, y0, y1 };
};
// how much of the window `win` an earlier inset already shows, or covers with itself (px²)
const shared = (win, first) => {
  const meet = (a, b) => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }), area = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
  const rect = (r) => ({ x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h }), w = rect(win), a = rect(first.win);
  return area(meet(w, a)) + area(meet(w, first.box)) - area(meet(meet(w, a), first.box));
};
// The box of a window's number, when there are two insets: by a corner of its window, clear of the holes (lines: their traces), the insets and
// everything else in avoid. Above the left corner first; with nowhere free of traces, the first place that covers nothing in avoid.
export function windowMark(win, { fontPx, w, h, avoid = [], lines = [] }) {
  const s = fontPx + 6, l = win.x, r = win.x + win.w - s, t = win.y, b = win.y + win.h - s, above = win.y - s - 2, below = win.y + win.h + 2, left = win.x - s - 2, right = win.x + win.w + 2;
  const at = [[l, above], [r, above], [left, t], [right, t], [l, below], [r, below], [left, b], [right, b], [l + 2, t + 2], [r - 2, t + 2], [l + 2, b - 2], [r - 2, b - 2], [win.x + win.w / 2 - s / 2, above], [win.x + win.w / 2 - s / 2, below]]
    .map(([x, y]) => ({ x0: x, y0: y, x1: x + s, y1: y + s }))
    .filter((c) => c.x0 >= 0 && c.y0 >= 0 && c.x1 <= w && c.y1 <= h);
  const free = (c) => !avoid.some((o) => c.x0 < o.x1 && c.x1 > o.x0 && c.y0 < o.y1 && c.y1 > o.y0);
  const offTraces = (c) => !lines.some((line) => line.some((p, i) => i > 0 && segmentOnBox(line[i - 1], p, c, 1)));
  return at.find((c) => free(c) && offTraces(c)) || at.find(free) || { x0: l, y0: Math.max(0, above), x1: l + s, y1: Math.max(0, above) + s };
}
// a window's four dashed sides as thin boxes a name keeps off (no wider than the line: a trace's margin would cost names)
export const windowSides = ({ x, y, w, h }) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x, y + h, x + w, y + h], [x, y, x, y + h]].map(([x0, y0, x1, y1]) => ({ x0: x0 - 0.5, y0: y0 - 0.5, x1: x1 + 0.5, y1: y1 + 0.5 }));

// Up to two insets, each the one that names the most of the holes still without a name. holes: drillPlanGeometry's (planned ones too); toLabel:
// [{ id: the label's words, hole, x, y }]; labels: placeLabels' result on the map; place(boxes, points): the map's labels placed again clear of the
// boxes; keepOut: what an inset must not cover besides holes. -> { insets, labels } (labels.missed: the names on neither the map nor an inset)
export function planInsets({ holes, w, h, scale, fontPx, r, toLabel, labels, place, keepOut = [], lines = [], traces = [], lineRoom = 0.8, maxLeader = 0, markAvoid = [] }) {
  const insets = [], room = { traces: traces.map(boxed), lineRoom, maxLeader };
  let current = labels;
  const collars = holes.map((q) => ({ x0: q.ax - r, y0: q.ay - r, x1: q.ax + r, y1: q.ay + r }));
  // #5732 — a second inset that would show more than a third of the first one again is left out
  const again = (win) => insets.length > 0 && shared(win, insets[0]) > (win.w * win.h) / 3;
  while (insets.length < 2 && current.missed.length >= FEW) {
    let rect = freeRect(w, h, holes, [...keepOut, ...insets.map((i) => i.box)]);
    if (!rect) break;
    const named = new Set(insets.flatMap((i) => i.labels.map((l) => l.id))), missed = new Set(current.missed), at = new Map(holes.map((h) => [h.id, h]));
    const want = toLabel.filter((p) => missed.has(p.id) && !named.has(p.id)).map((p) => ({ ...p, tx: at.get(p.hole)?.bx ?? p.x, ty: at.get(p.hole)?.by ?? p.y }));
    let best = null;
    // from the finest scale out: more holes come into view until they are too tight to name again
    for (const s of [...INSET_SCALES].reverse()) {
      if (s > scale / 2) continue;
      const z = scale / s, win = bestWindow(want, rect.w / z, (rect.h - INSET_HEAD) / z, 8 / z);
      if (!win || win.n < WORTH || (best && win.n <= best.named * 1.1) || again(win)) continue;
      const trial = trialInset(rect, win, z, s, holes, toLabel.filter((p) => !named.has(p.id)), missed, fontPx, r, lines, room);
      if (!best || trial.named > best.named * 1.1) best = trial; // a coarser scale only for a tenth more names: a close-up is drawn large (#5788)
      else if (trial.named < best.named * 0.85) break;
    }
    if (!best || best.named < WORTH) break;
    const free = toLabel.filter((p) => !named.has(p.id)), of = best;
    best = cropped(best, rect, scale / best.scale, w, h, holes, (r2, win) => trialInset(r2, win, scale / of.scale, of.scale, holes, free, missed, fontPx, r, lines, room));
    if (again(best.win)) break;
    rect = best.rect;
    const box = { x0: rect.x, y0: rect.y, x1: rect.x + rect.w, y1: rect.y + rect.h }, all = [...insets, { ...best, box }];
    const out = new Set(all.flatMap((i) => i.labels.map((l) => l.id)));
    // each number clear of both insets and of the other number
    const marks = [];
    if (all.length > 1) for (const i of all) marks.push(windowMark(i.win, { fontPx, w, h, avoid: [...markAvoid, ...collars, ...all.map((a) => a.box), ...marks], lines: traces }));
    const taken = [...all.map((i) => i.box), ...marks], rest = toLabel.filter((p) => !out.has(p.id));
    const plain = place(taken, rest), ruled = place([...taken, ...all.flatMap((i) => windowSides(i.win))], rest);
    const next = ruled.missed.length - plain.missed.length <= SIDES_COST ? ruled : plain;
    if (current.missed.length - next.missed.length < WORTH) break;
    insets.push({ ...best, box, holes: localHoles(best, holes) });
    marks.forEach((m, i) => { insets[i].mark = m; });
    current = next;
  }
  return { insets, labels: current };
}
