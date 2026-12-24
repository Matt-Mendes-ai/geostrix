# Heights from the ground or a surface: the plan (TASKS.csv #5543)

Matt's decision, 2026-12-23: both the ground and modelled surfaces; sea level stays the default. Background and prototype: `estimation-relative-to-a-surface.md`.
Nothing here is built yet.

## The panel (Grade estimation, Search step, first row)

    Heights from  [ Sea level v ]        Sea level | Ground | <each open surface in the project>
    The search follows "Top of laterite"; blocks stay where they are.        (one line, only when not Sea level)
    No height for 12 of 640 samples: left out.                               (only when there are some, before the run)

- *Ground* is the terrain, or the surface between the collars when there is none (named so). It is not offered for underground drilling.
- Closed solids are not listed: every place on them has two heights.
- "Vertical reach" becomes metres above and below the surface. It starts at 1.5 composite lengths, today's flat-search rule; a typed value is kept.
- Each sample and each column of blocks gets its height once, from the same function on the same triangles, before the run. No grid in between, so no rounding.

## Where there is no single height (point 4)

| Case | What happens | What the result says |
|---|---|---|
| The surface does not reach a sample | Left out of the run | "No height from <name>: 12 of 640 samples (3 holes), 1,840 blocks: left out." Holes in the tooltip |
| It does not reach a block | Not estimated | the same line |
| Folded over itself: heights over 1 cm apart at one place | Sample left out, block not estimated. Never the nearest or the highest sheet | "More than one height: 5 samples, 310 blocks: left out." |
| Vertical there | No height: as not reached | the first line |
| Steep, over 60 degrees, but one height | Used | "Steep surface: 8 % of the blocks. Distances along it read short." |
| Over half the samples without a single height, or over half the blocks steep | The run is refused, with the figures | "Choose another surface or Sea level." |

Sea level is never used in place of a missing height. The counts are kept in the model's record and its export notes.

## What works in the flattened frame (point 5)

| Part | With heights from a surface |
|---|---|
| Search radius, min holes, samples per hole, high-grade reach, domains | Works. Across = plan distance, up and down = from the surface. Holes sharing a pad are still told by real positions |
| Nearest neighbour, inverse distance, moving least squares | Works |
| "Search along the samples' plane" | Off: the surface takes its place |
| Structural trend for block estimation | **Refused.** The surface already holds the dip; a trend would tilt it twice. The trend is not cleared for the user |
| Kriging, variogram fitted at the run | Works: fitted to the flattened samples |
| Variogram from the Variogram tool | Only one flattened on the same, unchanged surface; any other is **refused**. Today only a text label is handed over, so the surface's id and stamp must go with it. The tool also gets *Ground* |
| Variogram typed by hand | Allowed; the record says it was typed, not checked against the surface |
| The reverse: a flattened variogram at Sea level | Unchanged, as Main asked for bit for bit; one caution line |
| Kriging with a drift | Works; the drift stays on real east, north and elevation, the residuals are kriged in the flattened frame |
| Data support classes | Works as under a trend: between holes is judged in the flattened frame; distances in metres are real |
| Hole-out check | Works, each hole at its own heights. On a modelled surface it is **kinder than the truth**, because that surface was also built from the hole left out. The result says so. The ground is free of this only when it is a terrain |
| Limit to a grade shell or solid | Works, in real space. A grade shell is not chosen by default here: it was built level, and would cut the body the old way |
| Cut at the ground, unsampled metres, below-drilling warning, swaths, volume, tonnes, exports | Real coordinates, unchanged |
| The other elements of the set, and the nearest-neighbour check | Same heights as the main element |
| Grade shell pane and guided Grade model | Not in this version: always sea level |

## Record and out of date

The record keeps the choice, the surface's name and id, and a stamp of its geometry (the terrain, or the collars, for the ground). If the stamp differs or the surface is gone, the
model carries a small tag like "assays changed", and Run again asks for a surface. A deleted surface never falls back to sea level silently.

## Engine, start-up, words

- `withTrend` takes the heights off first and applies the flat search second. The reach mask must follow the same heights, or it skips blocks that can be estimated.
- The surface code loads when a surface is chosen. Nothing at start-up.
- Words: the Modelling area has 8 to spare. The panel needs about 60, so about 55 come out of the same dialog's search notes. The list goes to Main with the change.

## Proof

Criteria committed before any body is made. At least eight new bodies, two hole patterns, one run: volume, grade and metal at one cut-off, against the blocks' true averages.
A modelled surface is built from the holes alone, never taken from the truth. Included: a thick control, and a body for which the ground is the wrong choice.

## Questions for Main

1. Refuse every structural trend in this version, although a level one (a direction in plan) would be right? Recommended: yes, refuse; it can be allowed later.
2. The two limits, 60 degrees and one half, are my judgement and not measured. Accept them as they are? Recommended: yes, and state them in Help.
3. The Variogram tool takes the nearest sheet of an overfolded surface (#2710), which this plan calls a guess. Its own row? Recommended: yes, because it changes results there.
