// TASKS.csv #5192 (Codex audit 43, GS-527) — collar fields spelled two ways (Area on one collar, AREA on another) became one column read by the
// first spelling only: the second collar's value was NULL. Spellings of one field are one column now, each row read by whichever it has; a row
// holding both spellings with different values keeps them apart (two columns). Both row orders. Made-up collars.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";

const SQL = await initSqlJs();
const c = (id, attrs) => ({ hole_id: id, x: 1, y: 2, z: 3, attrs });
const areas = async (collars) => { const db = new SQL.Database(); const t = await buildTables(db, { collars }); const r = db.exec("SELECT * FROM collars ORDER BY hole_id")[0]; db.close(); return { cols: t[0].columns, r }; };

test("#5192 Area / AREA on different collars: one column, both values, in either order", async () => {
  for (const collars of [[c("DH-23-001", { Area: "X" }), c("DH-23-002", { AREA: "Z" })], [c("DH-23-002", { AREA: "Z" }), c("DH-23-001", { Area: "X" })]]) {
    const { cols, r } = await areas(collars);
    const extra = cols.slice(7);
    assert.equal(extra.length, 1);
    assert.deepEqual(r.values.map((v) => v[7]), ["X", "Z"]);
  }
});

test("#5192 one collar with both spellings and different values: kept as two columns", async () => {
  const { cols, r } = await areas([c("DH-23-001", { Area: "X", AREA: "Z" }), c("DH-23-002", { Area: "Y" })]);
  const extra = cols.slice(7);
  assert.equal(extra.length, 2);
  assert.equal(new Set(extra.map((x) => x.toLowerCase())).size, 2);
  assert.deepEqual(r.values[0].slice(7).sort(), ["X", "Z"]);
});
