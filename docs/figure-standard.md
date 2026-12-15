# GeoStrix figure standard

TASKS.csv #5206 (Matt, 2026-12-15). From the Codex figure-standard review; this is the short working form. The shared pieces are `src/help/diagrams/figureStyle.js` (roles, line weights,
markers, label sizes), `src/help/diagrams/figureParts.jsx` (frame, arrow, north arrow, badge, key) and the `--fig-*` variables in `src/styles/app.css`. `sections.jsx` is the first figure drawn on them.

**Modern Atlas is the default style** in the manual, Help, GeoStrix and exports. Add a Block Diagram when it explains depth, orientation, projection or a relationship a flat view hides.

## Pick the view by the question

| The user asks | Primary figure | Extra view when useful |
| --- | --- | --- |
| Which holes fall within my section? | Plan with a dimensioned band and a labelled section line | Oblique block showing the plane and the traces |
| How far does a fault offset this unit? | Scaled section with interpreted contacts | Block showing both sides of the fault |
| Which assays exceed my cutoff? | Distribution or strip log: units, threshold, sample count, limit flags | A linked location view if position matters |
| Which blocks contribute to this result? | Slice with a keyed selection and the excluded blocks | Cutaway of the selection in depth |
| Where do I click? | Tight crop of the real control, one labelled action | A result preview when the effect is easy to miss |

## Drawing rules

1. **One question or finding.** Short labels beside the feature, clear of the drawing; qualifications go in the caption, the key beside the figure. Where labels would crowd the drawing, a numbered badge on the feature and the words in the key (the key wraps, so a long translation never runs into the drawing).
2. **App type, app text size.** Labels start at 14 px, secondary notes at 12 px, and no less than 9 pt printed (`--fig-label-size`, `--fig-note-size`). Tabular numerals for measurements. Reflow a small figure before shrinking its labels.
3. **Roles, not hues** (`--fig-*`, each with a light and a dark value; dark applies under `data-theme="dark"`):
   ink `#163747` primary lines and type; include `#006965` the examples that are in; context `#637784` what surrounds them; active `#ffe5ad` fill with a `#94600e` boundary, the range being chosen. The values are reference colours: the app takes them from the tokens.
   **Project geology colours, approved ramps and warning colours stay as they are**; they are not roles and a figure passes them through unchanged.
4. **Never colour alone.** Filled marker = in, open marker = out, both named in the key. Solid line = measured geometry; a dashed line is inferred and labelled, or labelled as a selection limit. The chosen range is a fill and its own boundary line. Line weights 1 px context, 1.5 px boundary, 2.5 px focus, at display size.
5. **Units, direction, scale.** Show units, a reference direction (north, the way you look), scale where it means something, vertical exaggeration and projection. Label an oblique sketch as schematic. Numeric axes on measured plots. Keep ids, coordinates and viewing direction the same in linked views.
6. **Geology uses shared geometry.** Never join observations into a continuous unit without saying it is an interpretation. 3D only for a specific spatial question; keep the scaled 2D view for measuring.
7. **Real project data uses the application's selection and projection logic**, not a simplified test (the six-hole companion example uses vertical holes and a straight centreline).

## Help figures

One compact diagram and one sentence about the outcome; labels translatable; a real alternative description (the page's `alt`). The geometry is drawn in a `dir="ltr"` box and never mirrors; the key and the text around it follow the reading direction.
A guard test (`test/figureStandard5206.test.mjs`) pins that a figure on the tokens carries no raw colour, that every token has a light and a dark value with enough contrast, and that the figures not yet moved over do not gain any.

## Checks before a figure is done

Narrow Help width, large text (Aa), dark (`data-theme="dark"`), grayscale, long translated labels (the key wraps), right to left (geometry unchanged, key mirrored).
