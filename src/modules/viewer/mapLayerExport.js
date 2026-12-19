// TASKS.csv #5246 — one map layer out as Shapefile / GeoPackage / DXF / KML / GeoJSON, with the writers of the viewer's own Map layers right-click
// (vectorExport.js) and the layer's features as lib/overlayExport.js builds them. Loaded on the first export, like the writers.
import { EXPORT_FORMATS } from "../../lib/exportFormats.js";
import { mapLayerFeatures, mapLayerColorOf, explodeParts } from "../../lib/overlayExport.js";

export { EXPORT_FORMATS };

// ex: vectorExporters({ project, setNotices, buildVectorFeatures }); the layer is already built, so no feature builder is needed
export async function exportMapLayer(layer, format, ex) {
  const label = layer.name, built = mapLayerFeatures(layer);
  if (format === "shp") return ex.exportVectorShapefile(null, null, label, built);
  if (format === "gpkg") return ex.exportVectorGeoPackage(null, null, label, built);
  if (format === "dxf") return ex.exportVectorDXF(null, null, label, explodeParts(built));
  if (format === "geojson") return ex.exportVectorKML(label, built, {}, "geojson");
  return ex.exportVectorKML(label, built, { colorOf: mapLayerColorOf(layer), nameOf: (f) => String(f.attributes?.[layer.styleField] ?? layer.name) });
}
