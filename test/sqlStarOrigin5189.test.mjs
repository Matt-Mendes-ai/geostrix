// TASKS.csv #5189 (Codex audit 43, GS-524) — 'SELECT * FROM collars' dropped a real collar field named ZnO because the assays table has a computed
// ZnO (#3579's list pooled every table). A star select now leaves out a column only when it is computed in a table the query reads and no table
// it reads stores a column of that name. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";
import { runQuery } from "../src/lib/sqlRun.js";

const SQL = await initSqlJs();
const data = {
  collars: [{ hole_id: "DH-23-001", x: 1, y: 2, z: 3, attrs: { ZnO: 55 } }],
  assays: [{ hole_id: "DH-23-001", from: 0, to: 1, values: { Zn: 10 } }],
  assayElements: [{ symbol: "Zn", unit: "%" }],
};

test("#5189 a collar field named like an assay oxide alias stays in SELECT * FROM collars", async () => {
  const db = new SQL.Database();
  await buildTables(db, data);
  const c = runQuery(db, "SELECT * FROM collars");
  assert.ok(c.columns.includes("ZnO"));
  assert.equal(c.omitted, undefined);
  assert.deepEqual(c.rows[0][c.columns.indexOf("ZnO")], 55);
  const a = runQuery(db, "SELECT * FROM assays");
  assert.ok(!a.columns.includes("ZnO"));
  assert.deepEqual(a.omitted, ["ZnO"]);
  db.close();
});

test("#5189 a join reading both tables keeps ZnO: its origin is ambiguous", async () => {
  const db = new SQL.Database();
  await buildTables(db, data);
  const j = runQuery(db, "SELECT * FROM assays JOIN collars USING (hole_id)");
  assert.ok(j.columns.includes("ZnO"));
  db.close();
});
