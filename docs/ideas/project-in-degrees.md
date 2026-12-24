# Proposal: a project left in degrees (TASKS.csv #5623)

Read from the code, not run in the app.

**What goes wrong.** Easting and northing are degrees, depths metres. Already stopped (`metresBlock`): modelling runs, estimation,
grade-tonnage, inversions, planner, path checks. A banner offers "Move to". Still computed, or drawn, as if degrees were metres:

1. Hole traces (worst): desurvey adds metres to degrees, so a 100 m step draws 100 degrees long. 3D View, plans, sections, and every
   reading placed along a path (intervals, composites in figures, exports of traces).
2. Sizes worked out from hole spacing: collar dots, grid size, suggested vertical exaggeration, "median hole spacing" messages, areas cut back by it.
3. Surface placement: the collar gap and the "underground" verdict.

**Proposal: one place, where x / y become paths.** When the project's CRS is geographic, the desurvey gives no path: each hole is its collar
and nothing below it, and the banner (already there) reads "Hole paths need a CRS in metres." with "Move to {zone}". Sizes in 2 then come out of
collars only; in degrees they use their fixed defaults (`figuresOff` in the one function each shares, `siteSpacingM`). Nothing is refused at
import and nothing is moved without the button. Feet stay as they are (#5334 has its own sentence).

**Separate small fix.** Giving a CRS without moving must recompute what was judged under the old one: key the placement verdicts on the CRS as
well as the collars.

**Not proposed.** Moving automatically (it rewrites data); converting degrees inside the desurvey (two frames to keep in step).

**Check.** Synthetic holes in EPSG:4326: no trace point off its collar; after "Move to" the traces equal those of the same holes imported in
UTM, within 0.1 m.

**To decide.** Collars only (above), or keep the wrong traces drawn and only say so? Collars only is recommended: a wrong path looks like data.
