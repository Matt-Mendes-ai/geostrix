# Layout rework: a study (TASKS.csv #5705)

Matt said yes on 2026-12-24 to the new look on all four sheets (plan map, cross-section, hole log, intercept table). The study below is as it was
written; "Where it stands" at the end says what was decided and built since.

Pictures: `Review data/Layout rework 2026-12/`. `today/` holds screenshots of the app (side4-5650, 2026-12-24) made from the WA gold, Macpass and WA uranium samples.
`after/` holds design drawings from the same samples' data, not screenshots. Their cross-sections are drawn by the new Report look (side6-5704 832dd4734) with its
own title block taken off.

## What is wrong today (seen in the pictures)

Broken:

1. **Macpass cross-section** (`yk_macpass-2`): the picture is a thread about 29 px wide on an empty page, and the scale bar reads 20 km. The section line is about
   200 m. The section window already draws it as a thin column with its title wrapped a word per line. Cause not traced.
2. **Macpass intercept table** (`yk_macpass-4`): the table runs through the data credit.
3. **WA samples print no data credit** (CC BY 4.0). `lib/sampleWa.js` sets one for Macpass, Wallaby and GeoMet only; the uranium sample's sheets have none either.
4. **Uranium cross-section**: "Looking N31°E" is printed through the title. The picture brings its own title and paragraph, so the page has two.

The look:

- The drawing does not fill the page: the uranium section uses the top third; the tables leave the bottom third or half empty.
- Furniture floats: north arrow, a one-line key and the scale bar each stand on their own, far apart. The coordinate system is only a footnote inside the plan.
- The paper does not follow the drawing: a wide uranium field is put on portrait.
- Crowding: 425 of 559 holes unlabelled on the Macpass plan (30 km across), 327 of 430 on uranium. No inset.
- Small print: table rows, footnotes and section labels read below the 9 pt of `docs/figure-standard.md` (by eye, not measured).

Steps:

- Plan map: 1 click. The other three need a picture or table sent to Layout first: open it, send it, go to Layout, press the sheet button.
- Sending leaves its own page ("Snapshot 2"), then the sheet button makes a second page from it.

Not seen: the gold and Macpass hole logs (my script, not the app) and the gold cross-section (my capture).

## Proposal, in this order

**1. The look.** One sheet frame for every kind:

- The drawing takes the page. One title block holds logo, project, title, scale bar, north or looking direction, key, coordinate system, date and data credit.
  It stands at the side, or along the bottom when the drawing is tall. Same margins and gaps everywhere.
- Paper orientation follows the drawing. A section picks its vertical exaggeration to fill the frame and says so.
- Where holes crowd, an inset at a larger scale. Where they do not all fit, the best ones are labelled first.
- Tables fill the width, with a small locator map beside them.
- Sections look as the Report look draws them, so sections and sheets match.

**2. Easier editing.** A sheet button works from an empty Layout (Cross-section asks which hole or section, then draws it). No page left over from sending.
Fewer options on screen; items snap to the frame's places.

**3. A user's own template.** Save the frame (logo, places, what the block shows) and use it for every sheet.

## Limits for building it

No loss of speed. The drawing code stays in Layout's own chunk (startup under 1,840 kB). Less text on screen. No deposit type assumed: the insets, orientation and
exaggeration come from the data's shape.

## Open in the drawings

- The Report look's result boxes crowd the holes where high grades cluster (`after-section`). That is its box placement, not the sheet's.
- The gold plan leaves its upper right empty: the holes are a narrow north-south line.
- The logo box is a placeholder.

## Where it stands (2026-12-25)

Rules for building it (Matt's, through the coordinating session):

- A sheet already saved in a project stays exactly as it is; only new sheets get the new frame.
- The user's figures and items stay movable.
- Rock types stay possible on the section sheet, with their key in the block.
- The data credit is printed in full. Names in an inset do not run together, and A' stays inside.
- Vertical exaggeration is never chosen silently: 1 to 1 is the default; if the sheet proposes another it says so on the page, and the user can set it.
  (This replaces "picks its vertical exaggeration to fill the frame" above.)
- Print sizes A4, A3, Letter and Tabloid, portrait and landscape.
- No new wording beyond what the frame needs, in all five languages. Startup stays under 1,840 kB.
- Numbers in the intercept table are the same as in the Best intercepts window, with a test.
- Easier editing and a user's own template come later, each with its own yes.

Built: the plan map sheet and the cross-section sheet. Not built: the hole log and the intercept table.

### Intercept table (drawn and in the approved set: `after/after-intercepts.png`)

- The table fills the drawing: Hole, From, To, Length, grade, grade × length, Az / dip. Dark header row, the grade in bold, hairlines between rows,
  sorted by grade × length.
- Under it, one line: the cut-off and dilution rule, "Downhole lengths, true width not known", and "Top N of M by grade × length". The rule and the
  numbers come from the Best intercepts window; the ones in the drawing are only the drawing's.
- The block: logo, project, "Best <element> intercepts", a key (hole in this table: filled dot; other hole: open ring), a small location map of all
  collars, coordinate system, date, credit.
- Rows stop above the credit and the rest are counted (already so on the sheet as it is today).

### Hole log (not drawn)

No drawing was approved and no layout decision was taken, beyond "one sheet frame for every kind". Draw it first and show it to Matt. A log longer than
one page is already split over pages (`lib/stripLogPages.js`); that has to keep working.

### What a framed sheet must do (learned on the plan map and the section)

- Take the block from `sheetFrameRects` / `sheetBoxElements` (`lib/sheetFrame.js`); mark the picture `framed: 2` and the page `sheet.frame: 2`.
- A change of paper only moves items: each text item holds the same words in portrait and landscape.
- A new `{token}` goes into LayoutModule's `PLACEHOLDER` and `textContextFor`; several tests pin that list.
- Sheet-only drawing rules (classes a clear step apart, short leaders, one end depth per group, a key of only what is drawn) are in
  `lib/sectionSheetData.js`, `lib/sectionReport.js` and `test/sectionSheetReading5705.test.mjs`.

