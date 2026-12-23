// TASKS.csv #5219 — before #5218 a collar field picked in the import dialog was saved on the collar itself (c.Pad), not in c.attrs where the
// hole filter, the Layout collar table, the edit table and SQL look. A project saved then is moved over on load: the collar's own plain fields
// go into attrs; the base columns, _ bookkeeping and the app's elevation notes stay where they are. Made-up collars.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { migrateCollarFields } from "../src/lib/collarFieldMigrate.js";
import { fieldsFromPayload } from "../src/lib/projectFields.js";
import { buildTables } from "../src/lib/sqlTables.js";
import { collarAttrChoices } from "../src/lib/holeFilter.js"; import { collarsWithPick } from "../src/lib/holePick.js";
import { collarTableFieldChoices } from "../src/lib/collarTable.js";

const SQL = await initSqlJs();
const old = () => [
  { hole_id: "DH-23-001", x: 1, y: 2, z: 3, azimuth: 90, dip: 60, length: 120, Pad: "007", Planned_m: 120.5, zAssumed: "median", z_source: "terrain: DEM", z_before_snap: 801.2, zSuspect: true, _rowEpsg: "", attrs: { Area: "North" } },
  { hole_id: "DH-23-002", x: 1, y: 2, z: 3, Pad: "7", Planned_m: null, Note: "", attrs: { Area: "South" } },
  { hole_id: "DH-23-003", x: 1, y: 2, z: 3, Pad: "007", Area: "East", attrs: { Area: "North" } },
  { hole_id: "DH-23-004", x: 1, y: 2, z: 3, attrs: { Area: "West" } },
];

test("#5219 an older collar's own fields move into attrs; base columns, _ keys and elevation notes stay", () => {
  const cs = old(), out = migrateCollarFields(cs);
  assert.deepEqual(out[0], { hole_id: "DH-23-001", x: 1, y: 2, z: 3, azimuth: 90, dip: 60, length: 120, zAssumed: "median", z_source: "terrain: DEM", z_before_snap: 801.2, zSuspect: true, _rowEpsg: "", attrs: { Area: "North", Pad: "007", Planned_m: 120.5 } });
  // a blank value is no field: left on the collar as it was, not made a field
  assert.deepEqual(out[1], { hole_id: "DH-23-002", x: 1, y: 2, z: 3, Planned_m: null, Note: "", attrs: { Area: "South", Pad: "7" } });
  // a field attrs already has with another value: both kept, nothing lost
  assert.deepEqual(out[2], { hole_id: "DH-23-003", x: 1, y: 2, z: 3, Area: "East", attrs: { Area: "North", Pad: "007" } });
  assert.equal(out[3], cs[3], "a collar with nothing to move is the same object");
});

test("#5219 nothing to move: the same array; moving twice changes nothing more", () => {
  const plain = [{ hole_id: "A", x: 1, y: 2, z: 3, zAssumed: "zero", attrs: { Pad: "1" } }, { hole_id: "B", x: 1, y: 2, z: 3 }];
  assert.equal(migrateCollarFields(plain), plain);
  const once = migrateCollarFields(old());
  assert.equal(migrateCollarFields(once), once);
  assert.deepEqual(migrateCollarFields([]), []);
  assert.equal(migrateCollarFields(undefined), undefined);
  // not a collar the readers know (no hole_id), and an id: left as they are
  const odd = [{ id: "c1", name: "x" }, { hole_id: "B", id: 7, x: 1 }];
  assert.equal(migrateCollarFields(odd), odd);
  // a same value in both places: one field, in attrs
  assert.deepEqual(migrateCollarFields([{ hole_id: "A", x: 1, Pad: "007", attrs: { Pad: "007" } }]), [{ hole_id: "A", x: 1, attrs: { Pad: "007" } }]);
});

test("#5219 opening an older project: the hole filter, Layout collar table and SQL see the field", async () => {
  const { collars } = fieldsFromPayload({ collars: old() }, "Old project");
  assert.deepEqual(collarAttrChoices(collars).find((c) => c.key === "Pad")?.values, ["007", "7"]);
  assert.deepEqual(collarsWithPick(collars, "Pad=007").map((c) => c.hole_id), ["DH-23-001", "DH-23-003"]);
  assert.ok(collarTableFieldChoices(collars).includes("Planned_m"));
  const db = new SQL.Database();
  await buildTables(db, { collars });
  const cols = db.exec("PRAGMA table_info(collars)")[0].values.map((r) => r[1]);
  assert.deepEqual(cols.filter((c) => !["hole_id", "x", "y", "z", "azimuth", "dip", "length"].includes(c)).sort(), ["Area", "Pad", "Planned_m"]);
  assert.deepEqual(db.exec("SELECT hole_id, Pad, typeof(Pad), Planned_m FROM collars ORDER BY hole_id")[0].values,
    [["DH-23-001", "007", "text", 120.5], ["DH-23-002", "7", "text", null], ["DH-23-003", "007", "text", null], ["DH-23-004", null, "null", null]]);
  db.close();
});
