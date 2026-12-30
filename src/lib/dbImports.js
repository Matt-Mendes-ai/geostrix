// TASKS.csv #1963 — Matt: "I wanna have the option on the 3d view to reload the imported layers from the database ... a reload
// data button. That way I don't have to search for the schema in the database and load it again." Every table pulled from a
// database and committed through the mapping dialog (collars, survey, a log / point layer, structures, a custom layer) or
// Geochem's assay dialog leaves a record in the project: which connection PROFILE (by name: the host, login and database
// stay on this computer, #1081), schema and table, and every choice the dialog made (the column mapping, units, azimuth
// reference, element list...). "Reload from database" re-pulls each table and commits it through the same choices.
// Pure: no React.

const SKIP = new Set(["allRows", "sampleRows", "rowCount", "busy", "file", "guessNote", "replaceInfo", "results", "resultLead", "resultNoHole", "resultFrom" /* one import's message: TASKS.csv #6080 */]);

// the target and the table, by connection profile
export const dbImportFrom = (target, dbSource) => `${target}|${dbSource?.profile ?? ""}|${dbSource?.schema ?? ""}|${dbSource?.table ?? ""}`;
// the identity of a record: one per target per table (a table imported twice into the same target keeps the last choices), except custom
// layers, where each import makes its own layer and so keeps its own record (choices.dbSlot, #5409)
export const dbImportKey = (rec) => dbImportFrom(rec.target, rec.dbSource) + (rec.choices?.dbSlot ? `|${rec.choices.dbSlot}` : "");

// TASKS.csv #5409 — a custom layer an import made carries fromDb: { from, slot, part (which of the import's layers), stamp }, so a reload
// puts its rows into that layer instead of adding a second one.
const slotOf = (rec) => rec.choices?.dbSlot || "";
const sameImport = (l, from, slot) => l.fromDb?.from === from && l.fromDb.slot === slot;
export const dbLayersOf = (layers, rec) => (layers || []).filter((l) => sameImport(l, dbImportFrom(rec.target, rec.dbSource), slotOf(rec)));
// a layer from before the tag (no slot either) is the one named as an import of this table names it
export const findDbLayer = (layers, { from, slot, part }, name) => (layers || []).find((l) => sameImport(l, from, slot) && l.fromDb.part === part)
  || (slot ? null : (layers || []).find((l) => !l.fromDb && l.name === name)) || null;
// the records left when a table is imported again: not those of this table whose layers were removed, or a reload would bring them back
export const liveDbRecords = (list, rec, layers) => (list || []).filter((r) => dbImportFrom(r.target, r.dbSource) !== dbImportFrom(rec.target, rec.dbSource)
  || dbLayersOf(layers, r).length > 0);
// what a layer's rows were at its import: a hole renamed or removed since changes it, and the reload then asks
export function dbStamp(rows) {
  let h = 2166136261, n = 0;
  const v = (x) => (x == null || Number.isNaN(x) ? "" : x);
  for (const r of rows || []) {
    const s = `${v(r.hole_id)}|${v(r.from)}|${v(r.to)}|${v(r.depth)}|${v(r.value)};`;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    n++;
  }
  return `${n}:${(h >>> 0).toString(36)}`;
}

// modalData: the mapping dialog's (or the assay dialog's) resolved state; dbSource: { profile, schema, table, limit }
// -> the record kept in the project: the dialog's choices without the rows
export function dbImportRecord(modalData, dbSource, target = modalData?.target) {
  if (!dbSource?.profile || !dbSource?.table) return null;
  const choices = {};
  for (const [k, v] of Object.entries(modalData || {})) { if (SKIP.has(k) || typeof v === "function") continue; choices[k] = v; }
  const pulled = modalData?.allRows?.length; // #5770: how many rows the table gave, to say on a reload that it now gives fewer
  return { ...(pulled ? { pulled } : {}), id: `dbi_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, target, dbSource: { profile: dbSource.profile, schema: dbSource.schema || null, table: dbSource.table, limit: dbSource.limit ?? null }, fileName: modalData?.fileName || `db:${dbSource.table}`, choices, when: new Date().toISOString() };
}

export function upsertDbImport(list, rec) {
  if (!rec) return list || [];
  const key = dbImportKey(rec);
  return [...(list || []).filter((r) => dbImportKey(r) !== key), rec];
}

export const removeDbImport = (list, id) => (list || []).filter((r) => r.id !== id);

// one line per record, for the button's tooltip and the summary
export function describeDbImport(rec) {
  const t = `${rec.dbSource?.schema ? `${rec.dbSource.schema}.` : ""}${rec.dbSource?.table ?? "?"}`;
  return `${t} → ${rec.target}${rec.dbSource?.limit ? ` (first ${rec.dbSource.limit})` : ""}`;
}
