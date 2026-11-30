# Geochem diagrams: a source switch for surface samples (TASKS.csv #4203, design note)

Status: DESIGN ONLY. No code until Matt or Main approves. Author: side 4, 2026-11-30. Split from #4184 (the Kendal review: 199 four-acid rock samples with Zr, Nb, Y, Ti
cannot be put on any classification diagram, which reads drill assays only; #4184's first step already makes the disabled reason say so).

## What the problem is, in one paragraph

GeochemModule's diagram area (Diagram list, X / Y / ternary axes, Colour by, the spider diagrams, Winchester / Jensen / AI-CCPI, the "N of M samples plotted"
count, the export) is bound to the drill assays. Rock chips and soils (`surfaceSamples`, with `surfaceElements`) are read by Grade stats, Thresholds, Correlation,
Anomaly score, Plan map and the surface tools, but not by the diagrams. For a project whose only total-enough analysis is rock-chip lithogeochemistry, the diagrams
are unusable. Grade stats already has a local `source` ("assays" | "surface") with `activeElements` and per-source units (GradeStatistics.jsx lines 133-186): that is the model.

## Why not simply rebind `assays` / `assayElements`

Side 4 counted about 83 uses of `assayElements` and 130 of `assays` in GeochemModule.jsx. Most are not the diagram: the import dialogs, QAQC, the assay table,
`recalcStale` (line 204: `setAssays(rows)` after recalculating calculated elements), `removeAssayFile`, the classification-layer writer. If those were pointed at a
surface-derived array, a button could write surface rows into the assays, or recalculate the wrong table. So the diagram gets its own read-only view; the 213
uses are not touched.

## Design: one adapter at the one choke point

The diagram data already passes through one place: `assaysKept` (line 195) -> `sourceAll` (196) -> `sourceRows` (215), plus `assayElements` for the element lists and
units. Ten uses of `sourceRows`, four of `sourceAll`; the rest of the diagram code reads those.

1. A pure function `surfaceAsDiagramRows(surfaceSamples)` in a new `src/lib/surfaceDiagramRows.js`: each sample becomes a NEW object
   `{ hole_id: sample id, from: null, to: null, values, qualifiers (from the `bdl` list: "<" per element), medium, _surface: true, _sample: the original }`.
   Nothing mutates the sample, no setter ever receives these rows. Memoized by the `surfaceSamples` identity (keptMemo keys depend on array identity).
2. `diagramSource` ("assays" | "surface"): kept UI state (`useKeptState(keptScope, "geochem.diagramSource", ...)`, as `plotQc` is), not saved in the project file.
   Default: "assays" when assays exist, "surface" when only surface samples do (today a project with only rocks gets no usable diagram).
   The select ("Samples: drill assays / surface samples") appears only when both exist, at the top of the diagram area, as Grade stats' does.
3. `diagramRows` / `diagramElements` = the chosen source (assays: unchanged; surface: the adapter rows and `surfaceElements`). These replace `assaysKept` / `assayElements`
   in exactly the diagram-side consumers: `sourceAll`, `elementUnits` (287), `assaySymSet` / `methodMissing` / `needsReason` (160-165), the X / Y / colour element lists,
   `partialDigestionFor` (1363, 1745), `headCounts`. Everything else keeps `assays` / `assayElements`.
4. The adapter stays out of every writer. A pin scans GeochemModule.jsx: `diagramRows`, `diagramElements` and `surfaceAsDiagramRows` never appear in a `setAssays`,
   `setAssayElements`, `recalcStale`, import or QAQC statement (the same kind of scan as #4293's), and a live check switches the source, presses Recalculate and
   reads the stored assays back unchanged.

## What differs between the two kinds of row (and what to do about each)

| Concern | Drill assay row | Surface sample | Proposal |
|---|---|---|---|
| Below detection | `qualifiers[symbol] === "<"` | `bdl` array | `isBelowDetection(r, symbol)` (assayFlags.js) already reads both; the adapter writes `qualifiers` so the ratio classifiers' `bdlLeft` counts work unchanged |
| QC inserts | `classifyQAQCRow(a)` by hole name / sample_type | surface QC is kept apart (surfaceQaqc.js: a QC file, or a sample-type column STD / BLK / DUP, or the id's name pattern); NOT VERIFIED here how the samples in `surfaceSamples` carry it | to check before building: the adapter gives `classifyQAQCRow` the sample id and its sample-type value, so the "plot QC" tick works as for assays; if QC inserts are not in `surfaceSamples` at all, nothing is needed |
| Lab / pXRF | `isPxrfRow`, `plotSource` select | no such split | hide the Lab / pXRF select in surface mode |
| Lithology / colour by code | `sampleLith`: logged code at hole + depth (`lithologyBySample`) | the sample's own text columns (`attrs.Lith1`, alteration ...) | in surface mode `sampleLith` = a Map from row to the chosen text column; the picker reuses `textAttrFieldGroups` (lib/textAttrFields.js, the helper split out in #4263: no statistics imported) so the review's "colour by the samples' own columns" comes with it |
| Colour by hole | `plottedHoles` | no holes | "Colour by" offers sample medium instead |
| Units / basis | `assayElements[].unit` | `surfaceElements[].unit` (own basis, #2487) | diagrams read `valueIn(row, symbol, unit, units)` already; pass the surface units |
| "N of M plotted" | assays | samples | the same count over the adapter rows |
| Export / Layout figure | `diagramExportRows` writes hole_id, from, to | needs E, N, sample id | one surface branch in `diagramExportRows` (rows carry `_sample` for x, y) |
| Volcanic-rock gate (#2352, #4183) | logged code decides "is this volcanic" | the Lith1 code decides, or "no lithology logged" says so | falls out of the `sampleLith` row above |

## What stays drill-only in phase 1

The Classify group (the classification LAYER: `runClassification`, lines ~1288-1363) writes an interval layer keyed by hole / from / to. Surface samples have no
interval to key it on, and writing a class onto samples would be a store write (surfaceSamples attrs) of its own. In surface mode the Classify buttons stay
disabled with one sentence ("Classification layers are for drill assays."). A later row can write a class as a sample attribute so the Plan map colours by it.

## Open questions for Matt / Main

1. Default when both exist: assays (proposed; nothing changes for current projects) or whichever has the elements the chosen diagram needs?
2. A third choice, "both", is left out on purpose: the two have different QC regimes, support and units, and a median over them means nothing. Agree?
3. Is the phase-2 write (a class as a sample attribute) wanted, or are the diagrams enough?
4. Wording: "Samples: drill assays / surface samples" (Grade stats uses a similar pair): reuse its words so the two tools match.

## Size and risk

About 25 touch points in GeochemModule.jsx (the 14 `sourceRows` / `sourceAll` uses, the element lists and unit lookups, the needs-reason strings, the export), one new
pure file and its test, a few locale keys (es / pt / fr / ar). Not 213. The risk is the wrong binding (a writer reading the view), pinned by the scan and the
live read-back above. GeochemModule.jsx is excluded from the colour / type-scale migrations (theme.js header): new markup there keeps the file's own style.

## Test plan (synthetic only)

- 30 rock samples with Zr, Nb, Y, Ti, a Lith1 column and two `bdl` entries: in surface mode Winchester is enabled, "N of 30 plotted", the below-detection samples are
  left out of the ratio and counted; assays-only and surface-only projects open on the right source.
- The assays array and `assayElements` are the same objects (===) after switching, after Recalculate, and after a QC import.
- The scan above; the adapter is pure (frozen input, no mutation); keptMemo identity (the adapter returns the same array for the same `surfaceSamples`).
- Live (CDP 9460-9469, a throwaway profile): switch to surface samples, plot Zr/Ti against Nb/Y coloured by Lith1, export, and read the store back.
