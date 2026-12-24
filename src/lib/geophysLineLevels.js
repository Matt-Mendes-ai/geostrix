// TASKS.csv #5606 (Fable review 2, geophysics no 9) — a level error between survey lines goes into the grid and stripes the derivative
// maps, and nothing said so. A line "stands off" when its readings sit above (or below) those of the lines beside it at the same
// positions by a steady step: 60 % of them within half that step of it, and still there at both ends of the line (an anomaly that the
// lines cross fades towards the ends). The step must exceed max(3 % of the survey's 2-98 % range, twice the usual step between
// neighbouring readings). The worst line is taken off first and the rest looked at again, so the good lines beside a shifted one are
// not named. It misses rather than names the wrong line. Nothing is corrected.

import { t as tr } from "./i18n.js";

const MIN_STATIONS = 10, STEADY = 0.6, END = 0.15;
const middle = (a) => { const s = Float64Array.from(a).sort(); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };

// rows [{ x, y, value, line }] -> { lines: [{ line, offset }], total } or null (fewer than 3 lines, or none stands off)
export function linesStandingOff(rows) {
  const by = new Map();
  for (const r of rows || []) {
    if (r.line == null || r.line === "" || !Number.isFinite(r.value)) continue;
    const g = by.get(r.line);
    if (g) g.push(r); else by.set(r.line, [r]);
  }
  let lines = [...by].filter(([, p]) => p.length >= MIN_STATIONS).map(([line, pts]) => {
    let mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0;
    for (const p of pts) { mx += p.x / pts.length; my += p.y / pts.length; }
    for (const p of pts) { const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    return { line, pts, angle2: Math.atan2(2 * sxy, sxx - syy) }; // twice the line's direction
  });
  // the common direction; tie lines (over 30 degrees off it) are left out
  const dir2 = Math.atan2(lines.reduce((a, l) => a + Math.sin(l.angle2), 0), lines.reduce((a, l) => a + Math.cos(l.angle2), 0));
  lines = lines.filter((l) => Math.cos(l.angle2 - dir2) > 0.5);
  if (lines.length < 3) return null;
  const c = Math.cos(dir2 / 2), s = Math.sin(dir2 / 2);
  for (const l of lines) {
    const p = l.pts.map((q) => ({ t: q.x * c + q.y * s, v: q.value })).sort((a, b) => a.t - b.t);
    l.t = p.map((q) => q.t); l.v = p.map((q) => q.v);
    l.at = middle(l.pts.map((q) => q.y * c - q.x * s));
  }
  lines.sort((a, b) => a.at - b.at);
  const spacing = middle(lines.slice(1).map((l, i) => l.at - lines[i].at));
  if (!(spacing > 0)) return null;
  // for each station of line i, the nearest station of line j along the lines (-1: none within half the line spacing)
  const beside = (i, j) => {
    const a = lines[i].t, b = lines[j]?.t;
    let k = 0;
    return a.map((t) => {
      if (!b) return -1;
      while (k + 1 < b.length && Math.abs(b[k + 1] - t) <= Math.abs(b[k] - t)) k++;
      return Math.abs(b[k] - t) <= spacing / 2 ? k : -1;
    });
  };
  const near = lines.map((_, i) => [beside(i, i - 1), beside(i, i + 1)]);
  // the change from one line to the next across the survey (a regional field), so an outer line is compared fairly
  const across = [];
  lines.forEach((l, i) => near[i][0].forEach((a, k) => { const b = near[i][1][k]; if (a >= 0 && b >= 0) across.push((lines[i + 1].v[b] - lines[i - 1].v[a]) / 2); }));
  const slope = across.length ? middle(across) : 0;
  const shift = lines.map(() => 0);
  const value = (i, k) => lines[i].v[k] + shift[i];
  // the step m, and whether it holds as a level error does: steady along the line, and still there at both its ends (an anomaly fades)
  const summary = (d) => {
    if (d.length < MIN_STATIONS) return null;
    const m = middle(d), k = Math.max(3, Math.round(END * d.length));
    const steady = d.filter((x) => Math.abs(x - m) <= Math.abs(m) / 2).length >= STEADY * d.length;
    return { m, level: steady && [d.slice(0, k), d.slice(-k)].every((end) => middle(end) / m >= STEADY) };
  };
  const offsetOf = (i) => {
    const n = lines[i].v.length;
    if (i > 0 && i < lines.length - 1) {
      const d = [];
      for (let k = 0; k < n; k++) {
        const a = near[i][0][k], b = near[i][1][k];
        if (a >= 0 && b >= 0) d.push(value(i, k) - (value(i - 1, a) + value(i + 1, b)) / 2);
      }
      return summary(d);
    }
    // an outer line has one neighbour, which may be the shifted one: it must stand off the next two lines, and the smaller step counts
    const step = i === 0 ? 1 : -1;
    const [one, two] = [1, 2].map((far) => {
      const j = i + step * far, b = beside(i, j), d = [];
      for (let k = 0; k < n; k++) if (b[k] >= 0) d.push(value(i, k) - (value(j, b[k]) - slope * step * far));
      return summary(d);
    });
    if (!one || !two) return one || two;
    return Math.abs(one.m) <= Math.abs(two.m) ? one : two;
  };
  const all = lines.flatMap((l) => l.v).sort((a, b) => a - b), at = (q) => all[Math.round(q * (all.length - 1))];
  const steps = lines.flatMap((l) => l.v.slice(1).map((v, k) => Math.abs(v - l.v[k])));
  const limit = Math.max(0.03 * (at(0.98) - at(0.02)), 2 * middle(steps));
  if (!(limit > 0)) return null;
  const offsets = lines.map((_, i) => offsetOf(i)), found = new Map();
  for (let n = 0; n < Math.ceil(lines.length / 2); n++) {
    let worst = -1;
    // a line beside a bigger step that is not a level one is not named: that step would be blamed on it
    const size = (i) => Math.abs(offsets[i]?.m || 0);
    offsets.forEach((o, i) => { if (o?.level && !found.has(i) && size(i) > limit && size(i) >= size(i - 1) && size(i) >= size(i + 1) && (worst < 0 || size(i) > size(worst))) worst = i; });
    if (worst < 0) break;
    found.set(worst, offsets[worst].m);
    shift[worst] -= offsets[worst].m;
    for (const i of [worst - 1, worst, worst + 1]) if (i >= 0 && i < lines.length) offsets[i] = offsetOf(i);
  }
  if (!found.size) return null;
  return { lines: [...found].sort((a, b) => a[0] - b[0]).map(([i, offset]) => ({ line: lines[i].line, offset })), total: lines.length };
}

// the sentence a gridding result ends with, or ""
export function lineLevelNote(rows, units) {
  const found = linesStandingOff(rows);
  if (!found) return "";
  const { lines } = found, n = lines.length;
  const size = (v) => `${v > 0 ? "+" : "−"}${Math.abs(v).toLocaleString(undefined, { maximumSignificantDigits: 2 })}`;
  const list = lines.slice(0, 5).map((l) => `${l.line} ${size(l.offset)}${units ? ` ${units}` : ""}`).join(", ") + (n > 5 ? ` ${tr("and {n} more", { n: n - 5 })}` : "");
  return " " + (n === 1 ? tr("{list}: off the neighbouring lines. Levelling error unless rock runs along it; not corrected.", { list })
    : tr("{list}: off the neighbouring lines. Levelling errors unless rock runs along them; not corrected.", { list }));
}
