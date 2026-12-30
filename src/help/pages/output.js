// Getting work out of GeoStrix and keeping it: the export formats and what each carries, and saving, autosave, recovery, Undo and the language switch, written from the notes the app
// itself carries (see src/help/content.js for the page format).
// TASKS.csv #3899 (T4) — rewritten to the rule of plan_fable 3.2: short summaries and fields, the detail behind "More".
export default [
  {
    id: "export-formats",
    area: "Getting started",
    title: "Export", // TASKS.csv #4337 / #4338 — the table says which export for which program; the per-format detail is folded
    // TASKS.csv #3979 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Which export for which program, and what each file holds.",
    picture: { diagram: "exportTable", alt: "A table: the program you are going to, the export to use, where to find it, what it holds and what it leaves out." },
    cautions: ["OMF and .geoh5 carry no coordinate system: tell the other program."],
    instead: [{ text: "Layout pages, settings", to: "Save Project", page: "save-recovery" }],
    strip: ["Open Macpass", "Export tables", "Read provenance.txt", "Export OMF", "Read the message"],
    summary: "Drillhole tables (CSV), OMF, GeoPackage, Shapefile, DXF, GOCAD, KMZ, .geoh5 and PDF: each holds what its row in the table says.",
    when: "When the work continues in another program, or a colleague needs the data rather than a picture.", needs: "The project open, with the layers to send. Which format fits depends on the program: see the table.", // TASKS.csv #5215 — the learning paths: when to use it, what it needs, what you get
    result: "A file the other program reads. Check how its rows and coordinates came out before you rely on it.",
    more: "A generated surface goes out from its own row in 3D Modelling > Model (press it, then Export): OBJ, DXF, glTF, VTK, OMF or TSurf; each file carries a stamp naming the tool, its version and the settings used. Block models have their own export (OMF for Leapfrog, Micromine and Datamine; the UBC mesh and model for UBC and SimPEG). Every table writes a downward dip as negative (negative = down) and azimuths as grid bearings: if the other program reads positive-down, flip the sign there. OMF and .geoh5 carry no coordinate system.\n\nThe Project report button lists what is loaded and, once there are any, the geological and grade models and the planned holes: what each model was made from, its own checks (Not checked where none was run) and where it stops; where each hole came from and your reason for it. It gives no volumes, tonnes or mean grades: it is not a resource estimate. What to read first is amber: fewer than half the blocks between holes, a mean 10 % or more off the nearest neighbour's, half the blocks or more far from samples, a hole with no block along it, a cap that takes 10 % or more of the metal, or a planned hole whose model or place changed or whose score is tied. Not recorded means that the model or hole was made before GeoStrix kept that figure. A model run again shows its last run only; geophysical inversions are only counted, and pits are not listed. Export report (CSV) writes it all.\n\nAdd to Layout puts the report on a new page, as a copy. When a model or a planned hole changes later, the table's panel and Export say that the report is out of date. Make it again puts today's report in the same pages: titles and texts you typed, tables you moved and everything you added stay, and one Ctrl+Z brings the old report back.",
    notFor: [],
    fields: [
      { name: "Export all drillhole tables (.zip of CSV)…", gist: "every table, as CSV", what: "One CSV per table (collars, survey, each log, assays) and provenance.txt.", more: "How to choose: The way into Leapfrog, Micromine, Datamine or a database; read provenance.txt before mapping columns. collars.csv has an epsg column and the hole's own fields; assays.csv has one column per element with its unit in the name; provenance.txt gives the tool, version, date, coordinate system and dip convention. Row 1 is the column names." },
      { name: "Export CSV table (imports back)…", what: "One table of a layer, in the shape GeoStrix imports: right-click the layer in the sidebar, then Export.", more: "How to choose: For one table, or to move a table between projects." },
      { name: "Export Shapefile (.zip) / Export GeoPackage (.gpkg)", gist: "GIS programs", what: "The layer as GIS features, its fields as columns, with its coordinate system.", more: "How to choose: GeoPackage when field names are long: a Shapefile cuts them at ten characters." },
      { name: "Export DXF (.dxf) / Export GOCAD (.vs / .pl)", what: "Hole traces and surfaces as geometry only; the coordinate system is in a comment line.", more: "How to choose: For a CAD or modelling program that wants geometry." },
      { name: "File > Export Project as KMZ…", gist: "Google Earth", what: "The whole project for Google Earth, in folders, with its colours and classes.", choose: "To show the drilling to someone with only Google Earth; needs a coordinate system, not a local grid.", more: "Collars and traces sit at their elevation, underground; every layer with a map position is included." },
      { name: "File > Export Project as Geoscience ANALYST (.geoh5)…", what: "Drillholes, surfaces, points and block models in a geoh5 file; no coordinate system.", choose: "Check one hole against StrixViewer before you rely on it.", more: "The same fields as OMF; numbers keep 7 digits. Extra text stops at 150 MB: the message names what was left out." },
      { name: "File > Export Project as OMF (.omf)…", gist: "Leapfrog, Micromine, Datamine", what: "Open Mining Format, the file Leapfrog, Micromine and Datamine exchange.", more: "Everything at once. Drillholes as two line sets (paths with depths; intervals with assays and codes). Readings, collars, samples, map lines and points with all their fields; surfaces and block models. Samples with no place go in a CSV beside the file. The hole id is on every vertex, interval and collar. The description gives the coordinate system and data credit. Check one hole's name and one assay against StrixViewer." },
      { name: "File > Export PDF…", what: "The Layout pages as a vector PDF, each at its paper size." },
    ],
    warnings: [
      { says: "The file names no coordinate system; it is (the project's coordinate system).", do: "Set that coordinate system in the other program." },
      { says: "Log rows with no depth or collar: n.", do: "They are not in the file: correct their depths or hole ids, or export the CSV tables too." },
      { says: "Samples with no depth or collar: n, in (the file).", do: "Standards and blanks, as a rule: they are in that CSV, beside the export." },
      { says: "Nothing to write: no drillholes, points, lines, surfaces or block models.", do: "Import or build one of them first." },
    ],
    howto: {
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon.",
        "StrixViewer > Export > Export all drillhole tables (.zip of CSV)…",
        "Open the zip and read provenance.txt.",
        "File > Export Project as OMF (.omf)…",
        "Read the message: it lists what was saved and the coordinate system to set in the other program.",
      ],
    },
    related: ["save-recovery", "layout", "omf", "import-drillholes"],
  },
  {
    id: "save-recovery",
    area: "Getting started",
    title: "Save and undo", // TASKS.csv #4436 — the Language setting moved to Using GeoStrix Help; the cautions are no longer said twice
    // TASKS.csv #3979 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Save keeps your work; autosave keeps a crash copy; Ctrl+Z undoes.",
    picture: { help: "save", alt: "A file for the saved project, a clock for the autosave copy, and an arrow for undo." },
    shot: { src: "getting-started/save-recovery-banner.webp", alt: "The banner across the top of the window after a crash: Recovered unsaved work from a previous session, with Restore (ringed 1) and Discard… (ringed 2)." }, // TASKS.csv #4332 — the manual's screenshot, from the bundled sample
    cautions: ["Autosave is a crash copy, not a saved project.", "Undo does not cover rasters, terrain or a deleted block model.", "Database passwords are never saved with a project."],
    keys: ["Save Project / Save Project As…", "Recovered unsaved work", "Undo and Redo"],
    summary: "Autosave writes a recovery copy every 60 seconds while work has changed; Save Project writes your own file.",
    more: "The status bar says when the last autosave ran; after a crash the next start offers to restore it.",
    notFor: [],
    fields: [
      { name: "Save Project / Save Project As…", gist: "Ctrl+S writes the project file", what: "Ctrl+S writes the project (.geostrix.json); Save As… writes a copy under a new name.", more: "How to choose: Save to a backed-up folder, and before a long calculation. The project file holds the data, the models, the Layout pages and the project's settings." },
      { name: "Autosave", what: "Every 60 seconds, when work has changed, a recovery copy is written on this computer.", more: "How to choose: For a crash or a power cut, not instead of saving. The status bar shows Autosaved with the time, cleared when you save. While a recovery banner waits for an answer, the older copy is kept and new work is written beside it." },
      { name: "Recovered unsaved work", gist: "after a crash: Restore, then Save As", what: "After a crash, a banner offers Restore (opens it, unsaved) or Discard….", more: "How to choose: Restore, save it under a new name, then compare before discarding anything." },
      { name: "Undo and Redo", gist: "Ctrl+Z, Ctrl+Shift+Z", what: "Ctrl+Z and Ctrl+Shift+Z undo and redo edits to the data and interpretation.", more: "How to choose: Save before deleting a block model you may want back. Undo covers collars, surveys, logs, assays, surface samples, sections, planned holes, explicit surfaces, map layers, interpretation lines and Layout pages, and model surfaces added or deleted. Undoing the Delete of an interpretation brings back its block models too. It does not cover other block models, rasters, terrain, section images, geophysics surveys, structure sets or domains, nor how things look (colours, checked holes, shown layers). In a text box, Ctrl+Z undoes the typing first. Undo starts again when a project is reopened." },
    ],
    warnings: [
      { says: "Recovered unsaved work from a previous session — \"name\" (autosaved when).", do: "Restore, then Save Project As… under a new name; discard only after checking." },
      { says: "Undo history is cleared.", means: "A project-wide change (a new coordinate system) cannot be undone step by step.", do: "Save a copy before such a change." },
    ],
    howto: {
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon.",
        "In the sidebar, right-click Collars > Inspect / edit table…",
        "Change one hole's elevation and close the table.",
        "Wait for Autosaved with the time on the status bar (up to a minute).",
        "Ctrl+Z takes the edit back; Ctrl+Shift+Z brings it again.",
        "File > Save Project As… and give it a name; the Autosaved note clears.",
      ],
    },
    related: ["export-formats", "first-project", "layout"],
  },
  {
    // TASKS.csv #4348 / #4455 (the manual review): the gridding of surface samples, moved off Import assays; the method advice is in the More fold
    id: "grid-element",
    area: "Geochem",
    title: "Grid an element",
    line: "Surface samples to a coloured grid you can map.",
    picture: { drop: ["grid"], alt: "A grid coloured by an element's value." },
    cautions: ["A grid is a guess between samples."],
    instead: [{ text: "Per hole", to: "Plan view", page: "maps-plan-view" }],
    keys: ["Element", "Method"],
    summary: "Interpolates one element of the surface samples onto a regular grid, saved as a raster you can map and view.",
    more: "Trace elements are lognormal, so log10 is the default for ppm and ppb. IDW leaves rings around a lone high value; minimum curvature is smooth but can overshoot (tension 1 does not); natural neighbour does not overshoot; the spline (Python engine) fits block medians and can overshoot. Blank fields take the sample spacing. The grid is in Maps > GeoTIFF / GXF and in StrixViewer.",
    notFor: [],
    fields: [
      { name: "Element", gist: "element, medium", what: "The element and the medium; under Fine-tune, whether to interpolate log10 of the values.", more: "How to choose: Log10 for ppm and ppb." },
      { name: "Method", gist: "method, size", what: "The method and the cell size; under Fine-tune, how far from a sample the grid is left blank.", more: "How to choose: IDW to start; blank beyond about two sample spacings. The samples used and the cells with a value stay under the button." },
    ],
    warnings: [],
    howto: { folded: true,
      sample: "any",
      steps: [
        "Import surface samples, then press Grid to raster… in the Geochem tab.",
        "Pick the element and the medium.",
        "Pick a method and press Grid to raster.",
      ],
    },
    related: ["import-surface-samples", "maps-plan-view"],
  },
];
