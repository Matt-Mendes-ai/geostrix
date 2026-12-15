// TASKS.csv #1799 (review #1646, Kodiak) — the soil program's table: 'soils with Cu > 160 and Au > 0.0096' is one query. One row per
// surface sample, one column per surface element (in its stored unit), and the sample's other columns as JSON in attrs
// (json_extract(attrs, '$.Horizon')). An element named like a fixed column (x, medium...) is left out rather than shadowing it.
import { qualifierOf, flaggedSymbols } from "./assayFlags.js"; // TASKS.csv #5187
const SURFACE_FIXED = ["sample_id", "x", "y", "z", "medium", "attrs"];
export function surfaceSampleColumns(surfaceElements) {
  const fixed = new Set(SURFACE_FIXED), seen = new Set();
  return (surfaceElements || []).map((e) => e.symbol).filter((s) => { const k = String(s).toLowerCase(); if (!s || fixed.has(k) || seen.has(k)) return false; seen.add(k); return true; });
}
// TASKS.csv #5196 (Codex audit 43, GS-531) — spaces or a tab read as 0 (Number(" ") is 0): a numeric string is trimmed and a blank one is NULL; 0 stays 0
const num = (v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !v.trim()) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : null;
};
const quote = (s) => `"${String(s).replace(/"/g, '""')}"`;
// TASKS.csv #5187 (Codex audit 43, GS-522) — the table both builders make (this file's, for its tests and callers, and the workspace's chunked one in
// sqlTables.js): beside each element with a '<' / '>' result anywhere (a qualifier or the bdl list) its <element>_q, read by the drill assays' resolver,
// so 'WHERE Zn_q IS NULL' keeps the measured results here as it does in assays. -> { createSql, insertSql, toVals(sample) }
export function surfaceTableSpec(samples, surfaceElements) {
  const symbols = surfaceSampleColumns(surfaceElements);
  const taken = new Set([...SURFACE_FIXED, ...symbols].map((s) => String(s).toLowerCase()));
  const qual = flaggedSymbols(samples, symbols).filter((s) => !taken.has(`${s}_q`.toLowerCase()));
  return {
    createSql: `CREATE TABLE surface_samples (sample_id TEXT, x REAL, y REAL, z REAL, medium TEXT, attrs TEXT${symbols.map((s) => `, ${quote(s)} REAL`).join("")}${qual.map((s) => `, ${quote(`${s}_q`)} TEXT`).join("")});`,
    insertSql: `INSERT INTO surface_samples VALUES (${Array(SURFACE_FIXED.length + symbols.length + qual.length).fill("?").join(",")})`,
    toVals: (s) => {
      const v = s.values || {};
      return [s.sample_id ?? null, num(s.x), num(s.y), num(s.z), s.medium ?? null, s.attrs && Object.keys(s.attrs).length ? JSON.stringify(s.attrs) : null, ...symbols.map((k) => num(v[k])), ...qual.map((k) => qualifierOf(s, k))];
    },
  };
}
export function createSurfaceSamplesTable(db, samples, surfaceElements) {
  if (!samples.length) return;
  const t = surfaceTableSpec(samples, surfaceElements);
  db.run(t.createSql);
  const stmt = db.prepare(t.insertSql);
  samples.forEach((s) => stmt.run(t.toVals(s)));
  stmt.free();
}
