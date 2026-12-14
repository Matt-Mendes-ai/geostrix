// TASKS.csv #4688 (Codex audit 09, GS-61) — design lines and design strings move with the project's CRS: they stayed in the old grid while collars
// moved, so the KMZ export read the old coordinates. Heights are kept. Pure.
import { turnGridBearing } from "./reproject.js";
import { computeLine } from "./designLines.js";

const fin = Number.isFinite;
const typed = (a) => a != null && a !== "" && fin(Number(a));

// A design line is a start, a heading and segments: the start moves and each grid heading turns where it applies. Lengths, radii and grades stay as
// designed (so do the heights), so a long line ends a little off the moved ground where the two grids' scales differ. off: the most, in plan (m)
export function moveDesignLine(line, T) {
  const s = line?.start;
  if (!fin(s?.x) || !fin(s?.y)) return { line, off: 0 };
  const [x, y] = T(s.x, s.y), old = computeLine(line), segments = line.segments || [];
  const next = { ...line, start: { ...s, x, y }, segments: segments.map((g, i) => (g.type !== "curve" && typed(g.azimuth) ? { ...g, azimuth: turnGridBearing(T, old.segments[i].start[0], old.segments[i].start[1], Number(g.azimuth)) } : g)) };
  // the start heading: also the north a first curve takes when none is given
  const unheaded = segments[0] && (segments[0].type === "curve" || !typed(segments[0].azimuth));
  if (typed(line.azimuth) || unheaded) next.azimuth = turnGridBearing(T, s.x, s.y, typed(line.azimuth) ? Number(line.azimuth) : 0);
  let off = 0;
  const now = computeLine(next).vertices;
  old.vertices.forEach((v, i) => { const [px, py] = T(v[0], v[1]); off = Math.max(off, Math.hypot(now[i][0] - px, now[i][1] - py)); });
  return { line: next, off };
}

export const moveDesignString = (s, T) => ({ ...s, vertices: (s.vertices || []).map((p) => (fin(p?.[0]) && fin(p?.[1]) ? [...T(p[0], p[1]), ...p.slice(2)] : p)) });

// live: the project before the move. -> { fields, counts, worst: { off, name } }
export function moveDesigns(live, T) {
  const fields = {}, counts = [];
  let worst = { off: 0, name: "" };
  if (live.designLines?.length) {
    fields.designLines = live.designLines.map((l) => { const r = moveDesignLine(l, T); if (r.off > worst.off) worst = { off: r.off, name: l.name }; return r.line; });
    counts.push(["design lines", fields.designLines.length]);
  }
  if (live.designStrings?.length) {
    fields.designStrings = live.designStrings.map((s) => moveDesignString(s, T));
    counts.push(["design strings", fields.designStrings.length]);
  }
  return { fields, counts, worst };
}
