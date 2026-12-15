// TASKS.csv #1516 (review #1497, Lawyers) — the SQL workspace's tables, filled without freezing the window. Split out of
// sqlWorkspace.js (which loads the wasm through a Vite-only import) so Node tests can build the same tables with sql.js.
//
// Every table is filled inside one transaction: sql.js autocommits each INSERT otherwise, and 83,670 assay rows x 51 elements
// took 3.9 s that way against 0.6 s in a transaction (Node, the same rows). The rows go in chunks with a turn of the event
// loop between them, so the window paints and the modal can say how far it is ("assays: 40,000 of 83,670 rows"); a
// transaction spanning those turns is fine on the one in-memory connection.
import { surfaceTableSpec } from "./sqlSurfaceTable.js"; // TASKS.csv #1799; the spec: #5187
import { oxideAliases } from "./geochem.js"; // TASKS.csv #2914 — the oxide names as columns
import { assayAttrNames, assayAttrValue } from "./assayExtraFields.js"; // TASKS.csv #3755
import { qualifierOf, flaggedSymbols } from "./assayFlags.js"; // TASKS.csv #5186; flaggedSymbols: #5187

export const CHUNK_ROWS = 4000;
const yieldToUI = () => new Promise((r) => setTimeout(r, 0));

// SQLite table/column names are more restrictive than this app's own free-form hole_id/element-symbol
// strings (a symbol can be anything a lab export happened to call a column) — quoted identifiers in
// every query below sidestep almost all of that, but a genuinely unusable name (empty, or all
// punctuation) still needs a safe fallback so table creation itself can't fail.
function safeIdent(name, fallback) {
  const s = String(name ?? "").trim();
  return s || fallback;
}

// rows -> the table, in chunks inside one transaction; toVals(row) gives the bound values
async function fillTable(db, table, insertSql, rows, toVals, onProgress) {
  const stmt = db.prepare(insertSql);
  db.run("BEGIN");
  try {
    for (let i = 0; i < rows.length; i += CHUNK_ROWS) {
      const end = Math.min(rows.length, i + CHUNK_ROWS);
      for (let k = i; k < end; k++) stmt.run(toVals(rows[k]));
      if (end < rows.length) { onProgress?.({ table, done: end, total: rows.length }); await yieldToUI(); }
    }
    db.run("COMMIT");
  } catch (e) { try { db.run("ROLLBACK"); } catch { /* the transaction may already be gone */ } throw e; } finally { stmt.free(); }
}

// TASKS.csv #1516 — the sample's own columns when the assay file had them (qcFields put them on the row at import):
// "which samples were standards", "the sample numbers of every interval over 1 g/t"
export const ASSAY_SAMPLE_COLUMNS = ["sample_id", "sample_type", "parent_id", "qc_code"];
export function assaySampleColumns(assays) {
  const seen = new Set();
  for (const a of assays) for (const k of ASSAY_SAMPLE_COLUMNS) if (a[k] != null && a[k] !== "") seen.add(k);
  return ASSAY_SAMPLE_COLUMNS.filter((k) => seen.has(k));
}

// #2521 — the elements with a '<' or '>' result on any row; #5186 — a bdl list counts as '<' (qualifierOf), as the rows are read
export const qualifiedSymbols = (assays, symbols) => flaggedSymbols(assays, symbols); // #5187 — shared with the surface table
// One row per assay interval, one column per loaded element symbol — the wide/spreadsheet shape a SQL
// WHERE clause like "Au > 1" needs (assays are stored internally as {values: {symbol: value}}, which
// SQL can't reach into directly).
async function createAssaysTable(db, assays, assayElements, onProgress) {
  if (!assays.length) return;
  const fixed = new Set(["hole_id", "from", "to", "source", ...ASSAY_SAMPLE_COLUMNS]);
  const symbols = assayElements.map((e) => e.symbol).filter((s) => s && !fixed.has(String(s).toLowerCase()));
  const sampleCols = assaySampleColumns(assays);
  // TASKS.csv #2521 (review #2486) — '<' / '>' beside each element that has any ("Li_q"): the 3,893 '<0.01 % Li2O' samples were rows with
  // Li = 0.0023226645607841317, the column's minimum, with nothing to tell them from an assay. WHERE Li_q IS NULL keeps the measured values.
  const qualSyms = qualifiedSymbols(assays, symbols);
  // TASKS.csv #3755 — the sample fields kept at import (Zone, Target ...) as TEXT columns: WHERE Zone = 'Steep'. A name another column has (an element, a fixed column) is skipped.
  const takenLower = new Set(["hole_id", "from", "to", "source", ...sampleCols, ...symbols].map((x) => String(x).toLowerCase()));
  const attrNames = assayAttrNames(assays).filter((k) => !takenLower.has(k.toLowerCase()));
  // TASKS.csv #5194 (Codex audit 43, GS-529) — the generated qualifier names (Zn_q) are reserved first: an imported field or an element of that name
  // made SQLite refuse the table ('duplicate column name'). It keeps its data under the next free name (Zn_q_2); the qualifier keeps Zn_q.
  const quote = (s) => `"${String(s).replace(/"/g, '""')}"`, lower = (s) => String(s).toLowerCase();
  const qualNames = new Set(qualSyms.map((s) => lower(`${s}_q`)));
  const taken = new Set([...["hole_id", "from", "to", "source", ...sampleCols].map(lower), ...qualNames]);
  const free = (name) => { let n = name; for (let i = 2; taken.has(lower(n)); i++) n = `${name}_${i}`; taken.add(lower(n)); return n; };
  const symCol = new Map();
  for (const s of symbols) if (!qualNames.has(lower(s))) { symCol.set(s, s); taken.add(lower(s)); }
  for (const s of symbols) if (!symCol.has(s)) symCol.set(s, free(s));
  const attrCols = attrNames.map((k) => ({ key: k, name: free(k) }));
  const cols = ["hole_id TEXT", "\"from\" REAL", "\"to\" REAL", "source TEXT", ...sampleCols.map((c) => `${c} TEXT`), ...attrCols.map((c) => `${quote(c.name)} TEXT`), ...symbols.map((s) => `${quote(symCol.get(s))} REAL`), ...qualSyms.map((s) => `${quote(`${s}_q`)} TEXT`)];
  // TASKS.csv #2914 (review #2876) — the oxide names as columns ('no such column: SiO2'): VIRTUAL generated columns, computed when read, so
  // they cost no memory and the INSERT below fills the stored columns only. A name another column already has is skipped.
  const used = new Set(cols.map((c) => c.replace(/^"?([^" ]+)"?.*$/, "$1").replace(/""/g, '"').toLowerCase()));
  const gen = oxideAliases(assayElements).filter((a) => symbols.includes(a.symbol) && !used.has(a.name.toLowerCase()))
    .map((a) => `"${a.name}" REAL GENERATED ALWAYS AS (${quote(symCol.get(a.symbol))} * ${a.factor}) VIRTUAL`); // symCol: #5194
  db.run(`CREATE TABLE assays (${[...cols, ...gen].join(", ")});`);
  await fillTable(db, "assays", `INSERT INTO assays VALUES (${cols.map(() => "?").join(",")})`, assays,
    (a) => [a.hole_id, a.from, a.to, a.source ?? null, ...sampleCols.map((c) => (a[c] != null && a[c] !== "" ? String(a[c]) : null)), ...attrCols.map((c) => assayAttrValue(a, c.key)), ...symbols.map((s) => (a.values?.[s] != null ? a.values[s] : null)), ...qualSyms.map((s) => qualifierOf(a, s))], onProgress); // #5186
}

// TASKS.csv #5192 / #5193 (Codex audit 43, GS-527 / GS-528) — a table's other fields as SQL columns. SQLite names are case-insensitive: Area on one
// row and AREA on another became one column read by the first spelling (the second row's value lost), or two columns SQLite refused. Spellings of
// a field are one column now, each row read by whichever it has; a row holding two with different values keeps them apart, the second under the
// next free name (AREA_2), as does a name in `reserved`. recordOf(row): the object holding the fields; skip(key, value): not a field here;
// numeric(values): whether the column is REAL. -> [{ key: the column's name, numeric, keys?: the spellings it reads, when more than one }]
export function fieldColumns(rows, recordOf, skip, { reserved = [], numeric = () => false } = {}) {
  const groups = new Map();
  for (const r of rows || []) {
    const here = new Map();
    for (const [k, v] of Object.entries(recordOf(r) || {})) {
      if (skip(k, v)) continue;
      const l = k.toLowerCase();
      let g = groups.get(l);
      if (!g) groups.set(l, (g = { spellings: [], split: false }));
      if (!g.spellings.includes(k)) g.spellings.push(k);
      (here.get(l) || here.set(l, new Set()).get(l)).add(String(v));
    }
    for (const [l, vals] of here) if (vals.size > 1) groups.get(l).split = true;
  }
  const taken = new Set(reserved.map((x) => String(x).toLowerCase())), out = [];
  const free = (name) => { let n = name; for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${name}_${i}`; taken.add(n.toLowerCase()); return n; };
  for (const g of groups.values()) for (const keys of g.split ? g.spellings.map((s) => [s]) : [g.spellings]) {
    const vals = [];
    for (const r of rows || []) { const v = fieldValue(recordOf(r), keys, skip); if (v != null) vals.push(v); }
    const key = free(keys[0]);
    out.push({ key, numeric: !!numeric(vals), ...(keys.length > 1 || key !== keys[0] ? { keys } : {}) });
  }
  return out;
}
// a row's value for a column of fieldColumns: the first of its spellings the row has
export function fieldValue(rec, keys, skip) {
  for (const k of keys) { const v = rec?.[k]; if (!skip(k, v)) return v; }
  return null;
}
const keysOf = (col) => col.keys || [col.key];

// TASKS.csv #2504 (review #2486) — the collar file's other columns (attrs: Drill_Code, Tenement, the app's 'hole type', mine-grid
// coordinates ...) as columns of the collars table, so 'grade by drill type' can be joined; a column is REAL when every value is a number
const COLLAR_BASE = new Set(["hole_id", "x", "y", "z", "azimuth", "dip", "length"]);
const skipCollarAttr = (k, v) => COLLAR_BASE.has(String(k).toLowerCase()) || v == null || v === "" || typeof v === "object";
// TASKS.csv #5195 (Codex audit 43, GS-530) — REAL only when every value reads back as written (sqlNumber): a pad code '007' beside '7' made the column
// REAL and both read 7, so COUNT(DISTINCT) and joins on the code went wrong. Such a field stays TEXT.
// TASKS.csv #5218 — a field picked in the collar import dialog was written onto the collar itself (c.Pad) and the table read c.attrs only:
// 'no such column: Pad'. The import keeps it in attrs now; a project saved before still has it on the collar, so the collar's own plain
// fields (as the collars export writes them: not the base columns, not _ bookkeeping) are read too, merged with attrs (attrs win on one key).
export const collarFieldRecord = (c) => {
  let top = null;
  for (const [k, v] of Object.entries(c || {})) if (k !== "attrs" && !k.startsWith("_") && !COLLAR_BASE.has(k) && v != null && typeof v !== "object") (top ||= {})[k] = v;
  return top ? { ...top, ...(c.attrs || {}) } : c?.attrs;
};
export function collarAttrColumns(collars) { // #5192 — spellings of one field are one column (fieldColumns)
  return fieldColumns(collars, collarFieldRecord, skipCollarAttr, { reserved: [...COLLAR_BASE], numeric: (vals) => vals.every((v) => sqlNumber(v) != null) });
}
async function createCollarsTable(db, collars, onProgress) {
  if (!collars.length) return;
  const extra = collarAttrColumns(collars); // #2504
  const q = (k) => `"${String(k).replace(/"/g, '""')}"`;
  db.run(`CREATE TABLE collars (hole_id TEXT, x REAL, y REAL, z REAL, azimuth REAL, dip REAL, length REAL${extra.map((e) => `, ${q(e.key)} ${e.numeric ? "REAL" : "TEXT"}`).join("")});`);
  // TASKS.csv #1034 — dip negative = down, as every user-facing file is (stored positive-down inside the app, #190); the
  // table's CSV export put 60 for a -60 hole, which the default re-import turned upward
  await fillTable(db, "collars", `INSERT INTO collars VALUES (?,?,?,?,?,?,?${extra.map(() => ",?").join("")})`, collars, (c) => [c.hole_id, c.x, c.y, c.z, c.azimuth ?? null, Number.isFinite(c.dip) ? -c.dip : null, c.length ?? null, ...extra.map((e) => { const v = fieldValue(collarFieldRecord(c), keysOf(e), skipCollarAttr); /* #5218 */ return v == null ? null : e.numeric ? sqlNumber(v) : String(v); })], onProgress); // #5192; sqlNumber: #5195
}

// #2521 — the survey rows' other fields (the station type: 'which holes have only assumed surveys'), as the collars' (#2504)
const SURVEY_BASE = new Set(["hole_id", "depth", "azimuth", "dip"]);
const skipSurveyField = (k, v) => SURVEY_BASE.has(String(k).toLowerCase()) || k.startsWith("_") || v == null || v === "" || typeof v === "object";
const allNumbers = (vals) => vals.every((v) => typeof v === "number");
export function surveyExtraColumns(survey) { // #5193 — spellings of one field are one column (fieldColumns)
  return fieldColumns(survey, (s) => s, skipSurveyField, { reserved: [...SURVEY_BASE], numeric: allNumbers });
}
async function createSurveyTable(db, survey, onProgress) {
  if (!survey.length) return;
  const extra = surveyExtraColumns(survey);
  const q = (k) => `"${String(k).replace(/"/g, '""')}"`;
  db.run(`CREATE TABLE survey (hole_id TEXT, depth REAL, azimuth REAL, dip REAL${extra.map((e) => `, ${q(e.key)} ${e.numeric ? "REAL" : "TEXT"}`).join("")});`);
  await fillTable(db, "survey", `INSERT INTO survey VALUES (?,?,?,?${extra.map(() => ",?").join("")})`, survey, (s) => [s.hole_id, s.depth, s.azimuth, Number.isFinite(s.dip) ? -s.dip : null, ...extra.map((e) => { const v = fieldValue(s, keysOf(e), skipSurveyField); return v == null ? null : e.numeric ? v : String(v); })], onProgress); // #5193 // #1034 — negative = down
}

// TASKS.csv #5188 / #5195 (Codex audit 43) — a value SQL may store as a number: a finite number, or a numeric string whose text the number keeps
// ('120.5', ' 3 ', '-0.5'). A code such as '007' (a leading zero) or a 16+ digit id would read back changed (7, 1.2345678901234568e19): null.
const NUM_TEXT = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
export function sqlNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!NUM_TEXT.test(s) || /^[-+]?0\d/.test(s) || s.replace(/[eE].*$/, "").replace(/\D/g, "").replace(/^0+/, "").length > 15) return null;
  return Number(s);
}

// One table per loaded layer key (litho/alt/vein/geotech/recovery/sg/mnlgy/magsusc/structure/etc.) —
// iterates whatever keys actually have rows in `layers` rather than a hardcoded list of known keys, so
// this doesn't need updating every time a new layer type is added elsewhere in the app (see #137's own
// notes on how easy it is to miss one of those hardcoded lists). Interval rows get from/to; point rows
// (depth-based) get depth instead — both also get whatever `value`/`extra`/`description` fields exist.
const DISPLAY_ONLY = new Set(["modelColor", "color", "colour"]); // #1516 — a custom layer's colours are not data
async function createLayerTables(db, layers, onProgress, taken = new Set()) {
  for (const [key, rows] of Object.entries(layers)) {
    if (!Array.isArray(rows) || !rows.length || key === "geophys_pts") continue; // geophys_pts has no hole_id — its own x/y/z shape doesn't fit this hole-relative table set
    let tableName = safeIdent(key, "layer").replace(/[^a-zA-Z0-9_]/g, "_");
    for (let n = 2; taken.has(tableName.toLowerCase()); n++) tableName = `${safeIdent(key, "layer").replace(/[^a-zA-Z0-9_]/g, "_")}_${n}`; // two custom layers of one name
    taken.add(tableName.toLowerCase());
    // TASKS.csv #5190 (Codex audit 43, GS-525) — read over every row, not the first: a value-only first row hid every interval's from / to, and a
    // depth row before an interval row failed to bind. A row without a field gets NULL.
    const hasFromTo = rows.some((r) => r.from !== undefined || r.to !== undefined);
    const hasDepth = rows.some((r) => r.depth !== undefined);
    const cols = ["hole_id TEXT"];
    if (hasFromTo) cols.push('"from" REAL', '"to" REAL');
    if (hasDepth) cols.push("depth REAL");
    // TASKS.csv #5188 (Codex audit 43, GS-523) — a layer whose values are all numbers (specific gravity, a gamma log) has a REAL value, so ORDER BY
    // and value > 9 compare numbers (as TEXT, 10 sorted before 2); one text value (a code, '007') keeps the column TEXT, as before
    const filled = rows.filter((r) => r.value != null && r.value !== "");
    const numValue = filled.length > 0 && filled.every((r) => sqlNumber(r.value) != null);
    cols.push(`value ${numValue ? "REAL" : "TEXT"}`, "extra REAL", "description TEXT");
    // TASKS.csv #1270 — every other stored field as its own column, so "faults dipping over 60" can be asked. A column is numeric when all its values are.
    // #5193 — spellings of one field (Type / type) are one column, or two distinct ones when a row has both (fieldColumns): SQLite refused the table
    const base = ["hole_id", "from", "to", "depth", "value", "extra", "description"];
    const skip = (k, v) => base.includes(k.toLowerCase()) || k.startsWith("_") || DISPLAY_ONLY.has(k) || v == null || v === "" || typeof v === "object";
    const extraCols = fieldColumns(rows, (r) => r, skip, { reserved: base, numeric: allNumbers });
    extraCols.forEach((e) => cols.push(`"${e.key.replace(/"/g, '""')}" ${e.numeric ? "REAL" : "TEXT"}`));
    db.run(`CREATE TABLE "${tableName}" (${cols.join(", ")});`);
    await fillTable(db, tableName, `INSERT INTO "${tableName}" VALUES (${cols.map(() => "?").join(",")})`, rows, (r) => {
      const vals = [r.hole_id];
      if (hasFromTo) vals.push(r.from ?? null, r.to ?? null); // #5190
      if (hasDepth) vals.push(r.depth ?? null);
      vals.push(r.value == null || r.value === "" ? null : numValue ? sqlNumber(r.value) : String(r.value), r.extra ?? null, r.description ?? null); // #5188
      extraCols.forEach((e) => { const v = fieldValue(r, keysOf(e), skip); vals.push(v == null ? null : e.numeric ? v : String(v)); });
      return vals;
    }, onProgress);
  }
}

// TASKS.csv #1516 — the custom layers (Min Domain, Silicification, a modelled unit layer...) as custom_<name> tables. A layer
// named after its file loses the extension and the drop queue's "(10 more queued)" (#1506 stopped storing that; older projects have it).
export function customLayerTables(customLayers) {
  const out = {};
  for (const l of customLayers || []) {
    if (!Array.isArray(l?.rows) || !l.rows.length) continue;
    const plain = safeIdent(l.name, String(l.id ?? "layer")).replace(/ \(\d+ more queued\)$/, "").replace(/\.(csv|txt|tsv|xlsx?|json|dxf)$/i, "");
    const name = `custom_${plain.replace(/[^a-zA-Z0-9_]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase() || "layer"}`;
    let key = name; for (let n = 2; out[key]; n++) key = `${name}_${n}`;
    out[key] = l.rows;
  }
  return out;
}

// Boundaries/claims: one row per part (a multi-part boundary's own vertex count varies per part, so
// there's no single sensible "one row per boundary" shape) — mainly useful for querying claim
// metadata (status/expiry/tenure number) rather than geometry, which SQL has no natural use for here.
async function createBoundariesTable(db, boundaries, onProgress) {
  if (!boundaries.length) return;
  db.run(`CREATE TABLE boundaries (name TEXT, kind TEXT, status TEXT, tenure_number TEXT, expiry_date TEXT, part_count INTEGER, vertex_count INTEGER);`);
  await fillTable(db, "boundaries", "INSERT INTO boundaries VALUES (?,?,?,?,?,?,?)", boundaries, (b) => {
    const vertexCount = (b.polylines || []).reduce((s, p) => s + p.length, 0);
    return [b.name, b.kind || "boundary", b.status ?? null, b.tenureNumber ?? null, b.expiryDate ?? null, (b.polylines || []).length, vertexCount];
  }, onProgress);
}

// #1799's table, in chunks like the others; #5187 — the same columns as sqlSurfaceTable.js's builder (its _q columns too)
async function createSurfaceTable(db, samples, surfaceElements, onProgress) {
  if (!samples.length) return;
  const t = surfaceTableSpec(samples, surfaceElements);
  db.run(t.createSql);
  await fillTable(db, "surface_samples", t.insertSql, samples, t.toVals, onProgress);
}

// Fills a fresh database from whatever's loaded; onProgress({ table, done, total }) between chunks. Returns [{ name, columns }].
export async function buildTables(db, { collars, survey, layers, assays, assayElements, boundaries, surfaceSamples = [], surfaceElements = [], customLayers = [] }, onProgress) {
  await createCollarsTable(db, collars || [], onProgress);
  await createSurveyTable(db, survey || [], onProgress);
  await createAssaysTable(db, assays || [], assayElements || [], onProgress);
  const taken = new Set(["collars", "survey", "assays", "boundaries", "surface_samples"]);
  await createLayerTables(db, layers || {}, onProgress, taken);
  await createLayerTables(db, customLayerTables(customLayers), onProgress, taken); // #1516
  await createBoundariesTable(db, boundaries || [], onProgress);
  await createSurfaceTable(db, surfaceSamples || [], surfaceElements || [], onProgress); // #1799

  const tables = [];
  const tableNames = db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;");
  (tableNames[0]?.values || []).forEach(([name]) => {
    const info = db.exec(`PRAGMA table_xinfo("${name}");`); // #2914 — xinfo lists the generated oxide columns too (hidden 2 / 3)
    const columns = (info[0]?.values || []).filter((r) => r[6] !== 1).map((r) => r[1]);
    tables.push({ name, columns });
  });
  return tables;
}

// TASKS.csv #5200 (Codex audit 43, GS-535) — a fresh database with the tables, read-only (#3775 (6)), from an initialized sql.js. A build that fails part
// way (a table SQLite refuses) closes its database before rethrowing: the dialog only receives it on success, so nothing else would free its
// WebAssembly pages (#2916). -> { db, tables }
export async function buildDatabase(SQL, data, onProgress) {
  const db = new SQL.Database();
  try {
    const tables = await buildTables(db, data, onProgress);
    db.run("PRAGMA query_only = ON"); // TASKS.csv #3775 (6) — a read-only copy: 'DELETE FROM assays' answered '0 rows' and emptied the snapshot's table until the dialog was reopened (the project itself was never touched)
    return { db, tables };
  } catch (e) {
    try { db.close(); } catch { /* already closed */ }
    throw e;
  }
}

// TASKS.csv #2521 — a REAL printed with 16-17 digits ('74.17110132658513') reads as six significant figures in the result grid; the CSV keeps them all
export const sqlCellText = (v) => (typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v) ? String(Number(v.toPrecision(6))) : String(v));
