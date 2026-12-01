# Layout: the rules for fitting a sheet (design note for TASKS.csv #4296)

Status: design only, no code. Read from master 5646159df. Source: the Kendal review's Layout items left over by #4280 / #4281 / #4283 / #4292.
Nothing here needs a live run to settle; each rule names the code it changes and the test that pins it.

## 1. Rules

### 1.1 One text size for a table, over all its pieces (#4292 2, #4283)

Today every table piece sizes itself: `tableTextFit` (lib/collarTable.js) shrinks the text of ONE element until its widest cells fit that element's
frame, down to 5 pt. A continuation page holds different rows, so its widest cell differs: the Kendal intercepts table printed 6.52 pt on pages 1-2 and
7.00 on page 3. The Best intercepts width (`tableW`, BestIntercepts.jsx) is a fixed 560 + 70 per extra column, with only the Including column measured (#4283).

Rule: **a table's width and text size are decided once, from every row of every piece, and the pieces copy them.**
- `columnNeedPx` (already measures a column's widest cell and heading at a size) is run over ALL rows (the send knows them: `allRows`; a collar table
  knows its whole filtered list, not its slice) for every column. The width is the sum of the needs at the nominal 7 pt, capped at the page less margins.
- If the capped width is short, the size is `min(7, fit)` once, stored on every piece (`fitPt`); the render uses `fitPt` when present and falls back to
  today's per-element fit when absent (old projects print as before).
- Floor 6 pt (the smallest a printed table should carry). Below it the table does not shrink: the widest heading wraps onto two lines first
  (a `<th>` with `whiteSpace: normal` and a width from the column's second-widest cell), then the pane says what to drop, as #3411's split check does.
  The 5 pt floor stays only for a table the user has already set below 6 pt by hand.
- Continuation copies keep `w`, `fontPt`, `fitPt`; `continuationTables` (collar) and `continuationRanges` (intercepts) already copy `el`.

### 1.2 Refitting a sheet to new paper (#4292 5)

`changePageFormat` calls `refitStockTemplate` (a starter template's frame, title, title block, north arrow, found by id `kind_<stamp>_<kind>`) and
`refitStarterOf` (the starter's north arrow, bar, credit, only while they still sit where the old paper put them). The one-click sheets (lib/layoutSheets.js)
use neither: a Plan map made on A4 and switched to Letter keeps its plan and legend where A4 put them.

Rule: **a sheet knows its own elements by id and lays them out again for the new paper, the way `refitStockTemplate` does.**
- `planSheet`, `sectionSheet`, `logSheet`, `interceptsSheet` are already pure with `format` as an argument. A sheet page stores `page.sheet = { kind, stamp }`
  (new, saved with the page; absent on old pages, which refit as today).
- Refit = run the builder again with the new format and the stored stamp, then move/resize only the elements it names (`title`, `drillplan_<stamp>`,
  `image_<stamp>`, `table_<stamp>`, `legend_<stamp>`, `north`, `scale`, `credits`) whose box still equals what the OLD format gave
  (`refitStarter`'s `at()` test, 1 px): one the user moved stays. Anything else on the page is not touched and, if it now runs off the paper, the export's
  past-the-edge check names it (as for any element).
- The section and log pictures are the page's own copies (`sheetCopy: true`), so they need nothing from the store; a plan needs the collars, traces
  and presets, which the page module holds. A section picture drawn at the old width is re-asked from its section window (`sectionTabId`, #4281) only when
  its text would fall under 6.5 pt at the new size.
- One Undo step; the notice reuses `formatNote`.

### 1.3 {hole_id} on Atlas pages (#4292 6)

The atlas fills `{hole_id}` and the other tokens in the template's text, title and title block; a template with none gives pages that differ only by name
(the modal says so in an orange line, GenerateAtlasModal.jsx:157, and the user must go and add a text).

Rule: **when no element of the template holds an atlas token, the pages get a heading with the hole id, and the modal offers it as a tick instead of a warning.**
- `hasPlaceholders` is already computed (GenerateAtlasModal.jsx:81); widen it to the title block's rows.
- The heading is a `text` `{hole_id}`, bold, 18 px, `w` 360, placed by `freeSpot` (lib/layoutPlace.js) from the top-left margin (40, 30 as the sheets' title)
  BEFORE the strip log is placed, so `freeStripLogBox` treats it as an obstacle and nothing is narrowed for it. If no free spot exists it is not added and the
  result line says so (one line).
- The tick "Print the hole id" is on when the template has no token, off and hidden when it has one. This replaces the orange line (fewer words).

### 1.4 'Fill the page' and the furniture (#4292 7)

'Fill the page' sets the frame to 10 mm margins and sends it to the back (#3707) so the title, arrow, bar, title block and credit stay visible; it then
prints the title on the frame's top line and the arrow on a grid label (the plan draws its grid labels 22 px inside the frame, drillPlan.js:119).

Rule: **Fill the page fills the room the page's furniture leaves, not the margins.**
- Reuse `frameOf` (layoutSheets.js): x = M, y = TOP + title lines, w = page - 2M (less a legend's width when the page has one), h down to the scale bar
  and credit (`starterLayout`). Export it. A page with no title element keeps the 10 mm rule.
- A north arrow tied to the plan (`tieStarterFurniture`) sits inside the frame's top-right corner inset by the grid-label band (22 px) when the plan draws a
  grid, so it never lands on a label. The z-order stays (#3707).

### 1.5 Where the north reference lives, and the caption of a one-station hole (#4292 1)

**The north reference already has a home**: `project.azimuthNorth[target] = { ref, date }` (#3588 (6); store `setProjectAzimuthNorth`, saved with the project,
written by the import, read by `azimuthNorthText` for the Survey row and by dataQC's info 'No north is recorded for the survey azimuths: drawn as grid north'
(#4153)). My first note on this row (that the choice "is not kept") was wrong. What is missing is two reads on the sheet:
- Collar table heading: `Azimuth (grid)` when a record exists (the import converts to grid, so the heading is true); a record of true or magnetic
  north adds one footnote line, 'Azimuths were read from {true | magnetic (date)} north and converted to grid north.' (the text `azimuthNorthText` has,
  shared). With NO record (a project built from a report, the MCP, or an old file) the heading is `Azimuth` and the footnote says 'North reference not
  recorded: read as grid north.' The table reads `azimuthNorth.collars ?? azimuthNorth.survey` through the layout context. Not verified here: whether the
  import records the `collars` target as well as `survey`; the row's first step is to check, and to fall back to `survey` if not.
- No new stored state and no new question at Layout; the question was the import's.

**One-station caption**: `traceCaption` counts a hole as surveyed when `planTraces` has a path for it (drillPlan.js:315 `surveyed: !!t`); one station at 495 m
gives a straight line from the collar. Rule: a hole is 'along the survey' only when its survey has two or more stations of different attitude (the per-hole
test `desurveyMatters` already uses, lib/desurvey.js); a hole with one station counts as straight, with its own words: '{n} hole(s) with one survey
station straight from it'. `surveyed` keeps driving the path and the dashed tail (#3588); a new `bent` flag drives only the caption.

## 2. What is small once the rules exist, and what is a feature

| Item | Size | Why |
|---|---|---|
| Azimuth (grid) heading and north footnote | S | two reads of an existing record (1.5) |
| One-station caption | S | one predicate, one caption branch (1.5) |
| Default {hole_id} on Atlas pages | S | 1.3 reuses `freeSpot`, `hasPlaceholders` |
| Fill the page and the furniture | S | 1.4 reuses `frameOf` |
| One text size across continuation pages, 7 pt cells | M | 1.1 touches both table makers and the render; old pages must print as before |
| Refit a sheet to new paper | L | 1.2 stores `page.sheet`, rebuilds by id, Undo, section re-ask |
| Group stays in one column; cut-off and band keys | M | key content: `legendColumns.js` breaks by label already; the cut-off text is the intercept label's `from`; the bands are the section snapshot's raster layers |
| Rasters in 'Load from view' | M | the viewport must record which rasters it drew at capture; the colour-bar item exists (#4280) |
| Viewport symbol size in mm | L | a viewport is a bitmap of the 3D canvas: the size is set when it is drawn again (the 'text at print size' redraw path), in the 3D view's point sizes; a drill plan has no symbol-size field either |

## 3. Proposed rows (smallest risk first)

| Row | Size | Risk | Notes |
|---|---|---|---|
| R1 North reference and one-station caption on the collar table and plan | S | Low | 1.5; tests on the table text and `traceCaption`; words in tooltips / notices offset in the same surface |
| R2 Hole id heading on Atlas pages | S | Low | 1.3; the tick replaces an orange line; pin on `generateAtlasPages` with a token-less template |
| R3 Fill the page keeps the furniture clear | S | Low | 1.4; export `frameOf`; live check on a Plan map sheet (one screenshot) |
| R4 One table text size across pieces, 6 pt floor | M | Medium | 1.1; any table that printed at 5 pt will now wrap a heading or ask; pin the same `fitPt` on every piece; old projects unchanged |
| R5 Keys: a group in one column, the cut-off, the raster bands | M | Low-Medium | the cut-off line is wording on a sheet that publishes; the bands need the snapshot to carry its layers |
| R6 Rasters in 'Load from view' | M | Medium | `shownRasters` stored on the viewport at capture (old viewports: none, as today); reuses the #4280 colour bar |
| R7 Refit a sheet to new paper | L | Medium-High | 1.2; `page.sheet` is new saved state; do after R3 and R4 so the builders are settled |
| R8 Viewport symbol size in mm | L | High | decide first whether a Plan map sheet (vector) already answers it at print scale; build only if a user asks again |

Order: R1-R3 as one small batch (one side, one test run); R4 on its own; R5 and R6 together or apart; R7 once R3 and R4 are merged; R8 held.
Every row keeps the less-text rule: a tick replaces a warning, a footnote replaces nothing, and no row adds a paragraph.
