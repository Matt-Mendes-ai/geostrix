// TASKS.csv #5193 (Codex audit 43, GS-528) — survey rows with Area and AREA, or custom layer rows with Type and type, made SQLite refuse the table
// ('duplicate column name'), and the workspace opened with nothing. Spellings of one field are one column, read per row; a row holding both with
// different values gets a second, distinct name; the other tables stay usable. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";

const SQL = await initSqlJs();

test("#5193 survey Area / AREA: one column, the workspace builds", async () => {
  const db = new SQL.Database();
  const tables = await buildTables(db, {
    collars: [{ hole_id: "DH-23-001", x: 1, y: 2, z: 3 }],
    survey: [{ hole_id: "DH-23-001", depth: 0, azimuth: 0, dip: 60, Area: "N" }, { hole_id: "DH-23-001", depth: 10, azimuth: 0, dip: 60, AREA: "S" }],
  });
  const cols = tables.find((t) => t.name === "survey").columns;
  assert.deepEqual(cols.filter((x) => x.toLowerCase() === "area").length, 1);
  assert.deepEqual(db.exec("SELECT area FROM survey ORDER BY depth")[0].values, [["N"], ["S"]]);
  assert.deepEqual(db.exec("SELECT COUNT(*) FROM collars")[0].values, [[1]]);
  db.close();
});

test("#5193 a custom layer's Type / type, with both on one row: two distinct columns", async () => {
  const db = new SQL.Database();
  const tables = await buildTables(db, { customLayers: [{ id: "c", name: "Struct", rows: [{ hole_id: "DH-23-001", depth: 1, value: "a", Type: "vein", type: "joint" }, { hole_id: "DH-23-001", depth: 2, value: "b", type: "fault" }] }] });
  const cols = tables.find((t) => t.name === "custom_struct").columns;
  const typeCols = cols.filter((x) => /^type/i.test(x));
  assert.equal(typeCols.length, 2);
  assert.equal(new Set(cols.map((x) => x.toLowerCase())).size, cols.length);
  db.close();
});
