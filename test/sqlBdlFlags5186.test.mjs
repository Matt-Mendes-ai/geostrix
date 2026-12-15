// TASKS.csv #5186 (Codex audit 43, GS-521) — an assay below detection by its bdl list alone (no '<' qualifier) came into the SQL workspace as a
// plain measured value: no Zn_q column, and the opening "measured only" query ranked it. One resolver (lib/assayFlags.js qualifierOf) now gives the
// qualifier for both the column list and the rows: the '<' / '>' qualifier, else '<' when the element is in bdl. Made-up assays.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables, qualifiedSymbols } from "../src/lib/sqlTables.js";
import { defaultQueryFor } from "../src/lib/sqlDefaults.js";
import { qualifierOf } from "../src/lib/assayFlags.js";

const SQL = await initSqlJs();
const el = [{ symbol: "Zn" }, { symbol: "Cu" }];
const build = async (assays) => { const db = new SQL.Database(); const tables = await buildTables(db, { assays, assayElements: el }); return { db, tables }; };

test("#5186 qualifierOf reads the qualifier, else the bdl list", () => {
  assert.equal(qualifierOf({ qualifiers: { Zn: "<" } }, "Zn"), "<");
  assert.equal(qualifierOf({ bdl: ["Zn"] }, "Zn"), "<");
  assert.equal(qualifierOf({ qualifiers: { Zn: ">" }, bdl: ["Zn"] }, "Zn"), ">");
  assert.equal(qualifierOf({ bdl: ["Cu"] }, "Zn"), null);
  assert.equal(qualifierOf({ qualifiers: { Zn: "=" } }, "Zn"), null);
});

test("#5186 a table whose only flags are bdl lists gets Zn_q, and the opening query leaves the limit out", async () => {
  const { db, tables } = await build([
    { hole_id: "DH-23-001", from: 0, to: 1, values: { Zn: 10, Cu: 1 }, bdl: ["Zn"] },
    { hole_id: "DH-23-001", from: 1, to: 2, values: { Zn: 5, Cu: 2 } },
  ]);
  assert.deepEqual(qualifiedSymbols([{ bdl: ["Zn"] }], ["Zn", "Cu"]), ["Zn"]);
  assert.ok(tables.find((t) => t.name === "assays").columns.includes("Zn_q"));
  const q = defaultQueryFor(tables, "Zn");
  assert.deepEqual(db.exec(q)[0].values.map((r) => r[3]), [5]);
  db.close();
});

test("#5186 legacy, explicit and mixed rows agree", async () => {
  const { db } = await build([
    { hole_id: "DH-23-002", from: 0, to: 1, values: { Zn: 10 }, bdl: ["Zn"] },
    { hole_id: "DH-23-002", from: 1, to: 2, values: { Zn: 11 }, qualifiers: { Zn: "<" } },
    { hole_id: "DH-23-002", from: 2, to: 3, values: { Zn: 900 }, qualifiers: { Zn: ">" } },
    { hole_id: "DH-23-002", from: 3, to: 4, values: { Zn: 7 } },
  ]);
  assert.deepEqual(db.exec('SELECT Zn, Zn_q FROM assays ORDER BY "from"')[0].values, [[10, "<"], [11, "<"], [900, ">"], [7, null]]);
  db.close();
});
