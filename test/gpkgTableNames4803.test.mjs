// TASKS.csv #4803 — two layers whose names clean to the same table name ('A B', 'A-B') failed the whole GeoPackage export
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import initSqlJs from "sql.js";
register("./helpers/viteUrlLoader.mjs", import.meta.url);
const { buildGeoPackage, parseGeoPackage } = await import("../src/lib/gpkg.js");

const long = "x".repeat(70);
const NAMES = ["A B", "A-B", "a b", "A B", `${long}1`, `${long}2`, "gpkg contents"];

test("#4803 every layer is written under its own table and comes back; the labels are kept", async () => {
  const layers = NAMES.map((name, i) => ({ name, features: [{ geometry: [[i, i, 0]], attributes: { n: i } }], geomType: "point", epsg: 26910 }));
  const bytes = await buildGeoPackage(layers);
  const back = (await parseGeoPackage(bytes)).layers;
  assert.deepEqual(back.map((l) => l.features[0].attributes.n).sort(), NAMES.map((_, i) => i));
  assert.equal(new Set(back.map((l) => l.name.toLowerCase())).size, NAMES.length);
  assert.ok(back.every((l) => l.name.length <= 60));
  const db = new (await initSqlJs()).Database(bytes);
  const rows = db.exec("SELECT identifier FROM gpkg_contents ORDER BY rowid;")[0].values.map((r) => r[0]);
  db.close();
  assert.deepEqual(rows, ["A B", "A-B", "a b", "A B (2)", `${long}1`, `${long}2`, "gpkg contents"]);
});
