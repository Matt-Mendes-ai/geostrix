// TASKS.csv #5190 (Codex audit 43, GS-525) — a layer table took its columns from its first row: a value-only first row left out from / to for
// every row, and a depth-first row followed by an interval failed to bind. The fields are now read over all rows; a row without one gets NULL.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";

const SQL = await initSqlJs();
const table = async (rows) => { const db = new SQL.Database(); await buildTables(db, { customLayers: [{ id: "c", name: "Notes", rows }] }); return db; };

test("#5190 a value-only first row does not hide a later interval's depths", async () => {
  const db = await table([{ hole_id: "DH-23-001", value: "A" }, { hole_id: "DH-23-001", from: 3, to: 4, value: "B" }]);
  assert.deepEqual(db.exec('SELECT value, "from", "to" FROM custom_notes ORDER BY value')[0].values, [["A", null, null], ["B", 3, 4]]);
  db.close();
});

test("#5190 a point row then an interval row, and an incomplete row, all load", async () => {
  const db = await table([{ hole_id: "DH-23-001", depth: 2, value: "P" }, { hole_id: "DH-23-001", from: 3, to: 4, value: "I" }, { hole_id: "DH-23-001", from: 5, value: "H" }]);
  assert.deepEqual(db.exec('SELECT value, "from", "to", depth FROM custom_notes ORDER BY value')[0].values, [["H", 5, null, null], ["I", 3, 4, null], ["P", null, null, 2]]);
  db.close();
});
