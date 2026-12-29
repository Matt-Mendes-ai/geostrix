// The Layout tab (the report figure: pages, paper, title block, scale bar, credits, export) and the Maps plan view, written from the notes the tool itself carries (see src/help/content.js for
// the page format).
// TASKS.csv #3899 (T4) — rewritten to the rule of plan_fable 3.2: short summaries and fields, the detail behind "More", the Layout sheet diagram.
export default [
  {
    id: "layout",
    area: "Layout",
    title: "Layout",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); the summary and the rest are in its folds.
    // TASKS.csv #4377-#4380, #4383, #4589, #4590 (the manual review, Matt: "less text and more diagrams and figures") — the one-click Sheets lead, the
    // walk-through is Plan map then Export PDF (all on the Basic ribbon), the other settings are five groups, 'How to choose' is the `choose` field
    line: "Puts report figures on pages and prints them as a PDF or PNG.",
    picture: { diagram: "planMapSheet", alt: "Plan map makes a whole page in one click: the drill plan, legend, north arrow, scale bar, title and data credit." },
    shot: { src: "layout/plan-map-sheet.webp", alt: "The Layout tab on Macpass after Plan map: 1 Plan map, 2 Add and 3 Export PDF on the ribbon; 4 the drill plan, 5 legend, 6 north arrow, 7 scale bar, 8 title and 9 data credit on the page; 10 the sidebar." },
    tutorial: "sections-and-layout",
    cautions: ["A scale bar is right only for the view it is assigned to."],
    instead: [{ text: "True map work", to: "export layers to a GIS", page: "export-formats" }],
    keys: ["Plan map / Cross-section / Hole log / Intercepts table", "Add", "Scale", "Export PDF / Export PNG"],
    strip: ["Open Macpass", "Layout tab", "Plan map", "Export PDF"],
    summary: "Puts report figures together: pages with a drill plan (a collar plan), a 3D view, a section or a strip log (a drillhole log), with a title block, scale bar, north arrow and legend, printed as a PDF or a PNG.",
    when: "When a figure has to leave GeoStrix: a report, a sheet to print or a PDF to send.", needs: "A view to place: a section, a 3D view, a plan or a strip log. The title block, scale bar, north arrow and legend are made for you.", // TASKS.csv #5215 — the learning paths: when to use it, what it needs, what you get
    result: "A page with the view, legend, north arrow, scale bar and title block, ready for File > Export PDF.",
    more: "A viewport is a frame on the page that shows the 3D view; a theme is a view saved in StrixViewer; a snapshot is a picture of a section or strip log at its scale. Each page has its own paper and orientation. A section or strip log sent from its window goes on the open page when it fits, else on a page of its own; a snapshot taken again keeps its scale. Pages the app makes print the data owner's credit.",
    notFor: [
      "It is not a GIS: a drill plan is a picture of the collars with a scale bar tied to it. Export layers to a GIS for true map work.",
      "A PNG is a picture of one page; the PDF is the vector figure.",
      "A scale bar is right only for the view it is assigned to.",
    ],
    fields: [
      { name: "Plan map / Cross-section / Hole log / Intercepts table", gist: "a finished page in one click", what: "A new page laid out from the project, with legend, north arrow, scale bar, title and data credit.", choose: "Plan map for the collars; the others for the newest section, strip log or Best intercepts table sent to Layout.", more: "Plan map draws the holes checked in StrixViewer, and every planned one, at a round scale. A deep log or a long table goes on over more pages. The Hole log sheet has the log's keys in its box; the Intercepts table marks its holes on a small map and counts what it leaves out. A button that has nothing to lay out says what to send first: Snapshot to Layout in a section window, Add to Layout in a strip log, or a table from Best intercepts." },
      { name: "Add", gist: "text, north arrow, scale bar, legend, title block", what: "Adds text, a north arrow, a scale bar, a legend, a title block or a collar table to this page.", choose: "A page from Plan map needs none of them; add a title block for a report set.", more: "With All tools the menu also holds Logo and Samples table." },
      { name: "Scale", gist: "from the list, or typed", what: "The drill plan's scale, from the list or typed (1 : 6,000).", choose: "The scale the report states; Fit the holes picks the roundest scale that fits.", more: "Click the plan to show it in the side panel. A section snapshot has its own Scale, for its length along the line." },
      { name: "Export PDF / Export PNG", gist: "PDF: every page; PNG: this page", what: "The PDF prints every page at its paper; the PNG saves the current page.", choose: "PDF for the report; PNG at 300 dpi for print, 150 for a screen.", more: "The PNG's resolution is in the page bar." },
      { name: "Page: paper, orientation, templates, typeface", what: "Each page's paper (A4, A3, A2, A1, A0, Letter, Legal or Tabloid) and orientation, in the page bar.", choose: "Pick the paper before you place views; a document can mix sizes.", more: "Changing the paper lays out the starter elements again (frame, title, title block, north arrow, scale bar, credit); elements you added do not move. With All tools, Save template keeps a page for reuse and Templates lists the starters and yours. Whole page gives every element the selected element's typeface: Exo 2 is included with GeoStrix, another typeface must be on the reader's computer too. The Draw group (All tools) adds a rectangle, arrow, callout or freehand line. Part of an element past the sheet's edge is cut off; the export checks every page and asks first." },
      { name: "Current view / Drill plan / Theme view", what: "A snapshot of the 3D view, a drill plan, or a viewport of a theme.", choose: "Drill plan for a location figure, Current view for a 3D figure.", more: "Drill plan and Theme view are on the ribbon with All tools; Plan map is the Basic way to a drill plan." },
      { name: "Drill plan: Scale, Holes, Colour", gist: "scale and frame, which holes, how coloured", what: "Scale, or Fit the holes for a round one, and Fill the page. Under it a hole filter and the labels, then a colour by a field or a grade.", choose: "Only the holes checked in StrixViewer, ticked, for one campaign or area.", more: "The plan is drawn from the collars and surveys, not the 3D view. Fill the page enlarges the frame. The frame takes the room the title, scale bar and credit leave. Fine-tune holds the typed scale, the grid spacing, the centre and the text size." },
      { name: "Viewport: View, Scale, Refresh", gist: "pick the view, set the scale, capture", what: "View takes a theme or the 3D view; Scale sets an exact scale, or Fit the holes picks a round one; Refresh captures again.", choose: "Tick True scale (orthographic) and set the 3D view to Top for a map at an exact scale.", more: "A frame at a fixed scale shows the ground its size covers: resize it and refresh for more. Fine-tune holds the coordinate grid, Assign scale bar and Sync north arrow; the grid and Show the extent of need a top-down, true-scale capture." },
      { name: "Legend: source, columns, rows", gist: "bind it, size it, edit the rows", what: "The line under its name binds it to a view; Reload loads the rows. Point at a row to move or remove it; type over its name.", choose: "Add the legend once the views are final.", more: "Reload after the view changes; rows you edited are kept until then. Set a code order with the arrows and every legend loaded from a view takes it." },
      { name: "Table: Rows, Columns, Text", gist: "which rows, which columns, the title and note", what: "Rows sets the first row, the row limit and a hole filter. Columns adds fields. Text sets the title, a note and the text size.", choose: "Add a collar table once the holes are final.", more: "A collar table follows the project's collars and continues on new pages; a table sent from Best intercepts is a copy, so send it again after changing its settings. A strip log taller than the page can be split over pages at its depth scale." },
      { name: "Scale bar, north arrow, title block", what: "A bar in metres, a north arrow, and a ruled box of labelled rows.", choose: "A scale bar for every view a reader will measure from.", more: "Assign scale bar to this view ties a bar to a viewport: it sits under the view and follows its scale. A drill plan ties the page's bar itself; a bar from Add belongs to no view. The north arrow follows the project's coordinate system (with a local grid it says local grid north) and can show declination and convergence. A title block's values can hold placeholders: see Title block and placeholders." },
      { name: "Snapshot to Layout", what: "In a section or strip log window: sends it to Layout as a picture at its scale.", choose: "Set the buffer, exaggeration or depth scale first: the scale is part of the snapshot.", more: "Layout names the page; Back to section returns." },
    ],
    warnings: [
      { says: "Redrawn at print size, same scale.", do: "Check the scale bar; reassign it if you moved or resized the view." },
      { says: "Scale bar assigned (100 m): it follows this view's scale; edit the number any time and the bar resizes to match.", do: "Nothing; edit the number to change the length." },
    ],
    howto: {
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon.",
        "Open the Layout tab.",
        "Press Plan map: a new page with the drill plan, legend, north arrow, scale bar, title and data credit.",
        "Press Export PDF and save: a PDF of the pages.",
        "To change the page: click the plan, then pick a Scale or press Fit the holes.",
        "Set the paper and orientation in the page bar.",
        "Add > Title block for a block of labelled rows.",
        "Export PNG for a picture of this page.",
      ],
    },
    related: ["layout-title-block", "maps-plan-view", "export-formats", "view-basics"],
  },
  {
    id: "layout-title-block",
    area: "Layout",
    title: "Title block and placeholders",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); the summary and the rest are in its folds.
    // TASKS.csv #4498-#4500 (the manual review) — 'placeholders', the app's word; one setting per placeholder (a ten-row table); the typed rows beside the
    // printed ones as its picture; the walk-through on the bundled Macpass, from the Basic ribbon
    line: "The labelled box in a corner; placeholders fill in when the page prints.",
    picture: { diagram: "placeholderRows", alt: "You type {project}, {scale}, {date} and {page} of {pages}; the page prints the project's name, the scale, the date and 2 of 2." },
    cautions: ["Several scales on a page: put a scale bar on each view."],
    keys: ["{project}", "{scale}", "{page}", "{credits}"],
    strip: ["Add > Title block", "Read its rows", "Type a title", "Read the page"],
    summary: "The labelled box at a figure's corner. A value can hold placeholders, such as {scale}, that GeoStrix fills in when the page is shown and printed.",
    when: "When a page must name its project, scale, date and data owner, as a figure for a report does.",
    needs: "A project with a data credit if the owner asked for one: Project CRS on the Maps tab has the Data credit box, and a sample brings its own.",
    result: "The credit prints at the foot of the page, and {credits} in any text shows it.",
    more: "The same placeholders work in any Layout text. A new title block already holds {project}, {date}, {scale}, {crs} and {page} of {pages}; its first row prints bold.",
    notFor: [
      "A placeholder is filled from the project and the page: with no project name, {project} prints nothing.",
      "A page with several scales needs a scale bar on each view, not one {scale}.",
    ],
    fields: [
      { name: "{project}", gist: "the project's name", what: "The project's name.", choose: "Name the project first: with no name it prints nothing." },
      { name: "{date}", what: "The date the page is shown or printed.", choose: "Type a fixed date on a figure you have issued." },
      { name: "{page}", gist: "the page number", what: "This page's number.", choose: "With {pages}, a set of figures numbers itself." },
      { name: "{pages}", what: "The number of pages." },
      { name: "{pagename}", what: "The page's name, as on its tab." },
      { name: "{scale}", gist: "the view scale, as 1 : n", what: "The page's view scale, as 1 : n.", choose: "Put a scale bar on the view too: a number cannot be checked on paper.", more: "The first fixed-scale view's, else the first true-scale one's, else an approximate scale of the first view." },
      { name: "{crs}", what: "The project's coordinate system: EPSG code and name.", choose: "On every map figure." },
      { name: "{credits}", gist: "the data credit", what: "The data credit, and the credits fetched terrain and imagery ask for.", choose: "On every figure that shows another party's data.", more: "Pages the app makes (Plan map and the other sheets, snapshots, Atlas pages, table continuations) print the credit along the foot anyway; a page you build from nothing has it only with {credits}." },
      { name: "{north}", what: "Which north the maps are drawn to.", choose: "For field use, where grid and true north differ.", more: "From the page's north arrow when it has one, else from the coordinate system at the centre of the collars." },
      { name: "{convergence}", what: "The angle from grid north to true north.", more: "From the page's north arrow when it has one, else from the coordinate system at the centre of the collars." },
    ],
    warnings: [],
    howto: {
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon, then the Layout tab.",
        "Add > Title block.",
        "The new block is selected: the sidebar lists its rows. Project holds {project}, Scale {scale}, Grid / coordinate system {crs}.",
        "Type a title in the first row's value.",
        "Read the page: the block shows the project's name, the scale and the EPSG code.",
        "With All tools, Save template keeps the block for the next report.",
      ],
    },
    related: ["layout", "maps-plan-view"],
  },
  {
    id: "maps-plan-view",
    area: "Maps",
    title: "Plan view of the drillholes",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "The Maps tab's plan of the collars, coloured by a field or an assay.",
    picture: { drop: ["plan"], alt: "Collars in plan, coloured, on the ground." }, // the three norths when it is drawn
    cautions: ["A trace in plan shows where a hole goes, not what it hit.", "A plan in degrees is not to scale: set the project CRS."],
    keys: ["Colour collars by", "Hole traces (a tick at the toe)", "Grade × thickness legend"],
    summary: "The Maps tab's plan of the collars, coloured by a field or an assay, over your map layers; for location figures.",
    when: "When you need a location figure: where the holes are on the ground and how they are spread.",
    needs: "Collars in a project coordinate system. Hole traces need a survey, and the map layers drawn under them must be visible.",
    result: "A plan of the collars over your map layers, which Plan map in Layout turns into a page.",
    more: "Hole ids are labelled where there is room, traces can be drawn in plan, and the plan can be sent to Layout as a picture sharp at the page's size.",
    notFor: [
      "A trace in plan shows where a hole goes, not what it hit: use a section for that.",
      "A plan in degrees is not to scale in metres: set the project's coordinate system first.",
      "North up is grid north; the note by the north arrow gives the difference from true north.",
    ],
    fields: [
      { name: "Grid a per-hole value…", what: "One value from each hole (the highest, a length-weighted mean, a depth to a threshold, a coded log's thickness) gridded at the collars or the intercepts; the Result says how many holes were gridded.", choose: "Holes that share a collar point are combined in one cell, and holes within a cell of each other count as one site; under 5 sites the grid only spreads a few values, so Blank beyond is kept to the sites.", more: "The grid's range sits beside the holes' own: a grid of few holes need not reach the highest of them. It is in the On the map card of this view." },
      { name: "Colour collars by", gist: "a field, or an element per hole", what: "The collar colours: one colour, a collar field, or per hole the highest or mean value of an element.", choose: "A field (year, drill type) for a campaign figure; grade only with its unit.", more: "A field shows its 15 commonest values, the rest as Other. Say so when you colour by the highest value." },
      { name: "Shape / Size by the value's class", what: "Shapes collars by a second field and sizes them by the colouring class.", choose: "Shape for a category, size for an ordered value." },
      { name: "Class breaks / Colour at", what: "The grade classes (quintiles or typed), drawn at the collar or the highest interval.", choose: "Type breaks to match a table; the highest interval shows where the best grade is." },
      { name: "Hole ids", what: "Labels the holes where there is room; the note counts those left out.", choose: "Zoom to the area before capturing.", more: "Under Labels, at the right of the map, with the hole traces." },
      { name: "Only the N of M holes checked in StrixViewer", what: "The plan follows the holes checked in StrixViewer while ticked.", choose: "Ticked for one campaign; unticked for every hole." },
      { name: "Hole traces (a tick at the toe)", gist: "where each hole goes in plan", what: "Each hole's trace in plan, a tick at its end.", choose: "On for inclined holes; off for a clean collar map." },
      { name: "Grade × thickness legend", gist: "circles sized by grade × thickness", what: "Circles sized by grade × thickness at each intercept; a ring for a hole with none.", choose: "Clear it before a figure about something else." },
    ],
    warnings: [
      { says: "(5 left out: they overlap, zoom in)", do: "Zoom in on the area you are showing." },
      { says: "4 of the holes end more than 10 m from their collar in plan (up to 35 m)", do: "Turn on the hole traces so the figure shows where they go." },
    ],
    howto: {
      sample: "Harry",
      steps: [
        "File > Open Sample Project > Harry, then the Maps tab.",
        "Colour the collars by year; turn on the hole ids and traces.",
        "Zoom to the figure's area and send it to the Layout tab.",
        "Add a title block and a scale bar, then Export PDF.",
      ],
    },
    related: ["layout", "coordinates", "boundaries", "claims"],
  },
];
