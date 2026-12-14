// TASKS.csv #4783 — a source column named like a calculated structure field (type, dipdir_grid, dipdir_true, strike_rhr…) never replaces it; it is kept as src_<name>. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./helpers/viteUrlLoader.mjs", import.meta.url);
import { structureGisAttributes } from "../src/lib/structureAttrs.js";
import { buildShapefileZip, parseShapefileZip } from "../src/lib/shapefile.js";
import { featuresToGeoJson } from "../src/lib/overlayExport.js";
const { buildGeoPackage, parseGeoPackage } = await import("../src/lib/gpkg.js");

const pick = { hole_id: "H1", depth: 12, value: "joint", dip: 45, azimuth: 120, type: "old", dipdir_grid: 999, dipdir_true: 222, strike_rhr: 90, Type: "Old2", note: "n" };
const want = { hole_id: "H1", depth: 12, type: "joint", dip: 45, dipdir_grid: 120, dipdir_true: 115, strike_rhr: 30 };
const kept = ["old", 999, 222, 90, "Old2", "n"];
const check = (a, label) => {
  for (const [k, v] of Object.entries(want)) assert.equal(a[k], v, `${label} ${k}`);
  const rest = Object.entries(a).filter(([k]) => !(k in want)).map(([, v]) => v);
  for (const v of kept) assert.ok(rest.includes(v), `${label} keeps ${v}: ${JSON.stringify(a)}`);
};

test("#4783 the calculated fields stand; the source columns keep their own names with src_", () => {
  const a = structureGisAttributes(pick, 5);
  check(a, "attributes");
  assert.equal(a.src_type, "old");
  assert.equal(a.src_dipdir_grid, 999);
  assert.equal(new Set(Object.keys(a).map((k) => k.toLowerCase())).size, Object.keys(a).length, "no two names differ only by case");
});

test("#4783 with no convergence a source dipdir_true does not fill the blank", () => {
  const a = structureGisAttributes(pick, null);
  assert.equal(a.dipdir_true, null);
  assert.equal(a.src_dipdir_true, 222);
});

test("#4783 a source column already called src_type is not overwritten either", () => {
  const a = structureGisAttributes({ ...pick, src_type: "first" }, 5);
  assert.ok(Object.values(a).includes("first") && Object.values(a).includes("old"), JSON.stringify(a));
});

test("#4783 the written files carry both: GeoJSON, GeoPackage and shapefile", async () => {
  const layer = { features: [{ geometry: [[500000, 6000000, 100]], attributes: structureGisAttributes(pick, 5) }], geomType: "point" };
  const gj = featuresToGeoJson(layer, { toLonLat: (x, y) => [x / 1e5, y / 1e6] });
  check(JSON.parse(typeof gj === "string" ? gj : JSON.stringify(gj)).features[0].properties, "GeoJSON");
  const gp = await parseGeoPackage(await buildGeoPackage([{ name: "s", ...layer, epsg: 26910 }]));
  check(gp.layers[0].features[0].attributes, "GeoPackage");
  const shp = await parseShapefileZip(await buildShapefileZip({ ...layer, epsg: 26910 }));
  const sa = Object.values(shp.features[0].attributes).map(String);
  for (const v of ["joint", "120", "115", "30", ...kept.map(String)]) assert.ok(sa.includes(v), `shapefile ${v}: ${sa}`);
});
