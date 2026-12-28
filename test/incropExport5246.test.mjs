// TASKS.csv #5246 (Matt, 2026-12-18) — incrop lines exported (DXF / shapefile / GPKG / KML / GeoJSON) from the layer's card in Geological Mapping and from the
// Strat. stack result in 3D Modelling, with the exporter the StrixViewer Map layers right-click already uses. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { incropLayer, latestIncrop } from "../src/lib/incropLines.js";
import { EXPORT_FORMATS, exportMapLayer } from "../src/modules/viewer/mapLayerExport.js";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #5945: with the layer list

const src = (p) => readFileSync(new URL("../src/" + p, import.meta.url), "utf8");
const line = (y) => Array.from({ length: 5 }, (_, k) => [520000 + 40 * k, y, 280]);
const layer = { ...incropLayer([{ unit: "Top of SA", color: "#7a2e2e", lines: [line(6250000)] }, { unit: "Top of SB", color: "#1f5f8b", lines: [line(6250070)] }], { name: "Incrop lines (SA, SB)" }), id: "m1" };

const spy = () => {
  const calls = [];
  const rec = (name) => async (...a) => { calls.push([name, ...a]); };
  return { calls, ex: { exportVectorShapefile: rec("shp"), exportVectorGeoPackage: rec("gpkg"), exportVectorDXF: rec("dxf"), exportVectorKML: rec("kml") } };
};

test("#5246 five formats, in the order the menus list them", () => {
  assert.deepEqual(EXPORT_FORMATS.map((f) => f[0]), ["shp", "gpkg", "dxf", "kml", "geojson"]);
});

test("#5246 each format calls the viewer's own writer with the layer's features", async () => {
  for (const [fmt, name] of [["shp", "shp"], ["gpkg", "gpkg"], ["dxf", "dxf"], ["kml", "kml"], ["geojson", "kml"]]) {
    const { calls, ex } = spy();
    await exportMapLayer(layer, fmt, ex);
    assert.equal(calls.length, 1, fmt);
    const c = calls[0];
    assert.equal(c[0], name, fmt);
    const built = name === "kml" ? c[2] : c[4];
    assert.equal(built.geomType, "polyline", fmt);
    assert.equal(built.features.length, 2, fmt + ": one feature per unit's line");
    assert.equal(name === "kml" ? c[1] : c[3], "Incrop lines (SA, SB)", fmt + ": the layer's name");
  }
  const { calls, ex } = spy();
  await exportMapLayer(layer, "geojson", ex);
  assert.equal(calls[0][4], "geojson");
  const k = spy(); await exportMapLayer(layer, "kml", k.ex);
  assert.equal(typeof k.calls[0][3].colorOf, "function", "KML keeps the unit colours");
  assert.equal(k.calls[0][3].colorOf(k.calls[0][2].features[0]), "#7a2e2e");
});

test("#5246 latestIncrop: the newest incrop layer, nothing for other layers", () => {
  const other = { id: "x", name: "Geology", geomType: "polygon" };
  assert.equal(latestIncrop([other]), null);
  assert.equal(latestIncrop([layer, other])?.id, "m1");
  assert.equal(latestIncrop([layer, { ...layer, id: "m2" }, other])?.id, "m2");
  assert.equal(latestIncrop(undefined), null);
});

test("#5246 wiring: the layer card and the Strat. stack result both offer it; one shared control", () => {
  const card = src("components/SurfaceMappingPanel.jsx"), stack = src("modules/viewer/panes/StackPane.jsx"), sel = src("components/LayerExportSelect.jsx");
  assert.match(card, /<ExportFormats run=\{\(format\) => exportLayer\(\{ layer: l, project,/); // a square with the formats under it (#5779)
  assert.match(card, /INCROP_TOOL/);
  assert.match(stack, /<LayerExportSelect[^>]*layer=\{/);
  assert.match(stack, /latestIncrop\(mapLayers\)/);
  assert.match(sel, /exportMapLayer/);
  assert.match(sel, /vectorExporters/);
  assert.match(viewerSource(), /mapLayerExport\.js|mapLayerFeatures/); // the right-click is unchanged
});
