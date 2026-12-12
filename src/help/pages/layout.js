// The Layout tab (the report figure: pages, paper, title block, scale bar, credits, export) and the Maps plan view, written from the notes the tool itself carries (see src/help/content.js for
// the page format).
// TASKS.csv #3899 (T4) — rewritten to the rule of plan_fable 3.2: short summaries and fields, the detail behind "More", the Layout sheet diagram.
export default [
  {
    id: "layout",
    area: "Layout",
    title: "Layout",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); the summary and the rest are in its folds. Its diagram is the card's picture.
    line: "Puts report figures on pages and prints them as a PDF or PNG.",
    picture: { diagram: "layoutSheet", alt: "A Layout page: a view takes most of it, the legend, north arrow and scale bar beside it, the title block along the foot." },
    cautions: ["A scale bar is right only for the view it is assigned to."],
    instead: [{ text: "True map work", to: "export layers to a GIS", page: "export-formats" }, { text: "The vector figure", to: "PDF, not PNG" }],
    keys: ["Current view / Drill plan / Theme view", "Scale 1 : and Typed scale 1 :", "Templates"],
    strip: ["Pick the paper", "Add a Drill plan", "Type the scale", "Add a Title block", "Assign the scale bar", "Export PDF"],
    summary: "Puts report figures together: pages of views, a title block, scale bar, north arrow and legend, printed as a PDF or a PNG.",
    more: "Views are snapshots of the 3D view, drill plans, sections and strip logs. Each page has its own paper and orientation. A section or strip log sent from its window goes on the open page when it fits, else on a page of its own; a retaken snapshot keeps its scale. The data owner's credit is printed on every page the app makes.",
    notFor: [
      "It is not a GIS: a drill plan is a picture of the view with a scale bar tied to it. Export layers to a GIS for true map work.",
      "A PNG is a picture of one page; the PDF is the vector figure.",
      "A scale bar is right only for the view it is assigned to.",
    ],
    fields: [
      { name: "Add page / page size and orientation", what: "Each page's paper (A4, A3, A2, A1, A0, Letter, Legal or Tabloid), landscape or portrait.", more: "How to choose: The paper the report prints on, before you place views. Letter is 8.5×11 in, Legal 8.5×14 in, Tabloid 11×17 in; a document can mix sizes. Changing the paper re-lays the starter template (frame, title, title block, north arrow, scale bar, credit); elements you added stay put." },
      { name: "Current view / Drill plan / Theme view", gist: "what a frame shows", what: "A snapshot of the 3D view, a plan of the collars, or a live view of a saved theme.", more: "How to choose: Drill plan for a location figure; Current view for a 3D figure; Snapshot to Layout from a section or strip log." },
      { name: "Scale 1 : and Typed scale 1 :", gist: "from the list, or typed", what: "A view's scale, from the list or typed (1 : 6,000).", more: "How to choose: The scale the report states; Fit the holes picks the roundest scale that fits." },
      { name: "Viewport: View, Scale, Refresh", gist: "pick the view, set the scale, capture", what: "View takes a theme or the current 3D view, and Adjust the view lets you orbit it. Scale sets an exact scale, or Fit the holes picks a round one. Refresh captures again; the Result gives the scale, the ground the frame covers and when it was taken.", more: "How to choose: Tick True scale (orthographic) for an exact scale, and set the 3D view to Top for a map. Fine-tune holds the frame, the scale printed in it, the coordinate grid, Assign scale bar and Sync north arrow. A frame at a fixed scale shows the ground its size covers: resize it and refresh for more or less. The coordinate grid needs a top-down, true-scale capture. Show the extent of draws another viewport's ground on this one, as an inset map; both need that capture." },
      { name: "Legend: Source, Size, Rows", gist: "bind it, size it, edit the rows", what: "Source binds the legend to a viewport or section and loads its rows. Size sets the width, height and columns; blank, it grows with its rows. Rows edits, moves and removes them.", more: "How to choose: Codes per layer lists the commonest codes and counts the rest. Load from view again after the view changes; rows you edited are kept until you load. Set a code order with the arrows and every legend loaded from a view takes it." },
      { name: "Table: Rows, Columns, Text", gist: "which rows, which columns, the title and note", what: "Rows sets the first row, the row limit and a hole filter. Columns adds fields and can put two columns side by side. Text sets the title, a note and the text size.", more: "How to choose: A collar table follows the project's collars, by hole, and counts the rows beyond its limit in the last line; a surface-sample table follows the samples, highest first. A long collar table continues on new pages from the last step." },
      { name: "Drill plan: Frame, Holes, Colour",gist: "scale and frame, which holes, how coloured", what: "Frame sets the scale, fits the holes at a round scale and can fill the page. Holes filters them and sets the labels. Colour colours them by a field or a grade.", more: "How to choose: The plan is drawn from the collars and surveys, not the 3D view; the sheet says how the traces were drawn. Insert > Scale bar binds to it. Fine-tune holds the typed scale, the grid, the centre, the text size and the key's lines." },
      { name: "Fill the page", what: "The frame takes the room the title, scale bar and credit leave.", more: "How to choose: For a figure that is the page; set the scale after." },
      { name: "Only the N of M holes checked in StrixViewer", what: "A drill plan shows only the holes checked in StrixViewer while ticked.", more: "How to choose: Ticked for one campaign or area; unticked for every hole." },
      { name: "Grid (m), Centre E / Centre N", what: "The grid spacing (blank: about five lines; 0: none) and the plan's centre.", more: "How to choose: Centre the drilling clear of the title block and key." },
      { name: "Collar table", what: "The collars' coordinates, azimuth, dip and depth, kept up to date.", more: "How to choose: Add it once the holes are final; a long one continues on its own page. A table sent from Best intercepts is a copy: send it again after changing its settings." },
      { name: "Split over 3 pages at 1 : 500", what: "Lays a strip log taller than the page over new pages at that depth scale.", more: "How to choose: Choose the depth scale first; split only to read the log at that scale." },
      { name: "Use on the whole page (Typeface)", what: "Gives every element on the page the selected element's typeface.", more: "How to choose: Exo 2 travels with the app; another typeface must be on the reader's computer too." },
      { name: "Part of this element reaches past the sheet's edge", what: "Part of the element will be cut off in the export.", more: "How to choose: Move it or make it smaller; the export checks every page and asks first." },
      { name: "Snapshot to Layout (sections, strip logs)", what: "Sends the open section or strip log as a page, with its scale and title block.", more: "How to choose: Set the buffer, exaggeration or depth scale first: the scale is part of the snapshot." },
      { name: "Title block", what: "A ruled box of labelled rows; values can hold tokens filled in when printed.", more: "How to choose: See Title block and tokens. Tokens: {project}, {date}, {page}, {pages}, {pagename}, {scale}, {crs}, {credits}, {north}, {convergence}. The first row prints bold." },
      { name: "{credits} and the data credit", what: "The data owner's and the fetched layers' credits, in the title block and along the page foot.", more: "How to choose: Leave it on. Pages the app makes (snapshots, Atlas pages, table continuations) get the line too; a page you build from nothing has it only with the {credits} token." },
      { name: "Scale bar", what: "A bar in metres; Assign scale bar to this view ties it to that view's scale.", more: "How to choose: Assign one to every view a reader will measure from. A tied bar sits under its view and follows its scale; edit its number and it resizes. A bar added from the ribbon belongs to no view. On a strip log choose the depth scale so the paper height is exact." },
      { name: "North arrow", what: "A north arrow, with declination and convergence if you want them.", more: "How to choose: Set it from the project's coordinate system; with a local grid it says local grid north." },
      { name: "Legend, text, rectangle, arrow, callout, freehand", what: "Annotations; the legend lists the colours the page's views use.", more: "How to choose: Add the legend after the views are final." },
      { name: "Templates", gist: "save a page to reuse", what: "Save template keeps the page for reuse; Templates lists starters and yours.", more: "How to choose: Save your own once the title block and credit are right." },
      { name: "Export PDF / Export PNG", what: "The PDF prints every page at its paper; the PNG saves the current page.", more: "How to choose: PDF for the report; PNG at 300 dpi for print, 150 for a screen." },
    ],
    warnings: [
      { says: "Snapshot taken again with its text at print size, at the same plot scale.", do: "Check the scale bar; reassign it if you moved or resized the view." },
      { says: "Scale bar assigned (m): it follows this view's scale; edit the number any time and the bar resizes to match.", do: "Nothing; edit the number to change the length." },
    ],
    howto: {
      sample: "Macpass",
      steps: [
        "Open the Macpass sample (the empty StrixViewer offers it), then the Layout tab.",
        "Choose the paper (Letter, landscape) and add a Drill plan.",
        "Type the scale, or Fit the holes.",
        "Add a Title block with {scale}, {page} of {pages} and {credits}.",
        "Select the plan, Assign scale bar to this view, and check it against a known distance.",
        "Export PDF, or Export PNG at 300 dpi.",
      ],
    },
    related: ["layout-title-block", "maps-plan-view", "export-formats", "view-basics"],
  },
  {
    id: "layout-title-block",
    area: "Layout",
    title: "Title block and tokens",
    // TASKS.csv #3982 — the card (#3967's plan, section 8); the summary and the rest are in its folds
    line: "The labelled box in a corner; tokens fill in when the page prints.",
    picture: { diagram: "layoutSheet", alt: "A Layout page with its title block along the foot." }, // the token-to-text picture when it is drawn
    cautions: ["Several scales on a page: a scale bar on each view, not one {scale}."],
    keys: ["{project} and {date}", "{page}, {pages} and {pagename}", "{scale}", "{credits}"],
    summary: "The labelled box at a figure's corner. A value can hold tokens GeoStrix fills in when the page is shown and printed.",
    more: "The same tokens work in any Layout text.",
    notFor: [
      "A token is filled from the project and the page: with no project name, {project} prints nothing.",
      "A page with several scales needs a scale bar on each view, not one {scale}.",
    ],
    fields: [
      { name: "{project} and {date}", gist: "the project's name; the date printed", what: "The project's name, and the date the page is shown or printed.", more: "How to choose: Type a fixed date on a figure you have issued." },
      { name: "{page}, {pages} and {pagename}", gist: "page number, count and name", what: "This page's number, the number of pages, and the page's name.", more: "How to choose: Use them so a figure set renumbers itself." },
      { name: "{scale}", gist: "the view scale, as 1 : n", what: "The page's view scale, as 1 : n.", more: "How to choose: Put a bar on the view too: a number cannot be checked on paper. The first fixed-scale view's, else the first true-scale one, else an approximate scale of the first view." },
      { name: "{crs}", what: "The project's coordinate system (EPSG code and name).", more: "How to choose: Always on a map figure." },
      { name: "{credits}", gist: "the data credit", what: "The data credit and the credits fetched terrain and imagery ask for.", more: "How to choose: On every figure that shows another party's data." },
      { name: "{north} and {convergence}", what: "Which north the maps are drawn to, and the angle from grid to true north.", more: "How to choose: For field use, where grid and true north matter. Taken from the page's north arrow when it has one, else from the coordinate system at the centre of the collars." },
    ],
    warnings: [
      { says: "Filled in when the page is shown and printed", do: "Read the final text on the page, not in the sidebar." },
    ],
    howto: {
      sample: "Harry",
      steps: [
        "On the Layout tab choose Title block in the ribbon.",
        "In the sidebar, put {project}, {scale} and {crs} in its values.",
        "Add rows for the author and {credits}.",
        "Save template, so the next report starts with the same block.",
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
    more: "Hole ids are labelled where there is room, traces can be drawn in plan, and the plan can be sent to Layout as a picture sharp at the page's size.",
    notFor: [
      "A trace in plan shows where a hole goes, not what it hit: use a section for that.",
      "A plan in degrees is not to scale in metres: set the project's coordinate system first.",
      "North up is grid north; the note by the north arrow gives the difference from true north.",
    ],
    fields: [
      { name: "Grid a per-hole value…", what: "One value from each hole (the highest, a length-weighted mean, a depth to a threshold, a coded log's thickness) gridded at the collars or the intercepts; the Result says how many holes were gridded.", more: "How to choose: Holes that share a collar point are combined in one cell, and holes within a cell of each other count as one site; under 5 sites the grid only spreads a few values, so Blank beyond is kept to the sites. The grid's range sits beside the holes' own: a grid of few holes need not reach the highest of them. It is in the Collars panel of this view." },
      { name: "Colour collars by", gist: "a field, or an element per hole", what: "The collar colours: one colour, a collar field, or per hole the highest or mean value of an element.", more: "How to choose: A field (year, drill type) for a campaign figure; grade only with its unit. A field shows its 15 commonest values, the rest as Other. Say so when you colour by the highest value." },
      { name: "Shape by / Size by the value's class", what: "Shapes collars by a second field and sizes them by the colouring class.", more: "How to choose: Shape for a category, size for an ordered value." },
      { name: "Class breaks / Colour at", what: "The grade classes (quintiles or typed), drawn at the collar or the highest interval.", more: "How to choose: Type breaks to match a table; the highest interval shows where the best grade is." },
      { name: "Hole ids", what: "Labels the holes where there is room; the note counts those left out.", more: "How to choose: Zoom to the area before capturing." },
      { name: "Only the N of M holes checked in StrixViewer", what: "The plan follows the holes checked in StrixViewer while ticked.", more: "How to choose: Ticked for one campaign; unticked for every hole." },
      { name: "Hole traces (a tick at the toe)", gist: "where each hole goes in plan", what: "Each hole's trace in plan, a tick at its end.", more: "How to choose: On for inclined holes; off for a clean collar map." },
      { name: "Grade × thickness legend", gist: "circles sized by grade × thickness", what: "Circles sized by grade × thickness at each intercept; a ring for a hole with none.", more: "How to choose: Clear it before a figure about something else." },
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
