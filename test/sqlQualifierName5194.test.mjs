// TASKS.csv #5194 (Codex audit 43, GS-529) — the generated qualifier column Zn_q collided with an imported field or element of that name ('duplicate
// column name: Zn_q') and the workspace did not open. The generated names are reserved first: the qualifier keeps Zn_q, and the imported field
// takes the next free name (Zn_q_2), so it can still be found. Made-up assays.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";
import { defaultQueryFor } from "../src/lib/sqlDefaults.js";

const SQL = await initSqlJs();

test("#5194 an imported field named Zn_q beside a qualified Zn", async () => {
  const db = new SQL.Database();
  const tables = await buildTables(db, { assayElements: [{ symbol: "Zn" }], assays: [{ hole_id: "DH-23-001", from: 0, to: 1, values: { Zn: 1 }, qualifiers: { Zn: "<" }, attrs: { Zn_q: "lab note" } }, { hole_id: "DH-23-001", from: 1, to: 2, values: { Zn: 4 } }] });
  const cols = tables.find((t) => t.name === "assays").columns;
  assert.ok(cols.includes("Zn_q") && cols.includes("Zn_q_2"));
  assert.deepEqual(db.exec('SELECT Zn_q, Zn_q_2 FROM assays ORDER BY "from"')[0].values, [["<", "lab note"], [null, null]]);
  assert.deepEqual(db.exec(defaultQueryFor(tables, "Zn"))[0].values.map((r) => r[3]), [4]);
  db.close();
});

test("#5194 an element named Zn_q beside a qualified Zn", async () => {
  const db = new SQL.Database();
  const tables = await buildTables(db, { assayElements: [{ symbol: "Zn" }, { symbol: "Zn_q" }], assays: [{ hole_id: "DH-23-001", from: 0, to: 1, values: { Zn: 1, Zn_q: 7 }, qualifiers: { Zn: "<" } }] });
  const cols = tables.find((t) => t.name === "assays").columns;
  assert.equal(new Set(cols.map((x) => x.toLowerCase())).size, cols.length);
  assert.deepEqual(db.exec("SELECT Zn_q, Zn_q_2 FROM assays")[0].values, [["<", 7]]);
  db.close();
});
