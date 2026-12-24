# Cross-sections as report figures (#5668, #5669, #5670)

![Today's working view beside the proposed Report look](section-report-figure.png)

The picture is a hand-made mock-up of one made-up section (one pad, three holes, a mineralized breccia, three units,
overburden). It is not app output, and the left half is a simplified copy of today's drawing.

## One switch

**Working | Report**, two buttons in the section window's toolbar, left of **Labels**. Saved with the section. Working
is today's view, unchanged, and stays the default. The window, PNG / SVG / PDF, the Layout snapshot and the atlas all
draw whichever look the section has.

Report turns off: grid lines, the distance axis and its title, the A / B coordinate labels, the subtitle paragraph,
depth ticks and numbers, offset ranges, ribbons, single-sample grade bars and labels, and "Vein: X — solid" style
surface labels. Drawing and digitising tools are greyed with "Switch to Working to draw."

Report never drops what a reader needs to trust the figure. The title block says the corridor width, VE and the side
looked from. A trace projected from further off stays dashed, a planned hole stays dashed and orange, and an assumed
path (no survey) keeps its mark. Each is in the key when present.

## What is in the figure

| Part | Rule |
|---|---|
| Frame | pale background; elevations on both sides; eastings or northings on top, whichever the line runs closer to; the ends named by compass direction (WSW, ENE) |
| Holes | one dark stroke; name written along the trace; cross tick and depth at the end |
| Pads | collars closer than 5 m share one marker and name (the rule of `collarCallouts`) |
| Intercepts | solid bar on the trace, two classes: above the cut-off, above the higher one |
| Units | soft fill, name inside, turned along the unit when it is narrow |
| Title block | logo, project, "Section looking NNW (340°)", scale bar, projection, VE, corridor, key, credit |

No north arrow: on a vertical section it reads as "up is north", and "looking NNW (340°)" already says it. The top
of the frame follows the ground with a small margin. The title block takes an empty lower corner, inside the elevation
marks, or goes under the figure; it can be dragged and **Reset labels** puts it back. The logo is the one placed on a
Layout page.

A contact can be carried on to the frame with **Extend to the edge**: the added stretch is straight, dashed as
inferred, undoable, and never goes into a model as drawn.

Type: 14 px in the window, never under 9 pt printed (`docs/figure-standard.md`). Nothing is told by colour alone: the
two intercept classes differ in lightness, breccia and veins carry a pattern, inferred edges are dashed.

## Result boxes (#5669)

Numbers come only from Best intercepts: `computeBestIntercepts` for the cut-off, `attachIncluding` for the higher one,
with the project's Best intercepts settings (elements, cut-offs, dilution, minimum length, top cut). Both cut-offs, the
dilution and "downhole widths" are printed in the key. No number is typed by hand.

- One box per intercept run: hole name, the composite line, then "incl." and "and" lines.
- With many intercepts, only the best 8 by grade × length get a box (a setting); the rest keep their bar.
- Placed beside their intervals, in depth order; a leader never crosses another hole's intercept; never over a bar, a name or the
  title block. A box that fits nowhere is left out and counted in the toolbar, as hole names are today.
- Drag to move; the position is kept with the section. **Reset labels** puts all back.

## Filled geology (#5670)

Only what has been drawn or modelled is filled. Colours on a drill hole are never stretched into areas.

| Source | Fill |
|---|---|
| Closed outlines drawn on the section | the outline |
| Model solids and units the section cuts | the cut shape |
| Drawn upper contacts (each already names its unit) | down to the next contact below, or to the frame's bottom, only across the contact's own drawn length |
| Ground surface and an overburden contact | the band between them |
| Faults | cut the fills; never a fill themselves |

An area nothing bounds stays the pale background, without a name. A contact that stops short leaves its unit short:
draw it to the edge to carry the fill there. A contact marked inferred is dashed. Crossing contacts that leave an area
ambiguous fill nothing there, and the toolbar says which two cross.

## Parts

| Have | Used for |
|---|---|
| `attachIncluding`, `computeBestIntercepts` | box numbers |
| `sectionLabels` (`resolveLabels`), label dragging (#823) | box and name placement, moving, saving |
| `collarCallouts` | pads |
| `sectionHeader`, `figureFurniture` (`sectionKeyFurniture`) | title block text and key |
| `lithoPatterns` | unit and breccia patterns |
| Layout snapshot and atlas | unchanged; they receive the Report drawing |

New: `lib/sectionReport.js` (frame, ends, box layout, area building; pure, tested) and `components/SectionReport.jsx`
(drawing), both beside `SectionWindow.jsx` rather than inside it.

The sheet recipe: a Report snapshot already carries its title, scale, north and key, so the Layout "Cross-section"
page places the figure alone, with no second title, legend or scale bar.

## Sizes and large sections

Startup cost: 0 kB, since the section window loads on demand. Words: the two button labels and about ten key and
title-block strings, in English, Spanish, Portuguese, French and Arabic. The drawing stays left to right in Arabic.

A 91-hole section: boxes for the best 8 only, names thinned by the existing collision pass, pads grouped. It will still
be crowded; the honest fix is a shorter line or a narrower corridor, and the figure does not hide holes to look clean.

With VE other than 1 the title block says "VE 5×", the scale bar is drawn both ways and dips are not to be read off.

## Order

1. **#5668** the switch and the frame, holes, pads, ground, title block and key. Usable alone.
2. **#5669** intercept bars and result boxes.
3. **#5670** filled areas and names.

No deposit type is assumed: elements, cut-offs and unit names all come from the project.
