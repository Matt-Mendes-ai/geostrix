// TASKS.csv #5668 — the Report look of a cross-section: the numbers behind its frame, pads and title block. Pure; components/SectionReport.jsx draws.

const WINDS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
import { toFixedHalfUp } from "./numberFormat.js";
import { arrMin, arrMax } from "./arrayStats.js";
import { sectionIntercepts } from "./sectionIntercepts.js";
import { sheetText } from "./sheetText.js";

export const compassName = (az) => WINDS[Math.round((((Number(az) % 360) + 360) % 360) / 22.5) % 16];

export const windName = (az) => compassName(az).replaceAll("W", sheetText("W")); // on a sheet, in the reader's language (O in Spanish); the names themselves stay for files

export const sectionAzimuth = (section) => Number(section.azimuth ?? ((Math.atan2(section.bx - section.ax, section.by - section.ay) * 180) / Math.PI + 360) % 360);

// a round step giving about `count` marks across `span`
export function niceStep(span, count = 4) {
  const raw = span / Math.max(1, count), mag = 10 ** Math.floor(Math.log10(raw > 0 ? raw : 1)), f = raw / mag;
  return (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1) * mag;
}
export function ticksIn(min, max, step) {
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(6));
  return out;
}

// The marks along the top: eastings when the line runs more east-west than north-south, else northings, at round values.
// -> { axis: "E" | "N", marks: [{ value, l }] } with l the distance along the line from its start
export function topMarks(section, minL, maxL, count = 4) {
  const len = Math.hypot(section.bx - section.ax, section.by - section.ay) || 1;
  const ux = (section.bx - section.ax) / len, uy = (section.by - section.ay) / len;
  const axis = Math.abs(ux) >= Math.abs(uy) ? "E" : "N", start = axis === "E" ? section.ax : section.ay, rate = axis === "E" ? ux : uy;
  const a = start + rate * minL, b = start + rate * maxL;
  const marks = ticksIn(Math.min(a, b), Math.max(a, b), niceStep(Math.abs(b - a), count)).map((value) => ({ value, l: (value - start) / rate }));
  return { axis, marks };
}

// Collars drawn closer than `px` share one marker -> [{ x, y, ids }]
export function padGroups(collars, px = 9) {
  const pads = [];
  for (const c of collars) {
    const p = pads.find((q) => Math.hypot(q.x - c.x, q.y - c.y) <= px);
    if (p) p.ids.push(c.id); else pads.push({ x: c.x, y: c.y, ids: [c.id] });
  }
  return pads;
}

// Where the title block covers no drawn point: the bottom right corner, else the bottom left; null: it goes below the frame.
export function titleCorner(points, box, frame, pad = 8) {
  const clear = (x0, y0) => !points.some(([x, y]) => x > x0 - pad && x < x0 + box.w + pad && y > y0 - pad && y < y0 + box.h + pad);
  if (box.w + 2 * pad > frame.w || box.h + 2 * pad > frame.h) return null;
  const y = frame.y + frame.h - box.h - pad;
  for (const x of [frame.x + frame.w - box.w - pad, frame.x + pad]) if (clear(x, y)) return { x, y };
  return null;
}

// Points along a drawn path, a few pixels apart, so a long straight stretch counts where it passes.
export function densify(pts, step = 12) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]);
    const q = pts[i + 1];
    if (!q) continue;
    const n = Math.floor(Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]) / step);
    for (let k = 1; k <= n; k++) out.push([pts[i][0] + ((q[0] - pts[i][0]) * k) / (n + 1), pts[i][1] + ((q[1] - pts[i][1]) * k) / (n + 1)]);
  }
  return out;
}

// TASKS.csv #5669 — the intercepts of the figure: Best intercepts' rule (lib/geochem.js computeBestIntercepts, through sectionIntercepts) with what
// Best intercepts is set to ({ sym, cutoff, includeCutoff, dilution, minLength, cutoffs } — none: its opening values, the P90 and 2 m), for one
// element, every intercept, best (grade x length) first, each with the 'including' runs inside it at the second cut-off
export function reportIntercepts(points, rule = null, holes = null) {
  const drawn = [...new Set((points || []).filter((p) => p?.assay && !p.assay.pxrf).map((p) => p.assay.sym))];
  const sym = drawn.includes(rule?.sym) ? rule.sym : drawn[0];
  if (!sym) return null;
  const mine = points.filter((p) => p.assay?.sym === sym);
  const own = rule?.sym === sym ? rule.cutoff : rule?.cutoffs?.[sym];
  const opts = { dilution: rule?.dilution ?? 2, minLength: rule?.minLength ?? 0, top: Infinity, holes };
  const rows = sectionIntercepts(mine, { ...opts, cutoffs: { [sym]: own } });
  if (!rows.length) return null;
  const inc = rule?.sym === sym ? Number(rule.includeCutoff) : NaN;
  const second = rule?.includeCutoff !== "" && Number.isFinite(inc) && inc > rows[0].cutoff ? inc : null;
  const highs = second == null ? [] : sectionIntercepts(mine, { ...opts, minLength: 0, cutoffs: { [sym]: second } }); // #4185: not the parent's Min length
  const E = 1e-6;
  // TASKS.csv #5714 — one number of decimals for the element in the figure, "incl." runs counted: three significant figures of the largest
  // average, never fewer than two of the smallest, 0 to 4. Each from the average itself (#5702), never from a rounded figure.
  const inside = (h, r) => h.hole_id === r.hole_id && h.from >= r.from - E && h.to <= r.to + E && !(Math.abs(h.from - r.from) < E && Math.abs(h.to - r.to) < E);
  const shown = [...rows, ...highs.filter((h) => rows.some((r) => inside(h, r)))].map((r) => Math.abs(r.grade)).filter((v) => v > 0);
  const places = (v, figures) => figures - 1 - Math.floor(Math.log10(v));
  const dec = shown.length ? Math.max(0, Math.min(4, Math.max(places(arrMax(shown), 3), places(arrMin(shown), 2)))) : 2;
  const grade = (t, v) => t.replace(/(@ ≥?)[\d.,]+(?:e[-+]?\d+)?/, (_, at) => `${at}${v}`);
  // `was`: the text as it was before (two decimals at most). A box placed by hand is an offset from where that text put it, so it does not move.
  const digits = (t) => (t.match(/@ ≥?[\d,]+\.(\d+)/)?.[1] || "").length, older = Math.min(2, arrMax([0, ...[...rows, ...highs].map((r) => digits(r.text))]));
  const even = (r) => ({ ...r, was: digits(r.text) < older ? grade(r.text, r.grade.toFixed(older)) : r.text, text: grade(r.text, toFixedHalfUp(r.grade, dec)) });
  return {
    sym, unit: rows[0].unit, cutoff: rows[0].cutoff, includeCutoff: second, dilution: opts.dilution, ...(rule?.trueWidth ? { trueWidth: rule.trueWidth } : {}) /* #5805: { dipDir, dip } */,
    rows: rows.map((r) => ({ ...even(r), including: highs.map(even).filter((h) => inside(h, r)) })),
  };
}

const withinRing = (x, y, r) => r.reduce((c, [ax, ay], i) => { const [bx, by] = r[(i + r.length - 1) % r.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !c : c; }, false);
// points all over a drawn body [[x, y]] px, so a box cannot sit on it
export function insidePoints(r) {
  const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]), out = densify([...r, r[0]], 6);
  for (let x = arrMin(xs); x <= arrMax(xs); x += 8) for (let y = arrMin(ys); y <= arrMax(ys); y += 8) if (withinRing(x, y, r)) out.push([x, y]);
  return out;
}
const overlaps = (a, b, gap = 4) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const inside = ([x, y], r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// TASKS.csv #5802 — two hole names written along their traces crossed each other. Each name takes the first of its places that is clear of the
// names already set; with none, its first. names [{ id, spots: [{ x, y, ang }] }], best first; a place's letters stand over (x, y), turned by ang
export function apartNames(names, fs) {
  const set = [];
  return names.map(({ id, spots }) => {
    const at = spots.find((p) => { const q = lettering(id, p, fs); return !set.some((o) => meet(q, o)); }) || spots[0];
    set.push(lettering(id, at, fs));
    return { id, ...at };
  });
}
function lettering(id, { x, y, ang }, fs) {
  const a = (ang * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), half = (id.length * fs(7.4)) / 2;
  return [[-half, -fs(16)], [half, -fs(16)], [half, -fs(5)], [-half, -fs(5)]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}
// no side of either four-cornered shape separates the two
const meet = (a, b) => [a, b].every((p) => p.every(([x, y], i) => {
  const [u, v] = p[(i + 1) % 4], span = (q) => q.map(([px, py]) => px * (y - v) + py * (u - x)), m = span(a), k = span(b);
  return arrMax(m) > arrMin(k) && arrMax(k) > arrMin(m);
}));
const underName = (id, { x, y, ang }, fs, { pts, half = 1 }) => {
  const a = (ang * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = (id.length * fs(7.4)) / 2 + half;
  return pts.some(([px, py]) => { const v = (py - y) * c - (px - x) * s; return Math.abs((px - x) * c + (py - y) * s) < w && v > -fs(16) - half && v < half - fs(5); });
};
/**
 * TASKS.csv #5858 — once all else has its place: a name along a hole that a result bar covers, or that had no place, goes where it is clear.
 * names [{ id, x, y, ang, collar, written, spots }]; bars, leaders [{ pts, half }] and holes [{ id, pts }] in px, points close together; rects [{ x, y, w, h }]
 * what no name may touch; frame the plot; crowded: no name over another hole at all (else only where nothing better is left). A covered name with no
 * clear place stays where it is. -> the names, written or not. No other name moves
 */
export function settleNames(names, fs, { bars, leaders, holes, rects, frame, crowded }) {
  const fixed = (n) => n.written && (n.collar || !bars.some((b) => underName(n.id, n, fs, b)));
  const set = names.filter(fixed).map((n) => lettering(n.id, n, fs)), solid = rects.map(({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  return names.map((n) => {
    if (fixed(n)) return n;
    const clear = n.spots.filter((p) => {
      const q = lettering(n.id, p, fs);
      return q.every(([x, y]) => x > frame.x && x < frame.x + frame.w && y > frame.y && y < frame.y + frame.h) && !set.some((o) => meet(q, o)) && !solid.some((o) => meet(q, o)) && ![...bars, ...leaders].some((b) => underName(n.id, p, fs, b));
    });
    const at = clear.find((p) => !holes.some((h) => h.id !== n.id && underName(n.id, p, fs, h))) || (!crowded && clear[0]);
    if (at) { set.push(lettering(n.id, at, fs)); return { id: n.id, ...(n.key ? { key: n.key } : {}), ...at, written: true }; }
    if (n.written) set.push(lettering(n.id, n, fs));
    return n;
  });
}

/**
 * Result boxes beside their intervals. items [{ key, x, y (the interval's middle), w, h, bar: [[x, y]] }] in px; frame the plot; avoid rectangles
 * never covered (the title block, the collars, end depths and elevation marks); taken points along the holes and their names; bodies outlines and
 * solids [[x, y]]. An item may give a narrower shape, two: { w, h } (each result over two lines), taken where the one-line box would cover a hole,
 * stand on a body or need a long leader, and the narrower one does better; its place then says two: true.
 * The frame is searched (#5701), by these in turn: leaders do not cross; a box stands on the side of the figure its hole is on; a leader does not
 * run under another box; free room is used before a hole is covered; then the shortest leader, a box standing on an outline before its leader is
 * a long one. A box never covers another box or an intercept, and its leader never crosses another intercept. items come best first: where they
 * do not all fit, the weakest go until the rest do. -> Map key -> { x, y, lead: [x, y] }
 * hard: points no box may cover at all (#5714); all: every item or none (an empty Map), nothing dropped.
 */
const layouts = new Map(); // the last few: a figure is drawn again at each step of a drag, with nothing here changed
export const layoutStats = { runs: 0, tried: 0 }; // layouts worked out and places tried, for the tests
function kept(key, work) {
  if (!layouts.has(key)) { if (layouts.size > 5) layouts.delete(layouts.keys().next().value); layoutStats.runs++; layouts.set(key, work()); }
  return new Map(layouts.get(key));
}
export const placeBoxes = (items, opts) => kept(JSON.stringify([items, opts]), () => bestFirst(items, opts, layoutStats.tried + CAP));
// TASKS.csv #5714 — the places tried for one figure, whatever its text size: past this, a box takes the first of its cheapest few that will do,
// nothing is improved, and what finds no place goes to the list (large print text took seconds with the window frozen)
export const CAP = 40000;
const SPARE = 300, LONG_BAD = 600; // a leader across two holes, or longer than a third of the figure, is worth this much more
// what a place costs, in px of leader
const CROSSED = 1e7, WRONG_SIDE = 1e6, UNDER = 3e5, ON_HOLE = 1e5;
const COVERS = ON_HOLE / 2; // a cost from here up breaks one of the rules (the column bonus takes a covering box just under ON_HOLE)
const ON_BODY = 200; // an outline is not a hole: clear room is worth this much more leader, no more
const FAR = 250, TOO_FAR = 300; // px: a box stands on an outline before its leader is longer than this
const LONG_LEAD = 120; // px: a leader longer than this is worth a second line in the box
const COARSE = 12, CELL = 4; // px: the places looked at first, and what the figure is read to
// where a box's leader meets it, from the interval at px, py: the side facing it, else (box above or below) the top or bottom
export function leadTo({ x, y, w, h }, px, py) {
  if (px < x || px > x + w) return [px < x ? x : x + w, Math.max(y + 6, Math.min(y + h - 6, py))];
  return [Math.max(x + 6, Math.min(x + w - 6, px)), py < y ? y : y + h];
}
// segments are [ax, ay, bx, by]
const turn = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
const cross = (a, b) => turn(a[0], a[1], a[2], a[3], b[0], b[1]) * turn(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 && turn(b[0], b[1], b[2], b[3], a[0], a[1]) * turn(b[0], b[1], b[2], b[3], a[2], a[3]) < 0;
// a leader runs through a rectangle
function through([ax, ay, bx, by], { x, y, w, h }) {
  if ((ax < x && bx < x) || (ax > x + w && bx > x + w) || (ay < y && by < y) || (ay > y + h && by > y + h)) return false;
  let from = 0, to = 1;
  for (let k = 0; k < 2; k++) {
    const a = k ? ay : ax, d = (k ? by : bx) - a, lo = k ? y : x, hi = lo + (k ? h : w);
    if (!d) { if (a < lo || a > hi) return false; continue; }
    const t = (lo - a) / d, u = (hi - a) / d;
    from = Math.max(from, Math.min(t, u));
    to = Math.min(to, Math.max(t, u));
  }
  return from <= to;
}
// two leaders drawn on top of each other (24 px within 5 px) read as one
function together(a, b) {
  if (Math.max(a[0], a[2]) < Math.min(b[0], b[2]) - 5 || Math.max(b[0], b[2]) < Math.min(a[0], a[2]) - 5 || Math.max(a[1], a[3]) < Math.min(b[1], b[3]) - 5 || Math.max(b[1], b[3]) < Math.min(a[1], a[3]) - 5) return false;
  const dx = a[2] - a[0], dy = a[3] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const off0 = (b[0] - a[0]) * uy - (b[1] - a[1]) * ux, off = (b[2] - a[0]) * uy - (b[3] - a[1]) * ux - off0;
  if (Math.abs(off) < 1e-9 ? Math.abs(off0) >= 5 : false) return false;
  const t = Math.abs(off) < 1e-9 ? [0, 1] : [(-5 - off0) / off, (5 - off0) / off], from = Math.max(0, Math.min(t[0], t[1])), to = Math.min(1, Math.max(t[0], t[1]));
  if (from >= to) return false;
  const along = (b[0] - a[0]) * ux + (b[1] - a[1]) * uy, step = (b[2] - b[0]) * ux + (b[3] - b[1]) * uy, p = along + from * step, q = along + to * step;
  return Math.min(L, Math.max(p, q)) - Math.max(0, Math.min(p, q)) > 24;
}
// the frame in cells: how many marked points (or filled cells) lie in a rectangle (rect), and whose are next to a spot (near: 0 none, else the
// owner's number, -1 several). groups of points, one an owner; rings are filled row by row
function cellsOf(groups, frame, rings = []) {
  const W = Math.max(1, Math.ceil(frame.w / CELL) + 1), H = Math.max(1, Math.ceil(frame.h / CELL) + 1) /* #5710: boxes larger than the plot (very large text) left a frame of negative width */, sum = new Int32Array((W + 1) * (H + 1)), who = new Int8Array(W * H);
  const column = (x) => Math.floor((x - frame.x) / CELL), row = (y) => Math.floor((y - frame.y) / CELL);
  groups.forEach((points, g) => {
    for (const [x, y] of points) {
      const i = column(x), j = row(y);
      if (i < 0 || i >= W || j < 0 || j >= H) continue;
      sum[(j + 1) * (W + 1) + i + 1]++;
      for (let v = Math.max(0, j - 1); v <= Math.min(H - 1, j + 1); v++) for (let u = Math.max(0, i - 1); u <= Math.min(W - 1, i + 1); u++) { const c = v * W + u; who[c] = !who[c] || who[c] === g + 1 ? g + 1 : -1; }
    }
  });
  for (const ring of rings) {
    for (let j = 0; j < H; j++) {
      const y = frame.y + (j + 0.5) * CELL, at = [];
      for (let k = 0; k < ring.length; k++) { const [ax, ay] = ring[k], [bx, by] = ring[(k + 1) % ring.length]; if ((ay > y) !== (by > y)) at.push(ax + ((bx - ax) * (y - ay)) / (by - ay)); }
      at.sort((p, q) => p - q);
      for (let k = 0; k + 1 < at.length; k += 2) for (let i = Math.max(0, column(at[k])); i <= Math.min(W - 1, column(at[k + 1])); i++) sum[(j + 1) * (W + 1) + i + 1] = 1;
    }
  }
  for (let j = 1; j <= H; j++) for (let i = 1; i <= W; i++) sum[j * (W + 1) + i] += sum[j * (W + 1) + i - 1] + sum[(j - 1) * (W + 1) + i] - sum[(j - 1) * (W + 1) + i - 1];
  const cell = (v, max) => (v <= 0 ? 0 : v >= max * CELL ? max : (v / CELL) | 0);
  return {
    rect: (x, y, w, h) => {
      const i = cell(x - frame.x, W), k = cell(x + w - frame.x + CELL, W), j = cell(y - frame.y, H), l = cell(y + h - frame.y + CELL, H);
      return sum[l * (W + 1) + k] - sum[j * (W + 1) + k] - sum[l * (W + 1) + i] + sum[j * (W + 1) + i];
    },
    near: (x, y) => { const i = column(x), j = row(y); return i < 0 || i >= W || j < 0 || j >= H ? 0 : who[j * W + i]; },
  };
}
function bestFirst(items, { frame, avoid = [], taken = [], bodies = [], hard = [], all = false, lines = null, reach = 0, home = frame, covers = () => false }, until) {
  const holes = cellsOf([taken], frame), solids = cellsOf([], frame, bodies), never = cellsOf([hard], frame);
  const across = taken.length ? taken.map((p) => p[0]) : items.map((it) => it.x), middle = across.length ? (arrMin(across) + arrMax(across)) / 2 : 0;
  for (let list = items; list.length;) {
    const got = arrange(list, { frame, avoid, holes, solids, never, middle, lines, reach, until, home, covers });
    if (got) return got;
    if (all) break;
    list = list.length > 1 ? list.slice(0, -1) : (items = items.slice(1));
  }
  return new Map();
}
function arrange(items, { frame, avoid, holes, solids, never, middle, lines, reach, until, home, covers }) {
  const bars = cellsOf(items.map((it) => it.bar), frame), grids = new Map(), lists = new Map();
  const wrongSide = (it, x, w) => (Math.abs(it.x - middle) > 0.06 * frame.w && (it.x < middle) !== (x + w / 2 < middle) ? WRONG_SIDE : 0);
  const onFigure = (x, y, w, h) => { const on = holes.rect(x, y, w, h); return (on ? ON_HOLE + 6 * on : 0) + (solids.rect(x, y, w, h) ? ON_BODY : 0); };
  const barred = (x, y, w, h) => bars.rect(x, y, w, h) > 0 || never.rect(x, y, w, h) > 0 || avoid.some((u) => x < u.x + u.w + 4 && u.x < x + w + 4 && y < u.y + u.h + 4 && u.y < y + h + 4);
  // the places a box of one size may take on the figure by itself, and what each costs
  const coarse = (w, h) => {
    const id = `${w}x${h}`;
    if (!grids.has(id)) {
      const xs = [], ys = [], at = [];
      for (let x = frame.x; x < frame.x + frame.w - w; x += COARSE) xs.push(x);
      for (let y = frame.y; y < frame.y + frame.h - h; y += COARSE) ys.push(y);
      if (w <= frame.w) xs.push(frame.x + frame.w - w);
      if (h <= frame.h) ys.push(frame.y + frame.h - h);
      for (const x of xs) for (const y of ys) if (!barred(x, y, w, h)) at.push(x, y, onFigure(x, y, w, h));
      grids.set(id, at);
    }
    return grids.get(id);
  };
  // those places for one box, cheapest first on their own: none beyond the best found (less the column's 40) costs less among the others
  const nearest = (it, two) => {
    const id = `${two}|${it.key}`;
    if (!lists.has(id)) {
      const { w, h } = two ? it.two : it, at = coarse(w, h), bound = new Float64Array(at.length / 3), order = new Float64Array(at.length / 3);
      for (let k = 0; k < bound.length; k++) {
        const x = at[3 * k], y = at[3 * k + 1], dx = x > it.x ? x - it.x : it.x > x + w ? it.x - x - w : 0, dy = y > it.y ? y - it.y : it.y > y + h ? it.y - y - h : 0;
        const d = Math.sqrt(dx * dx + dy * dy);
        bound[k] = d + (d > FAR ? TOO_FAR : 0) + wrongSide(it, x, w) + at[3 * k + 2];
        order[k] = Math.floor(bound[k]) * 65536 + k;
      }
      order.sort();
      for (let k = 0; k < order.length; k++) order[k] %= 65536;
      lists.set(id, { at, bound, order });
    }
    return lists.get(id);
  };
  // the cost of one box at x, y among the others already placed; null where it may not stand, or cannot beat limit
  const price = (n, two, x, y, others, limit, known) => {
    const it = items[n], { w, h } = two ? it.two : it;
    layoutStats.tried++;
    if (x < frame.x || y < frame.y || x + w > frame.x + frame.w || y + h > frame.y + frame.h) return null;
    const beside = it.x < x || it.x > x + w;
    if (!beside && it.y >= y && it.y <= y + h) return null;
    const lx = beside ? (it.x < x ? x : x + w) : Math.max(x + 6, Math.min(x + w - 6, it.x)), ly = beside ? Math.max(y + 6, Math.min(y + h - 6, it.y)) : it.y < y ? y : y + h; // as leadTo
    const length = Math.sqrt((lx - it.x) * (lx - it.x) + (ly - it.y) * (ly - it.y));
    if (length < 16) return null;
    let cost = length + (length > FAR ? TOO_FAR : 0) + wrongSide(it, x, w);
    for (const o of others) {
      if (x < o.x + o.w + 4 && o.x < x + w + 4 && y < o.y + o.h + 4 && o.y < y + h + 4) return null;
      if (Math.abs(o.x - x) < 1) cost -= 40; // boxes in a column
    }
    if (cost >= limit) return null;
    cost += known ?? onFigure(x, y, w, h);
    if (cost >= limit || (known === undefined && barred(x, y, w, h))) return null;
    const line = [it.x, it.y, lx, ly], box = { x, y, w, h };
    for (const o of others) {
      if (cross(o.line, line)) cost += CROSSED;
      if (through(line, o)) cost += UNDER;
      if (through(o.line, box)) cost += UNDER;
      if (together(o.line, line)) cost += 400;
    }
    if (cost >= limit) return null;
    if (avoid.some((u) => through(line, u))) cost += 40;
    let was = false;
    for (let k = 1, steps = Math.ceil(length / 6); k <= steps; k++) {
      const px = it.x + ((lx - it.x) * k) / steps, py = it.y + ((ly - it.y) * k) / steps, other = bars.near(px, py);
      if (other && other !== n + 1) return null; // across another intercept
      const is = length * (k / steps) > 12 && holes.near(px, py) !== 0;
      if (is && !was) cost += 40; // another hole crossed
      was = is;
    }
    if (lines) { // #5714: a nearer place, or the other side, before a leader that is long or crosses two holes
      if (length > reach) cost += LONG_BAD;
      if (holesCrossed(lines, it.id, line) > 1) cost += LONG_BAD;
    }
    return cost >= limit ? null : { cost, x, y, w, h, lead: [lx, ly], two, line };
  };
  const scan = (n, two, others) => {
    const it = items[n], { w, h } = two ? it.two : it, { at, bound, order } = nearest(it, two);
    let best = null;
    const tryAt = (x, y, known) => { best = price(n, two, x, y, others, best ? best.cost : Infinity, known) || best; };
    // beside the interval, and in a column with the others
    tryAt(it.x + 22, it.y - h / 2);
    tryAt(it.x - 22 - w, it.y - h / 2);
    for (const o of others) for (const x of [o.x, o.x + o.w - w]) { tryAt(x, it.y - h / 2); tryAt(x, o.y - h - 6); tryAt(x, o.y + o.h + 6); }
    let left = SPARE;
    for (const k of order) {
      if (best && bound[k] - 40 >= best.cost) break;
      if (layoutStats.tried >= until && (best || --left < 0)) break;
      tryAt(at[3 * k], at[3 * k + 1], at[3 * k + 2]);
    }
    // and closely round the best
    if (best && layoutStats.tried < until) { const { x, y } = best; for (let dx = -12; dx <= 12; dx += 4) for (let dy = -12; dy <= 12; dy += 4) if (dx || dy) tryAt(x + dx, y + dy); }
    return best;
  };
  const search = (n, others) => {
    const one = scan(n, false, others);
    if (!items[n].two || (one && one.cost < COVERS && !solids.rect(one.x, one.y, one.w, one.h) && Math.hypot(one.line[2] - one.line[0], one.line[3] - one.line[1]) <= LONG_LEAD)) return one;
    const narrow = scan(n, true, others);
    return narrow && (!one || narrow.cost < one.cost - 30) ? narrow : one;
  };
  const rest = (got, skip) => got.filter((o, n) => o && !skip.includes(n));
  const cost = (got, n) => { const p = got[n]; return price(n, p.two, p.x, p.y, rest(got, [n]), Infinity)?.cost ?? CROSSED; };
  const value = (got) => items.reduce((sum, _, n) => sum + cost(got, n), 0);
  const put = (got, order) => order.every((n) => (got[n] = search(n, rest(got, [n]))));
  // the outermost first (their room is the least shared); from the top down where that does not work out
  const all = items.map((_, n) => n), flawed = (got) => all.filter((n) => cost(got, n) >= 2 * FAR);
  let best = null;
  for (const order of [[...all].sort((a, b) => Math.abs(items[b].x - middle) - Math.abs(items[a].x - middle)), [...all].sort((a, b) => items[a].y - items[b].y)]) {
    const got = [];
    if (put(got, order) && (!best || value(got) < value(best))) best = got;
    if (best && (layoutStats.tried >= until || !all.some((n) => cost(best, n) >= COVERS))) break;
  }
  if (!best) return null;
  // each box with something wrong, and each pair whose leaders cross, placed again among the others while that helps
  let least = value(best);
  const pairs = all.flatMap((a) => all.filter((b) => b > a && cross(best[a].line, best[b].line)).flatMap((b) => [[a, b], [b, a]]));
  for (const group of [...flawed(best).map((n) => [n]), ...pairs]) {
    if (layoutStats.tried >= until) break;
    const got = [...best];
    for (const n of group) got[n] = null;
    if (!put(got, group)) continue;
    const v = value(got);
    if (v < least - 1) [best, least] = [got, v];
  }
  // #5806: a leader still across another box is often two stacked boxes, and neither can be mended alone: the two change places, or one steps aside
  // (a report only: lines. The places of placeBoxes are what a box dragged by hand is measured from, and stay as they were). A move is taken only
  // where it adds no crossing of leaders, no hole under one or under a box and no long leader, and stays within the section and the room the boxes take (the figure grows no further), and the moves
  // do not come out of the places a figure may try: all else is as it was
  const overBoxes = (got) => all.reduce((sum, n) => sum + all.filter((m) => m !== n && through(got[n].line, got[m])).length, 0);
  const faults = (got) => { // [leaders over a box, pairs crossing, holes under the leaders, boxes on a hole or a model, poor leaders]
    const at = [overBoxes(got), 0, 0, 0, 0];
    for (const n of all) {
      const { x, y, w, h, line } = got[n], under = holesCrossed(lines, items[n].id, line);
      for (const m of all) if (m > n && cross(line, got[m].line)) at[1]++;
      at[2] += under;
      if (covers(x, y, w, h) || onFigure(x, y, w, h)) at[3]++;
      if (under > 1 || Math.hypot(line[2] - line[0], line[3] - line[1]) > reach) at[4]++;
    }
    return at;
  };
  const spent = layoutStats.tried;
  const room = [home, ...best], left = arrMin(room.map((r) => r.x)), right = arrMax(room.map((r) => r.x + r.w)), top = arrMin(room.map((r) => r.y)), foot = arrMax(room.map((r) => r.y + r.h));
  const within = (b) => b.x >= left - 0.5 && b.y >= top - 0.5 && b.x + b.w <= right + 0.5 && b.y + b.h <= foot + 0.5;
  for (let moved = !!lines, pass = 0; moved && pass < 3; pass++) {
    moved = false;
    let now = faults(best);
    for (const a of all) for (const b of all) {
      const A = best[a], B = best[b];
      if (a === b || !through(A.line, B)) continue;
      const at = A.line[3] === A.line[1] ? A.line[0] : A.line[0] + ((A.line[2] - A.line[0]) * (B.y + B.h / 2 - A.line[1])) / (A.line[3] - A.line[1]); // where A's leader passes B
      const wide = (n, two) => (two ? items[n].two : items[n]).w, tall = (n, two) => (two ? items[n].two : items[n]).h, forms = (n) => (items[n].two ? [false, true] : [false]);
      const moves = [
        ...forms(a).flatMap((ta) => forms(b).flatMap((tb) => [[[a, ta, B.x, B.y], [b, tb, A.x, A.y]], [[a, ta, B.x + B.w - wide(a, ta), B.y], [b, tb, A.x + A.w - wide(b, tb), A.y]]])),
        // aside by its top or bottom (a two-line form is taller), or close under or over the other
        ...forms(b).flatMap((tb) => [at - wide(b, tb) - 5, at + 5].flatMap((x) => [B.y, B.y + B.h - tall(b, tb), A.y + A.h + 5, A.y - tall(b, tb) - 5].map((y) => [[b, tb, x, y]]))),
        ...forms(a).flatMap((ta) => [B.x - wide(a, ta) - 5, B.x + B.w + 5].map((x) => [[a, ta, x, A.y]])),
      ];
      for (const move of moves) {
        const got = [...best];
        for (const [n] of move) got[n] = null;
        if (!move.every(([n, two, x, y]) => (got[n] = price(n, two, x, y, rest(got, [n]), Infinity)) && within(got[n])) || overBoxes(got) >= now[0]) continue;
        const after = faults(got);
        if (after.every((v, i) => v <= now[i])) { [best, now, moved] = [got, after, true]; break; }
      }
    }
  }
  layoutStats.tried = spent;
  return new Map(items.map((it, n) => { const { x, y, lead, two } = best[n]; return [it.key, { x, y, lead, ...(two ? { two } : {}) }]; }));
}

// how many of the holes' lines ([{ id, segs: [ax, ay, bx, by] }]), other than the box's own, a leader crosses
const holesCrossed = (lines, own, line) => lines.reduce((n, l) => n + (l.id !== own && l.segs.some((s) => cross(s, line)) ? 1 : 0), 0);
// the holes as a dozen chords each: enough to count crossings, and counted for every place tried
const chords = (lines) => lines.map(([id, pts]) => {
  const step = Math.ceil((pts.length - 1) / 12), few = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  return { id, segs: few.slice(1).map((q, i) => [few[i][0], few[i][1], q[0], q[1]]) };
});

// how far [x, y] is from a segment
const fromSegment = ([x, y], [ax, ay, bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

/**
 * TASKS.csv #5789 — holes fanned from one pad: their boxes in one column beside them, in the order the holes cut, so no leader crosses another.
 * items as placeBoxes; side 1: the column stands right of the drawing, -1: left; frame; ink: points the column stands clear of sideways;
 * avoid: rectangles no box covers; keep: rectangles no leader runs through; cuts: every intercept drawn ([key, points]), no leader but its own
 * runs over one.
 * -> Map key -> { x, y, lead, two }, or null: they do not all stand so within the frame's height.
 */
export function columnBoxes(items, { side, frame, ink, avoid = [], keep = [], cuts = [], squeeze = false, seen = null /* places already tried, shared between the runs of fillColumn */ }) {
  if (!items.length || !ink.length) return null;
  const edge = side * arrMax(ink.map(([x]) => side * x)) + side * 16;
  if (side * (edge - (side > 0 ? frame.x + frame.w : frame.x)) > 0) return null;
  const list = [...items].sort((a, b) => a.y - b.y || a.x - b.x), bottom = frame.y + frame.h;
  const layout = (narrow) => {
    const sized = list.map((it) => (narrow && it.two) || it);
    const box = (i, y) => ({ x: side > 0 ? edge : edge - sized[i].w, y, w: sized[i].w, h: sized[i].h });
    const clear = (i, y) => {
      const b = box(i, y), it = list[i], line = [it.x, it.y, ...leadTo(b, it.x, it.y)];
      return !avoid.some((u) => overlaps(b, u)) && !keep.some((u) => through(line, u)) && !cuts.some(([key, pts]) => key !== it.key && pts.some((p) => fromSegment(p, line) < 4));
    };
    const free = !seen ? clear : (i, y) => {
      const at = `${list[i].key} ${y} ${sized[i].w} ${sized[i].h}`;
      if (!seen.has(at)) seen.set(at, clear(i, y));
      return seen.get(at);
    };
    // down from the top, each beside its interval; where that runs out of room, up from the bottom
    const pass = (dir) => {
      const ys = [];
      let limit = dir > 0 ? frame.y : bottom;
      for (let k = 0; k < list.length; k++) {
        const i = dir > 0 ? k : list.length - 1 - k, { h } = sized[i], want = list[i].y - h / 2;
        let y = dir > 0 ? Math.max(want, limit) : Math.max(Math.min(want, limit - h), Math.min(frame.y, limit - h));
        while (y >= frame.y && y + h <= bottom && !free(i, y)) y += dir * 4;
        if (y < frame.y || y + h > bottom) return null;
        ys[i] = y;
        limit = dir > 0 ? y + h + 8 : y - 8;
      }
      return ys;
    };
    // squeeze (the report's columns): beside its interval, then only those that run past the bottom, and what they push, moved up
    const both = () => {
      const ys = [];
      for (let i = 0, limit = frame.y; i < list.length; i++) {
        const { h } = sized[i];
        let y = Math.max(list[i].y - h / 2, limit);
        while (y < bottom && !free(i, y)) y += 4;
        ys[i] = y; limit = y + h + 8;
      }
      for (let i = list.length - 1, limit = bottom; i >= 0; i--) {
        const { h } = sized[i];
        let y = Math.min(ys[i], limit - h);
        while (y >= frame.y && !free(i, y)) y -= 4;
        if (y < frame.y) return null;
        ys[i] = y; limit = y - 8;
      }
      return ys;
    };
    // #5805: the next way is tried also where the leaders of one cross (taller boxes, packed from the bottom)
    for (const way of [() => pass(1), () => pass(-1), ...(squeeze ? [both] : [])]) {
      const ys = way();
      if (!ys) continue;
      const spots = list.map((it, i) => { const { x, y } = box(i, ys[i]); return { x, y, lead: leadTo(box(i, ys[i]), it.x, it.y), ...(narrow && it.two ? { two: true } : {}) }; });
      const leads = spots.map((s, i) => [list[i].x, list[i].y, ...s.lead]);
      if (!leads.some((a, i) => leads.slice(i + 1).some((b) => cross(a, b)))) return new Map(list.map((it, i) => [it.key, spots[i]]));
    }
    return null;
  };
  // one line a result where the figure then grows by little or nothing
  const width = arrMax(items.map((it) => it.w)), over = side > 0 ? edge + width - frame.x - frame.w : frame.x - edge + width;
  const tall = items.some((it) => it.two); // without a two-line form the two are one layout
  return !tall ? layout(false) : over <= 60 ? layout(false) || layout(true) : layout(true) || layout(false);
}

// #5789 — a column filled: after `first`, every item of `more` that still has a place in it, in the order given. Returns the places (what has no
// entry has no box); the entry "" says the title block has to leave the figure. opts as columnBoxes, with `block`, the title block's place, apart
export function fillColumn(first, more, { block = [], avoid = [], ...opts }) {
  return kept(`column${JSON.stringify([first, more, block, avoid, opts])}`, () => {
    const run = (keep) => {
      const column = { ...opts, keep, avoid: [...avoid, ...keep], squeeze: true, seen: new Map() };
      let spots = columnBoxes(first, column), items = first, tall = first.reduce((t, b) => t + b.h + 8, -8);
      for (const b of spots ? more : []) {
        if (tall + b.h + 8 > opts.frame.h) continue;
        const next = columnBoxes([...items, b], column);
        if (next) { items = [...items, b]; spots = next; tall += b.h + 8; }
      }
      return spots;
    };
    const beside = run(block);
    if (!block.length || beside?.size === first.length + more.length) return beside || new Map();
    const below = run([]);
    return below && below.size > (beside?.size || 0) ? below.set("", true) : beside || new Map();
  });
}

// TASKS.csv #5714 — room for every box instead of results left out. On the section where each can stand with no hole, name or intercept under it;
// else in a band above the section, or beside it where the section is taller than it is wide, one row or column more at a time. The section is not
// moved or rescaled: the caller grows the figure by what the boxes reach past it. items (with id, their hole) and frame, avoid, taken, bodies as
// placeBoxes; lines are the holes drawn, [id, points], which no box covers where there is a band; marks (names, intercepts) are points no box ever
// covers; lift is how far frame starts under the section's top. CAP places in all; what has no place by then is left out (the caller lists it).
export function roomBoxes(items, opts) {
  return items.length ? kept(`room${JSON.stringify([items, opts])}`, () => roomSearch(items, opts)) : new Map();
}
function roomSearch(items, { frame, avoid = [], taken = [], bodies = [], lines = [], marks = [], lift = 0, tall = false }) {
  const until = layoutStats.tried + CAP, reach = Math.max(FAR, Math.min(frame.w, frame.h) / 3);
  const holes = lines.flatMap(([, pts]) => densify(pts, 3));
  const paths = chords(lines);
  const covers = (x, y, w, h) => holes.some(([px, py]) => px > x && px < x + w && py > y && py < y + h); // a box on a hole
  const put = (area, hard, all) => bestFirst(items, { frame: area, avoid, taken, bodies, hard, all, lines: paths, reach, home: frame, covers }, until);
  const lead = (spots, it) => [it.x, it.y, ...spots.get(it.key).lead];
  const onHole = (spots) => items.some((it) => {
    const at = spots.get(it.key), { w, h } = at.two ? it.two : it;
    return covers(at.x, at.y, w, h);
  });
  const crossed = (spots) => items.some((p, i) => items.slice(i + 1).some((q) => cross(lead(spots, p), lead(spots, q))));
  // #5806: a box's rectangle, how many leaders run across another box, pairs crossing, holes under leaders, and the area the figure takes with it
  const rect = (spots, it) => { const at = spots.get(it.key), { w, h } = at.two ? it.two : it; return { x: at.x, y: at.y, w, h }; };
  const overBox = (spots) => items.reduce((n, p) => n + items.filter((q) => q !== p && through(lead(spots, p), rect(spots, q))).length, 0);
  const pairsOf = (spots) => items.reduce((n, p, i) => n + items.slice(i + 1).filter((q) => cross(lead(spots, p), lead(spots, q))).length, 0);
  const holesOf = (spots) => items.reduce((n, it) => n + holesCrossed(paths, it.id, lead(spots, it)), 0);
  const area = (spots) => {
    const all = [frame, ...items.map((it) => rect(spots, it))];
    return (arrMax(all.map((r) => r.x + r.w)) - arrMin(all.map((r) => r.x))) * (arrMax(all.map((r) => r.y + r.h)) - arrMin(all.map((r) => r.y)));
  };
  const poor = (spots) => items.filter((it) => { const l = lead(spots, it); return Math.hypot(l[2] - l[0], l[3] - l[1]) > reach || holesCrossed(paths, it.id, l) > 1; }).length;
  const here = put(frame, marks, true);
  if (here.size === items.length && !onHole(here) && !crossed(here)) return here;
  const rowH = arrMax(items.map((it) => it.h)) + 8, colW = arrMax(items.map((it) => it.w)) + 56; // 56: past the elevation marks
  const grown = ([rows, left, right]) => { const up = rows ? rows * rowH + lift : 0; return { x: frame.x - left * colW, y: frame.y - up, w: frame.w + (left + right) * colW, h: frame.h + up }; };
  // [rows above, columns left, columns right]
  const bands = tall ? [[0, 0, 1], [0, 1, 1], [1, 1, 1], [2, 1, 1]] : [[1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0], [4, 1, 1]];
  const hard = [...marks, ...holes];
  // the first band that takes them all with no poor leader; with one, the next is looked at once and the better of the two kept
  let best = null, complete = 0;
  const seen = [];
  for (const band of bands) {
    if (layoutStats.tried >= until) break;
    const got = put(grown(band), hard, true);
    if (got.size !== items.length) continue;
    const score = (crossed(got) ? 100 : 0) + poor(got);
    if (!best || score < best.score) best = { got, score };
    seen.push(got);
    if (!score || ++complete > 1) break;
  }
  if (!best) return put(grown(bands[bands.length - 1]), hard, false);
  // #5806: of the bands looked at, one with fewer leaders over boxes, where it has no more crossings, holes under them or poor leaders and is no larger
  return seen.reduce((pick, got) => (overBox(got) < overBox(pick) && poor(got) <= poor(best.got) && pairsOf(got) <= pairsOf(best.got) && holesOf(got) <= holesOf(best.got) && area(got) <= area(best.got) ? got : pick), best.got);
}

// TASKS.csv #5670 — filled geology. Only what was drawn or modelled is filled: an upper contact (it names its unit) down to the next contact
// below, or to the frame's bottom, across its own drawn length; a closed outline; the closed shape a model solid makes where the section cuts it.
// All in section coordinates [distance along the line, elevation].
export const isOverburden = (name) => /^(ob|ovb|ovbd|overburden|casing)\b/i.test(String(name || "").trim());

// the contact left to right, or null where it folds back on itself (nothing is filled from such a line)
function leftToRight(pts) {
  if (!pts || pts.length < 2) return null;
  const p = pts[pts.length - 1][0] < pts[0][0] ? [...pts].reverse() : pts;
  return p.every((q, i) => i === 0 || q[0] >= p[i - 1][0]) && p[p.length - 1][0] > p[0][0] ? p : null;
}
// carried straight on from its end segments to the frame's sides ('Extend to the edge')
export function extendToEdges(pts, minL, maxL) {
  const p = leftToRight(pts);
  if (!p) return null;
  const on = (a, b, l) => [l, a[0] === b[0] ? b[1] : b[1] + ((l - b[0]) * (b[1] - a[1])) / (b[0] - a[0])];
  return [...(p[0][0] > minL ? [on(p[1], p[0], minL)] : []), ...p, ...(p[p.length - 1][0] < maxL ? [on(p[p.length - 2], p[p.length - 1], maxL)] : [])];
}
const zAt = (p, l) => { let i = 1; while (i < p.length - 1 && p[i][0] < l) i++; const [a, b] = [p[i - 1], p[i]]; return b[0] === a[0] ? b[1] : a[1] + ((l - a[0]) * (b[1] - a[1])) / (b[0] - a[0]); };

/**
 * contacts [{ id, unit, pts: [[l, z]], toEdge }] -> { areas: [{ id, unit, rings: [[[l, z]]], at: { l, z, w, h } }], crossing: [[unit, unit]] }
 * Two contacts that cross fill nothing (which one is on top cannot be told). An overburden contact is the base of its band: filled up to
 * `ground` (a function of l), not down.
 */
export function fillAreas(contacts, { minL, maxL, minZ, ground = null, isCover = isOverburden }) { // isCover: #6144, the project's roles
  const lines = [];
  for (const c of contacts || []) {
    const p = c.toEdge ? extendToEdges(c.pts, minL, maxL) : leftToRight(c.pts);
    if (p) lines.push({ ...c, p });
  }
  const crossed = new Set(), crossing = [];
  const xs = new Set(lines.flatMap((c) => c.p.map((q) => q[0])));
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j], lo = Math.max(a.p[0][0], b.p[0][0]), hi = Math.min(a.p[a.p.length - 1][0], b.p[b.p.length - 1][0]);
    if (!(hi > lo)) continue;
    const d = [lo, hi, ...[...xs].filter((x) => x > lo && x < hi)].sort((m, n) => m - n).map((l) => zAt(a.p, l) - zAt(b.p, l));
    if (d.some((v) => v > 1e-6) && d.some((v) => v < -1e-6)) { crossed.add(a.id); crossed.add(b.id); crossing.push([a.unit, b.unit]); }
  }
  const cuts = [...xs].sort((m, n) => m - n), areas = [];
  for (const c of lines) {
    if (crossed.has(c.id)) continue;
    const up = isCover(c.unit) && ground;
    const rings = [];
    let top = [], bottom = [], at = null;
    const close = () => { if (top.length) rings.push([...top, ...bottom.reverse()]); top = []; bottom = []; };
    for (let i = 1; i < cuts.length; i++) {
      const l0 = cuts[i - 1], l1 = cuts[i];
      if (l0 < c.p[0][0] || l1 > c.p[c.p.length - 1][0] || l1 - l0 <= 0) continue;
      const mid = (l0 + l1) / 2, z = zAt(c.p, mid);
      // the next contact below in this slice (the base of an overburden band is not a floor for itself)
      const under = up ? null : lines.filter((o) => o.id !== c.id && !isCover(o.unit) && o.p[0][0] <= l0 && o.p[o.p.length - 1][0] >= l1 && zAt(o.p, mid) < z).sort((m, n) => zAt(n.p, mid) - zAt(m.p, mid))[0];
      const floor = (l) => (under ? zAt(under.p, l) : minZ);
      const hiAt = up ? (l) => Math.max(ground(l), zAt(c.p, l)) : (l) => zAt(c.p, l), loAt = up ? (l) => zAt(c.p, l) : floor;
      if (top.length && top[top.length - 1][0] !== l0) close();
      top.push([l0, hiAt(l0)], [l1, hiAt(l1)]);
      bottom.push([l0, loAt(l0)], [l1, loAt(l1)]);
      const h = hiAt(mid) - loAt(mid);
      if (h > 0 && (!at || h * (l1 - l0) > at.h * at.w)) at = { l: mid, z: loAt(mid) + h / 2, w: l1 - l0, h };
    }
    close();
    if (!rings.length || !at) continue;
    at.w = rings.reduce((s, r) => Math.max(s, arrMax(r.map((q) => q[0])) - arrMin(r.map((q) => q[0]))), 0);
    areas.push({ id: c.id, unit: c.unit, rings, at });
  }
  return { areas, crossing };
}

// the closed loops among a cut's segments [[d0, z0, d1, z1]] (a solid the section passes through); open chains are left as lines
export function closedRings(segs, tol = 0.01) {
  const key = (l, z) => `${Math.round(l / tol)},${Math.round(z / tol)}`, ends = new Map();
  segs.forEach((s, i) => { for (const k of [key(s[0], s[1]), key(s[2], s[3])]) { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const used = new Set(), rings = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const start = key(segs[i][0], segs[i][1]), ring = [[segs[i][0], segs[i][1]]];
    let end = [segs[i][2], segs[i][3]];
    while (key(...end) !== start) {
      const j = (ends.get(key(...end)) || []).find((n) => !used.has(n));
      if (j == null) break;
      used.add(j);
      ring.push(end);
      const s = segs[j];
      end = key(s[0], s[1]) === key(...end) ? [s[2], s[3]] : [s[0], s[1]];
    }
    if (key(...end) === start && ring.length >= 3) rings.push(ring);
  }
  return rings;
}

// how wide the shape is level with (x, y)
function chord(r, x, y) {
  const xs = r.flatMap(([ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) ? [ax + ((y - ay) * (bx - ax)) / (by - ay)] : []; });
  return Math.max(0, arrMin([1e9, ...xs.filter((v) => v >= x)]) - arrMax([-1e9, ...xs.filter((v) => v <= x)]));
}

// where a unit's name goes: inside its shape [[x, y]] px, level if it fits and else turned, covering as little of the holes and marks (taken) as can be
export function nameSpot(rings, tw, th, taken = []) {
  let best = null;
  for (const turn of [0, -90]) {
    const w = turn ? th : tw, h = turn ? tw : th;
    for (const r of rings) {
      const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]), x0 = arrMin(xs), x1 = arrMax(xs), y0 = arrMin(ys), y1 = arrMax(ys);
      for (let i = 1; i < 16; i++) for (let j = 1; j < 12; j++) {
        const x = x0 + ((x1 - x0) * i) / 16, y = y0 + ((y1 - y0) * j) / 12, box = { x: x - w / 2, y: y - h / 2, w, h };
        if (![[box.x, box.y], [box.x + w, box.y], [box.x, box.y + h], [box.x + w, box.y + h]].every(([cx, cy]) => withinRing(cx, cy, r))) continue;
        const cost = (turn ? 1000 : 0) + 1000 * taken.filter((p) => inside(p, box)).length + (Math.abs(x - (x0 + x1) / 2) + Math.abs(y - (y0 + y1) / 2)) / 2 - chord(r, x, y);
        if (!best || cost < best.cost) best = { cost, x, y, turn, tw: w, th: h };
      }
    }
    if (best && best.cost < 1000) break;
  }
  return best && best.cost < 2000 && !taken.some((p) => inside(p, { x: best.x - best.tw / 2, y: best.y - best.th / 2, w: best.tw, h: best.th })) ? best : null;
}

/**
 * TASKS.csv #5858 — each hole's name at its end: under its depth, else beside it (further off it would be read as another hole's), never on another name, a depth,
 * a mark or a result (bars), on a hole only when `across`, and never nearer the end or the collar of another hole (marks [{ id, x, y }]) than its own end.
 * ends [{ id, x, y, at }]: the depth's own place (its baseline), and the end itself; rects taken, holes [[x, y]] close together, px.
 * -> placed names, a box each; one with no place has `skip`, to be counted
 */
export function endNames(ends, fs, { frame, rects = [], bars = [], holes = [], marks = [], across = false }) {
  const put = [], h = fs(14);
  const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const away = (r, [x, y]) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
  return ends.map(({ id, x, y, at = [x, y], depthW = 0 }) => {
    const w = String(id).length * fs(8) + 6, aside = (depthW + w) / 2 + 2, beside = w / 2 + fs(9);
    const others = marks.filter((m) => m.id !== id && Math.hypot(m.x - at[0], m.y - at[1]) > 4).map((m) => [m.x, m.y]);
    const free = [...(depthW ? [] : [[0, 0]]), ...[0, 1 / 6, 1 / 3, 1 / 2].flatMap((k) => (k ? [[-k * w, 15], [k * w, 15]] : [[0, 15]])), [-aside, 0], [aside, 0]].map(([dx, dy]) => [x + dx, y + fs(dy) - fs(11)])
      .concat([-beside, beside].map((dx) => [at[0] + dx, at[1] - h / 2])) // or beside the circle
      .map(([cx, top]) => ({ x: cx - w / 2, y: top, w, h }))
      .filter((r) => !others.some((o) => away(r, o) < away(r, at)) && r.x >= frame.x && r.x + r.w <= frame.x + frame.w && r.y + r.h <= frame.y + frame.h && ![...rects, ...put].some((o) => meets(r, o)) && !bars.some((p) => inside(p, r)));
    const box = free.find((r) => !holes.some((p) => inside(p, r))) || (across && free[0]);
    if (!box) return { id, key: `${id}|end`, x, y, ang: 0, collar: true, skip: true };
    put.push(box);
    return { id, key: `${id}|end`, x: box.x + w / 2, y: box.y + fs(17), ang: 0, collar: true, box };
  });
}

// labels in the order given, each kept only where it covers none kept before it (a crowded pad cannot name every hole)
export function clearLabels(labels) {
  const kept = [];
  return labels.filter((r) => !kept.some((k) => overlaps(k, r, 1)) && kept.push(r));
}

// TASKS.csv #5678 — `count` of `rows` (best first, one a hole) for the boxes of a crowded section. Results that are equal (within half a per cent
// of grade x length) are taken spread along the line (x(row)), not in the order of the holes; a better one still comes before a weaker one
export function spreadTies(rows, count, x) {
  const out = [];
  for (let i = 0; i < rows.length && out.length < count; ) {
    let j = i + 1;
    while (j < rows.length && rows[j].gt >= rows[i].gt * 0.995) j++;
    const tie = rows.slice(i, j);
    while (tie.length && out.length < count) {
      const far = (r) => (out.length ? arrMin(out.map((o) => Math.abs(x(o) - x(r)))) : -x(r)); // the first: the leftmost
      out.push(...tie.splice(tie.reduce((b, r, k) => (far(r) > far(tie[b]) ? k : b), 0), 1));
    }
    i = j;
  }
  return out;
}

// The boxes of a crowded section: a grid above the ground, columns in the order of the holes, the best `items` first. Each column stands over its
// own intervals as far as the others leave room (#5678: was spread evenly over the width, and the leaders fanned across). A lower box drops its
// leader straight to its interval; an upper one goes round through the gap left of its column (all on one side, or neighbours' leaders cross in
// a shared gap), so no leader runs through a box.
export function gridBoxes(items, { x, width, top, rowH, rows, gap = 8 }) {
  const out = new Map();
  if (!items.length || rows < 1) return out;
  const bw = arrMax(items.map((i) => i.w)), sp = Math.max(gap, (rows - 1) * 9 + 5); // room between columns for the leaders coming down
  const cols = Math.max(1, Math.floor((width + sp) / (bw + sp)));
  const chosen = items.slice(0, cols * rows).sort((a, b) => a.x - b.x), n = chosen.length;
  // as many columns as shorten the leaders sideways: results bunched at one end want fewer, taller ones
  let best = null;
  for (let used = Math.min(cols, n); used >= Math.ceil(n / rows); used--) {
    const columns = Array.from({ length: used }, (_, c) => chosen.slice(Math.round((c * n) / used), Math.round(((c + 1) * n) / used)));
    const lefts = columns.map((m) => m.reduce((t, i) => t + i.x, 0) / m.length - bw / 2);
    for (let c = 0; c < used; c++) lefts[c] = Math.max(lefts[c], c ? lefts[c - 1] + bw + sp : x);
    for (let c = used - 1; c >= 0; c--) lefts[c] = Math.min(lefts[c], c < used - 1 ? lefts[c + 1] - bw - sp : x + width - bw);
    const cost = columns.reduce((t, m, c) => t + m.reduce((u, i) => u + Math.abs(i.x - lefts[c] - bw / 2), 0), 0);
    if (!best || cost < best.cost - 1) best = { columns, lefts, cost };
  }
  for (let c = 0; c < best.columns.length; c++) {
    const mine = best.columns[c], left = best.lefts[c];
    const floor = top + rows * rowH;
    mine.reverse().forEach((it, k) => { // k = 0 is the lowest box; the leftmost interval goes on top, its leader clear of those below
      const y = top + (rows - 1 - k) * rowH;
      if (k === 0) { out.set(it.key, { x: left, y, lead: [Math.max(left + 12, Math.min(left + bw - 12, it.x)), y + it.h] }); return; }
      const lead = [left, y + it.h / 2], gx = left - k * 9;
      out.set(it.key, { x: left, y, lead, via: [[gx, lead[1]], [gx, floor]] });
    });
  }
  return out;
}

// #5705 — end depths on a sheet: each under its ring (or a little to a side), one for equal depths ending together, never on a ring, a hole,
// a name or another depth. ends: [{ id, x, y, text }], taken: rects, holes: points -> { labels: [{ id, text, x, y, rect }], left }
export function sheetEndDepths(ends, { frame, font, holes = [], taken = [] }) {
  const labels = [], rings = ends.map((e) => ({ x: e.x - 4, y: e.y - 4, w: 8, h: 8 }));
  const meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  let left = 0;
  for (const e of [...ends].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const w = e.text.length * font * 0.56, h = font * 0.92;
    if (labels.some((l) => l.text === e.text && Math.abs(l.ring[0] - e.x) < w + font && Math.abs(l.ring[1] - e.y) < 3 * font)) continue; // said once for both
    const spots = [[0, 0], [0, font], [-w / 2 - 3, 0], [w / 2 + 3, 0], [-w / 2 - 3, font], [w / 2 + 3, font]].map(([dx, dy]) => ({ x: e.x + dx - w / 2, y: e.y + 5 + dy, w, h }));
    const rect = spots.find((r) => r.x >= frame.x && r.x + r.w <= frame.x + frame.w && r.y + r.h <= frame.y + frame.h && ![...rings, ...taken, ...labels.map((l) => l.rect)].some((o) => meets(r, o))
      && !holes.some(([x, y]) => x > r.x - 3 && x < r.x + r.w + 3 && y > r.y - 3 && y < r.y + r.h + 3));
    if (rect) labels.push({ id: e.id, text: e.text, x: rect.x + w / 2, y: rect.y + font * 0.76, rect, ring: [e.x, e.y] }); else left++;
  }
  return { labels, left };
}

// whether a rectangle covers one of these points, read in cells of 4 px
function coverOf(frame, points) {
  const CELL4 = 4, W = Math.ceil(frame.w / CELL4) + 1, H = Math.ceil(frame.h / CELL4) + 1, sum = new Int32Array((W + 1) * (H + 1)), at = new Uint8Array(W * H);
  for (const [px, py] of points) { const i = Math.floor((px - frame.x) / CELL4), j = Math.floor((py - frame.y) / CELL4); if (i >= 0 && i < W && j >= 0 && j < H) at[j * W + i] = 1; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) sum[(j + 1) * (W + 1) + i + 1] = at[j * W + i] + sum[j * (W + 1) + i + 1] + sum[(j + 1) * (W + 1) + i] - sum[j * (W + 1) + i];
  return (x, y, w, h) => {
    const i0 = Math.max(0, Math.floor((x - frame.x) / CELL4)), i1 = Math.min(W, Math.floor((x + w - frame.x) / CELL4) + 1), j0 = Math.max(0, Math.floor((y - frame.y) / CELL4)), j1 = Math.min(H, Math.floor((y + h - frame.y) / CELL4) + 1);
    return sum[j1 * (W + 1) + i1] - sum[j0 * (W + 1) + i1] - sum[j1 * (W + 1) + i0] + sum[j0 * (W + 1) + i0] > 0;
  };
}

// #5705 — the boxes of a sheet's drawing: each, best first, at the free place with the shortest straight leader. A box covers nothing; its leader
// may cross a hole, never writing (solid), another box or leader. One with no such place is left out. block: points a box may not cover
export function sheetBoxes(items, { frame, solid = [], block = [] }) {
  return items.length ? kept(`sheet${JSON.stringify([items, frame, solid, block])}`, () => {
    const covers = coverOf(frame, block);
    const out = new Map(), boxes = [], leads = [];
    const reach = Math.max(90, Math.min(frame.w, frame.h) / 4); // a longer leader reads as a line of the drawing
    for (const it of items) {
      const tries = [];
      for (const [f, form] of [it, it.two].entries()) if (form) {
        for (let y = frame.y + 2; y + form.h <= frame.y + frame.h - 2; y += 6) for (let x = frame.x + 2; x + form.w <= frame.x + frame.w - 2; x += 6) {
          const [lx, ly] = leadTo({ x, y, w: form.w, h: form.h }, it.x, it.y), far = Math.hypot(lx - it.x, ly - it.y);
          if (far >= 14 && far <= reach) tries.push({ x, y, w: form.w, h: form.h, two: f === 1, lead: [lx, ly, it.x, it.y], cost: far + f * 40 });
        }
      }
      tries.sort((a, b) => a.cost - b.cost);
      const spot = tries.find((t) => !covers(t.x - 3, t.y - 3, t.w + 6, t.h + 6)
        && !solid.some((r) => (t.x < r.x + r.w && t.x + t.w > r.x && t.y < r.y + r.h && t.y + t.h > r.y) || through(t.lead, r))
        && !boxes.some((r) => (t.x < r.x + r.w + 4 && t.x + t.w > r.x - 4 && t.y < r.y + r.h + 4 && t.y + t.h > r.y - 4) || through(t.lead, r))
        && !leads.some((l) => through(l, t) || cross(l, t.lead) || through(t.lead, { x: l[2] - 5, y: l[3] - 5, w: 10, h: 10 /* its point */ })));
      if (!spot) continue;
      out.set(it.key, { x: spot.x, y: spot.y, ...(spot.two ? { two: true } : {}), lead: [spot.lead[0], spot.lead[1]] });
      boxes.push({ x: spot.x, y: spot.y, w: spot.w, h: spot.h });
      leads.push(spot.lead);
    }
    return out;
  }) : new Map();
}

// TASKS.csv #5845 — the placers above know nothing of the boxes moved by hand. A box one of those covers is put at the free place nearest its own;
// no other moves. items and spots as they give them; hands [{ x, y, w, h, lead }] the hand-placed boxes as drawn; areas: the frames tried in turn;
// solid: writing; block: points no box covers; lines: the holes, [id, points]. A box never covers these; its leader over a hole, a leader, a box or
// writing is paid for in px. A box left with no place is taken out of the map. Not kept: it runs as a box is dragged.
export function asideBoxes(items, spots, { hands, areas, solid = [], block = [], lines = [] }) {
  const rectOf = (it, at) => { const f = (at.two && it.two) || it; return { x: at.x, y: at.y, w: f.w, h: f.h }; };
  const covered = items.filter((it) => spots.has(it.key) && hands.some((h) => overlaps(h, rectOf(it, spots.get(it.key)), 0)));
  if (!covered.length) return spots;
  const out = new Map(spots), boxes = [...hands], leads = hands.map((h) => h.lead), paths = chords(lines);
  for (const it of items) {
    const at = spots.get(it.key);
    if (!at || covered.includes(it)) continue;
    boxes.push(rectOf(it, at));
    const line = [...(at.via ? [at.lead, ...at.via] : [leadTo(rectOf(it, at), it.x, it.y)]), [it.x, it.y]];
    line.slice(1).forEach((p, i) => leads.push([...line[i], ...p]));
  }
  for (const it of covered) {
    const own = rectOf(it, spots.get(it.key)), mx = own.x + own.w / 2, my = own.y + own.h / 2;
    let spot = null;
    for (const area of areas) {
      const covers = coverOf(area, block), reach = Math.max(90, Math.min(area.w, area.h) / 4), tries = [];
      for (const [f, form] of [it, it.two].entries()) if (form) {
        for (let y = area.y + 2; y + form.h <= area.y + area.h - 2; y += 6) for (let x = area.x + 2; x + form.w <= area.x + area.w - 2; x += 6) {
          const [lx, ly] = leadTo({ x, y, w: form.w, h: form.h }, it.x, it.y), far = Math.hypot(lx - it.x, ly - it.y);
          if (far >= 14) tries.push({ x, y, w: form.w, h: form.h, two: f === 1, lead: [lx, ly, it.x, it.y], cost: Math.hypot(x + form.w / 2 - mx, y + form.h / 2 - my) + far / 2 + f * 40 + (far > reach ? 300 : 0) });
        }
      }
      tries.sort((a, b) => a.cost - b.cost);
      let least = Infinity;
      for (const t of tries) {
        if (t.cost >= least) break; // no later place can beat the one held
        if (covers(t.x - 3, t.y - 3, t.w + 6, t.h + 6) || solid.some((r) => overlaps(t, r, 0)) || boxes.some((r) => overlaps(t, r))) continue;
        let cost = t.cost + 80 * holesCrossed(paths, it.id, t.lead);
        for (const r of solid) if (through(t.lead, r)) cost += 600;
        for (const r of boxes) if (through(t.lead, r)) cost += 1000;
        for (const l of leads) cost += (through(l, t) ? 1000 : 0) + (cross(l, t.lead) ? 600 : 0);
        if (cost < least) { least = cost; spot = t; }
      }
      if (spot) break;
    }
    if (!spot) { out.delete(it.key); continue; }
    out.set(it.key, { x: spot.x, y: spot.y, ...(spot.two ? { two: true } : {}), lead: [spot.lead[0], spot.lead[1]] });
    boxes.push(spot);
    leads.push(spot.lead);
  }
  return out;
}
