# A vein across a built fault (TASKS.csv #5586, step 2, "B2")

## What is wrong today

A vein run does not read faults. A vein in two blocks that a fault has moved is drawn as one sheet, turned to lie between them: in the
earlier study (branch history: `scripts/studies/vein-faults.mjs`, commit 4fa80f614) the walls were up to 11.8 m from the true vein for a
2 m vein offset 28 m. B2 is one piece per side of a built fault. It passed there, but its volume mark was met with another rule for how a
vein ends. That rule was not adopted (#5585), so B2 is measured again here with **today's ends**. Nothing about the ends changes.

## The rule to be measured

1. A built surface of type fault **cuts** a vein when the vein's intercepts lie on both sides of it, the surface itself lies between each
   intercept and the nearest one on the other side (its extension beyond its edges does not count), and it stands at 20 degrees or more to
   the vein. Otherwise the run is exactly today's.
2. The intercepts are grouped by the side they are on of every cutting fault. Each group is built as today's vein is, with the whole vein's
   Search and cell size; a group that cannot fix its own attitude takes the largest group's.
3. Each group's solid is ended on the faults: nothing past them, both walls on the fault surface.

## Made-up veins

A vein dipping 70 towards 090, 2 m true thickness, picks with 0.2 m noise, 3 x 3 holes at 50 m in each block (moved up to 10 m), the
nearest holes about 25 m from the fault. The fault is a triangulated surface, as a built one is. 20 seeds, 6000 to 6019, none used before.

| Case | Fault | Offset across the vein |
|---|---|---|
| normal | across strike, dipping 80 north, 40 m of dip slip | 13.9 m one way |
| reverse | the same, the other way | 13.9 m the other way |
| strike-slip | the same, 30 m of strike slip | 28.2 m |
| small | the same, 5 m across the vein | 5 m |
| oblique | dipping 60 towards 035, oblique slip | about 16 m |
| few-2 | strike-slip, two intercepts on one side | 28.2 m |
| few-1 | strike-slip, one intercept on one side | 28.2 m |
| two faults | 120 m apart, three blocks | 15 m and -20 m |

Cases where nothing may change: no fault; a fault 300 m past the end of the vein; a small fault off to one side whose extension would cross
the vein; a fault lying along the vein; a fault that crosses only the solid past the last holes (every intercept on one side); and a fault
that **dies out** inside the drilled vein (offset full at the top, none at the tip, no surface below it).

## Pass marks (written before any run)

For every seed of every case where a fault cuts the vein:

1. **Walls against the true vein:** every wall point of every piece is within 1.0 m of the true wall of its block.
2. **Walls against the intercepts:** the misfit at the logged contacts is at most 0.5 m RMS and 1.0 m at worst.
3. **Volume:** the pieces together are within 10 % of the volume today's code gives for the same holes on the same vein with no offset. That
   is the volume today's ends give; how large it is against the drilling is #5585's question, not this one.
4. **At the fault:** no wall point is more than 0.5 m past it; and everywhere on the fault within Search of one of that block's intercepts,
   inside the drilled height, the block's piece reaches within 0.5 m of it. The only step between the pieces is the fault's own.
5. Every intercept is in one piece.

For the cases where nothing may change:

6. The walls and the solid are the same, point for point, as with no fault. For the dying fault this means B2 does nothing for it: how far
   the walls then miss is reported.

A project saved before keeps its vein until the vein is run again (nothing is rebuilt on opening).

Reported without a mark: today's misfit and volume, and a rolling vein and a vein with 1.5 m pick noise, each cut by the fault.

If a mark fails, nothing is built. No mark moves after the first run; a fault in the study's own code is corrected in a commit that says so.

## Result

Not run yet.
