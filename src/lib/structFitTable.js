// TASKS.csv #5779 (group 14) — the one table of Geophysics > Inversion > Forward model > Contacts (components/StructFitPanel.jsx): a point's tick, test and fit in one row, and how
// its figures are shown. Pure; the figures themselves are lib/structFit.js's.
export const figure = (v, d = 3) => (v == null || !Number.isFinite(v) ? "–" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Number(v.toPrecision(d)).toLocaleString());

// "Notices a move of (m)": the move that changes the readings by one uncertainty (the column that was "m for 1 σ")
export const notices = (r) => figure(r?.shiftForOneSigma);

const tenth = (v) => (Math.sign(v) * Math.round(Math.abs(v) * 10)) / 10 || 0; // a half goes away from zero on both sides of sea level; || 0: never "-0.0"
const text = (v) => Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const tenths = (v) => (v == null || !Number.isFinite(v) ? "–" : (tenth(v) < 0 ? "−" : "") + text(tenth(v)));
// the move between the two heights as they are shown, so that a row adds up: 299.6 -> 299.4, moved −0.2 (it said 300 -> 299, moved −0.187)
export function movedShown(from, to) {
  const d = tenth(tenth(to) - tenth(from));
  return Number.isFinite(d) ? (d > 0 ? "+" : d < 0 ? "−" : "") + text(d) : "–";
}

const id = (p) => `${p.surface}|${p.index}`;
const samePlace = (a, b) => ["x", "y", "z"].every((k) => Math.abs(a[k] - b[k]) < 0.01);

// the ticks that are still points of the model: a model run again may have lost their surface
export function livePicks(surfaces, picked) {
  const has = new Set((surfaces || []).flatMap((s) => s.points.map((p) => id({ surface: s.name, index: p.index }))));
  return (picked || []).filter((m) => has.has(id(m)));
}

// surfaces: movableSurfaces(); tested: resultRows(); fitted: fitRows() -> { rows: [{ key, surface, index, x, y, z, current, on, test, fit }], more }
// Tested points first, then the others, at most `limit` a surface and always the ticked ones (more: some are not listed). A result of a model run again since keeps a row of its own
// (current: false, nothing to tick): it is never laid on the new model's point of the same number.
export function pointTable({ surfaces, picked, tested, fitted, limit = 400 }) {
  const now = new Map((surfaces || []).flatMap((s) => s.points.map((p) => [id({ surface: s.name, index: p.index }), { surface: s.name, ...p }])));
  const on = new Set((picked || []).map(id)), fits = new Map((fitted || []).map((r) => [id(r), r])), done = new Set(), rows = [];
  let more = false;
  // in the order of the model, not of the ticks: a point ticked again is asked for last
  const place = (r) => { const i = (surfaces || []).findIndex((s) => s.name === r.surface); return i < 0 ? Infinity : i; };
  for (const r of [...(tested || [])].sort((a, b) => (place(a) === place(b) ? a.index - b.index : place(a) - place(b)))) {
    const k = id(r), p = now.get(k), current = !!p && samePlace(p, r);
    if (current) done.add(k);
    rows.push({ key: current ? k : `was|${k}`, surface: r.surface, index: r.index, x: r.x, y: r.y, z: r.z, current, on: current && on.has(k), test: r, fit: fits.get(k) || null });
  }
  for (const s of surfaces || []) s.points.forEach((p, i) => {
    const k = id({ surface: s.name, index: p.index });
    if (done.has(k)) return;
    if (i >= limit && !on.has(k)) { more = true; return; }
    rows.push({ key: k, surface: s.name, index: p.index, x: p.x, y: p.y, z: p.z, current: true, on: on.has(k), test: null, fit: null });
  });
  return { rows, more };
}
