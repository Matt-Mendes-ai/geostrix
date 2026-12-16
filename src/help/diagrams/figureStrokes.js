// TASKS.csv #5224 — the lines a diagram strokes, as lists of points, so labels can be kept off them (fitSvg.jsx, and test/figureLabels5220.test.mjs)
const bezier = (p) => Array.from({ length: 17 }, (_, i) => { let q = p; while (q.length > 1) q = q.slice(1).map((b, k) => [q[k][0] + (b[0] - q[k][0]) * (i / 16), q[k][1] + (b[1] - q[k][1]) * (i / 16)]); return q[0]; });

export function pathStrokes(d) {
  const all = [];
  let cur = [], at = [0, 0], start = [0, 0], control = null;
  for (const [, c, args] of String(d).matchAll(/([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g)) {
    const n = (args.match(/-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g) || []).map(Number), C = c.toUpperCase();
    if (C === "Z") { cur.push(start); at = start; continue; }
    const step = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }[C];
    for (let i = 0; i + step <= n.length; i += step) {
      const v = n.slice(i, i + step), from = c === C ? [0, 0] : at, pt = (k) => [v[k] + from[0], v[k + 1] + from[1]];
      if (C === "M" && !i) { if (cur.length > 1) all.push(cur); at = start = pt(0); cur = [at]; continue; }
      if (C === "H") at = [v[0] + from[0], at[1]];
      else if (C === "V") at = [at[0], v[0] + from[1]];
      else if (C === "C" || C === "S" || C === "Q") {
        const q = C === "C" ? [at, pt(0), pt(2), pt(4)] : C === "Q" ? [at, pt(0), pt(2)] : [at, control ? [2 * at[0] - control[0], 2 * at[1] - control[1]] : at, pt(0), pt(2)];
        cur.push(...bezier(q)); control = q[q.length - 2]; at = q[q.length - 1]; continue;
      } else at = pt(step - 2);
      cur.push(at);
    }
  }
  if (cur.length > 1) all.push(cur);
  return all;
}

// the outlines of one shape element; get(name) reads an attribute
export function shapeStrokes(type, get) {
  const n = (k) => +(get(k) || 0);
  if (type === "line") return [[[n("x1"), n("y1")], [n("x2"), n("y2")]]];
  if (type === "path") return pathStrokes(get("d") || "");
  if (type === "polyline" || type === "polygon") {
    const v = String(get("points") || "").split(/[ ,]+/).filter(Boolean).map(Number), pts = [];
    for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
    return [type === "polygon" ? [...pts, pts[0]] : pts];
  }
  if (type === "rect") { const x = n("x"), y = n("y"), r = x + n("width"), b = y + n("height"); return [[[x, y], [r, y], [r, b], [x, b], [x, y]]]; }
  if (type === "circle" || type === "ellipse") {
    const rx = n("r") || n("rx"), ry = n("r") || n("ry");
    return [Array.from({ length: 33 }, (_, i) => [n("cx") + rx * Math.cos((i * Math.PI) / 16), n("cy") + ry * Math.sin((i * Math.PI) / 16)])];
  }
  return [];
}

// the part of segment a-b inside the box, as its length (0: it does not pass through)
export function inside([ax, ay], [bx, by], box) {
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[ax - bx, ax - box.l], [bx - ax, box.r - ax], [ay - by, ay - box.t], [by - ay, box.b - ay]]) {
    if (!p) { if (q < 0) return 0; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p);
  }
  return t1 > t0 ? (t1 - t0) * Math.hypot(bx - ax, by - ay) : 0;
}

// does a stroke run through a line of text? line = { l, r, y, size, anchor }, l..r the estimated extent and y the baseline. The estimate is on the wide side, so the glyphs are taken as 0.86 of it,
// held where the anchor holds them; their middle band is what may not be crossed (clear: the layout asks for more room than that, the whole glyph and its full estimate). A leader that reaches the label's side edge and stops there is not a crossing.
export function struck(stroke, { l, r, y, size, anchor = "start" }, clear = false) {
  const w = (clear ? 0.97 : 0.86) * (r - l), left = anchor === "middle" ? (l + r - w) / 2 : anchor === "end" ? r - w : l;
  const ink = clear ? { l: left - 1, r: left + w + 1, t: y - 0.72 * size, b: y + 0.14 * size } : { l: left + 1, r: left + w - 1, t: y - 0.55 * size, b: y - 0.05 * size };
  const through = () => stroke.reduce((sum, p, i) => sum + (i ? inside(stroke[i - 1], p, ink) : 0), 0);
  if (!(through() > 0)) return false;
  const reach = 0.05 * w + 2;
  return !(through() <= reach && [[stroke[0], stroke[1]], [stroke[stroke.length - 1], stroke[stroke.length - 2]]].some(([end, next]) => (end[0] <= ink.l + reach && next[0] < end[0]) || (end[0] >= ink.r - reach && next[0] > end[0])));
}
