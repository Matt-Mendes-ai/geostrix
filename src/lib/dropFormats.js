// TASKS.csv #5652 — the files a drop on the 3D View takes, in one place: handleDrop (modules/viewer/importPipelineImpl.js) and the New Project
// window's "What is this?" (lib/startChecklist.js) read the same list, which had fallen behind (GPX, GeoJSON, OMF and .dtm were asked about).
export const DROP_TABLE = /\.(csv|zip|gpkg|shp|kml|kmz|xlsx|las)$/i; // queued as tables / shapes
export const DROP_DIRECT = /\.(tiff?|gxf|grd|ers|dxf|obj|ts|gp|pl|str|dtm)$/i; // grids, CAD lines and solids
export const DROP_LONLAT = /\.(gpx|geojson)$/i; // map layers
// everything handleDrop reads, hands to its tab or names with advice, and the side files that travel with them
export const DROP_KNOWN = /\.(csv|zip|gpkg|shp|shx|dbf|prj|cpg|qix|sbn|sbx|qml|kml|kmz|xlsx|las|laz|ply|tiff?|tfw|tifw|tiffw|wld|aux|xml|gxf|grd|gi|ers|dxf|obj|ts|gp|gpx|geojson|omf|pl|str|dtm|vo|vs|msh|mesh|chg|con|mod|den|sus|res|sen|inv|edi|xyz|tab|map|id|dat|ind|dfn)$/i;
