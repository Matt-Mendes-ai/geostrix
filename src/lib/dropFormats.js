// TASKS.csv #5652 — the files a drop on the 3D View takes, in one place: handleDrop (modules/viewer/importPipelineImpl.js) and the New Project
// window's "What is this?" (lib/startChecklist.js) read the same list, which had fallen behind (GPX, GeoJSON, OMF and .dtm were asked about).
export const DROP_TABLE = /\.(csv|tsv|zip|gpkg|shp|kml|kmz|xlsx|las)$/i; // queued as tables / shapes
export const DROP_DIRECT = /\.(tiff?|gxf|grd|ers|dxf|obj|ts|gp|pl|str|dtm)$/i; // grids, CAD lines and solids
export const DROP_LONLAT = /\.(gpx|geojson)$/i; // map layers
// everything handleDrop reads, hands to its tab or names with advice, and the side files that travel with them
export const DROP_KNOWN = /\.(csv|tsv|zip|gpkg|shp|shx|dbf|prj|cpg|qix|sbn|sbx|qml|kml|kmz|xlsx|las|laz|ply|tiff?|tfw|tifw|tiffw|wld|aux|xml|gxf|grd|gi|ers|dxf|obj|ts|gp|gpx|geojson|omf|pl|str|dtm|vo|vs|msh|mesh|chg|con|mod|den|sus|res|sen|inv|edi|xyz|tab|map|id|dat|ind|dfn)$/i;
// TASKS.csv #5999 — a table's columns set apart by tabs, commas, semicolons or spaces, whatever the file is called. A .txt can be anything, so it is a table when
// its first lines read as one (lib/textTableSniff.js); the reader finds the separator, as in a .csv. -> the .txt files that are tables
export const DELIMITED = /\.(csv|tsv|txt)$/i, TEXT_FILE = /\.txt$/i;
export async function textTables(files) {
  const out = new Set(), texts = Array.from(files || []).filter((f) => TEXT_FILE.test(f?.name || "") && typeof f.slice === "function");
  if (!texts.length) return out;
  const [{ decodeTableBytes, spaceTableToTabs }, { isDelimitedTable }] = await Promise.all([import("./tabular.js"), import("./textTableSniff.js")]);
  for (const f of texts) {
    try {
      let { text } = decodeTableBytes(new Uint8Array(await f.slice(0, 64000).arrayBuffer()));
      if (f.size > 64000) text = text.slice(0, text.lastIndexOf("\n") + 1); // the line the read cut
      if (isDelimitedTable(text) || (!text.includes("\u0000") && spaceTableToTabs(text) != null)) out.add(f);
    } catch { /* unreadable: said where it is dropped, as before */ }
  }
  return out;
}
