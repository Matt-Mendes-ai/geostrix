// TASKS.csv #5200 (Codex audit 43, GS-535) — a workspace build that failed part way (a table SQLite refused) left its database open: the dialog only
// receives the database on success, so nothing closed it. buildDatabase (lib/sqlTables.js, what sqlWorkspace.js calls) now closes it once before
// rethrowing. Made-up rows; the failure is forced through a database that refuses its second CREATE TABLE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import initSqlJs from "sql.js";
import { buildDatabase } from "../src/lib/sqlTables.js";

const SQL = await initSqlJs();
const data = { collars: [{ hole_id: "DH-23-001", x: 1, y: 2, z: 3 }], survey: [{ hole_id: "DH-23-001", depth: 0, azimuth: 0, dip: 60 }] };

test("#5200 a failed build closes its database exactly once and rethrows", async () => {
  let closes = 0, creates = 0;
  class Failing extends SQL.Database {
    run(sql, ...a) { if (/^CREATE TABLE/.test(sql) && ++creates === 2) throw new Error("forced failure"); return super.run(sql, ...a); }
    close() { closes++; return super.close(); }
  }
  await assert.rejects(buildDatabase({ Database: Failing }, data), /forced failure/);
  assert.equal(closes, 1);
});

test("#5200 a good build returns the open, read-only database", async () => {
  const { db, tables } = await buildDatabase(SQL, data);
  assert.deepEqual(tables.map((t) => t.name), ["collars", "survey"]);
  assert.throws(() => db.run("DELETE FROM collars"));
  db.close();
});

test("#5200 the workspace builds through buildDatabase; the dialog still closes on dismissal and after a late build", () => {
  const ws = readFileSync(new URL("../src/lib/sqlWorkspace.js", import.meta.url), "utf8");
  assert.match(ws, /return buildDatabase\(SQL, data, onProgress\)/);
  const modal = readFileSync(new URL("../src/components/SQLWorkspaceModal.jsx", import.meta.url), "utf8");
  assert.match(modal, /if \(cancelled\) \{ closeDb\(db\); return; \}/);
});
