// TASKS.csv #349 — the DB Browser's SQL, per engine. It was Postgres-only: identifiers in double quotes
// (MySQL reads "x" as a STRING, so `SELECT COUNT(*) FROM "db"."tbl"` fails), and big tables were read with
// DECLARE ... CURSOR / FETCH / BEGIN READ ONLY, none of which exist in MySQL. Pure: unit-tested.
//
// Chunked reads:
//   postgres — a NO SCROLL cursor inside BEGIN READ ONLY (as before, #282/#348): one scan, no duplicates.
//   mysql    — START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY, then LIMIT/OFFSET pages. The snapshot
//              means every page reads the same version of the table, so rows added or removed by someone
//              else meanwhile cannot duplicate or skip rows. Without an ORDER BY, SQL does not promise a
//              stable row order between pages; InnoDB reads in primary-key order within one snapshot, which
//              is what makes this safe in practice there (MyISAM tables have no snapshot at all).
//   mssql    — TASKS.csv #4318: the PostgreSQL statements in T-SQL quoting, which main (electron/dbGuard.js) reads as "open one reader
//              on SELECT * (one scan, in a transaction always rolled back), read the next N rows, close it": nothing here reaches the server
//              but the SELECT. OFFSET / FETCH pages would need an ORDER BY to be stable, and a drillhole view often has no key.

export const isMysql = (engine) => engine === "mysql";
export const isMssql = (engine) => engine === "mssql"; // TASKS.csv #4318

export function quoteIdent(engine, s) {
  const str = String(s);
  if (isMssql(engine)) return `[${str.replace(/\]/g, "]]")}]`;
  return isMysql(engine) ? `\`${str.replace(/`/g, "``")}\`` : `"${str.replace(/"/g, '""')}"`;
}

export const qualifiedName = (engine, schema, table) => `${quoteIdent(engine, schema)}.${quoteIdent(engine, table)}`;

export const countSql = (engine, schema, table) => `SELECT ${isMssql(engine) ? "COUNT_BIG(*)" : "COUNT(*)"} AS n FROM ${qualifiedName(engine, schema, table)};`;

export const selectSql = (engine, schema, table, limit = null) => isMssql(engine) // #4318 — T-SQL has TOP, not LIMIT
  ? `SELECT ${limit == null ? "" : `TOP (${Math.max(0, Math.floor(limit))}) `}* FROM ${qualifiedName(engine, schema, table)};`
  : `SELECT * FROM ${qualifiedName(engine, schema, table)}${limit == null ? "" : ` LIMIT ${Math.max(0, Math.floor(limit))}`};`;

const CURSOR = "geostrix_import_cursor";
// The statements for a chunked, read-only pull. `page(want, offset)` gives the SQL for the next chunk.
export function chunkedReadPlan(engine, schema, table) {
  const q = qualifiedName(engine, schema, table);
  if (isMysql(engine)) {
    return {
      begin: "START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;",
      open: null,
      page: (want, offset) => `SELECT * FROM ${q} LIMIT ${Math.floor(want)} OFFSET ${Math.floor(offset)};`,
      close: null,
      end: "ROLLBACK;",
    };
  }
  return {
    begin: "BEGIN READ ONLY;",
    open: `DECLARE ${CURSOR}${isMssql(engine) ? "" : " NO SCROLL"} CURSOR FOR SELECT * FROM ${q};`,
    page: (want) => `FETCH FORWARD ${Math.floor(want)} FROM ${CURSOR};`,
    close: `CLOSE ${CURSOR};`,
    end: "ROLLBACK;",
  };
}
