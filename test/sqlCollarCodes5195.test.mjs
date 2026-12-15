// TASKS.csv #5195 (Codex audit 43, GS-530) — a collar field made REAL because every value parsed as a number: '007' and '7' both read back 7. A
// field whose text would change as a number (a leading zero, digits past a safe integer) stays TEXT; plain numbers are still REAL. Made-up collars.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables, collarAttrColumns } from "../src/lib/sqlTables.js";

const SQL = await initSqlJs();
const c = (id, attrs) => ({ hole_id: id, x: 1, y: 2, z: 3, attrs });

test("#5195 padded codes stay text: COUNT DISTINCT and joins see 007 and 7 apart", async () => {
  const collars = [c("DH-23-001", { Pad: "007", Depth_m: "120.5" }), c("DH-23-002", { Pad: "7", Depth_m: "80" }), c("DH-23-003", { Pad: "007", Depth_m: 95 })];
  assert.deepEqual(collarAttrColumns(collars), [{ key: "Pad", numeric: false }, { key: "Depth_m", numeric: true }]);
  const db = new SQL.Database();
  await buildTables(db, { collars });
  assert.deepEqual(db.exec("SELECT COUNT(DISTINCT Pad) FROM collars")[0].values, [[2]]);
  assert.deepEqual(db.exec("SELECT hole_id FROM collars WHERE Pad = '007' ORDER BY hole_id")[0].values, [["DH-23-001"], ["DH-23-003"]]);
  assert.deepEqual(db.exec("SELECT SUM(Depth_m) FROM collars")[0].values, [[295.5]]);
  db.close();
});

test("#5195 a long numeric code stays text, a plain 0 stays a number", () => {
  assert.deepEqual(collarAttrColumns([c("A", { Tag: "12345678901234567890" })]), [{ key: "Tag", numeric: false }]);
  assert.deepEqual(collarAttrColumns([c("A", { Flag: "0" }), c("B", { Flag: "1" })]), [{ key: "Flag", numeric: true }]);
  assert.deepEqual(collarAttrColumns([c("A", { Grid: "-0.5" }), c("B", { Grid: "0.25" })]), [{ key: "Grid", numeric: true }]);
});
