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

Run on 2026-12-26 with the committed script (6fd1ee993), 20 seeds, after the marks (1e380d8a5). No mark moved, and nothing in the script or
the rule was changed after the first run. **B2 passes every mark in every seed of every case.**

| Case | Today: misfit at the contacts, worst | B2: walls off the true vein, worst | B2: misfit, RMS / worst | B2: volume against the unfaulted twin |
|---|---|---|---|---|
| normal, 13.9 m | 5.9 m | 0.61 m | 0.14 / 0.34 m | -1.5 to +1.5 % |
| reverse, 13.9 m | 5.7 m | 0.61 m | 0.14 / 0.34 m | -1.0 to +1.1 % |
| strike-slip, 28.2 m | 11.8 m | 0.61 m | 0.14 / 0.34 m | -1.2 to +5.0 % |
| small, 5 m | 2.2 m | 0.61 m | 0.14 / 0.34 m | -1.2 to +0.2 % |
| oblique | 6.8 m | 0.59 m | 0.14 / 0.34 m | +1.4 to +5.4 % |
| few-2 | 13.8 m | 0.55 m | 0.16 / 0.34 m | -4.4 to +1.9 % |
| few-1 | 17.3 m | 0.55 m | 0.16 / 0.34 m | -7.1 to -1.1 % |
| two faults | 4.9 m | 0.67 m | 0.13 / 0.34 m | -4.4 to +5.2 % |

No wall point is past a fault, and no sampled point beside a fault was left uncovered. No fault, a far one, one off to one side, one along the
vein and one past the last holes give the same vein point for point, 20 of 20 each.

- **A fault that dies out inside the drilled vein is left as today**: the walls miss by up to 16.6 m. Cutting along the fault carried on
  would open a gap where the vein is whole.
- A rolling vein cut by a fault: misfit 2.4 m RMS, 3.9 m worst (the same vein with no offset, today: 3.5 / 5.2 m). With 1.5 m pick noise:
  1.3 / 2.6 m (no offset: 1.5 / 3.4 m). The fault does not make either worse; neither vein is flat.
- The volume is still the volume today's ends give (#5585): it is compared with the same vein unfaulted, not with the drilled ground.

### Limits

Made-up veins only; no bundled sample has a built fault. A fault is taken as one surface: two parallel sheets in one mesh would be read by the
nearer one, and the run then stays as today. A block between two faults with no holes in it gets no piece.

## In the app

Built after the run above. A vein run reads every built surface of type fault (hidden ones too, not one that a newer version supersedes):
from the Faults pane, a GemPy run or an import. Each side lands as its own sheet, named as parallel sheets already are ("sheet 1",
"sheet 2"), with its own walls, volume and record. A vein already in a project stays as it is until it is built again. A sheet that stops on a fault names it in an "Ended on fault" row of the vein result and of the solid's card, and in the
export text (Matt, 2026-12-26). A sheet lists only the faults it really stops on.
