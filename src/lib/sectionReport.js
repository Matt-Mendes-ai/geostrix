// TASKS.csv #5668 — the Report look of a cross-section: the numbers behind its frame, pads and title block. Pure; components/SectionReport.jsx draws.

const WINDS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
import { arrMin, arrMax } from "./arrayStats.js";
import { sectionIntercepts } from "./sectionIntercepts.js";

export const compassName = (az) => WINDS[Math.round((((Number(az) % 360) + 360) % 360) / 22.5) % 16];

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
  const digits = (t) => (t.match(/@ ≥?[\d,]+\.(\d+)/)?.[1] || "").length, dec = Math.min(2, arrMax([0, ...[...rows, ...highs].map((r) => digits(r.text))]));
  // #5702: from the average itself, never zeros after a rounded figure (10.051 was 10.1, then 10.10)
  const even = (r) => (digits(r.text) < dec ? { ...r, text: r.text.replace(/(@ ≥?)[\d,]+(?:\.\d+)?/, (_, at) => `${at}${r.grade.toFixed(dec)}`) } : r);
  return {
    sym, unit: rows[0].unit, cutoff: rows[0].cutoff, includeCutoff: second, dilution: opts.dilution,
    rows: rows.map((r) => ({ ...even(r), including: highs.map(even).filter((h) => h.hole_id === r.hole_id && h.from >= r.from - E && h.to <= r.to + E && !(Math.abs(h.from - r.from) < E && Math.abs(h.to - r.to) < E)) })),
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

/**
 * Result boxes beside their intervals. items [{ key, x, y (the interval's middle), w, h, bar: [[x, y]] }] in px; frame the plot; avoid rectangles
 * never covered (the title block, the collars, end depths and elevation marks); taken points along the holes and their names; bodies outlines and
 * solids [[x, y]]. An item may give a narrower shape, two: { w, h } (each result over two lines), taken where the one-line box would cover a hole,
 * stand on a body or need a long leader, and the narrower one does better; its place then says two: true.
 * The whole frame is searched (#5701), by these in turn: leaders do not cross; a box stands on the side of the figure its hole is on; a leader
 * does not run under another box; free room is used before a hole is covered, and before an outline is stood on; then the shortest leader. A box
 * never covers another box or an intercept, and its leader never crosses another intercept. items come best first: where they do not all fit, the
 * weakest go until the rest do. -> Map key -> { x, y, lead: [x, y] }
 */
const layouts = new Map(); // the last few: a figure is drawn again at each step of a drag, with nothing here changed
export function placeBoxes(items, opts) {
  const key = JSON.stringify([items, opts], (_, v) => (typeof v === "number" ? +v.toFixed(2) : v));
  if (!layouts.has(key)) { if (layouts.size > 5) layouts.delete(layouts.keys().next().value); layouts.set(key, bestFirst(items, opts)); }
  return new Map(layouts.get(key));
}
// what a place costs, in px of leader: each rule outweighs all those after it
const CROSSED = 1e7, WRONG_SIDE = 1e6, UNDER = 3e5, ON_HOLE = 1e5;
const ON_BODY = 200; // an outline is not a hole: clear room is worth this much more leader, no more
const LONG_LEAD = 120; // px: a leader longer than this is worth a second line in the box
// how many of the points lie in a rectangle of the frame, to 2 px
function counter(points, frame) {
  const W = Math.ceil(frame.w / 2) + 1, H = Math.ceil(frame.h / 2) + 1, n = new Int32Array((W + 1) * (H + 1));
  for (const [x, y] of points) { const i = Math.floor((x - frame.x) / 2), j = Math.floor((y - frame.y) / 2); if (i >= 0 && i < W && j >= 0 && j < H) n[(j + 1) * (W + 1) + i + 1]++; }
  for (let j = 1; j <= H; j++) for (let i = 1; i <= W; i++) n[j * (W + 1) + i] += n[j * (W + 1) + i - 1] + n[(j - 1) * (W + 1) + i] - n[(j - 1) * (W + 1) + i - 1];
  const cell = (v, max) => Math.max(0, Math.min(max, Math.floor(v / 2)));
  return (r) => {
    const i = cell(r.x - frame.x, W), k = cell(r.x + r.w - frame.x + 2, W), j = cell(r.y - frame.y, H), l = cell(r.y + r.h - frame.y + 2, H);
    return n[l * (W + 1) + k] - n[j * (W + 1) + k] - n[l * (W + 1) + i] + n[j * (W + 1) + i];
  };
}
// where a box's leader meets it, from the interval at px, py: the side facing it, else (box above or below) the top or bottom
export function leadTo({ x, y, w, h }, px, py) {
  if (px < x || px > x + w) return [px < x ? x : x + w, Math.max(y + 6, Math.min(y + h - 6, py))];
  return [Math.max(x + 6, Math.min(x + w - 6, px)), py < y ? y : y + h];
}
const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = ([a, b], [c, d]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
// a leader runs through a rectangle
const through = ([a, b], r) => inside(a, r) || inside(b, r) || [[[r.x, r.y], [r.x + r.w, r.y + r.h]], [[r.x + r.w, r.y], [r.x, r.y + r.h]]].some((d) => cross([a, b], d));
// two leaders drawn on top of each other read as one
const together = ([[ax, ay], [bx, by]], line) => {
  const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy || 1;
  return densify(line, 8).filter(([x, y]) => { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / d2)); return Math.hypot(x - ax - t * dx, y - ay - t * dy) < 5; }).length > 3;
};
function bestFirst(items, { frame, avoid = [], taken = [], bodies = [] }) {
  const onHoles = counter(taken, frame), onBodies = counter(bodies.flatMap(insidePoints), frame);
  const across = taken.length ? taken.map((p) => p[0]) : items.map((it) => it.x), middle = across.length ? (arrMin(across) + arrMax(across)) / 2 : 0;
  for (let list = items; list.length;) {
    const got = arrange(list, { frame, avoid, onHoles, onBodies, middle });
    if (got) return got;
    list = list.length > 1 ? list.slice(0, -1) : (items = items.slice(1));
  }
  return new Map();
}
function arrange(items, { frame, avoid, onHoles, onBodies, middle }) {
  const onBars = counter(items.flatMap((it) => it.bar), frame), bars = new Map(items.map((it) => [it.key, counter(it.bar, frame)])), places = new Map();
  const wrongSide = (it, x, w) => (Math.abs(it.x - middle) > 0.06 * frame.w && (it.x < middle) !== (x + w / 2 < middle) ? WRONG_SIDE : 0);
  // the cost of one box at x, y among the others already placed; null where it may not stand, or cannot beat limit
  const price = (it, two, x, y, others, limit) => {
    const { w, h } = two ? it.two : it, box = { x, y, w, h };
    if (x < frame.x || y < frame.y || x + w > frame.x + frame.w || y + h > frame.y + frame.h) return null;
    const beside = it.x < x || it.x > x + w, lead = leadTo(box, it.x, it.y);
    const length = Math.hypot(lead[0] - it.x, lead[1] - it.y);
    if (length < 16 || (!beside && it.y >= y && it.y <= y + h)) return null;
    let cost = length + wrongSide(it, x, w);
    if (others.some((o) => Math.abs(o.x - x) < 1)) cost -= 40; // boxes in a column
    if (cost >= limit) return null;
    const on = onHoles(box);
    cost += (on ? ON_HOLE + 6 * on : 0) + (onBodies(box) ? ON_BODY : 0);
    if (cost >= limit || onBars(box) || avoid.some((u) => overlaps(u, box)) || others.some((o) => overlaps(o, box))) return null;
    const line = [[it.x, it.y], lead], mine = bars.get(it.key);
    for (const o of others) cost += (cross(o.line, line) ? CROSSED : 0) + (through(line, o) ? UNDER : 0) + (through(o.line, box) ? UNDER : 0);
    if (cost >= limit) return null;
    for (const o of others) if (together(o.line, line)) cost += 400;
    if (avoid.some((u) => through(line, u))) cost += 40;
    let was = false;
    for (const [lx, ly] of densify(line, 6)) {
      const dot = { x: lx - 3, y: ly - 3, w: 6, h: 6 }, is = Math.hypot(lx - it.x, ly - it.y) > 12 && onHoles(dot) > 0;
      if (onBars(dot) > mine(dot)) return null; // across another intercept
      if (is && !was) cost += 40; // another hole crossed
      was = is;
    }
    return cost >= limit ? null : { cost, x, y, w, h, lead, two, line };
  };
  // the places a box may take, cheapest first on its own: none beyond the best found (less the column's 40) can cost less among the others
  const grid = (it, two) => {
    const { w, h } = two ? it.two : it, id = `${two}|${it.key}`;
    if (!places.has(id)) {
      const xs = [it.x + 22, it.x - 22 - w, frame.x + frame.w - w], ys = [it.y - h / 2, frame.y + frame.h - h], list = [];
      for (let x = frame.x; x <= frame.x + frame.w - w; x += 8) xs.push(x);
      for (let y = frame.y; y <= frame.y + frame.h - h; y += 8) ys.push(y);
      for (const x of xs) for (const y of ys) {
        const box = { x, y, w, h };
        if (x < frame.x || y < frame.y || x + w > frame.x + frame.w || y + h > frame.y + frame.h || onBars(box) || avoid.some((u) => overlaps(u, box))) continue;
        const on = onHoles(box);
        list.push([x, y, Math.hypot(Math.max(x - it.x, it.x - x - w, 0), Math.max(y - it.y, it.y - y - h, 0)) + wrongSide(it, x, w) + (on ? ON_HOLE + 6 * on : 0) + (onBodies(box) ? ON_BODY : 0)]);
      }
      places.set(id, list.sort((p, q) => p[2] - q[2]));
    }
    return places.get(id);
  };
  const scan = (it, two, others) => {
    const { w } = two ? it.two : it;
    let best = null;
    const column = others.flatMap((o) => [o.x, o.x + o.w - w]);
    for (const x of column) for (const [, y] of [[0, it.y - (two ? it.two : it).h / 2], ...others.map((o) => [0, o.y]), ...others.map((o) => [0, o.y + o.h + 6])]) best = price(it, two, x, y, others, best ? best.cost : Infinity) || best;
    for (const [x, y, bound] of grid(it, two)) {
      if (best && bound - 40 >= best.cost) break;
      best = price(it, two, x, y, others, best ? best.cost : Infinity) || best;
    }
    return best;
  };
  const search = (it, others) => {
    const one = scan(it, false, others);
    if (!it.two || (one && one.cost < ON_HOLE && !onBodies(one) && Math.hypot(one.lead[0] - it.x, one.lead[1] - it.y) <= LONG_LEAD)) return one;
    const narrow = scan(it, true, others);
    return narrow && (!one || narrow.cost < one.cost - 30) ? narrow : one;
  };
  const rest = (got, ...skip) => items.filter((o) => !skip.includes(o) && got.has(o.key)).map((o) => got.get(o.key));
  const value = (got) => items.reduce((sum, it) => { const p = got.get(it.key); return sum + (price(it, p.two, p.x, p.y, rest(got, it), Infinity)?.cost ?? CROSSED); }, 0);
  const put = (got, order) => order.every((it) => { const p = search(it, rest(got, it)); if (p) got.set(it.key, p); return !!p; });
  // a few orders, then each box (and each pair whose leaders cross) placed again among the others while that helps
  let best = null, least = Infinity;
  for (const order of [[...items].sort((a, b) => a.y - b.y), items, [...items].sort((a, b) => Math.abs(b.x - middle) - Math.abs(a.x - middle))]) {
    const got = new Map();
    if (!put(got, order)) continue;
    const v = value(got);
    if (v < least) [best, least] = [got, v];
  }
  if (!best) return null;
  for (let pass = 0; pass < 4; pass++) {
    const before = least;
    const tries = [...items.map((a) => [a]), ...items.flatMap((a, i) => items.slice(i + 1).filter((b) => cross(best.get(a.key).line, best.get(b.key).line)).flatMap((b) => [[a, b], [b, a]]))];
    for (const group of tries) {
      const got = new Map(best);
      for (const it of group) got.delete(it.key);
      if (!put(got, group)) continue;
      const v = value(got);
      if (v < least - 1) [best, least] = [got, v];
    }
    if (least >= before) break;
  }
  return new Map(items.map((it) => { const { x, y, lead, two } = best.get(it.key); return [it.key, { x, y, lead, ...(two ? { two } : {}) }]; }));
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
export function fillAreas(contacts, { minL, maxL, minZ, ground = null }) {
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
    const up = isOverburden(c.unit) && ground;
    const rings = [];
    let top = [], bottom = [], at = null;
    const close = () => { if (top.length) rings.push([...top, ...bottom.reverse()]); top = []; bottom = []; };
    for (let i = 1; i < cuts.length; i++) {
      const l0 = cuts[i - 1], l1 = cuts[i];
      if (l0 < c.p[0][0] || l1 > c.p[c.p.length - 1][0] || l1 - l0 <= 0) continue;
      const mid = (l0 + l1) / 2, z = zAt(c.p, mid);
      // the next contact below in this slice (the base of an overburden band is not a floor for itself)
      const under = up ? null : lines.filter((o) => o.id !== c.id && !isOverburden(o.unit) && o.p[0][0] <= l0 && o.p[o.p.length - 1][0] >= l1 && zAt(o.p, mid) < z).sort((m, n) => zAt(n.p, mid) - zAt(m.p, mid))[0];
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
