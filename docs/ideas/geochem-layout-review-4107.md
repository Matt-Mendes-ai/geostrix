# Geochem and Layout: every action pressed, every result checked by hand (TASKS.csv #4107, #4108)

Side 4, 2026-11-28. Live pass in the real Electron app (scratch profile) on the repo sample `wa_zinc_copper` (1,550 assay intervals, surface soil and stream
samples), the GSQ Edinburgh Park sample for the QC rows, and synthetic data for the arithmetic. Nothing here uses a BC assessment-report dataset.

The live pass is repeatable: `scripts/smoke-geochem-layout.mjs <GEOSTRIX_AUTOSAVE_DIR>` (header says how to start the app; the development-only
`GEOSTRIX_AUTOSAVE_DIR` hook makes the save dialogs write into that folder, so the exports can be pressed unattended). The data side runs in CI:
`test/smokeGeochemLayout4107.test.mjs` (fails when an export is empty or a main action produces nothing) and `test/gsqQcRows4107.test.mjs`.

## 1. Actions pressed (#4107)

| Tab | Tool | Action | Sample | What appeared | Verdict |
|---|---|---|---|---|---|
| Geochem | Grade stats | Next x3 | wa_zinc_copper | 1,550 intervals; length-weighted over 5,595.5 m; log histogram, log-probability plot, cut-off table | works |
| Geochem | Thresholds | Next: rules, Next: plots | wa_zinc_copper | rule table per population, histogram and probability plot per population, z-score CSV link | works |
| Geochem | Correlation | Export matrix (CSV) | wa_zinc_copper | `correlation_matrix.csv` 1,936 B | works |
| Geochem | Isocon | opens | wa_zinc_copper | precursor / altered pickers, Next disabled until both are chosen | works (needs two groups) |
| Geochem | Anomaly score | Score | wa_zinc_copper | 1,550 of 1,550 scored on 11 elements, 224 above the 97.5 % chi-square line | works |
| Geochem | Best intercepts | Export report (CSV) | wa_zinc_copper | `best_intercepts_Zn.csv` 8,570 B; median / Q3 shown, "Show all 51" | works |
| Geochem | Best intercepts | To Layout | wa_zinc_copper | Layout tab opened with the intercepts on a page | works |
| Geochem | Compositing | Next x2 | wa_zinc_copper | 1 m composites listed (hole / from / to / length / avg / coverage) | works |
| Geochem | QAQC | Next | wa_zinc_copper | "No standard is inserted more than once" (the sample has no QC rows) | empty by data, says so |
| Geochem | Level surveys | opens | wa_zinc_copper | Next stays disabled until two surveys with ties are picked | works (needs two surveys) |
| Geochem | Domains | Find domains | wa_zinc_copper | 157 samples on 23 elements; PC1-PC3 explain 34 / 21 / 13 %; clusters coloured | works |
| Geochem | Plan map | Save PNG | wa_zinc_copper | `plan_Au_soil.png` 53,193 B | works |
| Geochem | Plan map | Send to Layout | wa_zinc_copper | Layout tab, a plan sheet | works |
| Geochem | Assays CSV | export | wa_zinc_copper | `assays.csv` 132,350 B | works |
| Geochem | Plot data / PNG / SVG | export | wa_zinc_copper | `xy_projected.csv` 38,442 B, `xy.png` 427,061 B, `xy.svg` 221,414 B | works |
| Geochem | SQL, Surface QAQC, Lab certificates, Calc. element | open | wa_zinc_copper | dialog opens (SQL, Calc. element), or the panel explains what is missing | works |
| Layout | Plan map | sheet | wa_zinc_copper | a new page with key, north arrow, scale bar, title, credit | works |
| Layout | Intercepts table | sheet | wa_zinc_copper | a new page with the table | works |
| Layout | Cross-section, Hole log, Theme view | sheet | wa_zinc_copper | disabled, with the reason ("Send a section / strip log to Layout first") | works (needs something sent) |
| Layout | Add > Text, North arrow, Scale bar, Legend, Title block, Collar table, Samples table | insert | wa_zinc_copper | one item each | works |
| Layout | Add > Logo, Import template | insert | not pressed | open a native file dialog | not driven |
| Layout | Current view, Drill plan | views | wa_zinc_copper | one viewport item each; a second Current view on the same page adds nothing (a page keeps one live viewport) | works |
| Layout | Rectangle, Arrow, Callout, Freehand | draw modes | not pressed | need a mouse drag | not driven |
| Layout | Save template, Templates, Grid + snap | page tools | wa_zinc_copper | dialog / template list / toggle | works |
| Layout | Export PNG | export | wa_zinc_copper | `..._p12_300dpi.png`, 3508 x 2479 (A4 landscape at 300 dpi), PNG header | works |
| Layout | Export PDF | export | wa_zinc_copper | 348,228 B, `%PDF-1.4` header | works |
| Layout | Export SVG | not offered | | the Layout has PDF and PNG only; SVG is offered by the Geochem plot | note |

Zero console or page errors across the whole pass.

## 2. Results checked by hand (#4108)

Every row is a test in `test/review4108Geochem.test.mjs` (synthetic data, expected value worked by hand in the test).

| Check | Expected | Got | Verdict |
|---|---|---|---|
| ppm / g/t / ppb / % | 1 % = 10,000 ppm; 1 g/t = 1 ppm; 1 ppm = 1,000 ppb | same | correct |
| Display factor and `toDisplay` / `fromDisplay` | inverse of each other, agree with `convertUnit` | same | correct |
| Oxide / element mass ratios | IUPAC atomic weights, within 0.07 % | same | correct |
| Below detection / over range / blank | half the limit with `<`; the ceiling with `>`; no value | same | correct |
| Length-weighted mean in a window | metres with a result, a gap excluded | same | correct |
| Percentile (grade statistics) | type 7 (spreadsheet), equal weights | same | correct |
| Percentile (cap audit) | first value whose cumulative length reaches p | same | correct |
| Threshold rules on 1..10 | 90/95/98th, mean + 2 SD (log), median + 2 MAD (log), Tukey, mean + 2 SD | same | correct |
| Robust z | (log10 v - median log) / (1.4826 MAD log) | same | correct |
| Cap effect | metal above the cap / total metal | same | correct |
| QAQC control limits | mean +/- 2 and 3 SD (n - 1); bias against the certified value | same | correct |
| Blank flag, duplicate RPD | above threshold flagged, at it not; RPD = abs(a - b) / mean x 100 | same | correct |
| Levelling, Huber line | slope 2, intercept 0.1 on exact ties; one wild tie moves it under 5 % | same | correct |
| Levelling, median ratio | median of reference / survey; under five ties is no level | same | correct |
| Levelled value | median-ratio multiplies; Huber applies the line in log10 | same | correct |
| Fixed-length compositing | length-weighted, not past a contact, coverage reported | same | correct |
| Compositing in another unit | a % composite of g/t samples | same | correct |
| Compositing by density | sum(g l rho) / sum(l rho) | same | correct |
| Isocon (Grant 1986) | slope = mean immobile ratio; change = 100 (ratio / slope - 1); bulk mass change = 1 / slope - 1 | same | correct |
| Ishikawa AI, CCPI | AI = 100 (K2O + MgO) / (K2O + MgO + Na2O + CaO); CCPI as published | same | correct |
| Correlation | Pearson, Spearman (ties = mean rank), log10 Pearson, pairwise deletion | same | correct |
| Layout scale bar | printed length x scale = the distance it says (viewport, snapshot, drill plan; 96 px per paper inch) | same | correct |

## 3. Findings

1. **Fixed: the sample assay loader dropped the QC marks** (`src/lib/sampleWa.js`). A row whose table said `sample_type` standard / duplicate / blank / QC
   was loaded as an ordinary interval, and a depth-less QC row was skipped, so the QAQC panel of a sample with real QC rows (GSQ Edinburgh Park: 28
   duplicates, 28 standards) showed none. It now keeps `sample_type`, `parent_id` (duplicates) and `qc_code` (standards), and the depth-less rows. Tests:
   `gsqQcRows4107`. QAQC was then not re-pressed live on Edinburgh (the data side is tested).
2. **Three percentile definitions are in use** and all are right for their job: type 7 (grade statistics), length-weighted first-reach (cap audit), and
   Hazen plotting-position (thresholds). The same population can show slightly different 90th percentiles in two panels. Worth one line in Help.
3. **QAQC classifies by name pattern** (`sampleTypeClass`) when no mark is present: a sample id such as `STD` / `BLK` / `DUP` in an ordinary field sample
   would be treated as QC. Only the marked column is exact.
4. **Isocon balance moved to the library** (`isoconBalance` in `isoconGroups.js`) so it can be tested; the dialog calls it, unchanged behaviour.
5. **Layout has no SVG export** (PDF and PNG only). Only the Geochem plot writes SVG.
6. **A Layout page keeps one live viewport**: a second Current view on the same page adds nothing (by design, but silent).
7. **New development-only hook in `electron/main.js`** (`GEOSTRIX_AUTOSAVE_DIR`, never when `app.isPackaged`): the app was launched with it in this run;
   Main should still launch the app once before a release.
