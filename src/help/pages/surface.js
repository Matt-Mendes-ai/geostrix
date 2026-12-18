// TASKS.csv #1966 — Surface Geology pages of the offline help (see src/help/content.js for the page format)
// TASKS.csv #3899 (T8) — rewritten to the rule of plan_fable 3.2: short summaries and fields, the detail behind "More".
export default [
  {
    id: "geology-map",
    area: "Geological Mapping",
    title: "Geology map",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); #4355 / #4357 / #4468 / #4469 (the manual review): the walk-through is Mount Raymond (bundled, no download),
    // the two messages that stop a reader are cautions, the file types are one list, the rest of the messages are folded; a screenshot of a layer's controls waits for the screenshot field
    line: "Imports geology map layers, draped on the terrain and coloured by unit.",
    picture: { help: "lands", alt: "A geology map in the right coordinate system lands on the holes; a zone off, it lands far from them." }, // N3 (#3978): check where it lands
    shot: { src: "geological-mapping/geology-map-layer.webp", alt: "The Geology map pane on the Mount Raymond sample: the Map units (CGM 71) layer card with Drape on terrain, Opacity, Colour by MAP_UNIT, .qml (ringed 1) and Legend (ringed 2), beside the map draped in the view." }, // TASKS.csv #4332 — the manual's screenshot, from the bundled sample
    cautions: ["Nothing imported: check the Source CRS.", "No unit colours: select the .dbf or .DAT too."],
    instead: [{ text: "Strike and dip", to: "Outcrop structures", page: "outcrop-structures" }],
    keys: ["Import map layer…", "Colour by / .qml"],
    strip: ["Open Mount Raymond", "Check Colour by", "Untick a unit"],
    summary: "Imports geological map layers and drapes them on the terrain, coloured by an attribute such as the unit code.",
    more: "Each layer has its own box with its colours, legend, opacity and drape. Web map services (WMS / WFS) are under Maps > Web layers, claim outlines under Maps > Claims. To carry the map underground, press Model it on the ribbon (3D Modelling > Model from map).",
    notFor: [],
    fields: [
      { name: "Import map layer…", gist: "select every part together", what: "Opens the file dialog; select every part of a layer together.", more: "Files to select together: .shp with .dbf, .prj and .cpg (or the .zip); .TAB with .MAP, .ID and .DAT; .MIF with .MID; a .gpkg (each table is its own layer); .kml; .geojson; .gpx. Add a .qml to style the layer. Features far from the project's holes and samples are left out, and the message says how many." },
      { name: "Source CRS", what: "The coordinate system of the imported files: the file's own, else the project's.", more: "A layer is reprojected into the project CRS. A wrong zone or datum shifts the map by hundreds of metres. Change it only when a shapefile has no .prj or a wrong one." },
      { name: "Choose what to import", what: "Shown when some tables do not belong on this map.", more: "Keep the ticks. Only the map layers for this area are ticked; reference grids, text labels, regional location maps and legends with no real position are not." },
      { name: "Drape on terrain / Elev.", what: "Lays the layer on the terrain, else flat at Elev.", more: "Drape whenever a terrain is loaded; otherwise type an elevation near the ground." },
      { name: "Opacity", what: "How see-through the layer is.", more: "A layer that covers the whole area (a property outline) starts nearly transparent with outlines on. Lower it to see holes, samples or another layer underneath." },
      { name: "Colour by / .qml", gist: "unit field, or style", what: "The attribute the colours follow; .qml applies a QGIS Categorized style.", more: "A .qml picked with the layer at import does the same. Colour by the unit code your legend uses. One colour per value." },
      { name: "Polygon outlines", what: "Draws polygon edges, so small units stay visible." },
      { name: "Width", what: "Thin, Normal, Thick or Heavier, for a line layer such as incrop lines.", more: "Kept with the layer and used on Layout. Lines in the 3D view stay one pixel wide." },
      { name: "Legend", what: "The layer's values with their counts; tick to show, swatch to recolour." },
      { name: "Show / hide, remove", what: "The eye shows or hides the layer; the delete button removes it from the project." },
    ],
    warnings: [
      { says: "geology.shp: none of its 412 features comes within reach of the project's holes and samples, so nothing was imported (check its CRS if it should).", do: "If it should overlap, set Source CRS and import again.", more: "Every feature lies far from the project's data, so the layer was left out." },
      { says: "geology.shp: 186 of its 412 features lie near the project; the rest, far from the holes and samples, were left out.", do: "Nothing, unless you need the regional picture.", more: "The layer was clipped to the area of the project's holes and samples. For the whole layer, import it into a project of that area." },
      { says: "geology.map: no .DAT selected — imported without attributes, so it can't be styled by unit / geology.shp: no matching .dbf selected — imported without attributes, so it can't be styled by unit", do: "Import again with the parts together: .TAB, .MAP, .ID and .DAT, or .shp, .dbf and .prj (or the .zip)." },
      { says: "geology.shp: no categorized style found (only QGIS \"Categorized\" styles are read).", do: "Save a Categorized style from QGIS, or use Colour by.", more: "The .qml holds another kind of style (graduated, rule-based, single symbol)." },
      { says: "A .qml styles an existing layer: use the .qml button on its card.", do: "Press .qml on the layer's box.", more: "Then pick the style." },
      { says: "2 attribute table(s) have no map objects, so they were not added: Assays, Lab certificates. Import them from the tab their data belongs to.", do: "Import them where their data belongs.", more: "For example samples or drillhole data." },
    ],
    howto: {
      sample: "Mount Raymond",
      steps: [
        "File > Open Sample Project > Mount Raymond (geological mapping, Yukon, no drillholes).",
        "Press Geological Mapping > Geology map.",
        "On Map units (CGM 71), read Colour by: MAP_UNIT.",
        "Untick one unit in the Legend: it disappears from the map.",
        "Press the eye on Contacts (CGM 71) to show it.",
        "For your own map, press Import map layer…, then select the .shp with its .dbf and .prj. The layer lands on your holes; if it lands far away, set Source CRS.",
      ],
    },
    related: ["outcrop-structures", "model-from-map", "web-layers"],
  },
  {
    id: "outcrop-structures",
    area: "Geological Mapping",
    title: "Outcrop structures",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); #4355 / #4358 / #4359 / #4470 / #4471 (the manual review): the symbol and the right-hand rule are drawn, the three norths
    // are printed under the North setting, the file's columns are one list, the walk-through is Mount Raymond (bundled) and ends on the Stereonet
    line: "Imports outcrop measurements and draws each as its map symbol on the ground.",
    picture: { diagram: "strikeDipSymbol", alt: "The strike-and-dip symbol: a strike line, a dip tick at right angles and the dip number; beside it the right-hand rule, a quarter-turn clockwise from the strike direction to the dip direction." },
    figure: { help: "norths", alt: "Grid, true and magnetic north on a map, with the angles between them." },
    cautions: ["Compass readings are magnetic: set North and the date."],
    instead: [{ text: "Oriented core", to: "Drillhole data", page: "import-drillholes" }],
    keys: ["Import structure measurements…", "North / Measured on", "Symbol size"],
    strip: ["Open Mount Raymond", "Read counts", "Open Stereonet"],
    summary: "Imports outcrop structure measurements from a CSV, an .xlsx or a MapInfo point table and draws each as its USGS (FGDC) map symbol on the ground.",
    more: "Each symbol is a strike line, a dip tick and the dip number, one symbol per structure type (changeable in the set's list), coloured by type: fault, bedding, foliation, cleavage, contact, vein, joint. The sets feed the stereonet and 3D Modelling's Model from map. For your own file: press Template CSV, fill it in a spreadsheet, press Import structure measurements…, check the columns, set North to what the crew read, and press Import. Add a measurement types one in.",
    notFor: [],
    fields: [
      { name: "Import structure measurements…", gist: "one row each", what: "Reads a CSV, an .xlsx, or a MapInfo .TAB or .MIF of points.", more: "How to choose: One row per measurement, plain azimuths. A .TAB comes with its .MAP, .ID and .DAT, a .MIF with its .MID. A MapInfo table's point positions become the easting and northing." },
      { name: "Your file needs:", what: "Easting and Northing; Dip (0 to 90); and a Dip direction, or a Strike with a convention. Optional: Type, Station, Elevation, Dip quadrant, Area / zone, Comments.", more: "How to choose: Check each column's match; (none) leaves a column out. A Dip quadrant (N, NE, E…) settles a row's direction by itself." },
      { name: "Strike convention", what: "For rows with a strike and no dip direction: Right-hand rule (dip direction = strike + 90°) or Left-hand rule (dip direction = strike − 90°).", more: "How to choose: Right-hand rule unless your crew used the other. With both a strike and a dip direction not 90° apart, the dip direction is used." },
      { name: "Source CRS", what: "The coordinate system of the file's easting and northing.", more: "A zone or datum mix-up moves points by hundreds of metres. Grid dip directions are turned with the grid. Set it to what the GPS recorded. It is reprojected into the project CRS." },
      { name: "North / Measured on", gist: "the crew's reading", what: "Which north the dips and strikes were measured from: Grid, True or Magnetic (compass).", more: "How to choose: Use what the crew read. A compass reads magnetic north unless its declination was set. Magnetic needs the date the measurements were taken, for the declination. Declination can be over ten degrees: enough to turn every symbol. Dips and strikes are turned to grid north at import." },
      { name: "Symbol size", gist: "strike line, metres", what: "The length of each symbol's strike line in metres.", more: "How to choose: Big enough to read without symbols overlapping. The rest of the symbol scales with it." },
      { name: "Line thickness", what: "The width of the symbols' lines, as a multiple of the USGS standard (× 1).", more: "How to choose: It applies in the 3D view, the Google Earth icons, the legends and the Layout. Raise it for a printed map." },
      { name: "Sit every measurement on the terrain", what: "Places every symbol on the terrain; off, rows with an elevation use it.", more: "How to choose: Keep it on unless the elevations were surveyed. Handheld GPS elevations are often tens of metres off." },
      { name: "Export…", what: "Writes the set as GeoPackage, KML (Google Earth) or CSV.", more: "How to choose: KML for a phone field check; GeoPackage for QGIS. Dip, dip direction and right-hand-rule strike are written in grid and true north." },
    ],
    warnings: [
      { says: "Pick at least easting, northing, dip, and either dip direction or strike.", do: "Match the missing columns.", more: "The same mistake shows as No rows had usable coordinates and dip (check the number format; quadrant bearings and text in a dip direction are not read), as Skipped 6 row(s): no azimuth or dip (fix those rows in the source and import again), and, for a MapInfo table, as Select the .TAB together with its .MAP, .ID and .DAT files." },
      { says: "14 dip direction(s) derived from strike by the right-hand rule.", do: "Check your strikes follow the right-hand rule.", more: "Those rows had a strike but no dip direction. If not, the dips face the wrong way." },
      { says: "7 row(s) have a strike and dip direction not 90° apart: the dip direction was used. …", do: "Check those rows in the notebook for left-hand-rule strikes." },
      { says: "Enter the date the measurements were taken — the magnetic declination depends on it.", do: "Type the date under Measured on." },
      { says: "The project has no coordinate system yet, so true / magnetic north can't be converted to grid north. Choose the project CRS first.", do: "Set the project CRS, then import again." },
    ],
    howto: {
      sample: "Mount Raymond",
      steps: [
        "File > Open Sample Project > Mount Raymond (geological mapping, Yukon, no drillholes).",
        "Press Geological Mapping > Outcrop structures.",
        "On Planar measurements (CGM 71), read the counts by type (119 measurements, mostly bedding).",
        "Raise Symbol size until the symbols read on the map.",
        "Switch to All tools and press Stereonet: the poles to bedding plot as a girdle across the fold.",
      ],
    },
    related: ["geology-map", "model-from-map", "structural-modelling", "web-layers"],
  },
];
