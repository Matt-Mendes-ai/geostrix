// TASKS.csv #1966 — Geophysics tab pages of the offline help (see src/help/content.js for the page format)
export default [
  // TASKS.csv #4419 — in the ribbon's order: Surveys, then Models, then Drillholes
  {
    id: "point-survey",
    area: "Geophysics",
    title: "Point survey (CSV / XYZ)",
    // TASKS.csv #3973 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Imports values measured at points and draws them in 3D.",
    // TASKS.csv #4407 — the first page of the area: which button opens which file, in place of the redirections every page repeated
    picture: { diagram: "geoWhichButton", alt: "A table: the kind of file you have, and the Geophysics button that opens it." },
    shot: [{ src: "geophysics/point-survey-card.webp", alt: "The Blake River survey's card with Fine-tune open: 1, its method, Gravity (Bouguer); 2, its units, mGal; 3, what z is." }, { src: "geophysics/point-survey-stations.webp", alt: "The Blake River gravity stations in StrixViewer, seen from above: one coloured dot per station." }, { src: "geophysics/point-survey-grid.webp", alt: "The Grid card with Fine-tune open: 1, Cell size; 2, Blank >; 3, Generate raster." }], // TASKS.csv #4414 — captured from a test Electron on the bundled sample
    figure: { help: "lands", alt: "In the right coordinate system a layer lands on the holes; in the wrong UTM zone it lands far away." }, // N3, beside Source CRS: TASKS.csv #3978
    cautions: ["Inverse distance (IDW): quick look, not for resource estimation."],
    instead: [{ text: "Block model", to: "Block models", page: "block-models" }, { text: "IP lines", to: "DC / IP", page: "dcip" }], // #4407: the table holds the rest
    keys: ["Source CRS", "Import CSV…", "Grid to raster (IDW, minimum curvature, spline)…"],
    strip: ["Open Osborne", "Point survey", "Generate raster", "Find in Maps"], // TASKS.csv #4403 — bundled: a point survey and its grid
    summary: "Imports magnetics, gravity, radiometrics, EM, IP or any value measured at points, from CSV or .xyz files, and draws it as coloured points in 3D.",
    when: "When readings measured at points need to be seen in 3D or gridded.", // TASKS.csv #5217 — the gravity lesson: when to use it, what it needs, what you get
    needs: "A CSV or .xyz file with x, y and a value. The Blake River sample has 7,810 gravity stations, a published Bouguer grid and no drillholes.",
    result: "Coloured points and, from Grid, a raster. With Blake River, compare your grid with the published one in 3D: they won't match exactly, because the method and settings differ.",
    more: "Each file becomes its own survey with a method, units and a meaning for z. From here a survey can be diurnally corrected on import, gridded to a raster, declustered (Voronoi), reduced (gravity) and handed to Mag / gravity inversion. A file with cell indices or cell-centre columns is a block model. IP or resistivity line readings with electrode positions go to DC resistivity / IP line. GeoStrix warns when most points sit well below the ground.",
    notFor: [ // TASKS.csv #4546: what the cautions and Use instead say is not said again here
      "Gridded data goes to Maps > GeoTIFF / GXF.",
      "A downhole log is not stations: import it with the drillholes.",
    ],
    fields: [
      { name: "Source CRS", gist: "the points' CRS", what: "The CRS these points' x/y are in.", more: "They are reprojected into the project CRS on import. How to choose: Set it for another zone or datum. Left on the default, they are taken as the project's (longitude / latitude columns as WGS 84); a GEM file's own header or a GPS file can also state it." },
      { name: "Import CSV…", gist: "x, y, value matched on headers", what: "Reads x, y, optional z and a value, matched on the header words.", more: "When it cannot tell which column is which, the column picker opens. Importing the same file again replaces its points. The import message lists the columns used and any other columns that looked like measurements. A file over 150 MB is read in pieces, keeping the columns and readings you choose. To try it: geophys_mag_survey.csv in the sample_data/synthetic_geophysics folder (synthetic, in GeoStrix's resources folder)." },
      { name: "Import survey .xyz (one or many)…", what: "Reads Geosoft-style line files through a column picker: X, Y, Value, optional Z.", more: "How to choose: One channel per import; a local grid needs its GPS file. It takes .xyz, .fld, .bse and .txt, a GOCAD .vs, or an ASEG-GDF2 .dfn with its .dat; of several files, each .vs and each pair opens in turn. Import the file again for another channel. A file with no header line (only numbers, three to twelve columns) opens with Column 1, 2 and 3 as X, Y and Z and a fourth as the value. Several files share one set of columns; GPS files (.txt, .gpx, .wpt) selected with them place surveys named like them (Load the GPS file…). Readings at X = 0, Y = 0 (no GPS fix) are left out." },
      { name: "Signal quality / Despike", what: "Leaves out low-quality GEM readings, and spikes far from their line neighbours' median.", more: "How to choose: Despike for walking or vehicle magnetics. Signal quality leaves out GEM readings under the drop under value (0-99): dropouts or spikes; the base-station reader already drops those under 50. Despike drops a reading over 6 MAD, at least 20 nT, from the median of its 11 line neighbours; a real anomaly over many readings stays." },
      { name: "Keep (several files)", what: "Keeps every reading or 1 in n; a short anomaly can be lost.", more: "Hundreds of thousands of readings slow the 3D view and swell the project; each choice shows the number of points it gives. Keep every reading if the computer copes." },
      { name: "Diurnal correction (base station)", what: "Corrects the readings with a base-station file of the same day, as a new \"<raw>_dc\" channel.", more: "How to choose: Accept a clock shift only if the clocks really differ. In the .xyz picker, when the file has a time column: choose the Raw reading and Time columns, then Load base-station file(s)… (GEM .tbl / .b, or time + nT text). The corrected channel is chosen as the Value, levelled to the base station's median. A base file from another day is refused. A clock shift is typical of UTC against local time." },
      { name: "Surveys loaded: Method…, units and what z means", what: "Each survey's entry in the list: Method, units and what z means.", more: "How to choose: Always set Method: the inversion reads it. Method and unit are guessed from the value column's name and marked assumed until you pick the method or type the unit. Methods include magnetics, gravity, radiometrics, EM, electrical and products such as reduced to pole or derivatives; Mag / gravity inversion will not invert a survey labelled gravity as magnetics, or the reverse. The z choice, from the survey report, is z is elevation, z is height above ground (radar altimeter), or no z; Convert heights to elevations (terrain + height) turns heights into elevations. Each card can also export its points, draw interpretation lines or be removed. The IP readings of a sample are drawn at the depth each one senses (half of its signal comes from above, in uniform ground); points in a project saved with version 0.2.45 or earlier stay deeper, at half the dipoles' separation: open the sample again. Your own points stay at the depth in your file." },
      { name: "Colours (legend)", what: "Colour ramp and range; by default the 2nd to 98th percentile.", more: "How to choose: Type a range to compare two surveys. The percentile range keeps a few extreme readings from washing out the map. With several surveys, each is coloured on its own range." },
      { name: "Spatial analysis (Voronoi / declustering)…", what: "Voronoi declustering: a naive and a declustered mean.", more: "How to choose: Uses every point loaded: load one survey. Each point's Voronoi cell area is its declustering weight. Use it to judge how clustered sampling biases a simple average." },
      { name: "Grid to raster (IDW, minimum curvature, spline)…", gist: "a coloured grid", what: "Grids one survey to a raster: inverse distance, minimum curvature or spline.", more: "How to choose: Cell a fraction of the line spacing; keep the suggested blank. Its settings are Cell size, Power, Survey, Blank > (m) and Colours. The grid keeps its values, so the raster filters work on it. A 3D cloud of points is gridded one elevation slice at a time (Slice z (m)). A finer cell adds no information. The suggested blanking distance fills between lines but not beyond the survey. Higher power keeps highs tighter around their stations." },
      { name: "Gravity reductions…", what: "Free-air and Bouguer anomalies from observed gravity, in the Python engine.", more: "How to choose: Terrain prisms when the terrain reaches past the stations. Every reading needs its elevation; 2,670 kg/m³ is the convention, the rocks' own density where known.\n\nOffered on a gravity survey, or on readings above 900,000 mGal. The free-air anomaly is the reading less normal gravity at the station's height; the Bouguer anomaly then takes off a flat plate or the loaded terrain. Each result is a new survey beside the readings. Heights above the ellipsoid make the free-air result the gravity disturbance." }, // #4413: no library names
    ],
    warnings: [
      { says: "\"grid_export.csv\" looks like a BLOCK MODEL (cell indices / centres), not a point survey. …", more: "… Import it under 3D Modelling → Block models → Import → CSV.", means: "Often a contractor's inversion, cell by cell." },
      { says: "\"big_survey.csv\" is 310 MB, about 4,100,000 readings: too big to read whole. …", more: "… Choose the columns and readings to keep below, then Import: it is read in pieces.", do: "Keep the suggested share of readings." },
      { says: "\"mag.csv\": couldn't tell which column is northing from the headers (Line, Lon, Lat, TMI). …", more: "… Pick the columns below, then Import.", means: "The headers did not name x, y or the value." },
      { says: "These look like downhole readings, not stations (82% over 10 m below the terrain, typically 45 m, up to 180 m): import them with the drillholes as a constraint.", means: "Most points sit well below the ground." },
      { says: "Local grid coordinates: unplaced, they land far from your other data. …", more: "… Place them with the survey's GPS file (stations named like \"9000N 4650E\"). Cut-grid station numbers, not UTM.", do: "Press Load the GPS file… first." },
      { says: "None of the rover times (09:10–11:42) fall inside the base recording. Nothing was corrected.", more: "Rover and base times do not overlap.", do: "Load the right day's base, or the suggested shift." },
    ],
    howto: { folded: true,
      sample: "Osborne magnetics",
      steps: [
        "File > Open Sample Project > Osborne magnetics.",
        "Geophysics > Point survey.",
        "Check the survey: Magnetics, nT.",
        "In Grid, press Generate raster.",
        "Find the raster in Maps > GeoTIFF / GXF.",
      ],
    },
    related: ["mag-grav-inversion", "terrain", "block-models", "dcip"],
  },
  // TASKS.csv #3400 — the Surveys ribbon's method buttons: a page for each kind of survey
  {
    id: "magnetics",
    area: "Geophysics",
    title: "Magnetic survey (CSV / XYZ)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Imports a magnetic survey: intrusions, faults, iron formation, alteration.",
    picture: { diagram: "geoMagProfile", alt: "Profile of a line: the chosen line's values along it, its neighbours faint, a spike that is noise and a step that is a levelling problem." }, // TASKS.csv #4603
    instead: [{ text: "Downhole susceptibility", to: "with the drillholes", page: "import-drillholes" }],
    keys: ["Import CSV… / Import survey .xyz (one or many)…", "Profile of a line…"],
    strip: ["Open Black Mountain", "Magnetics", "Line profile"], // TASKS.csv #4403 — a survey with lines
    summary: "Imports a magnetic survey as points: magnetite maps intrusions, faults, iron formation and magnetite-destroying alteration.",
    more: "Geophysics > Magnetics opens the Point survey importer set to magnetics; pyrrhotite is magnetic too. Reduction to the pole and the derivative filters work on a grid, in Maps. Inversion (under All tools) models the bodies under the map.", // TASKS.csv #4404; #4567: the rest said again what Point survey says
    notFor: [
      "Grids go in through Maps > GeoTIFF / GXF.",
    ],
    fields: [
      { name: "Import CSV… / Import survey .xyz (one or many)…", gist: "each file becomes a survey", what: "A CSV, or .xyz line files via the column picker; each file a survey.", more: "How to choose: Total field as Value. Import the file again for another channel." },
      { name: "Method (on the survey's entry)", what: "Magnetics (TMI: the total magnetic intensity), or the product the value column names (reduced to pole, a derivative, analytic signal, a gradient).", more: "Inversion reads it: check it first." },
      { name: "Profile of a line…", gist: "steps: levelling; spikes: noise", what: "A line's values against distance, neighbours faint.", more: "When the survey has a line column; tie lines are marked. A step between lines shows a levelling problem; spikes show noise." },
      { name: "Diurnal correction (base station)", gist: "base station removes daily drift", what: "With a time column: the base station's readings remove the field's daily drift.", more: "In the .xyz picker; for ground magnetics when a base station was run." },
    ],
    warnings: [],
    howto: { folded: true,
      sample: "Black Mountain",
      steps: [
        "File > Open Sample Project > Black Mountain.",
        "Geophysics > Magnetics.",
        "On the ground magnetics survey's entry, press Profile of a line… and pick a line.",
      ],
    },
    related: ["point-survey", "gravity", "geotiff-gxf", "mag-grav-inversion", "downhole-logs"], // TASKS.csv #4571: the grid's page; #4568: Gravity has the methods table
  },
  {
    id: "gravity",
    area: "Geophysics",
    title: "Gravity survey (CSV / XYZ)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Imports gravity stations: sulphide and mafic highs, felsic and basin lows.",
    picture: { diagram: "geoMethods", alt: "A table: what magnetics, gravity and radiometrics measure, what shows high and low, and their units." }, // TASKS.csv #4568: printed once, here; its own screenshots below (#4605)
    shot: [{ src: "geophysics/point-survey-stations.webp", alt: "The Blake River gravity stations in StrixViewer, seen from above: one coloured dot per station." }, { src: "geophysics/gravity-idw.webp", alt: "The raster that Generate raster made from the Blake River stations: blank where no station is near." }], // TASKS.csv #4605 — captured from a test Electron on the bundled sample
    cautions: ["Observed gravity is not an anomaly yet: reduce it."],
    keys: ["Import CSV… / Import survey .xyz (one or many)…", "Gravity reductions…"],
    strip: ["Open Blake River", "Gravity", "Generate raster", "Compare in Maps"], // TASKS.csv #4403
    summary: "Imports gravity stations as points: massive sulphide and mafic intrusions are highs; felsic intrusions and basins, lows.",
    more: "Geophysics > Gravity opens the Point survey importer set to gravity. Gravity follows the density of the rocks below: ultramafic intrusions are highs too, thick cover a low.", // TASKS.csv #4604
    notFor: [
      "Grids go in through Maps > GeoTIFF / GXF.",
    ],
    fields: [
      { name: "Import CSV… / Import survey .xyz (one or many)…", gist: "one station a row", what: "One station a row: x, y, elevation and the reading.", more: "How to choose: Keep the elevations: reductions and inversion need them." },
      { name: "Method (on the survey's entry)", what: "Gravity (Bouguer), unless the value column says free air or Gzz.", more: "How to choose: Set it from the survey report." },
      { name: "Gravity reductions…", gist: "free-air and Bouguer", what: "Free-air anomaly (observed less normal gravity) and Bouguer anomaly (less the Bouguer plate or the terrain's gravity), in the Python engine.", more: "How to choose: For observed gravity. Each result is a new survey beside the readings. A survey already labelled a Bouguer anomaly is not reduced again: that would remove the plate twice." },
    ],
    warnings: [],
    howto: { folded: true,
      sample: "Blake River gravity",
      steps: [
        "File > Open Sample Project > Blake River gravity.",
        "Geophysics > Gravity: the stations are a survey.",
        "In Grid, press Generate raster.",
        "In Maps > GeoTIFF / GXF, compare it with the published grid.",
      ],
    },
    related: ["point-survey", "geotiff-gxf", "mag-grav-inversion", "terrain"], // TASKS.csv #4571
  },
  {
    id: "radiometrics",
    area: "Geophysics",
    title: "Radiometric survey (CSV / XYZ)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Imports K, eTh, eU and total count, each a survey.",
    picture: { diagram: "geoRadioCover", alt: "A cross-section over the same rock: outcrop gives a strong signal, cover a weak one, water none; only the top 30 cm is read. Below it, the ternary image's colours: red K, green eTh, blue eU, white all three high, dark cover or water." }, // TASKS.csv #4607; #4606: the ternary image's colours
    cautions: ["A surface signal, not a rock map."],
    keys: ["Import each ticked channel as its own survey", "Also make the … ratio survey(s)"],
    summary: "Imports K, eTh, eU and total count, each a survey: potassium highs can mark potassic alteration; thorium and uranium, granites.",
    more: "Geophysics > Radiometrics opens the Point survey importer set to radiometrics. The counts come from the top 30 cm: potassic alteration shows as K highs (and high K / eTh); cover, water and wet ground absorb the gamma rays. In Maps, three grids make a K-eTh-eU ternary image.", // TASKS.csv #4606
    notFor: [
      "Grids go in through Maps > GeoTIFF / GXF.",
    ],
    fields: [
      { name: "Import each ticked channel as its own survey", gist: "one survey per channel", what: "Each radiometric channel in the .xyz becomes a survey, with its method and units.", more: "Leave out the raw windows: they are uncorrected." },
      { name: "Also make the … ratio survey(s)", gist: "K / eTh: alteration", what: "eU / eTh and K / eTh from the same stations.", more: "How to choose: K / eTh for alteration, eU / eTh for uranium." },
      { name: "Method (on the survey's entry)", what: "The channel's (K, eTh, eU or total count); total count when the column says nothing." },
    ],
    warnings: [],
    howto: { folded: true,
      sample: "your own radiometric .xyz (no sample has one)",
      steps: [
        "Geophysics > Radiometrics > Import survey .xyz (one or many)…, and pick your file.",
        "Tick K, eTh and eU (leave out the raw count windows), then Import.", // TASKS.csv #4606: four steps, ending on the ternary image, walked in the app; #4619: no Value to pick
        "In Grid, pick each of K, eTh and eU under Survey and press Generate raster.",
        "Maps > GeoTIFF / GXF > Filter: open Radiometric ternary image (K-eTh-eU)…, check the three grids and press Build the ternary image.",
      ],
    },
    related: ["point-survey", "gravity", "geotiff-gxf"], // TASKS.csv #4571, #4606: it ends in Maps; #4568: Gravity has the methods table
  },
  {
    id: "dcip",
    area: "Geophysics",
    title: "DC resistivity / IP line (2D, SimPEG)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    // #4558 — the three routes to 3D as a table; #4546 — a statement once (the cautions and the chips, not a third time); #4547 — no "pane"; #4600 — the app's own message
    line: "Inverts one DC resistivity / IP line to a 2D section placed on the map.",
    picture: { diagram: "geoDcipLine", alt: "A DC / IP line: the electrodes, the pseudosection of apparent values, and the inverted section with its depth of investigation; below it is not data." }, // TASKS.csv #4412
    figure: { diagram: "geoDcipTo3d", alt: "From lines to 3D: Merge needs two inverted lines and gives blocks between them, a guide, in seconds; 3D lines needs two placed lines, and 3D array a file of electrode coordinates, and each gives one 3D model and is heavy, so estimate first; there is no depth-of-investigation check in 3D." },
    cautions: ["One model of many that fit.", "Below the depth of investigation: extrapolated, not data.", "2.5D: the ground is assumed not to change across the line."],
    instead: [{ text: "Finished inversion", to: "Block models", page: "block-models" }],
    keys: ["Import line (CSV / .dat)…", "Load the line stations (GPS / station file)… / Point 1, Point 2", "Resistivity ± %, floor / Chargeability ± %, floor mV/V"],
    strip: ["Open Black Mountain", "IP / Resistivity", "Pick a line", "Invert"], // TASKS.csv #4403, #4559 — a bundled sample with placed lines
    summary: "Inverts one DC resistivity / IP line to a 2D section, placed on the map, with block models along it. Each section is one model of many that fit.",
    more: "SimPEG, an open-source inversion library, runs in GeoStrix's Python engine; the section is of resistivity and, when the file has it, chargeability. The line is placed from its GPS / station file or from two points. Merge lines, 3D arrays holds three 3D routes (the table above); a 3D IP file goes to 3D array. Plot points need the line's .IPG reading file; an equatorial dipole-dipole Res2DInv file cannot be placed yet.", // #4411: the file rules cut to two
    notFor: [
      "Plot points without electrode positions, IP values at map points and gridded maps are not line readings: they cannot be inverted.",
    ],
    fields: [
      { name: "Import line (CSV / .dat)…", gist: "CSV, .dat or Res2DInv", what: "A CSV or text table, a TDIP .dat / .ipg, a Res2DInv .dat, a UBC-2D file, a TS2DIP .ipd, a SMARTem TIP file, or a Zonge .gdd / .avg. GPS (.gpx, .wpt) and Zonge .stn files picked with them place the lines.", more: "How to choose: Check one line first, then import the survey with its GPS file. In a TDIP file '*' marks an electrode at infinity. Selecting several line files at once with the survey's GPS file keeps them all in the project, each placed from the GPS stations named like it." },
      { name: "Column mapping", what: "A, B, M, N, apparent resistivity, chargeability and error, guessed from headers; the pseudosection plots apparent values.", more: "How to choose: Leave B or N on (none — pole) for pole arrays. A, B, M and N are distances along the line in metres. Chargeability (mV/V) and Reading error are optional. With an error column, a \"… column is\" choice says what it measures; it is used as a per-reading floor only once chosen: each uncertainty is your percent plus the larger of your floor and the file's error. Check the receiver's manual for this column." },
      { name: "Lines in this project / Keep line in project", what: "Stores the readings, placement and settings in the project, to re-invert without the file.", more: "Keep each line once it is placed, so 3D lines and Merge can use it. A line is kept automatically when you invert it, with its last inverted section. The bin button removes one, with its result." },
      { name: "Load the line stations (GPS / station file)… / Point 1, Point 2", gist: "GPS file or two points", what: "Places the line from GPS waypoints or a station table, or from two typed points.", more: "How to choose: Prefer the GPS file; check the Line placed azimuth. GPS waypoints are named like '8575E 750N'; a table gives station, X, Y and optional elevation. A station file gives a best-fit line, its chaining scale and a ground profile from the station elevations. Point 1 and Point 2 are each a position in the file's distances and its coordinates in the project CRS; they start filled with the first and last electrode." },
      { name: "Positions are / Chaining scale / Flat ground (m)", what: "Whether the file's distances are horizontal or chained along the slope.", more: "How to choose: Slope for a line chained over steep terrain. Chained along a slope, distances exceed the horizontal (cos 30° = 0.87); they are converted with the stations or terrain. Chaining scale: ground metres per metre of the file's distances (from a station fit; blank = 1); it moves the 3D section only, and the inversion uses the file's distances. Flat ground is the elevation used when there are no station elevations and no terrain under the line." },
      { name: "Cell / depth (m)", what: "Horizontal cell: half the smallest electrode spacing. Depth: 0.3 × the widest array.", choose: "Cells below the depth of investigation are extrapolated.", more: "Vertical cells are half the horizontal size, and the depth is at most a quarter of the line. Both are filled when a file is read, and a note offers a deeper model when the data plot deeper. Deepen it only to see what lies below the depth of investigation; a deeper model takes longer." },
      { name: "Resistivity ± %, floor / Chargeability ± %, floor mV/V", gist: "trust in each reading", what: "How far you trust each reading; there is no default.", more: "How to choose: Enter a floor when chargeability readings are 0. Too small and the model invents detail, too large and it smooths real bodies away. Base it on repeat readings or reciprocal errors. The boxes' tooltip says what SimPEG's tutorials use. A percentage of zero is zero, so a 0 mV/V reading needs the floor." },
      { name: "Apparent resistivity computed for", what: "Flat ground is usual; choose the topography option only for a topography-corrected file.", more: "The choices are flat ground, nominal spacings (usual), or the electrodes on the topography. GeoStrix models the real ground and turns its predicted voltages into apparent resistivity the same way as the file." },
      { name: "Hide cells below support / Depth-of-investigation check (DOI index — about 3× the time)", what: "Hides cells below the depth of investigation; the DOI check marks where the data stop.", more: "How to choose: Run the DOI check on any line you will show. In each column, cells below the deepest one that reaches the cut-off are hatched in the section and hidden in 3D. 0.5 is the depth the deepest readings sense at any cell size; a higher one is stricter. A section saved in version 0.2.46 or earlier keeps its older measure and cut-off (0.02), which stop less deep with small cells; invert the line again for the new one. The DOI check runs twice more, with reference models 10× lower and higher (Oldenburg & Li, 1999), and draws a dashed line at a DOI index of 0.2. It triples the time." },
      { name: "3D voxels", what: "Observed (the cells the data see) and / or Extrapolated (the whole model).", choose: "Below the depth of investigation the values are smoothing, not data.", more: "Keep Observed for interpretation; Extrapolated, every cell to the model depth, drawn see-through, is a prediction to test. True 3D runs make one model instead: see 3D lines. Observed, the section, its CSV and its PNG stop at the end electrodes; the thin line outlines the readings. The result also offers CSV, PNG, Add to Layout and the same two voxel buttons." },
      { name: "Merge", what: "Interpolates the inverted lines into one block model: a guide between sections, not a 3D inversion.", more: "How to choose: Keep the suggested Search radius (m). It needs two or more inverted lines: inverse distance (IDW, nearer readings count more), a flat search at each depth, with Property to merge and Block size (m) in plan. The suggested radius reaches the next line, so blocks between two lines use both." },
      { name: "3D lines", what: "Inverts every reading of the chosen lines in one 3D model; far heavier than 2D.", more: "How to choose: Estimate first; Every 2nd or a larger cell saves memory. It needs two or more placed lines in the project, and takes cross lines too. Left empty, Cell size is half the electrode spacing (the spacing when that run is too large) and Depth is the suggestion shown. Current positions: All, or Every 2nd (faster), which about halves the time with a coarser model. The model shows the ground no reading senses in grey; its card's Extrapolated ground switches that to Hidden or In colour, where the values are extrapolated. Shells, column values, planned-hole metres and values on the holes leave it out, except In colour. CSV and OMF hold every block with its support; Hidden leaves the extrapolated ones out. A Support cut-off of 0.5 is the depth the deepest readings sense at any cell size, a higher one is stricter. With widely spaced lines the card says how far the data reach: a grey gap between lines needs closer lines. Models made in version 0.2.46 or earlier keep their two entries and stop shallower; run again for the new model. The uncertainties take the lines' own settings when they agree, else the panel asks; all ticked lines must share the same Apparent resistivity computed for setting." },
      { name: "3D array (Read a 3D array file…)", what: "Inverts a 3D array file with every electrode's coordinates, keeping the contractor's geometric factors.", more: "How to choose: Estimate first; every 4th position gives a quick look. For example an offline or diamond 3D IP survey, with C1, C2, P1, P2 coordinates. The geometric factor is the file's P / Ra; readings flagged as deleted are left out; the file's own errors set each reading's minimum uncertainty. Chargeability: ms keeps Mx as the file gives it; mV/V divides by the window length. Read the summary first (electrodes, remote electrodes, deleted counts). After a run, Compare with a loaded model gives the rank correlation with the contractor's model, the medians, and how far apart the two highs are." },
      { name: "3D results", what: "The project's 3D results, in the main area: 3D, Section and Data fit.", more: "Pick one from the list, also after the project is reopened. Fit is the misfit over its target: about 1 or less fits; Stopped at 12 means the last iteration came before it did. Data fit maps the readings more than 3 errors off and lists them, worst first: pick one for its electrodes, what was observed and what the model predicts. When at least half share an electrode it is named: check its contact. The CSV holds every reading. Chargeability rests on the resistivity model, so fix that fit first. Colour range: type the two ends, or take another model's to compare them. A model made before its readings were kept has no Data fit: run it again." }, // TASKS.csv #5984
    ],
    warnings: [
      { says: "Place the line: load its GPS / station file, or type two points on it (position and x / y).", means: "The readings have no map position yet." },
      { says: "14 chargeability reading(s) are 0 mV/V: a percent alone gives them no uncertainty. …", more: "… Enter a floor in mV/V as well.", means: "Zero uncertainty would mean infinite weight." },
      { says: "Chaining scale 0.962: the file's electrode distances are 4.0% longer than the ground between stations. …", more: "… The 3D section is stretched to fit; the inversion uses the file's — if they were chained along the slope, set the electrode positions below to “chained along the ground (slope)”.", means: "Often from chaining along the slope." },
      { says: "Chargeability: computed on a resistivity model that did not fit the data, so treat it as unfinished as well (its own misfit: 1.80x the target).", means: "On an unfitted resistivity model, its fit proves nothing.", do: "Fix the resistivity fit first.", more: "Look at the uncertainty, the line placement and the geometric factor, then run again." },
      { says: "Far from the model: #5, #18. Some may be good.", means: "A few bad readings can keep the fit out of reach.", do: "Check them, then press Leave out 2 readings and invert again.", more: "GeoStrix never leaves a reading out by itself. The numbers count the line's readings from 1. On a made-up line with 4 bad readings of 229 the list held all 4 and 17 good ones; without those 21 the run reached its target. The list is kept with the line and its section; Put them back undoes it. When a few such readings carry most of the misfit, an earlier iteration is shown (\"Shown: iteration 5. Later ones chased outliers.\"): it can draw a real body weaker (on made-up lines, a flat one at 0.35 of its true contrast against 0.52 in the last iteration)." }, // TASKS.csv #5598
      { says: "This is a 3D IP survey: electrodes on 6 lines, 212 reading(s) with current and potential on different lines. Read it with \"3D array\" below, or load the contractor's 3D model under Block models.", means: "A 2D section cannot represent readings across lines.", more: "The 3D tool inverts every reading in one 3D model." },
      { says: "This needs 8.9 GB of memory; the limit is 6.5 GB with 10.5 GB free now. …", more: "… Close other programs. Cells of 7 m would fit. When it names the computer's memory instead, closing programs does not help.", do: "Take the size it says would fit, or leave a line out, then Estimate again." },
    ],
    howto: { folded: true,
      sample: "Black Mountain", // TASKS.csv #4559 — bundled (no download): its six IP lines are kept in the project, placed from their station files
      steps: [
        "File > Open Sample Project > Black Mountain.",
        "Geophysics > IP / Resistivity.",
        "Choose the first line in Lines in this project.",
        "Check the pseudosection.",
        "Press Place to check where the line lies.",
        "Enter the resistivity and chargeability uncertainties.",
        "Invert; read the verdicts and the Data fit residuals.",
      ],
    },
    related: ["block-models", "mag-grav-inversion", "terrain", "cell-budget"],
  },
  {
    id: "em-surveys",
    area: "Geophysics",
    title: "Electromagnetic surveys (EM)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); #4608 — a chooser: the line, the four choices once (the chips link each page), the
    // table of what each takes and gives; the 1D caution stays on TEM line data and FDEM 1D, the pages that invert
    line: "Picks the kind of EM survey to read. EM maps conductors.",
    picture: { diagram: "geoEmChooser", alt: "A table: each button of the EM chooser, the data it takes and what you get." }, // TASKS.csv #4405, #4608
    shot: { src: "geophysics/em-chooser.webp", alt: "The EM chooser: 1, TEM line data; 2, Borehole EM; 3, FDEM 1D; 4, TEM: one channel as points." }, // TASKS.csv #4609 — captured from a test Electron on the bundled sample
    cautions: [],
    instead: [{ text: "Time-domain lines", to: "TEM line data", page: "tem-lines" }, { text: "Downhole TEM, PEM", to: "Borehole EM", page: "borehole-em" }, { text: "Loop-loop soundings", to: "FDEM 1D", page: "fdem-1d" }, { text: "One channel in a table", to: "Point survey", page: "point-survey" }], // #4608: the chooser, each choice a link
    strip: ["Open Altia South", "EM", "Borehole EM…"],
    summary: "Picks the kind of EM survey to read. EM maps conductors: massive sulphide, graphite, clay, salt water.",
    more: "EM measures how well the ground conducts electricity.",
    notFor: [],
    fields: [], // TASKS.csv #4608: the four buttons are the chips and the table; each button's page has its settings
    warnings: [],
    howto: { folded: true,
      sample: "Altia South", // TASKS.csv #4403 — bundled, with downhole EM
      steps: [
        "File > Open Sample Project > Altia South.",
        "Geophysics > EM > Borehole EM…, and pick a hole: its channels down the hole.",
      ],
    },
    related: ["tem-lines", "borehole-em", "fdem-1d", "point-survey", "mt-soundings"],
  },
  {
    id: "tem-lines",
    area: "Geophysics",
    title: "TEM line data (multi-channel)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Reads TEM lines: channels, each station's decay and tau (how slowly it dies).",
    picture: { diagram: "geoTemDecay", alt: "One station's decay on log axes: the gates, the noise floor, and the late gates the decay constant (tau) is fitted to." }, // TASKS.csv #4417
    shot: { src: "geophysics/tem-lines.webp", alt: "TEM line data on a Carbo Creek .tem file: 1, every gate along the line, early purple, late yellow; 2, the clicked station's decay; 3, Map the decay constant (tau)." }, // TASKS.csv #4569 — captured from a test Electron on the bundled sample
    cautions: ["The 1D model is wrong under a 3D conductor.", "Below the depth of investigation: a guess, not data.", "Presets are approximate, not the real waveform."],
    keys: ["Open TEM line data…", "Gate times (ms), one per gate", "Map the decay constant"],
    strip: ["Open Carbo Creek", "TEM line data", "Pick a .tem", "Map tau"], // TASKS.csv #4403, #4416 — the 1D inversion stays behind All settings
    summary: "Reads TEM lines: channels stacked, each station's decay and decay constant (tau), tau mapped. A long tau: a good conductor.",
    more: "Time-domain EM: every gate (a time window) of the decay at every station. A good conductor: massive sulphide, graphite, saline water. The 1D inversion assumes flat-lying layers under each station, so a plate, a pipe or a dyke puts it wrong in place and value. The decay constant is fitted to the later half of each decay (the gates at or after the middle time of the positive readings). A preset's on-time and ramp-off move the early gates: take them from the survey's logistics report.",
    notFor: [ // TASKS.csv #4546: the other three are the cautions
      "Tau from noisy late gates is not reliable: read the decay plot.",
    ],
    fields: [
      { name: "Open TEM line data…", gist: "Workbench, SkyTEM, Geosoft, CSV", what: "A Workbench, SkyTEM or Geosoft .xyz, or a CSV, a column per gate.", more: "How to choose: A Maxwell .tem or a Crone surface PEM is read too, with a .STP (Crone's step response) beside it: the PEM brings its loop and each station's own position. A hole's PEM or STP belongs to Borehole EM. An STP's tau is mapped but not inverted: invert the PEM.\n\nA file with no coordinate system is taken as the project's: check where it lies. An Aarhus Workbench or SkyTEM *_dat.xyz header gives the gate times and the coordinate system (reprojected to the project's). A Geosoft .xyz needs a column per gate (dBdt_Z[0], dBdt_Z[1] …) and Line markers; a CSV needs X, Y, a line column and a column per gate." },
      { name: "Channels", what: "Columns of one name ending in a gate number form a decay.", more: "For example DBDT_CH1GT1 … or CH01 …. A two-moment SkyTEM file has one set per moment; uncertainty columns are listed last." },
      { name: "Gate times (ms), one per gate", gist: "from the header or the report", what: "From the header when stated; otherwise type them.", more: "How to choose: From the survey's logistics report. Times in seconds are converted." },
      { name: "Map the decay constant", gist: "long tau: good conductor", what: "Fits tau at each station, then adds and grids it as a point survey.", more: "The survey is named '<file> · tau' (TEM: decay constant, ms); the grid is by inverse distance, blanked at 1.5 times the line spacing.\n\nA poor fit: the scatter about the line alone makes tau uncertain by over 10 %. Leave them out keeps those off the map. A fit that passes can still be wrong." },
      { name: "Both moments joined", what: "A two-moment file (a low and a high transmitter current) read as one decay, gates sorted by time.", more: "How to choose: When the low moment's late gates are noisy. SkyTEM's low and high moment, when the header states both gate lists; offered in the Channels list. The high moment's later gates carry the tail of the decay." },
      { name: "Noise floor, and Leave out readings with an uncertainty over", what: "Readings under the floor, or over the uncertainty limit (33 %), are left out of the fit.", more: "How to choose: On the decay plot the fit should follow the clean part of the decay. The floor is in the data's units. Suggested is 3 times the size of the last gates of the decays that end in noise, the middle value; with fewer than a fifth of them there is none: a slow conductor looks the same. The uncertainty comes from the file's STD columns. GeoStrix guesses what they hold: the data's units when they fall by a decade or more over a station's gates or any is over 1.5; otherwise a fraction of the reading (0.05 is 5 %). Switch it if the guess is wrong." },
      { name: "⋯ > Add one gate as a point survey…", what: "One gate's readings as a point survey (TEM: dB/dt).", more: "At every station; Point survey can grid it." },
      { name: "1D inversion: System", what: "Airborne (a dipole or frame-area loop, receiver offset), or Ground: central loop.", more: "How to choose: Height, loop, receiver and filters from the file and survey report.\n\nThe height above the ground comes from the file's altitude column (TX_ALTITUDE, ALT) when it has one, else one height for every station. SkyTEM's frames are about 314-342 m²; the receiver sits about 13 m off horizontally and, on the Z coil, about 2 m above the transmitter (a file's RX_ALTITUDE column less the height).\n\nGround: the loop's radius. A ground receiver file (Maxwell, Crone, SMARTem) is taken as a central loop on the ground, of the area its header gives (TXAREA, or the loop's corners), with the header's on-time, ramp-off (TURNOFF) and base frequency (BFREQ) as the waveform. With the loop's corners in the file, each receiver is modelled at its own distance from the loop's centre (an in-loop survey); without them, at the centre.\n\nReceiver low-pass filters: the cut-offs in kHz (SkyTEM lists two, the coil's and the instrument's); the first is taken as the receiver coil's, second order (a coil is a resonant circuit), unless that box is cleared." },
      { name: "Pulse", what: "Each moment's current: an approximate preset, or the report's measured table.", more: "A preset is an on-time and a linear ramp-off. The table: time in seconds and current, one pair a line, from the start of the ramp-down, as SkyTEM and Workbench reports list it. The response is convolved with it, the ramp-on included; a gate inside the turn-off is modelled too." },
      { name: "More from the survey report…", what: "The base frequency adds earlier half-periods' pulses (bipolar transmitter); the shift corrects the gate times. Gates before the front gate are left out.", more: "How to choose: Fill it in: presets alone made models two to four times too conductive. Per moment: the base frequency, a gate-time shift, the front gate and the gate widths. A file may hold the raw gate times where the report gives calibrated ones." },
      { name: "Gate times start at", what: "End of the turn-off or start of the ramp-down; GeoStrix guesses and says why.", more: "Check it in the survey report or the export's description. Aarhus-processed exports and the USGS SkyTEM releases measure from the start of the ramp-down: the gates are shifted by the ramp-off." },
      { name: "Data unit", what: "SI, V/(A·m⁴), or pV/(A·m⁴); GeoStrix guesses and says why.", more: "pV/(A·m⁴) is SI x 1e12. The guess is from the earliest gate's size.\n\nA B-field receiver (a fluxgate or SQUID) reads B, not dB/dt: pT/A or nT/A, per amp of current (a Maxwell file's UNITS pT/A, BFIELD:YES). Such a file is inverted as B, each reading divided by the loop's area x turns, from the gates after the turn-off." },
      { name: "Weigh by the file's STD columns / Uncertainty (%)", what: "Each reading's weight: the file's STD, else one percentage.", more: "Else one percentage for every reading. The STD columns (standard deviations) are read as guessed: a fraction of the reading or in its unit.\n\nA receiver file with a NOISE column (Maxwell, SMARTem) adds it to each reading's uncertainty, unless that box is cleared: the late gates often sit far below the noise, and with one percentage alone they hold the misfit high though the model fits the decay (a station whose NOISE is 0 takes the file's median)." }, // TASKS.csv #4142
      { name: "Layers", what: "Number, first thickness, last top depth; thicknesses grow with depth.", more: "How to choose: 20 layers from 3 m to 300 m for an airborne survey. The number of layers, the first layer's thickness and the depth of the last layer's top." },
      { name: "Stations", what: "Every station, or every 2nd to 20th for a first look.", more: "Every 2nd, 5th, 10th or 20th along each line. A station takes about 0.5 to 1 s with three cores." },
      { name: "Invert", gist: "conductivity with depth, in 1D", what: "Conductivity against depth under each station: one model of many that fit.", more: "Cancel keeps the stations already finished. Smooth layers, Gauss-Newton, in the Python engine, with the time left shown. The section shows conductivity along the line, faded below the depth of investigation; click a station for its readings (dots), its model's response (line) and the noise level (dashed): the file's STD or NOISE, else your uncertainty. Fade layers more uncertain than draws those paler still. 3D view, at the top right, brings the scene back. When a run ends, the models go into the 3D view under the stations (above each one's depth of investigation) as a point survey." },
    ],
    warnings: [],
    howto: { folded: true,
      sample: "Carbo Creek", // TASKS.csv #4403 — bundled ground EM (Maxwell .tem)
      steps: [
        "File > Open Sample Project > Carbo Creek.",
        "Geophysics > EM > TEM line data: channels, decays, decay constant…",
        "Open TEM line data…: pick a .tem file in sample_data/gsq_carbo_creek/geophysics/em (in GeoStrix's resources folder).",
        "Click the file's name to check its channels and gate times.",
        "Click a station for its decay and tau.",
        "Press Map the decay constant.",
        "In 1D inversion, set the system, pulse and unit, then press Invert.",
      ],
    },
    related: ["em-surveys", "borehole-em", "fdem-1d", "point-survey"], // TASKS.csv #4571
  },
  {
    id: "borehole-em",
    area: "Geophysics",
    title: "Borehole EM (downhole)",
    // #4570 — terms said once (TEM, PEM, A / U / V, gate, .CHN); #4546 — "no plate modelling" once, in the caution; #4571 — the surface profile is a chip; #4600 — the app's own message
    line: "Downhole EM (TEM, PEM): channels down each hole, decay at a depth.",
    picture: { diagram: "geoBoreholeEm", alt: "A hole passing a conductor, and the cross component down the hole: it changes sign beside the conductor." }, // TASKS.csv #4418
    cautions: ["It draws readings; it does not model conductor plates."],
    keys: ["Open borehole EM files…", "Project hole", "Channel for the layers", "Add as layers"],
    strip: ["Open Altia South", "Borehole EM", "Pick a hole", "Click a depth"], // TASKS.csv #4403 — bundled downhole EM
    summary: "Reads downhole time-domain EM (Maxwell and SMARTem tables, Crone PEM, the pulsed EM of a downhole probe): the readings at each depth by component, matched to your holes. It shows the channels down the hole and the decay at a depth.",
    more: "A slow decay and a change of sign across the hole point to a conductor beside it. A downhole survey reads the decay of the ground's response to a loop, at stations down a hole, in up to three components (A along the hole, U and V across it, as the probe was oriented). Each file is one hole (a SMARTem export may hold several). Each channel is a gate, a time window after the transmitter turns off; the gate times come from the file, and a Crone table names a .CHN file for them: open the two together. Gate readings repeated at one depth are averaged. A surface PEM profile (stations along a line) is not a hole: use TEM line data; a file hole that matches no project hole is left out of the layers until you choose one.",
    notFor: [],
    fields: [
      { name: "Open borehole EM files…", gist: "Maxwell, SMARTem, Crone PEM", what: "One or several files; a .CHN file goes with the Crone table that names it.", more: "How to choose: Pick the survey files of a hole together with their .CHN files. A Maxwell or SMARTem table has CH1 to CHn columns, a depth (STN) and a component. A Crone PEM file has the readings in blocks after a $ line. A file with no depth column gets the distance from the collar to the receiver's position." },
      { name: "Hole", what: "The hole of the file whose channels are drawn.", more: "A file with several holes lists each. Layers already made from a file appear here too, so the decays stay after you save." },
      { name: "Project hole", gist: "its hole", what: "The project hole the file's hole is matched to, by name.", more: "How to choose: The name is matched ignoring case, spaces, hyphens, zeros and a loop or repeat suffix (_1, _L1605). If none fits, choose the hole it was surveyed in, or none to leave it out." },
      { name: "Channel for the layers", gist: "the thick line", what: "The gate shown in the layers along the hole; the others stay in the layer.", more: "How to choose: A middle to late gate (the default is about 60 % down the decay) shows a conductor above the early noise. The layer's other channels are kept as columns." },
      { name: "Add as layers", gist: "one layer per component", what: "Adds a numeric layer for each component, over every matched hole of the file.", more: "Doing it again replaces those layers and keeps their style. Readings are signed: a negative gate is real data, not an error." },
    ],
    warnings: [
      { says: "The gate times are in X.CHN: open it with the file.", means: "A Crone table keeps its gate times in a separate file.", do: "Open the survey file and its .CHN together." },
      { says: "No project hole matches: choose one.", means: "The file's hole name matched no project hole.", do: "Choose the hole it was surveyed in, or leave it out." },
    ],
    howto: { folded: true,
      sample: "Altia South",
      steps: [
        "File > Open Sample Project > Altia South.",
        "Geophysics > EM > Borehole EM…",
        "Pick a hole under Hole: its channels are drawn down the hole, by component.",
        "Click a depth on the profiles for its decay.",
        "Step along the hole with ‹ › beside the depth. 3D view brings the scene back.",
      ],
    },
    related: ["em-surveys", "tem-lines", "downhole-logs"],
  },
  {
    id: "fdem-1d",
    area: "Geophysics",
    title: "FDEM 1D (DUALEM, GEM-2)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Inverts loop-loop EM soundings for conductivity with depth, in 1D.",
    picture: { diagram: "geoFdemSection", alt: "The carried instrument at its sensor height above the ground; the layered section under it, pale below the depth of investigation." }, // TASKS.csv #4553
    cautions: ["A 1D model is wrong under a 3D conductor.", "Below the depth of investigation the model is not data."],
    keys: ["Sensor height above the ground (m)", "Tie to the neighbouring soundings", "Misfit"],
    related: ["point-survey", "mt-soundings", "dcip"],
    summary: "Inverts ground loop-loop EM soundings (DUALEM, GEM-2, Aarhus Workbench) for conductivity with depth, in 1D: for cover, clay and water table, not a 3D conductor.",
    more: "One smooth layered model under each sounding, in the Python engine. Its results: the misfit, a section along each line, each sounding's view and the models in 3D.", // TASKS.csv #4552
    notFor: [
      "A model that fits is one of many: the smooth one.",
      "The tie to neighbours is not Aarhus Workbench's laterally constrained inversion.",
    ],
    fields: [
      { name: "Open soundings (CSV or Workbench .xyz)…", what: "A DUALEM or GEM-2 CSV, or an Aarhus Workbench *_dat.xyz or *_inv.xyz.", more: "Open a *_dat.xyz with its *_inv.xyz to draw Workbench's model beside GeoStrix's." },
      { name: "Positions", what: "Latitude and longitude (WGS 84) are reprojected; bare X and Y are taken as the project's: check the CRS.", more: "A Workbench export carries its EPSG code." },
      { name: "One sounding per (m of path)", what: "Readings are averaged into one sounding per this many metres.", more: "How to choose: 1 m. A new line or a jump over 25 m starts a new stretch." },
      { name: "Coil pairs", what: "Untick a pair to leave it out; the GEM-2 in-phase only if the data were levelled.", more: "Quadrature only by default: the in-phase carries instrument offsets." },
      { name: "Sensor height above the ground (m)", gist: "required", what: "Sensor height above the ground (m): required, the readings depend on it.", more: "A DUALEM 1 m pair carried at 0.75 m reads about half of what it reads on the ground." },
      { name: "Errors: % of the reading", what: "A percentage of each reading, plus a floor (mS/m).", more: "How to choose: 10 % + 0.1 mS/m (DUALEM), 10 % + 75 ppm (GEM-2)." },
      { name: "Layers / first thickness (m) / to depth (m)", what: "The number of layers, the first one's thickness and the bottom depth; thicknesses grow geometrically.", more: "The default bottom is four times the longest coil separation." },
      { name: "Tie to the neighbouring soundings", gist: "pulls models together", what: "None, or Weak to strong: pulls each model toward its neighbours'.", more: "Toward the mean of up to three soundings on either side, on the same line." },
      { name: "Invert every Nth sounding", what: "Fewer soundings for a quicker first look." },
      { name: "Misfit", gist: "1 fits the errors", what: "Error-weighted RMS: 1 is fitted to the errors; above 2 no smooth layered model fits.", more: "A misfit above 2 means noise, a 3D body, or a wrong height or error." },
      { name: "Section", what: "Conductivity against depth along the line, conductive red; paler below the black depth of investigation, above which 80% of the data's sensitivity lies.", more: "Click for a sounding." },
      { name: "Sounding view", what: "The model against depth, and each reading against its prediction." },
      { name: "Add the models to 3D", what: "Points under every sounding, coloured by conductivity, as a point survey.", more: "By default only above each sounding's depth of investigation." },
    ],
    warnings: [
      { says: "Enter the height the instrument was carried at, above the ground (m): the readings depend on it.", do: "Take it from the survey's README or field notes." },
      { says: "6 reading(s) at or below 0 mS/m were left out: apparent conductivity is fitted in log terms.", more: "Very resistive ground, or an instrument offset.", do: "If many, check the instrument's zero (drift)." },
    ],
    howto: { folded: true,
      sample: "your own DUALEM or GEM-2 file, or the USGS Indiana release (doi:10.5066/P14QAYKQ)", // TASKS.csv #4403, #4545
      steps: [
        "Geophysics > EM > FDEM 1D > Open soundings: a CSV or a Workbench *_dat.xyz.",
        "Enter the sensor height, then Invert.",
        "Read the misfit, the section and a few soundings.",
        "Add the models to 3D.",
      ],
    },
  },
  {
    id: "mt-soundings",
    area: "Geophysics",
    title: "MT / AMT soundings (.edi)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Reads .edi soundings: curves per station, a pseudosection per line, depths in 3D.",
    picture: { diagram: "geoMtViews", alt: "Left to right: the pseudosection of a line, one station's xy and yx curves, and the depth points under the stations." }, // TASKS.csv #4551
    cautions: ["The depths are 1D: under a 3D body they are wrong."],
    instead: [{ text: "Inverting", to: "Block models", page: "block-models" }],
    keys: ["Import EDI files…", "Pseudosection"],
    related: ["point-survey", "block-models", "dcip"],
    summary: "Reads MT / AMT soundings from .edi files: curves per station, a pseudosection per line, Niblett–Bostick depths in 3D.",
    more: "A first look at the data in depth: the contractor's 2D or 3D inversion is the model to interpret.", // TASKS.csv #4550
    notFor: [
      "Only impedance files (>=MTSECT) are read: not spectra, tipper or time series.",
    ],
    fields: [
      { name: "Import EDI files…", gist: "one survey from many .edi", what: "Reads .edi files into one survey; dropping them on the Geophysics tab does the same.", more: "A station read again replaces its earlier copy, so lines can be imported one at a time." },
      { name: "Units", what: "SI units (ohm) or field units, (mV/km)/nT; the Soundings card says which.", more: "Field units unless the file says otherwise." },
      { name: "Line", what: "Stations named alike (1100N for 1100N3550), in order along the line.", more: "Ordered along their best-fit direction; names without a line form one group." },
      { name: "Pseudosection", gist: "apparent values, not the ground", what: "Apparent resistivity or phase against period along the line: apparent values, not a section of the ground.", more: "How to choose: Determinant for one rotation-free picture. Click a column for its station's curves." },
      { name: "Station curves", what: "Apparent resistivity and phase against period: xy blue, yx red, determinant black.", more: "A uniform half-space reads 45°; above 45° the ground gets more conductive with depth." },
      { name: "Depth points in 3D", what: "Each frequency as a resistivity at a Niblett–Bostick depth under the station, as a point survey.", more: "Below the station's elevation; the files' latitude and longitude are taken as WGS 84." },
    ],
    warnings: [
      { says: "line3.edi holds MT spectra (>=SPECTRASECT), not impedances: export it from the processing software as impedances (>=MTSECT), then import that.", do: "Ask the contractor for the impedance EDI files." },
      { says: "4 station(s) have no latitude / longitude or no elevation: their curves are here, with no points in 3D.", do: "Check LAT, LONG and ELEV in the files' >HEAD block." },
      { says: "27 reading(s) were left out of the depth transform: their phase is outside 0 to 90°.", means: "Noise or a 3D effect: no 1D meaning.", do: "Nothing: their curves are still shown." },
    ],
    howto: { folded: true,
      sample: "your own .edi files (no sample has MT)", // TASKS.csv #4403, #4545
      steps: [
        "Drop your contractor's .edi files on the Geophysics tab.",
        "In an empty project, accept the UTM zone offered.",
        "Pick a line; read the determinant's pseudosection.",
        "Click a station; xy and yx apart mean 2D or 3D structure.",
        "In StrixViewer, compare the depth points with the contractor's inversion.",
      ],
    },
  },
  {
    id: "mag-grav-inversion",
    area: "Geophysics",
    title: "Mag / gravity inversion (SimPEG)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Inverts a magnetic or gravity survey to a 3D model, or tests a body.",
    // #4557 — the run as a step strip; #4556 — the same anomaly inverted Smooth and Compact; #4410 — the Station heights picture; #4602 — the three controls that were not here
    // #4546 — a statement once; #4547 — no "pane" / "card", SimPEG once, terms spelled out; #4571 — the chips are links; #4600 — the on-screen labels
    // TASKS.csv #5516 (Matt's yes, 2026-12-28) — the Geology card's typical values, moved here from the pane, in the interface's language
    typical: ["Densities in g/cm³; background: rock around the model, often the Bouguer density. Sediments 1.9–2.4, felsic 2.5–2.7, mafic 2.8–3.0, massive sulphide 3.5–4.5.", "Susceptibilities in SI; the background is the rock around the model. Typical: sediments under 0.001, felsic 0.001–0.01, mafic 0.01–0.1. Remanence is not modelled."],
    picture: { diagram: "geoInvRun", alt: "The run of an inversion in eight steps: Survey to model, Station heights, Remove base level, Uncertainty floor, Core cell and Model depth, Estimate size and memory, Invert, Did it fit; over the limit goes back to the cell size, and the model goes to Block models." },
    figure: [
      { diagram: "geoInvStyle", alt: "The same anomaly inverted Smooth (a wide pale body, too deep) and Compact (a tight dark body near the true one): both fit the data, so trust what they share." },
      { diagram: "geoStationHeights", alt: "The three Station heights choices: z is the sensor; z is the ground plus a height; the terrain plus a height, z ignored." },
    ],
    cautions: ["One model of many that fit.", "Invert an anomaly, never a derivative or RTP (reduced to pole).", "No tonnage comes from the model."],
    instead: [{ text: "A contractor's model", to: "Block models", page: "block-models" }, { text: "A downhole log", to: "Downhole logs", page: "downhole-logs" }],
    keys: ["Station heights", "Uncertainty floor / + percent of value", "Core cell", "Estimate size and memory / Invert"],
    strip: ["Press All tools", "Open Blake River", "Set heights and floor", "Estimate, then Invert"], // TASKS.csv #4403, #4404
    summary: "Inverts one magnetic or gravity point survey to a 3D model of susceptibility or density contrast, or tests a body you describe. The result is one model of many that fit.",
    more: "SimPEG, an open-source inversion library, runs in GeoStrix's Python engine. Every physical input is typed in by you: nothing is assumed. The model is added to Block models with a report of how well it fits. A test body is a dipping plate, or the units of a geology block model, compared with the same data. For a raw total field, choose Best-fit plane (regional tilt) or Subtract the IGRF field under Remove base level, or remove the regional field in your processing software. Radiometrics and EM are never inverted here; IP and resistivity readings go to DC resistivity / IP line. The panel also plans a survey and tests which contacts of a geology model a survey can see.",
    notFor: [],
    fields: [
      { name: "Survey to model / Magnetics (TMI) / Gravity (gz)", what: "The survey (never mixed with another), its data type (total magnetic intensity or gravity), and a box confirming the values are an anomaly.", choose: "Tens of thousands of nT is the raw total field, not an anomaly.", more: "The data type follows the survey's Method set in Point survey. Magnetics expects the total-field anomaly in nT with the IGRF or regional field removed; gravity expects Bouguer or residual gravity in mGal, positive over dense rock. Tick the box only when it is true of your file." },
      { name: "Area", what: "Which stations to invert: Whole survey, Holes + margin (with a Margin) or Typed corners (East from, North from, East to, North to).", more: "The number of stations in the area is shown below it. A smaller area is a smaller, faster model." },
      { name: "Station heights", gist: "where the sensor was", what: "What z means: the sensor elevation, the ground plus a sensor height, or a fixed height above terrain.", more: "How to choose: Airborne: the sensor elevation. Ground survey: the ground plus the staff height. No z you trust: above terrain.\n\nDEMs give heights above the geoid; raw GPS heights are above the ellipsoid, often 15-20 m apart: set z datum.\n\nMagnetics with z the sensor and no terrain: enter Height above ground too. The ground made from the stations goes that far below the sensor." }, // #5603; #4410: the picture holds the rest
      { name: "Thin to one per", what: "Keeps one station per square of this size; each station costs a row of the sensitivity matrix.", more: "How to choose: About the core cell for closely sampled lines. Empty: every station, fine for a ground survey of modest size. An inversion takes at most 20,000 stations; with more, a button offers a spacing that fits. The number of stations left is shown beside the box." },
      { name: "Inducing field (Survey date, Strength (nT), Inclination (°), Declination (° true))", what: "Magnetics only: the Earth's field during the survey (the IGRF, the Earth's reference field), filled by Compute from IGRF-14 for the survey date.", more: "How to choose: The contractor's report's values win. The values are for the survey centre, and where they came from is recorded. The declination is from true north; GeoStrix turns it to grid north itself, so the project CRS must be set." },
      { name: "Uncertainty floor / + percent of value", gist: "small chases noise", what: "How far you trust each reading. Too small chases noise; too large smooths real bodies away.", more: "How to choose: Base it on repeat readings and levelling errors. There is no default: a line suggests 2 % of the largest anomaly, as SimPEG's tutorials do. It is in the data's units, with an optional percentage on top; base-station noise and tie-line errors are a guide too. The floor, the cell, the depth and the thinning are kept for each survey. A floor that covers the readings' own spread is refused: an empty model would fit. The fit report after the run tells you whether the floor was too small or too large." },
      { name: "Core cell", gist: "half the spacing", what: "Cell size in the core of the model; about half the station spacing is usual.", more: "How to choose: Halving it gives about eight times the cells. Keep it no larger than about half the station spacing you kept. The ≈ half spacing button fills half the median station spacing, rounded to 5 m; on a survey flown on lines it reads ≈ quarter line spacing and fills a quarter of the line spacing. Smaller cells cost memory fast (data x cells)." },
      { name: "Model depth", what: "How deep below the stations the model extends. Potential-field data lose resolution quickly with depth.", more: "Deep enough for the sources you want to explain and no deeper: a broad anomaly needs a deeper model than a narrow one. Padding cells are added around and below it, and every layer of cells costs memory." },
      { name: "Mesh / Octree layers", what: "Uniform (tensor): every cell at core size. Adaptive (octree) — less memory: fine cells near the surface only, 4-6× less memory.", more: "How to choose: Adaptive when the estimate is over the limit. Start with Uniform on a small survey. Adaptive (octree) — less memory keeps the core cell only in the top layers under the survey (Octree layers), then cells twice as large, and nothing coarser than the chosen factor. An adaptive model exports as a cell list and OcTree files, not as a UBC tensor mesh, OMF or GeoTIFF slices. Press Estimate again to see the saving." },
      { name: "Remove base level", what: "What is subtracted before inverting; stored with the model.", more: "How to choose: Best-fit plane (regional tilt) for a regional slope; None (data already levelled) only for data levelled to zero. It removes the arbitrary base level of levelled TMI and Bouguer gravity, which the inversion would fit with false edge material. Mean of the data suits an anomaly on a flat background; a raw total-field survey always carries a regional slope. For magnetics, Subtract the IGRF field (computed above), then the mean is also offered: over a small area the best-fit plane works like it, over a larger one subtract the IGRF. The value removed is shown after the run." },
      { name: "Magnetization / Model style", what: "Induced (susceptibility) or Remanence possible (vector, slower); Smooth (L2) or Compact (sparse norms, slower). Both styles fit equally: trust what they agree on.", more: "How to choose: Run Induced and Smooth first, then Compact (the picture above shows the difference). Magnetization is asked for magnetics only. Induced solves for susceptibility (fast). Remanence possible (vector, slower) solves for the magnetization's amplitude and direction in each cell, for pyrrhotite- or magnetite-bearing rock or an anomaly whose shape does not match today's field: about 3× the memory and 5-30× the time." },
      { name: "Constrain with drillhole susceptibility logs (n rows) / specific gravity logs (n rows)", what: "Holds the cells a drillhole crosses close to what the hole logged.", more: "How to choose: Only with reliable logs of known units. Cells no hole touches are inverted as before. Magnetics uses the susceptibility log (choose its Log units); gravity uses specific gravity minus the Background density. It cannot be combined with the vector option. Widen Allowed departure ± when the core cell is much larger than the logged intervals, since one log sample then stands for a whole cell." },
      { name: "Advanced", what: "Iterations, smoothness, bounds and what counts as seen.", more: "How to choose: Leave them unless you have a reason. Max iterations, Smoothness x/y/z (relative, along x east, y north and z up: longer along strike suits elongated bodies), Bounds (optional, from measured rock properties) and the body behind the sentence \"Hatched: a 100 m cube of 0.02 SI would be lost in the noise here.\" A cell counts as seen where that cube, lying there, would stand at least 5 times out of your stated uncertainty: contrast x volume x the root of the summed squares of sensitivity / error over the stations. Noisier data therefore see less deep. Size left on auto starts with the smallest of 100, 200, 500 and 1000 m that shows at least 2 % of the model; when none does it takes 1000 m and the card says how little shows. Both boxes are also beside the result and on the model's card, where changing them needs no new run. Unseen cells are hatched, their colour in stripes on grey; Extrapolated ground on the card hides them or shows them in colour. Where most of the drawn cells are unseen, Shell at this range and On holes first ask: Seen only, or All, extrapolated. Hatched means that such a cube would be lost in the noise there, not that the ground is empty: a larger or stronger body may still show, so state it to see. Seen does not mean that what is drawn there is right. The body is saved with the model and written in its exports. A model made in version 0.2.48 or earlier keeps its own cut-off; invert again for this one. The vector option ignores the first three; Compact runs at least 60 iterations." },
      { name: "Estimate size and memory / Invert", gist: "estimate first", what: "Estimate gives the mesh, memory, build time and sensor clearance; Invert starts the run.", more: "How to choose: Always estimate first. Estimate counts stations × underground cells and sets the sensitivity matrix against this computer's limit, which its memory and what is free set. Over the limit: thin the stations, enlarge the core cell, use the adaptive mesh or a shallower model, and estimate again (the loop in the picture). Invert checks again; while it runs, the stage, iteration, misfit and a Cancel button show." },
      { name: "Forward model > Body / Geology", what: "The response of a plate you describe, or of a geology model's units, against the data.", choose: "Test a known body before trusting an inversion.", more: "The plate takes Centre easting, northing and elevation, Dip direction, Dip, Strike length, Down-dip extent, Thickness and the contrast; a geology model takes a value for each unit and a Background. Geology also takes an imported block model (CSV, OMF, geoh5): Rock units from lists its columns that hold rock names, or at most 50 different whole-number codes; a grade cannot be used, and a rotated model is refused. The columns are kept at import, so a model imported before v0.2.49 needs its file imported again. Where blocks were merged, each takes the unit with most of its volume. Blocks without a unit count as background until you give them a value. Choose Air for a pit or a stope: air above the terrain is left out, air under it counts as 0 less the background. The Background is the rock around the model, for gravity often the Bouguer density. Typical densities and susceptibilities are listed on this page's card. Your own measurements are better: Use the log medians takes them from the drillhole logs. Dip sweep (10°–90°) runs the plate at nine dips and shows the misfit for each: a flat curve means these data cannot tell the dip." },
      { name: "Forward model > Grid", what: "Plans a survey before it is flown: Use a planned station grid instead of a survey, then E from, E to, N from, N to, Line spacing (m), Station spacing (m), Lines (north–south or east–west) and Sensor height (m).", more: "The body or geology model is drawn over the planned stations, and the predicted anomaly says whether it clearly exceeds the noise. No measured values are inverted on a planned grid. The grid is capped: widen the spacings if it says so." },
      { name: "Forward model > Contacts: Which contacts can this survey see?", what: "A sensitivity check of the last geology model: which of its contacts this survey can see.", more: "It fits nothing: it shows whether a contact between two units would give a response worth measuring." },
    ],
    warnings: [
      { says: "Raw total field (mean 54,820 nT): use the best-fit plane, or remove the regional first. …", means: "Near the Earth's field strength: not an anomaly yet.", do: "Choose Best-fit plane or Subtract the IGRF field.", more: "… Removing the mean leaves the regional gradient. Left in, the regional slope is explained by invented material near the edges. With None as the base level, the run is refused until one is chosen." },
      { says: "The sensitivity matrix would need ≈ 2.15 GB (data x active cells x 4 bytes); the limit is 1.50 GB. …", do: "Thin, coarsen, go adaptive or shallower; estimate again.", more: "… Use a larger core cell or thin the stations. One number per station per underground cell. The limit is the smallest of 1.5 GB, a fifth of this computer's memory, and what is free at that moment: closing other programs can help." },
      { says: "3 station(s) are less than 1 m above the terrain (or below it). …", do: "Choose a fixed height above terrain, or set z datum.", more: "… The sensor elevation must be above ground — check the height setting, or the station and terrain datums. Usually a ground survey's z, or another datum. This is with \"z column is the sensor elevation\". Compare the clearance figures in the estimate with the survey's nominal height." },
      { says: "5 station(s) come out below the terrain although the z column puts each 30 m above its own ground: the terrain is up to 12.0 m above the stations' ground there. …", do: "Build the ground from the stations, or match the datums.", more: "… Check the terrain (or build the ground from the stations) and the datums. The terrain is higher than the stations' own ground. This is with \"z column is the ground; add the sensor height\": a terrain from another source (a DEM, the collars) can sit above the stations' ground." },
      { says: "3 station(s) over 45 m off their neighbours' elevations (up to 210 m): left out of the ground.", do: "Check those stations' elevations.", more: "With a ground built from the stations: a reading at 0, or one spot read twice far apart, would bend the ground, so it is left out of the ground; the station keeps its own elevation." }, // TASKS.csv #4139
      { says: "Load a larger terrain for honest edges: it does not cover the whole mesh, so cells beyond it follow its nearest edge.", means: "Past its edge, the ground repeats the edge elevation.", do: "Use a terrain reaching well beyond the survey." },
      { says: "\"vd_grid.csv\" is labelled Magnetics (1st vertical derivative). Only measured total magnetic field and Bouguer gravity are inverted: never a derivative, a filtered product or another method.", means: "A model of a product would be meaningless.", do: "Invert the measured survey, or correct its Method." },
      { says: "Did not reach the target fit (misfit 2.3x the target) — the model does not explain the data to the uncertainty you entered. …", do: "Read the residual map, fix the cause, run again.", more: "… Treat it as unfinished. Floor too small, too few iterations, or wrong heights. A pattern in the residuals points to the station heights, the base level or the terrain; noise everywhere points to an uncertainty floor set too small." },
    ],
    howto: { folded: true,
      sample: "Blake River gravity", // TASKS.csv #4403 — bundled, Bouguer gravity with station elevations; #4404 — Inversion is hidden under Basic tools
      steps: [
        "Press All tools (top right of the ribbon).",
        "File > Open Sample Project > Blake River gravity.",
        "Geophysics > Inversion; the survey is chosen.",
        "Station heights: z column is the sensor elevation.",
        "Thin to one per 1500 m.",
        "Ground: choose Ground from the stations' own elevations….",
        "Fine-tune > Remove base level: Best-fit plane (regional tilt).",
        "Floor 0.3 mGal, core cell 750 m, model depth 3000 m.",
        "Press Estimate, beside Size and memory: OK to run.",
        "Invert (about a minute); read Did it fit?",
      ],
    },
    related: ["point-survey", "terrain", "block-models", "dcip"],
  },
  // Models
  {
    id: "block-models",
    area: "3D Modelling",
    title: "Block models",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Loads a 3D model made elsewhere to view, section, isolate and evaluate.",
    // #4554 — the file table first, the three things to do with a model, the colours and exports folded; #4555 — GOCAD SGrid and .inv; #4546 / #4547 — a statement once, no "card" / "pane"
    picture: { diagram: "geoModelFiles", alt: "A table: the file you have (a UBC mesh and model, a Res3DInv result, a block-model table, a GOCAD SGrid, an OMF or Geoscience ANALYST file) and the button that opens it." },
    shot: [{ src: "geophysics/block-model-entry.webp", alt: "A block model's card, an estimate of the WA lode gold sample: 1, show or hide; 2, Values are; 3, colours and range; 4, Opacity; 5, the legend; 6, evaluate onto drillholes; 7, the exports; 8, Import." }, { src: "geophysics/block-model-3d.webp", alt: "An inversion's model in StrixViewer, seen from above: the recovered density contrast as blocks." }], // TASKS.csv #4408 — captured from a test Electron on the bundled sample
    cautions: ["An inversion is one model of many that fit."],
    instead: [{ text: "Raw readings", to: "Point survey", page: "point-survey" }, { text: "Inverting", to: "Mag / gravity inversion", page: "mag-grav-inversion" }, { text: "OMF", to: "OMF", page: "omf" }],
    keys: ["Import > UBC mesh", "Import > CSV", "On holes"],
    summary: "Loads a 3D model made elsewhere (an inversion or a mining-software block model) to view, section, isolate and evaluate.",
    more: "Inversions from UBC-GIF (the University of British Columbia's Geophysical Inversion Facility) and contractors, and block models exported from Datamine, Micromine, Surpac, Vulcan or Leapfrog, load here. The panel is in 3D Modelling, and Geophysics opens the same one. Each model has a card with its range, opacity, colours and exports; press its name to open it. The range isolates a band of values, and a model can be evaluated onto the drillholes and reported. Raw station or electrode readings go to Point survey or DC / IP.",
    notFor: [
      "Geosoft voxels (.geosoft_voxel) are not read: export a CSV from Oasis montaj. A VTK model is not read either: save it as a UBC mesh and model, or a block-model CSV.",
    ],
    fields: [
      { name: "Import > UBC mesh", gist: "mesh and model files together", what: "Reads a UBC-GIF mesh (.msh or text) and its model files (.con, .res, .chg, .sus, .den, .mod, .sen), picked together; or a Res3DInv .inv.", more: "Pick the mesh and every model file of one inversion at once; each model file becomes its own block model on that mesh. The mesh is the small text file listing the cell widths; the model files are long single-column lists of values. A Res3DInv .inv gives the last iteration's resistivity and its IP model as two block models." },
      { name: "Import > CSV", gist: "one row per block", what: "Reads one row per block: the centre, usually the size, and value columns.", more: "Check the x / y / z and size columns in the dialog before importing. Each chosen value column becomes a model. A file with no values, only rock names or codes, becomes a model of units with one colour per unit: where it is merged, each block takes the unit with most volume, and grade-tonnage, pits and stopes do not take it, for it has no grade. Without size columns the size is worked out from the spacing of the centres, and the import says so. A file GeoStrix wrote keeps its partial blocks, hole and sample counts, support and domains, and so does its OMF or .geoh5; for another program's file, pick the column that holds the volume inside the model under Filled volume." },
      { name: "Import > GOCAD SGrid", gist: "an SGrid and its property files", what: "Reads a GOCAD stratigraphic grid: the .sg file together with its points file and its property files.", more: "The side files have names like model__points@@ and model__Density@@; select them all with the .sg file." },
      { name: "Values are", what: "What the numbers are, guessed from the file name.", more: "How to choose: Set it right: it sets units, log colours and merging. Chargeability, resistivity, conductivity, susceptibility, density, a grade or other; the guess reads chg, res, con, sus, den in the name. It decides how cells are averaged if the model is merged to fit the cell budget." },
      { name: "Range / Stretch", what: "The values the colours span; by default 2–98 % of the cells.", more: "The 2–98 % stretch stops one extreme cell washing the model out; values outside take the end colours. A typed range colours two models, or two dates, the same way." },
      { name: "Style: Continuous gradient / Classified (stepped)", what: "A smooth ramp, or classes with sharp edges.", more: "How to choose: Classes to read a cut-off; the ramp for shape." },
      { name: "Classify", what: "Classes from the model's own values (equal interval, quantile, Jenks…).", more: "How to choose: Quantile or Jenks for most inversions; log-linear for resistivity. Also log-linear, normal and log-normal distribution. Inversion values bunch at the low end; resistivity and conductivity span several decades. Air cells and cells outside the range are left out." },
      { name: "Opacity", what: "How see-through the blocks are.", more: "Lower it to see the drillholes inside; the range hides whole bands of values instead." },
      { name: "On holes", gist: "model values down each hole", what: "The model's value in every cell each hole crosses, as a downhole layer to compare with the logs.", choose: "Check an anomaly against the holes before trusting it." },
      { name: "Terrain from the model's top (offline)", what: "Uses each column's top cell as a terrain, as fine as the mesh: samples without elevation sit on it and sections follow it.", more: "For no internet and no DEM; the model's air cells must be marked as no-data." },
      { name: "Fit, Data fit, Electrodes", what: "On a 3D DC / IP model: how well it fits, its readings, and its electrodes in the 3D view.", more: "Data fit opens the readings in DC resistivity / IP line." }, // TASKS.csv #5984
      { name: "CSV, VTK, Zip", what: "The exports: a block-model CSV, VTK for ParaView, or a zip for other software.", more: "The CSV takes Datamine-style or Micromine-style column names, under Fine-tune: pick the ones your other software reads. In VTK, empty blocks are NaN. The zip holds the UBC mesh + model, .omf, .obs observed / predicted data, GeoTIFF depth slices and provenance.txt, so how the model was made stays beside it." },
      { name: "3D view cell budget", what: "A model over the cell budget (default 100,000 cells) is merged into bigger blocks on import.", more: "Set it under Fine-tune: see 3D view cell budget. The import message says how much was merged. For an OMF model, Crop block models to the drillholes comes first." },
    ],
    warnings: [
      { says: "18,240 cells at -99999 (this model's air) left out.", do: "Nothing, if the count matches the mesh above ground.", more: "Cells above the topography are flagged: not rock. The flag is often -1, -100 or 1e-8. If real rock values were dropped, check the model's no-data value in its own software." },
      { says: "Block size from the centroid spacing: dx 10, dy 10, dz 5. Check it.", do: "Compare with the model's documentation.", more: "The CSV had no size columns. A sub-blocked model without size columns cannot be rebuilt exactly." },
      { says: "Values span 0.0010 to 13 (4 decades), so colours are log-spaced.", do: "Nothing; set Values are if it guessed wrong.", more: "Colours and sliders step on a log scale." },
    ],
    howto: { folded: true,
      sample: "your own contractor's model (no sample has one)", // TASKS.csv #4403, #4545
      steps: [
        "3D Modelling > Block models > Import > UBC mesh.",
        "Select the mesh and every model file of the inversion together, then Open.",
        "Read the import message.",
        "On the model's card, check Values are.",
        "The model shows in StrixViewer; press On holes on its card to put its values on the holes.",
      ],
    },
    related: ["cell-budget", "omf", "mag-grav-inversion", "point-survey"],
  },
  {
    id: "cell-budget",
    area: "3D Modelling",
    title: "3D view cell budget",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Under Block models > Fine-tune: the most cells drawn per imported model.",
    picture: { diagram: "geoCellMerge", alt: "A model as in the file, many small cells, merged two by two by two into bigger cells for the 3D view: the same volume." }, // TASKS.csv #4564
    // #4563 — the default stated, one message and its other wordings folded; #4571 — the caution is a caution, not a "Use instead"
    cautions: ["Applies when a model is read: import it again."],
    keys: ["Cells in one block model", "Reset to default"],
    summary: "Sets the most cells the 3D view draws for one imported block model; a larger one is merged into bigger blocks on import.",
    more: "It covers UBC meshes, block-model CSVs and OMF volumes, and protects a modest computer from a model too large to draw or to hold in memory. The import message says how much a model was merged. Point surveys, rasters and the models GeoStrix makes itself (Mag / gravity and DC / IP inversions) are not merged by it, and grade estimation has its own block-count choice. It is kept on this computer, not in the project: a project opened on another computer uses that computer's budget.",
    notFor: [],
    fields: [
      { name: "Cells in one block model", gist: "larger models are merged into bigger blocks", what: "A large OMF / UBC block model is averaged down to this many cells for the 3D view. The default is 100,000.", more: "How to choose: Raise it on a computer with plenty of memory; lower it if the view slows. Between 10,000 and 2,000,000 cells. Each million cells takes about 0.4 GB of memory while the model is open, and drawing gets slower, most on older or integrated graphics." },
      { name: "Reset to default", gist: "back to 100,000 cells", what: "Goes back to the default budget.", more: "How to choose: After a large import, so later ones do not fill memory." },
    ],
    warnings: [
      { says: "Block-averaged from 2,400,000 to 600,000 cells (2×2×1 into one) to fit the 1,000,000-cell budget. …", more: "… For finer detail, raise it (Block models > Fine-tune) and re-import. An OMF volume says \"Coarsened from … cells (merged 2×2×1 blocks)\" and a block-model CSV says \"(… merged 2×2×1 to fit the … budget: …)\". The merged value is the volume-weighted mean, so total tonnes and metal hold, but blocks above and below a cut-off are averaged and the figures above it change. For a CSV, take volumes from the exported COVERAGE and VOLUME_M3 columns, since merged blocks can cover more volume than the originals.", means: "A model was merged to fit the budget." },
    ],
    howto: { folded: true,
      sample: "your own large model",
      steps: [
        "3D Modelling > Block models > Fine-tune: type a number, about 0.4 GB per million cells.",
        "Import the model again.",
      ],
    },
    related: ["block-models", "omf"],
  },
  {
    id: "omf",
    area: "3D Modelling",
    title: "Open Mining Format (.omf)",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Under All tools: reads OMF v1 points, lines, surfaces and volumes.",
    picture: { diagram: "geoOmfRoutes", alt: "An OMF v1 file: points, lines and surfaces go to the 3D view, volumes to Block models; grid surfaces and v2 files are skipped." }, // TASKS.csv #4566
    figure: { help: "lands", alt: "In the right coordinate system a layer lands on the holes; in the wrong UTM zone it lands far away." },
    // #4565 — what comes in, the v1 limit, the buttons and where each object goes; #4555 — .geoh5 and the crop; #4546 — a statement once
    cautions: ["OMF v2 files are not read: export again as v1."],
    instead: [{ text: "UBC meshes, block CSV", to: "Block models", page: "block-models" }],
    keys: ["OMF", "ANALYST", "Crop block models to the drillholes"],
    summary: "Imports an Open Mining Format v1 file or a Geoscience ANALYST file: points, lines and surfaces to the 3D view, volumes to Block models.",
    more: "OMF files are written by Leapfrog, Oasis montaj / Geosoft and other programs. Large volumes are merged to the 3D view cell budget. A volume with only rock names or codes becomes a model of units with one colour per unit, not a grade. The same file can be dropped on StrixViewer or picked with Add data: its points, lines and surfaces join the Boundaries and models list there, with their colour and opacity, and a project with no coordinate system yet is asked for one once.",
    notFor: [
      "Grid-based surfaces are skipped; OMF points are an object, not a Point survey: they cannot be gridded or inverted.",
    ],
    fields: [
      { name: "OMF", gist: "what came in", what: "Reads one .omf file; the message says what was imported, merged and skipped." },
      { name: "ANALYST", gist: "also read", what: "Reads a Geoscience ANALYST file (.geoh5): its points, curves, surfaces, block models and 2D grids.", more: "The message says what was read. Like OMF, it carries no coordinate system: open the project in the file's." },
      { name: "Crop block models to the drillholes", gist: "for a model too big", what: "Switch it on and type a buffer in metres: a block model is cut to the drilled area plus the buffer before it is merged.", more: "How to choose: The first answer to a model that is too large, before raising the cell budget: the cells keep their own size where the holes are. It needs drillholes in the project." },
      { name: "Object list (show / hide, kind, remove)", what: "One entry per point set, line set or surface: show, hide or remove it.", more: "How to choose: Hide large surfaces: they cost drawing time." },
      { name: "Colour", what: "The object's colour, from the file when it has one." },
      { name: "Another attribute of a volume / Add as a block model", what: "Shown when a volume holds more attributes: pick one, press Add as a block model.", more: "How to choose: Add the final iteration; the source program's notes say which. Two inversion iterations, or resistivity and chargeability: the first was imported. Only that volume is read again, as its own entry." },
      { name: "Block models from the file", what: "Each volume becomes a card in Block models; air cells are no data.", more: "How to choose: Check Values are, the range and the units there. Each is coloured by the file's own colour map, or on log-spaced colours when its values span two decades or more." },
    ],
    warnings: [
      { says: "This is an OMF v2 file (ZIP-based container) — GeoStrix only supports OMF v1 so far (the format most exporters, including Oasis montaj/Leapfrog, still actually produce). …", more: "… Re-export as OMF v1 if your source tool offers a choice.", do: "Export it again as OMF v1." },
      { says: "Unsupported OMF version tag \"OMF-v1.0.0\" — expected \"OMF-v0.9.0\".", means: "A v1 file carries the tag OMF-v0.9.0; this one is another version, or damaged.", do: "Export it again as OMF v1." },
      { says: "Skipped: Volume1 (volume has no numeric cell attribute to render).", do: "Export it another way: a triangulated surface, a UBC mesh, a CSV.", more: "Each element is named with the reason. The reasons: a grid-based surface, an unrecognized element class, or a volume with no numeric value to show." },
      { says: "\"grade_model.omf\" holds 3,600,000 blocks, about 1.4 GB of memory: this can slow a laptop. …", more: "… Import it? (A lower cell budget coarsens it.) Asked over 500,000 blocks.", do: "Cancel and crop to the drillholes or lower the 3D view cell budget first, or close other programs." },
      { says: "It lies 48 km from the drillholes: check its coordinate system (a neighbouring UTM zone?).", more: "Usually another coordinate system.", do: "Check the export CRS; Maps > A layer moves a wrong zone." },
      { says: "model: 18,240 cells at -1.00e+5 (the value this model uses for air above the ground) treated as air (no data).", more: "Cells above the ground carry a flag value.", do: "Nothing, if the count matches the mesh above the ground." },
    ],
    howto: { folded: true,
      sample: "your own .omf file (no sample has one)", // TASKS.csv #4403
      steps: [
        "Press All tools (top right of the ribbon).",
        "Open the project in the OMF file's coordinate system.",
        "3D Modelling > OMF > OMF, and pick the file.",
        "Read the message: merging, air cells, other attributes.",
        "The volumes are in Block models; the points, lines and surfaces are in StrixViewer.",
      ],
    },
    related: ["block-models", "cell-budget"],
  },
  // Drillholes
  {
    id: "downhole-logs",
    area: "Geophysics",
    title: "Downhole logs",
    // TASKS.csv #3981 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "Compares a downhole log between logged codes and against an assay.",
    picture: { drop: ["log", "plot"], alt: "A hole's log, and a box plot and scatter of its readings." },
    shot: [{ src: "geophysics/downhole-logs-box.webp", alt: "Downhole logs on WA bedded iron: 1, the log, Magnetic susceptibility; 2, By code of, Lithology; 3, one box per code." }, { src: "geophysics/downhole-logs-scatter.webp", alt: "Further down the same panel: 4, Against element, Fe; 5, the scatter of the log against it; 6, the Spearman and Pearson correlations." }], // TASKS.csv #4549 — captured from a test Electron on the bundled sample
    instead: [{ text: "Gridding the log", to: "Estimation or Grade shell", page: "grade-estimation" }],
    keys: ["Log", "By code of", "Against element"],
    strip: ["Open WA bedded iron", "Open Downhole logs", "Pick a log", "Pick an element"], // TASKS.csv #4403 — a bundled sample with logs
    related: ["import-drillholes", "grade-estimation", "block-models"], // #4601: the pages a reader needs next
    summary: "Compares a downhole log between the logged codes (a box plot) and against an assay element (a scatter).",
    more: "A phyllic or argillic zone that destroyed magnetite shows as a low mag-susc code; pyrrhotite as mag susc rising with Fe or S. Readings outside the valid range, and despiked spikes, are left out here and in Estimation and Grade shell.", // TASKS.csv #4548 — cut to what the plots need
    notFor: [],
    fields: [
      { name: "Log", gist: "mag susc, SG, RQD, recovery", what: "Mag. susc., Specific gravity, RQD, Recovery or a custom numeric column.", more: "Read as imported: a susceptibility is not rescaled to SI. In Fine-tune: Unit, Valid range and Despike (m)." },
      { name: "By code of", gist: "the layer that groups it", what: "The layer whose code groups each reading: boxes in Plot, figures in Table.", more: "Readings outside every interval group as (not logged). The whiskers run from P2 to P98 of each code." },
      { name: "Scale", what: "In Fine-tune: Automatic, Logarithmic or Linear axes." }, // TASKS.csv #4600: the names on screen
      { name: "Against element", gist: "paired by hole and depth", what: "In Element: the assay element each reading is paired with, by hole and depth.", more: "Each reading, or Sample mean (the log's mean over each sample). Gives Spearman's rank correlation and Pearson." },
    ],
    warnings: [
      { says: "No downhole log yet: import mag susc, SG, RQD or recovery readings as a drillhole layer (StrixViewer > Add layer).", do: "Import the log on the StrixViewer tab." },
      { says: "No code of Lithology has three or more readings of this log.", do: "Pick another layer, or import the log for more holes." },
      { says: "Fewer than three readings fall inside an assay interval of the same hole.", do: "Check the hole ids match." },
    ],
    howto: { folded: true,
      sample: "WA bedded iron",
      steps: [
        "File > Open Sample Project > WA bedded iron.",
        "Geophysics > Downhole logs.",
        "Log: Magnetic susceptibility.",
        "By code of: Lithology; read the medians in Table.",
        "Element, Against element: Fe; read the Spearman correlation.",
      ],
    },
  },
];
