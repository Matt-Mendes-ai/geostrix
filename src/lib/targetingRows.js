// TASKS.csv #5779, group 10 — the figures behind the rows of Undrilled zones, Probable grade and Evidence overlay: which bar is how long, on one scale per
// list, and what a row must say. Pure: no text, no units, nothing rounded.
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const part = (v, of) => (of > 0 ? Math.min(1, Math.max(0, v / of)) : 0);

// Undrilled zones: result (lib/undrilledZones.js) -> { rows: [{ n, volumeM3, bar (of the largest zone), ofUnit (0..1), at, aimed }], more, moreM3 }.
// at: where 'Plan a hole' aims. aimed: that is the zone's point farthest from the drilling; false: only its centre is known
export function zoneRows(result, limit = 8) {
  const zones = result?.zones || [], unitM3 = (result?.unitCells || 0) * (result?.cellVolume || 0), most = zones.reduce((m, z) => Math.max(m, z.volumeM3), 0), rest = zones.slice(limit);
  return { rows: zones.slice(0, limit).map((z, i) => ({ n: i + 1, volumeM3: z.volumeM3, bar: part(z.volumeM3, most), ofUnit: part(z.volumeM3, unitM3), at: z.target || z.centre, aimed: !!z.target })), more: rest.length, moreM3: rest.reduce((s, z) => s + z.volumeM3, 0) };
}

// Probable grade: predictions (planned holes' own, or the drill program's) -> the end of their one scale: the highest 'high' of grade x metres. 0: none has one
const shown = (p) => !!p && !p.beyond && Math.round((p.pHit || 0) * 100) > 0 && [0, 1, 2].every((i) => num(p.gt?.[i]) != null); // as the line under a planned hole: at 0 % no range is given
export const gtScale = (predictions) => (predictions || []).reduce((m, p) => (shown(p) ? Math.max(m, p.gt[2]) : m), 0);
// a hole's bar on that scale: { from, mid, to } in 0..1. null: nothing to draw (beyond the drilling, no chance of an intercept, or no figures)
export const gtBar = (p, end) => (shown(p) && end > 0 ? { from: part(p.gt[0], end), mid: part(p.gt[1], end), to: part(p.gt[2], end) } : null);

// Evidence overlay: an evidence row opens by itself when it cannot be scored as it stands: a 0 or 1 point missing, both the same, or a warning on it
export const evidenceNeedsLook = (l, warning = null) => num(l?.low) == null || num(l?.high) == null || l.low === l.high || !!warning;
// Details: |C/s| of each evidence against the strongest. rows: result.wofe.rows. against: the occurrences sit on the other side of its cut-off
export function weightBars(rows) {
  const s = (r) => (r.none ? null : num(r.studC)), most = (rows || []).reduce((m, r) => Math.max(m, Math.abs(s(r) ?? 0)), 0);
  return (rows || []).map((r) => ({ id: r.id, studC: s(r), bar: s(r) == null ? null : part(Math.abs(s(r)), most), against: (s(r) ?? 0) < 0, weak: s(r) != null && Math.abs(s(r)) < 2 }));
}
// the places in a list (lib/evidence.js topCells) that share their score with another: [[first, last], ...] in list numbers, neighbours joined
export function tiedPlaces(cells) {
  const out = [];
  (cells || []).forEach((c, i) => { const k = i + 1, last = out[out.length - 1]; if (!c.tied) return; if (last && last[1] === k - 1 && Math.abs(cells[i - 1].score - c.score) <= 1e-6) last[1] = k; else out.push([k, k]); });
  return out;
}
