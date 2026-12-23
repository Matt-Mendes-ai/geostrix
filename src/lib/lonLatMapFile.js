// TASKS.csv #4107 — a KML / KMZ / GPX / GeoJSON map file as map layers (one per geometry kind), the readers the Geological Mapping > Geology map
// importer uses (#1106, #1247). The 3D view's import dialog offers "Add to Map layers" for such a file but its pipeline read only shapefiles,
// GeoPackages and zips there, so the button ended in "couldn't read — no rows found" for a KML that had just been read (found by the #4107
// every-action sweep). Every layer is in longitude / latitude (epsg 4326, lonLat: true): the builder reprojects it into the project CRS.
export const LONLAT_MAP_FILE = /\.(kml|kmz|gpx|geojson|json)$/i;
export const lonLatSourceName = (name) => String(name || "").replace(/\.(shp|zip|kml|kmz|gpx|geojson|json)$/i, "");

export async function lonLatMapLayers(file) {
  const n = String(file?.name || "").toLowerCase();
  let layers;
  if (/\.(gpx|geojson|json)$/.test(n)) {
    const { parseGPX, gpxToLayers, geojsonImportLayers, unknownCrsError } = await import("./gpxGeojson.js");
    const text = await file.text();
    layers = n.endsWith(".gpx") ? gpxToLayers(parseGPX(text)) : geojsonImportLayers(text); // with what was damaged: #5418
    if (layers.crsUnknown) throw unknownCrsError(layers.crsUnknown); // #5459
  } else {
    const { readKmlFile, kmlToMapLayers } = await import("./kml.js");
    const kml = await readKmlFile(file);
    layers = kmlToMapLayers(kml.features, kml); // with what was damaged: #5431
  }
  // declaredEpsg: what the file says its coordinates are in (4326 for KML and GPX; a GeoJSON may declare a metric CRS, or none) — sendToMapLayers
  // takes it where a shapefile has its .prj
  const out = layers.map((l) => ({ ...l, declaredEpsg: l.epsg, name: layers.length > 1 ? l.name : null }));
  return layers.damaged?.length ? Object.assign(out, { damaged: layers.damaged }) : out;
}
