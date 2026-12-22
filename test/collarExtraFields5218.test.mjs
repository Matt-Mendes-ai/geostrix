// TASKS.csv #5218 — a collar column picked as an extra field in the import dialog was written onto the collar itself (c.Pad), and taken out
// of the fields kept automatically (c.attrs). The SQL collars table, the hole filter, the Layout collar table and the edit table read only
// c.attrs, so picking a field hid it ("no such column: Pad"). The collar import now keeps a picked field in c.attrs, typed as declared, and
// a project saved before has them moved into attrs on load (#5219), merged with an attrs spelling by fieldColumns. Made-up collars.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables, collarAttrColumns } from "../src/lib/sqlTables.js";
import { applyCollarCustomFields } from "../src/lib/viewer/importHelpers.js";
import { collarAttrChoices } from "../src/lib/holeFilter.js"; import { collarsWithPick } from "../src/lib/holePick.js";
import { collarTableFieldChoices } from "../src/lib/collarTable.js";
import { collarFieldColumns } from "../src/lib/collarEditRows.js";
import { fieldsFromPayload } from "../src/lib/projectFields.js";

const SQL = await initSqlJs();
const FIELDS = [{ column: "Pad", name: "Pad", type: "category" }, { column: "Area", name: "Area", type: "text" }, { column: "Depth", name: "Planned_m", type: "number" }];
const raw = [
  { hole_id: "DH-23-001", Pad: " 007 ", Area: "North", Depth: "120.5" },
  { hole_id: "DH-23-002", Pad: "7", Area: "South", Depth: "" },
  { hole_id: "DH-23-003", Pad: "007", Area: "North", Depth: "n/a" },
];
const imported = () => raw.map((r) => applyCollarCustomFields({ hole_id: r.hole_id, x: 1, y: 2, z: 3, attrs: { Drill: "DD" } }, r, FIELDS));

test("#5218 a picked collar field is kept in attrs, typed as declared, never on the collar itself", () => {
  const [a, b, c] = imported();
  assert.deepEqual(a.attrs, { Drill: "DD", Pad: "007", Area: "North", Planned_m: 120.5 });
  assert.deepEqual(b.attrs, { Drill: "DD", Pad: "7", Area: "South" }); // a blank number is no field
  assert.deepEqual(c.attrs, { Drill: "DD", Pad: "007", Area: "North" }); // nor is one that is not a number
  for (const k of ["Pad", "Area", "Planned_m", "Depth"]) assert.equal(k in a, false, k);
  // no extra field: the row is left as it was
  const row = { hole_id: "A", x: 1 };
  assert.equal(applyCollarCustomFields(row, {}, []), row);
});

test("#5218 the SQL collars table has the picked fields: a code stays text, a number field is REAL", async () => {
  const collars = imported();
  const db = new SQL.Database();
  await buildTables(db, { collars });
  const r = db.exec("SELECT hole_id, Pad, typeof(Pad), Area, Planned_m, typeof(Planned_m) FROM collars ORDER BY hole_id")[0].values;
  assert.deepEqual(r, [["DH-23-001", "007", "text", "North", 120.5, "real"], ["DH-23-002", "7", "text", "South", null, "null"], ["DH-23-003", "007", "text", "North", null, "null"]]);
  assert.deepEqual(db.exec("SELECT COUNT(DISTINCT Pad) FROM collars")[0].values, [[2]]);
  db.close();
});

test("#5218 the hole filter, the Layout collar table and the edit table list a picked field", () => {
  const collars = imported();
  assert.ok(collarAttrChoices(collars).some((ch) => ch.key === "Pad"), "hole filter choices");
  assert.deepEqual(collarsWithPick(collars, "Pad=007").map((c) => c.hole_id), ["DH-23-001", "DH-23-003"]);
  assert.ok(collarTableFieldChoices(collars).includes("Pad"), "Layout collar table fields");
  assert.ok(collarFieldColumns(collars).some((c) => c.key === "Planned_m"), "edit table columns");
});

test("#5218 a project saved before, once opened: a field that was on the collar is a column, one column with its attrs spelling", async () => {
  const { collars } = fieldsFromPayload({ collars: [
    { hole_id: "DH-23-001", x: 1, y: 2, z: 3, Pad: "007", Year: 2021, _rowEpsg: "", attrs: { Area: "North" } },
    { hole_id: "DH-23-002", x: 1, y: 2, z: 3, Year: 2022, attrs: { PAD: "7", Area: "South" } },
  ] }, "Old project");
  const cols = collarAttrColumns(collars).map((c) => `${c.key}:${c.numeric ? "REAL" : "TEXT"}`).sort();
  assert.deepEqual(cols, ["Area:TEXT", "Pad:TEXT", "Year:REAL"]);
  const db = new SQL.Database();
  await buildTables(db, { collars });
  assert.deepEqual(db.exec("SELECT hole_id, Pad, Year, Area FROM collars ORDER BY hole_id")[0].values, [["DH-23-001", "007", 2021, "North"], ["DH-23-002", "7", 2022, "South"]]);
  db.close();
});
