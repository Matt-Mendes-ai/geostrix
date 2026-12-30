// TASKS.csv #3686 (rehearsal round 3) — re-importing corrected assays replaced the values and nothing told the shells and block models made from the old ones. Like layerStamp (the lithology log of a surface), a short stamp of
// the assay table: the row count and a 32-bit FNV-1a hash of every row's hole, from, to and each element's value and qualifier. A grade shell or an estimate keeps the stamp of the assays it read (params.assayStamp); when the
// assays are replaced or edited the stamps differ and the result is marked 'assays changed since'. A change detector, not cryptographic. A result made before stamps existed has none: unknown, never stale. Pure.
import { holeIvKey } from "./depthKey.js"; // TASKS.csv #5745
import { pacedStamp } from "./pacedStamp.js"; // TASKS.csv #6087 — once per table, in slices
const OFFSET = 0x811c9dc5, PRIME = 0x01000193;
const mix = (h, s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, PRIME); } h ^= 0x1f; return Math.imul(h, PRIME); };
// assayStamp(rows): at once; assayStamps.soon / watch / whole: without holding the window (pacedStamp.js; the hook is components/useAssayStamp.jsx)
export const assayStamps = pacedStamp(stampSteps), assayStamp = assayStamps.now;
function* stampSteps(rows) {
  let h = OFFSET, n = 0, k = 0;
  for (const r of rows || []) {
    if (++k % 64 === 0) yield;
    if (!r) continue;
    h = mix(h, String(r.hole_id ?? "")); h = mix(h, String(r.from ?? "")); h = mix(h, String(r.to ?? ""));
    const v = r.values || {};
    for (const k of Object.keys(v).sort()) { h = mix(h, k); h = mix(h, String(v[k] ?? "")); const q = r.qualifiers?.[k]; if (q) h = mix(h, q); }
    n++;
  }
  return `${n}:${(h >>> 0).toString(16).padStart(8, "0")}`;
}
// what an import changed in the assays already loaded: rows by hole|from|to and source, a shared interval's samples by their ID (#5370; one on each side is
// the same sample) -> { updated: intervals present before and after, valuesChanged: element values that differ or are gone (#5378), holes: [hole ids with a changed value] }
export function assayChanges(before, after) {
  const by = (rows) => { const m = new Map(); for (const r of rows || []) { if (!r) continue; const k = `${holeIvKey(r)}|${r.source || ""}`; if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
  const id = (r) => String(r.sample_id ?? "").trim();
  const old = by(before);
  let updated = 0, valuesChanged = 0, rowsChanged = 0; const holes = new Set();
  for (const [k, rows] of by(after)) for (const r of rows) {
    const olds = old.get(k);
    const o = olds && (olds.includes(r) ? r : olds.find((x) => id(x) === id(r)) || (olds.length === 1 && rows.length === 1 ? olds[0] : null));
    if (!o || o === r) continue;
    updated++; const was = valuesChanged;
    for (const k of Object.keys(o.values || {})) {
      const a = o.values[k], b = r.values?.[k];
      if (b === undefined || !(Object.is(a, b) || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a))))) { valuesChanged++; holes.add(r.hole_id); }
    }
    if (valuesChanged > was) rowsChanged++;
  }
  return { updated, valuesChanged, rowsChanged, holes: [...holes] };
}
// TASKS.csv #6048 — the earlier samples an import replaced: those of the holes taken out for it (dropped: [{ hole_id }]; kept: what was left), and those with another value now
export function assayImportReplaced(before, kept, after, dropped) {
  const c = assayChanges(kept, after);
  return { rows: before.length - kept.length + c.rowsChanged, holes: [...new Set([...dropped.map((h) => h.hole_id), ...c.holes])] };
}
