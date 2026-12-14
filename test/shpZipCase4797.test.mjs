// TASKS.csv #4797 — a shapefile zip whose sidecars are spelled in another case (EXPORT.DBF beside export.shp) keeps its attributes and CRS.
import test from "node:test";
import assert from "node:assert/strict";
import { buildZip, buildShapefileZip, parseShapefileZip, readZipEntries } from "../src/lib/shapefile.js";

const source = buildShapefileZip({ epsg: 3156, baseName: "export", geomType: "point", features: [{ geometry: [[500000, 6000000]], attributes: { NAME: "Québec" } }] });
const renamed = async (name) => { const e = await readZipEntries(source); return buildZip(Object.entries(e).map(([n, data]) => ({ name: name(n), data }))); };
const read = async (zip, layer) => { const r = await parseShapefileZip(zip, layer); return { r, name: r.features[0].attributes.NAME, crs: !!r.prjWkt }; };
const upperExt = (n) => n.replace(/\.[^.]+$/, (x) => x.toUpperCase());

test("uppercase sidecars, every name uppercase, mixed basenames, a nested folder", async () => {
  const cases = [
    (n) => (n.endsWith(".shp") ? n : n.toUpperCase()),
    (n) => n.toUpperCase(),
    (n) => (n.endsWith(".shp") ? "Export.shp" : n),
    (n) => `Data/Claims/${upperExt(n)}`,
  ];
  for (const c of cases) {
    const got = await read(await renamed(c));
    assert.deepEqual([got.name, got.crs], ["Québec", true], (await renamed(c)) && c.toString());
  }
});

test("layers whose names differ only by case each keep their own sidecars", async () => {
  const e = await readZipEntries(source);
  const other = buildShapefileZip({ epsg: 3156, baseName: "export", geomType: "point", features: [{ geometry: [[500001, 6000001]], attributes: { NAME: "second" } }] });
  const o = await readZipEntries(other);
  const zip = buildZip([...Object.entries(e).map(([n, data]) => ({ name: n, data })), ...Object.entries(o).map(([n, data]) => ({ name: n.replace("export", "EXPORT"), data }))]);
  assert.equal((await read(zip, "export")).name, "Québec");
  assert.equal((await read(zip, "EXPORT")).name, "second");
});

test("two sidecars that could both be the layer's are refused, not guessed", async () => {
  const e = await readZipEntries(source);
  const zip = buildZip([...Object.entries(e).filter(([n]) => !n.endsWith(".dbf")).map(([n, data]) => ({ name: n, data })), { name: "export.DBF", data: e["export.dbf"] }, { name: "Export.dbf", data: e["export.dbf"] }]);
  await assert.rejects(parseShapefileZip(zip), /export\.DBF.*Export\.dbf/);
});
