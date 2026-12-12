// TASKS.csv #4321 — the seven tutorials of the user manual. Each was walked through in a test copy of GeoStrix (the screenshots in website/help/img are from that
// walk-through: WebP, 1344 px wide, taken by scripts/drive-electron.mjs shot x.webp with CDP_SHOT_SCALE=0.7).
// The English text is the key of the translations in scripts/manual/locales/*.json (test/manual4321.test.mjs fails on a missing one).
// Only data we may ship is used: Macpass (with its credit line), the synthetic six-hole files, and two Western Australian samples (CC BY 4.0).
// Never use the BC samples (harry_property, silvertip, perk_rocky, woodjam): BC's terms do not let GeoStrix redistribute them (TASKS.csv #3100).
// Shape: { id, title, lead, sample, credit?, steps: [{ text, shot?, alt? }], done, related: [help page ids] }
import { MACPASS_CREDIT } from "../../src/lib/sampleCredits.js";

const WA_CREDIT = "Drillhole data from the WAMEX database, © State of Western Australia (Department of Energy, Mines, Industry Regulation and Safety) 2024, licensed under Creative Commons Attribution 4.0 International. Re-shaped by GeoStrix; the department does not endorse GeoStrix.";

export const TUTORIALS = [
  {
    id: "open-a-sample",
    title: "Install GeoStrix and open a sample",
    lead: "From the installer to a drilled project on screen.",
    sample: "Sample: Macpass.",
    credit: MACPASS_CREDIT,
    steps: [
      { text: "Go to geostrix.com and press Download for Windows. The installer is about 240 MB." },
      { text: "Run the installer. If Windows says it protected your PC, press More info, then Run anyway. With no administrator rights, choose Only for me." },
      { text: "Start GeoStrix. The first time, a window says Let's begin a project! Press Try an example.", shot: "t1-welcome.webp", alt: "The Let's begin a project window, with Try an example ringed." },
      { text: "The 3D view lists the sample projects. Macpass is already chosen. Press Open Macpass.", shot: "t1-start.webp", alt: "The list of sample projects, with Open Macpass ringed." },
      { text: "Wait a few seconds. 559 holes appear. The credit for the data is in the status bar at the bottom.", shot: "t1-opened.webp", alt: "The status bar of GeoStrix, with the data credit ringed." },
      { text: "Drag with the left mouse button to turn the view. Scroll to zoom. Press Fit to see all the holes again.", shot: "t1-controls.webp", alt: "The view buttons Top, Bottom and Fit, with Fit ringed." },
      { text: "Press F1 at any time to open Help inside GeoStrix. Help, then User manual (online), opens this manual." },
    ],
    done: "You have a drilled project on screen. The next tutorials use your own files.",
    related: ["view-basics", "save-recovery"],
  },
  {
    id: "import-your-files",
    title: "Bring in your own drillhole files",
    lead: "Load collars, surveys, logs and assays from CSV files.",
    sample: "Sample: six made-up holes, as five CSV files. They are for testing, not real data.",
    steps: [
      { text: "Download the practice files and unzip them anywhere. They are collars.csv, survey.csv, litho.csv, alt.csv and assay_wide.csv; your own files work the same way. Then press New in the top bar for an empty project.", file: { href: "files/geostrix-practice-files.zip", label: "Download the practice files (zip, 5 files)" }, shot: "t2-new.webp", alt: "The top bar of GeoStrix, with New ringed." },
      { text: "Press Collars in the sidebar and pick collars.csv. GeoStrix guesses the columns and shows a preview. Check Hole ID, Easting, Northing and Elevation.", shot: "t2-columns.webp", alt: "The Import collars window, with the column mapping ringed." },
      { text: "Press Options. Say how azimuths are measured (here, grid north) and which coordinate system the file uses (here, NAD83(CSRS) / UTM zone 9N). Import stays grey until you have chosen. Then press Import 6 rows.", shot: "t2-options.webp", alt: "The Project coordinate system window, with NAD83(CSRS) / UTM zone 9N ringed." },
      { text: "Add the survey the same way with survey.csv. Then add litho.csv and alt.csv: drop each file on the 3D view, or use Add data. GeoStrix names the kind of data it found. Check it, then press Import.", shot: "t2-loaded.webp", alt: "The sidebar with Collars, Survey, Lithology and Alteration loaded, and Add data ringed." },
      { text: "Open the Geochem tab. Press Assays and pick assay_wide.csv. Check Hole ID, From and To.", shot: "t2-geochem-empty.webp", alt: "The Geochem ribbon and sidebar before any assays are loaded, with Assays ringed." },
      { text: "GeoStrix finds 13 elements. Press Import 13 elements.", shot: "t2-assays.webp", alt: "The Import assays window, with the column mapping ringed." },
      { text: "955 assay intervals are loaded. The chart plots gold against silver, one colour for each hole.", shot: "t2-assays-loaded.webp", alt: "The Geochem sidebar saying 955 intervals and 13 elements, above a chart of gold against silver." },
      { text: "Press Save in the top bar to keep the project. Press All tools, then Data QC, to look for mistakes in what you loaded.", shot: "t2-qc.webp", alt: "The StrixViewer ribbon, with Data QC ringed." },
    ],
    done: "Your files are in one project. Tutorials 3 and 4 use it.",
    related: ["import-drillholes", "import-assays", "data-qc", "save-recovery"],
  },
  {
    id: "view-and-logs",
    title: "Look at the holes in 3D and read a strip log",
    lead: "Colour the holes by a grade, then read one hole as a log.",
    sample: "Sample: the project from tutorial 2.",
    steps: [
      { text: "Open the StrixViewer tab. Drag with the left mouse button to turn the holes. Scroll to zoom. Top, Bottom and Fit set the view.", shot: "t3-views.webp", alt: "The view buttons Top, Bottom and Fit, with Top ringed." },
      { text: "Under Assays in the sidebar, press Au. The holes are coloured by gold grade, and a legend shows the classes.", shot: "t3-colour.webp", alt: "The sidebar with Au chosen under Assays, and the holes coloured by gold grade with a legend." },
      { text: "The layers are listed above. Press the eye beside a layer to hide or show it.", shot: "t3-eye.webp", alt: "The Layers list, with the eye beside Lithology ringed." },
      { text: "Find OR-26-01 in the Holes list. Press its Strip log icon, the last one on the row.", shot: "t3-holes.webp", alt: "The row of hole OR-26-01 with its four icons, the Strip log icon ringed." },
      { text: "The strip log shows lithology, alteration and gold side by side, down the hole. Pick another element under Assay element, or turn Log scale off.", shot: "t3-striplog.webp", alt: "The strip log of OR-26-01, with the Assay element list ringed." },
      { text: "Press Add to Layout to put the log on a page, or SVG or PNG to save it as a picture.", shot: "t3-export.webp", alt: "The strip log's buttons SVG, PNG and Add to Layout, with Add to Layout ringed." },
    ],
    done: "You can read a hole's rocks and grades in one picture.",
    related: ["view-basics", "layout"],
  },
  {
    id: "sections-and-layout",
    title: "Cut a section and export a Layout sheet",
    lead: "Draw a section across the holes and put it on a page.",
    sample: "Sample: the project from tutorial 2.",
    steps: [
      { text: "On StrixViewer, press Top, then Draw section. A hint says to click the two ends of the section.", shot: "t4-draw.webp", alt: "The plan view with the hint to click the two ends of the section." },
      { text: "Click one end of the line, then the other, across the holes.", shot: "t4-plan.webp", alt: "The plan view with the two ends of the section marked 1 and 2, across the holes." },
      { text: "The section opens in its own window. Data within the buffer of the line are drawn on it. Holes farther away are dashed. Change Buffer to change what counts.", shot: "t4-section.webp", alt: "The section window, with the Buffer box ringed." },
      { text: "Press Snapshot to Layout.", shot: "t4-snapshot.webp", alt: "The section window's Snapshot to Layout button, ringed." },
      { text: "Open the Layout tab and press Cross-section. GeoStrix makes a page with a title, the section, a legend and a scale bar.", shot: "t4-layout.webp", alt: "The Layout ribbon with Cross-section ringed, and the page it made." },
      { text: "Change the title in the sidebar, or click an element to move or resize it. Press Export PDF, or Export PNG, in the ribbon.", shot: "t4-export.webp", alt: "The Layout ribbon with Export PDF ringed." },
    ],
    done: "You have a section on a page you can print.",
    related: ["section-window", "layout", "layout-title-block"],
  },
  {
    id: "build-a-model",
    title: "Make a grade shell from your drilling",
    lead: "Make a gold shell from the assays in one step.",
    sample: "Sample: WA lode gold.",
    credit: WA_CREDIT,
    steps: [
      { text: "Press New. On the 3D view, choose WA lode gold and press Open WA lode gold. It has 66 holes with logs and gold assays." },
      { text: "Press Model in the ribbon. The menu runs from Start here to Grade model.", shot: "t5-menu.webp", alt: "The Model menu." },
      { text: "Choose Grade model. It asks which metal: Au is chosen because it is the lead metal in the assays. Press Build it for me.", shot: "t5-panel.webp", alt: "The Grade model panel." },
      { text: "The shell appears in a few seconds. The panel says what it chose and why: the cut-off, the cell size and the search distance. Read it. A notice says the shell was closed at the search distance, so treat it as a picture of where grade might extend, not a measured volume.", shot: "t5-built.webp", alt: "The gold shell around the holes." },
      { text: "Press Change these to set the cut-off or the search yourself, or Set a trend. Press Start here for the whole guided path." },
      { text: "Check the model against the holes: draw a section, as in tutorial 4, and look at the shell beside the assays." },
    ],
    done: "A shell shows where grades could extend. It is not a resource estimate.",
    related: ["guided-model", "grade-shell", "model-settings"],
  },
  {
    id: "find-anomalies",
    title: "Find anomalies in the assays",
    lead: "Read the grade statistics and the best intercepts, then combine evidence on a map.",
    sample: "Samples: WA lode gold, then WA zinc-copper.",
    credit: WA_CREDIT,
    steps: [
      { text: "With WA lode gold open, go to Geochem and press Grade stats.", shot: "t6-gradestats.webp", alt: "The Grade statistics window." },
      { text: "Choose Au and press Next. The Distribution step shows how the grades are spread. Press Next twice more to reach Cut-offs.", shot: "t6-distribution.webp", alt: "The distribution of gold grades." },
      { text: "Read the table. At 0.28 g/t, 10.6 % of the samples hold 84.3 % of the gold.", shot: "t6-cutoffs.webp", alt: "The cut-off table." },
      { text: "Close the window and press Best intercepts. The cut-off starts at 0.3 g/t. Set Max internal dilution and Min length from your mining width. The table ranks the intercepts of each hole.", shot: "t6-intercepts.webp", alt: "The Best intercepts table." },
      { text: "Look at the last column, Metal in top 2 samples. A high share means one or two assays make most of the intercept, so check them against the certificates." },
      { text: "Now combine evidence. Press New and open WA zinc-copper. Go to Targeting, press Evidence overlay and, for Area, choose the surface samples.", shot: "t6-area.webp", alt: "The Evidence overlay, Area step." },
      { text: "Press Next. Under + add evidence…, choose Samples: Zn (robust z), then Samples: Volcanogenic massive sulphide (VMS) index. Each card has a Reach, a direction, and the values for 0 and 1. They start from your own data.", shot: "t6-evidence.webp", alt: "Two evidence cards." },
      { text: "Open Fine-tune… and keep Combine on fuzzy OR (max). Press Next, then Compute. The result says how many cells were scored: here 204 of 126,500, because the surface samples cover little of this area.", shot: "t6-result.webp", alt: "The overlay result." },
      { text: "Press Fuzzy score → map to draw it on the 3D view. The list gives the highest scores. A score is a ranking, not the chance of finding a deposit. Plan a hole to here starts a planned hole (tutorial 7)." },
    ],
    done: "You have grade statistics, ranked intercepts and an evidence map.",
    related: ["grade-statistics", "best-intercepts", "evidence-overlay"],
  },
  {
    id: "plan-a-hole",
    title: "Plan a drillhole",
    lead: "Start a planned hole from a collar, check it against the drilling, and export it.",
    sample: "Sample: WA lode gold.",
    credit: WA_CREDIT,
    steps: [
      { text: "With WA lode gold open, go to Targeting and press Planned holes. The pane has three steps: Collar, Direction and Holes." },
      { text: "Step 1: choose a collar from the list of existing holes, here 18STRC012. Or type E, N and Elev, or press Pick on view and click the 3D view. Press Next.", shot: "t7-collar.webp", alt: "The Collar step." },
      { text: "Step 2: set the azimuth, dip and length. They start from your drilled holes: here 271°, -60° and 202 m. Press Add hole.", shot: "t7-direction.webp", alt: "The Direction step." },
      { text: "The hole is added as 19STDD023, with its toe's coordinates. Planned hole checks below it say how close it comes to existing holes and which modelled surfaces it crosses. A hole that starts on an existing collar says it is on the same pad.", shot: "t7-planned.webp", alt: "A planned hole in the list." },
      { text: "Press Predict 1 planned hole for a probable grade range. It is a prediction from nearby holes, not a measurement." },
      { text: "Export the hole for the rig or the field: CSV, KML for Google Earth and phone maps, or GPX for a handheld GPS." },
    ],
    done: "You have a planned hole, checked against the drilling and ready to export.",
    related: ["planned-drillholes", "drill-program", "undrilled-zones"],
  },
];
