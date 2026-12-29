// TASKS.csv #5311 — the saved things "Reproject all data" (projectReproject.js) left in the old grid: the named interpretations (#5301), the fence
// series' box (viewerUiState.fenceArea, #3971), the evidence overlay's typed box (evidenceOverlay.grid.box, #1450) and the elevations picked in it (.depths, #6035). Pure; loaded with it.
//
// An interpretation's `trend` is an id into structuralTrends, which turns there, and its `stack` holds names and fault ids: neither has coordinates.
// Its search ellipsoid's azimuth is a grid bearing and turns as the trends do. Its solved block (packBlock) is an axis-aligned grid about an
// origin: where the move is a pure shift over the block it moves exactly; where the grid turns or stretches it cannot, and resampling would make
// contacts no run ever solved, so the block is dropped, the interpretation marked `rerun`, and the report names it.
import { t as tr } from "./i18n.js";

const fin = Number.isFinite;

// the block moved by T, or null when T is not a pure shift over it (corners apart by over a hundredth of a cell) or it cannot be read
export function shiftBlock(b, T) {
  const e = b?.extent, r = b?.resolution, o = b?.origin;
  if (!Array.isArray(e) || e.length < 4 || !Array.isArray(r) || !o || !(r[0] > 0 && r[1] > 0)) return null;
  const by = (x, y) => { const [u, v] = T(o.x + x, o.y + y); return [u - o.x - x, v - o.y - y]; };
  const [dx, dy] = by((e[0] + e[1]) / 2, (e[2] + e[3]) / 2), tol = Math.min((e[1] - e[0]) / r[0], (e[3] - e[2]) / r[1]) / 100;
  if (!fin(dx) || !fin(dy)) return null;
  const ok = [[e[0], e[2]], [e[1], e[2]], [e[1], e[3]], [e[0], e[3]]].every(([x, y]) => { const [cx, cy] = by(x, y); return Math.hypot(cx - dx, cy - dy) <= tol; });
  return ok ? { ...b, origin: { ...o, x: o.x + dx, y: o.y + dy } } : null;
}

// how many new units one old unit is at (x, y), east and north; null where they differ by over 1 % (degrees)
export function unitScale(T, x, y) {
  const p = T(x, y), e = T(x + 10, y), n = T(x, y + 10);
  const se = Math.hypot(e[0] - p[0], e[1] - p[1]) / 10, sn = Math.hypot(n[0] - p[0], n[1] - p[1]) / 10;
  const s = (se + sn) / 2;
  if (!(s > 0) || !fin(s) || Math.abs(se - sn) > 0.01 * s) return null;
  return Math.abs(s - 1) < 0.01 ? 1 : s; // a projection's own scale (within 0.2 %) is not a change of unit
}

// live: the project's fields; T(x, y) -> [x, y]; az(x, y, bearing): the bearing in the new grid; at: [x, y] where bearings without a place turn (the
// collars' centre) or null; turnSettings: false for a move of the drillholes alone, which leaves the shared trends as they are too
// -> { fields (only what changed), counts: [[name, n]], notes }
export function moveKept(live, T, { az, at = null, turnSettings = true }) {
  const fields = {}, counts = [], notes = [];

  const I = live.interpretations;
  if (Array.isArray(I?.list) && I.list.length) {
    const dropped = [];
    let kept = 0;
    fields.interpretations = { ...I, list: I.list.map((r) => {
      const out = { ...r }, ell = r.settings?.searchEllipsoid;
      if (turnSettings && at && fin(ell?.azimuth)) out.settings = { ...r.settings, searchEllipsoid: { ...ell, azimuth: Math.round(az(at[0], at[1], ell.azimuth) * 100) / 100 } };
      if (r.block) {
        out.block = shiftBlock(r.block, T);
        if (out.block) kept++; else { out.rerun = true; dropped.push(r.name || r.id); }
      }
      return out;
    }) };
    if (kept) counts.push(["kept models", kept]);
    if (dropped.length) notes.push(tr("Run the model again for {names}: a solved block can't turn with the grid.", { names: dropped.join(", ") }));
  }

  const scaleAt = (x, y) => unitScale(T, x, y);

  // the box is turned to the series' azimuth, which is not saved: its centre moves, its size stays (in the new unit)
  const box = live.viewerUiState?.fenceArea?.kind === "box" ? live.viewerUiState.fenceArea.box : null;
  if (fin(box?.cx) && fin(box?.cy)) {
    const s = scaleAt(box.cx, box.cy), [cx, cy] = T(box.cx, box.cy);
    if (!s) notes.push(tr("Fence series box removed: draw it again."));
    fields.viewerUiState = { ...live.viewerUiState, fenceArea: s ? { ...live.viewerUiState.fenceArea, box: { ...box, cx, cy, len: box.len * s, wid: box.wid * s } } : null };
  }

  // west, south, east, north: the box round the moved outline, so the same ground is covered
  const grid = live.evidenceOverlay?.grid;
  if (Array.isArray(grid?.box) && grid.box.some(fin)) {
    const [w, s, e, n] = grid.box;
    let out = [null, null, null, null], cell = grid.cell;
    if ([w, s, e, n].every(fin)) {
      const pts = [0, 0.25, 0.5, 0.75, 1].flatMap((f) => [[w + f * (e - w), s], [w + f * (e - w), n], [w, s + f * (n - s)], [e, s + f * (n - s)]]).map(([x, y]) => T(x, y));
      const k = scaleAt((w + e) / 2, (s + n) / 2);
      out = pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
      if (cell > 0) cell = k ? cell * k : null; // null: the automatic cell
    }
    fields.evidenceOverlay = { ...live.evidenceOverlay, grid: { ...grid, cell, box: out.every((v) => v === null || fin(v)) ? out : [null, null, null, null] } };
  }

  // TASKS.csv #6035 — the picked elevations are places: left at the old numbers, one was "chosen" in another cell of the new grid. No move changes an elevation, so z stays
  const picks = live.evidenceOverlay?.depths;
  if (Array.isArray(picks) && picks.length) {
    const { depths: _old, ...rest } = fields.evidenceOverlay || live.evidenceOverlay;
    const depths = picks.flatMap((c) => { const [x, y] = (fin(c?.x) && fin(c?.y) && fin(c?.z) && T(c.x, c.y)) || []; return fin(x) && fin(y) ? [{ ...c, x, y }] : []; });
    fields.evidenceOverlay = depths.length ? { ...rest, depths } : rest;
    if (depths.length < picks.length) notes.push(tr("Evidence overlay elevations to pick again: {n}.", { n: picks.length - depths.length }));
  }
  return { fields, counts, notes };
}
