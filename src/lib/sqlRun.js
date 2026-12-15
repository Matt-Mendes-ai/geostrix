// Runs an arbitrary query and returns { columns, rows } (rows as plain arrays, matching columns'
// order) or throws sql.js's own error message directly — a SQL syntax/reference error is exactly the
// kind of thing that should surface verbatim to a user who just typed the query themselves, not get
// wrapped/genericized.
// TASKS.csv #3579 (Fireweed / Macpass rehearsal) — 'SELECT * FROM assays' listed PbO and ZnO, the oxide names that exist so a query can say them (#2914): computed, never imported.
// A star select leaves out the computed columns unless the query names them, and says which it left out (result.omitted).
import { t as tr } from "./i18n.js"; // TASKS.csv #3775 (6)
const STAR_SELECT = /^\s*select\s+(distinct\s+)?([\w"]+\.)?\*\s+from\b/i;
// TASKS.csv #5189 (Codex audit 43, GS-524) — the computed names of the tables the query reads (FROM / JOIN), less any name one of them stores: a
// collar field named ZnO stayed out of 'SELECT * FROM collars' because the assays table computes a ZnO. A name both computed and stored among the
// tables read (a join of the two) is kept. Tables not found in the text: every table, as before. Names compared in any case, as SQLite does.
const READ_TABLE = /\b(?:from|join)\s+(?:"((?:[^"]|"")+)"|(\w+))/gi;
function computedColumns(db, sql) {
  const all = (db.exec("SELECT name FROM sqlite_master WHERE type='table';")[0]?.values || []).map(([n]) => String(n));
  const named = new Set([...String(sql).matchAll(READ_TABLE)].map((m) => (m[1] != null ? m[1].replace(/""/g, '"') : m[2]).toLowerCase()));
  const read = all.filter((n) => named.has(n.toLowerCase()));
  const computed = new Set(), stored = new Set();
  for (const name of read.length ? read : all) for (const r of db.exec(`PRAGMA table_xinfo("${name.replace(/"/g, '""')}");`)[0]?.values || []) (r[6] === 2 || r[6] === 3 ? computed : stored).add(String(r[1]).toLowerCase());
  return new Set([...computed].filter((c) => !stored.has(c)));
}
// whether the text names the column as a word (any case, quoted or not)
const namesColumn = (text, col) => text.toLowerCase().split(/[^\w]+/).includes(String(col).toLowerCase());
export function runQuery(db, sql) {
  let res;
  try { res = db.exec(sql); } catch (e) { // TASKS.csv #3775 (6) — the snapshot is read-only: said in words, not as sql.js's 'attempt to write a readonly database'
    if (/readonly|read-only|read only/i.test(String(e?.message))) throw new Error(tr("This workspace is a read-only copy of the project's tables: only queries that read run here, and the project is never changed."));
    throw e;
  }
  if (!res.length) return { columns: [], rows: [] };
  const { columns, values } = res[0];
  if (!STAR_SELECT.test(sql)) return { columns, rows: values };
  const computed = computedColumns(db, sql), rest = sql.replace(STAR_SELECT, "");
  const drop = columns.map((c) => computed.has(String(c).toLowerCase()) && !namesColumn(rest, c)); // #5189
  if (!drop.some(Boolean)) return { columns, rows: values };
  return { columns: columns.filter((_, i) => !drop[i]), rows: values.map((row) => row.filter((_, i) => !drop[i])), omitted: columns.filter((_, i) => drop[i]) };
}
