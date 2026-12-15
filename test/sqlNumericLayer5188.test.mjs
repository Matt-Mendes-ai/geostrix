// TASKS.csv #5188 (Codex audit 43, GS-523) — a numeric layer's value column was always TEXT: ORDER BY value put 10 before 2 and WHERE value > 9
// found nothing. A layer whose values are all numbers now has a REAL value column; a layer with any text value (codes) keeps TEXT. Made-up rows.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";

const SQL = await initSqlJs();

test("#5188 a numeric custom layer and a specific-gravity layer sort and compare as numbers", async () => {
  const db = new SQL.Database();
  await buildTables(db, {
    layers: { sg: [{ hole_id: "DH-23-001", from: 0, to: 1, value: 2.8 }, { hole_id: "DH-23-001", from: 1, to: 2, value: 10 }, { hole_id: "DH-23-001", from: 2, to: 3, value: null }] },
    customLayers: [{ id: "c1", name: "Gamma", rows: [{ hole_id: "DH-23-001", from: 0, to: 1, value: 2 }, { hole_id: "DH-23-001", from: 1, to: 2, value: 10 }] }],
  });
  assert.deepEqual(db.exec("SELECT value FROM custom_gamma ORDER BY value DESC")[0].values, [[10], [2]]);
  assert.deepEqual(db.exec("SELECT COUNT(*) FROM custom_gamma WHERE value > 9")[0].values, [[1]]);
  assert.deepEqual(db.exec("SELECT COUNT(*) FROM sg WHERE value > 3")[0].values, [[1]]);
  assert.deepEqual(db.exec("SELECT COUNT(*) FROM sg WHERE value IS NULL")[0].values, [[1]]);
  db.close();
});

test("#5188 a coded layer keeps its text values, numeric-looking codes included", async () => {
  const db = new SQL.Database();
  await buildTables(db, { layers: { litho: [{ hole_id: "DH-23-001", from: 0, to: 1, value: "007" }, { hole_id: "DH-23-001", from: 1, to: 2, value: "SST" }, { hole_id: "DH-23-001", from: 2, to: 3, value: 5 }] } });
  assert.deepEqual(db.exec('SELECT value, typeof(value) FROM litho ORDER BY "from"')[0].values, [["007", "text"], ["SST", "text"], ["5", "text"]]);
  db.close();
});
