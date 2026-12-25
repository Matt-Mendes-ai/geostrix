# How a GeoStrix tool looks

The standard for every tool window and panel (#5779). Models: the X–Y scatter, Best intercepts, Grade statistics and the Magnetics survey card (`src/components/SurveyCard.jsx`). Approved drawings and comparisons: `Review data/App look 2026-12/geochem-geophysics/`.

## Order on screen, top to bottom

1. **Title** and `?`. No intro sentence: that goes to the Help page. A line under the title only when it is true of this data ("3 intercepts have half their metal in two samples").
2. **One row of choices**, each with a small heading (`Field`): only what nearly everyone changes, four or five at most. Options and `?` at the far end.
3. **Fine-tune fold** (`AdvancedFold` + `changedOf`): everything else. Closed, it says "n changed: A, B". Every control that changes the result is listed in `changedOf`.
4. **Key numbers**: chips (`ge-stat`) above a plot, or `Figures` tiles beside it.
5. **The result**: the plot or table takes the height left (`useFillSize`, or `flex: 1 1 auto` on the table). One scroll bar, not two.
6. **Footer**: Back or Close, `MoreMenu` ("⋯", pass `title`: choices about the file, not the result), then one gold button, the main action.

## Sizes

- Design at 1024 × 768, then check 1920. At 1024 the plot or the first ten rows are visible without scrolling.
- Small heading `--font-size-xs`, muted. Key number `--font-size-lg`, bold. Use the tokens, never px for text.
- Dialog width `min(960px, 95vw)`; up to 1200 or 1500 px where the result needs it.
- A panel headed by the method's name alone. Each loaded survey is one card: short name, "source · cell size" under it (the full ones in the tooltip), eye and "⋯", its colour bar, opacity, and choice chips (`gs-chip`). Then one gold "Add …" and the CRS line. With nothing loaded: the import steps as before.

## Never under a fold or only in a tooltip

- Warnings, and counts of what was left out (below detection, QC samples, not logged).
- "suggested" beside a number GeoStrix picked. The why goes in its tooltip.
- Units. A unit is under every number, in the header, or in the axis title.
- The source and credit of data or an image.

## Words

- Labels of one to three words. One sentence at most; the rest to a tooltip or Help.
- "Length" for a downhole length; "Width" only where a true width is worked out.
- "Not logged", "Below detection", "n", "Fine-tune…", "Options", "Add survey".

## Numbers, languages, plots

- Thousands separators on screen (`fmtNum`), never in an exported file. `%` beside ppm from 10,000 ppm.
- A range is left to right in every language (`Range`); so is a plot's SVG.
- Log axes tick at 1, 10, 100. Below detection is drawn hollow and counted in a chip.
- A key sits beside its plot; a long one gets its own line, never inside the row of choices.
- Colour by rock only when there is a lithology log; no greyed-out control for data that is not there.

## Rules for moving a tool over

**Build what was drawn.** A control in the drawing that no existing menu offers is not a reason to leave it out: wire it to the app's own action. If something cannot be built as drawn, ask Main **before** building, with the reason.

No control lost, no result changed, not slower, Arabic checked, fewer words. Use the parts in `src/components/toolParts.jsx` in place of the tool's own markup, so the tool gets smaller. Import them only from lazy-loaded tools (startup size has about 10 kB left).

## The four, before and after

| Tool | Before | After |
|---|---|---|
| X–Y scatter | Sentences above a small plot; scrolled at 1024 | One row of choices, chips, plot fills the pane, rock key filters |
| Best intercepts | Settings above the table; two scroll bars | Four choices, the rest in Fine-tune; each hit drawn down its hole |
| Grade statistics | Table first, small histogram | Large histogram with median, mean, P90 and box plot; figures beside it |
| Magnetics | Only asked for an import | One card per survey as drawn; one "Add survey" and the CRS line |
