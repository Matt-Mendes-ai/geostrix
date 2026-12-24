# Estimating relative to the ground or a surface (TASKS.csv #5543) — design note

Written 2026-12-23 (side 2). This is a plan with measurements from a prototype, not a description of shipped behaviour. All data are made up.

## The problem

A thin body that follows a surface (a laterite under hills, a palaeochannel, a gently folded seam) is estimated badly. A search is a sphere,
an ellipsoid along one plane, or flat; none of them bends. Between two holes it reaches rock at the same elevation, which is above the body in one
place and below it in the next. Low grades are smeared over too much rock and the high grades disappear. #5523's flat search does not mend it.

## The idea

Measure each sample's and each block's level from a reference surface instead of from sea level: `z' = z - S(x, y)`. In that frame the body is flat,
so the flat search works. Blocks stay where they are, on the real grid; only the distances change. This is "unfolding" in its simplest form, the vertical shift.

## What the prototype shows

IDW², blocks of 13 x 13 x 2 m, vertical holes about 50 m apart. Each cell: tonnage error against the truth, then the share of the estimated tonnes that
lies where the true grade is also above the cut-off. "Today" is the search the dialog opens with.

| Body (cut-off in %) | Today | Flat search | Levels below the ground | Levels below the body's top |
|---|---|---|---|---|
| Sheet that follows the hills, 0.3 | +57 %, 64 % right | +58 %, 63 % | **+4 %, 93 %** | +4 %, 87 % |
| the same, 1.2 | -97 % | -96 % | **-20 %, 90 %** | -21 %, 73 % |
| Review sheet P3, 0.3 | +46 %, 64 % | +44 %, 64 % | **+21 %, 81 %** | +20 %, 78 % |
| the same, 1.2 | -92 % | -86 % | **-53 %, 88 %** | -55 %, 86 % |
| Level sheet under hills, 0.3 | +35 %, 80 % | +17 %, 92 % | +55 %, 70 % | **+15 %, 92 %** |
| the same, 1.2 | -96 % | **-25 %** | -96 % | -36 % |
| Sheet dipping 6 degrees, 0.3 | +43 %, 69 % | +48 %, 67 % | +40 %, 67 % | **+6 %, 90 %** |
| the same, 1.2 | -96 % | -97 % | -88 % | **-27 %** |
| Folded sheet, not the hills, 0.3 | +47 %, 68 % | +37 %, 73 % | +42 %, 63 % | **+6 %, 87 %** |
| the same, 1.2 | -97 % | -86 % | -96 % | **-27 %** |

- Levels below the body's own top are better than today in all five bodies, at both cut-offs.
- Levels below the ground are best where the body follows the ground, and worse than a flat search where the body is level. On the level sheet at 0.3 % they are also
  worse than today. The ground must therefore never be chosen for the user on the strength of thin holes or a deposit type.
- High grades stay low even so (-20 to -55 % at 1.2 %). That is the smoothing of IDW, and in P3 a thickness that varies. This change does not remove it.

Limits of the test: the body's top was picked from the first composite at 0.25 % and joined by inverse distance. In the first body the top is exactly parallel to the
ground, which is kinder than nature. Only IDW² was run; kriging was not.

## When to offer it

The drilling can tell. Take the top of each hole's first run at the cut-off and compare its spread about the best plane with its spread below the ground:

| Body | About a plane | Below the ground |
|---|---|---|
| Follows the hills | 11.2 m | 0.0 m |
| P3 | 11.1 m | 1.6 m |
| Level | 0.6 m | 14.8 m |
| Dipping 6 degrees | 0.6 m | 16.2 m |
| Folded | 6.4 m | 16.6 m |

A sensible rule is to offer "from the ground" only when the spread below the ground is well under the spread about a plane (say half) and the latter is more than the
body's thickness or so. The two clear cases pass by a factor of 7 or more, and the other three fail. The exact limit needs more bodies than these five. It should be an offer
with the two figures in it, not a default.

## Proposed change

1. **Estimation, "Search" step:** one select, "Levels from": *Sea level* (default, today's result exactly), *The ground*, or a surface in the project (a modelled contact, a
   vein's hanging wall, a seam's roof). With one of the last two the flat search is used, and the vertical reach is metres above and below, measured from that surface.
2. **Engine:** one place, `withTrend` in `src/lib/estimation.js`, which already carries every sample and every block into the search frame and keeps the real positions
   (`wx`, `wy`, `wz`) for distances in metres. `estimateBlockModel`, `estimateDenseGrid` and `crossValidate` all pass through it.
   - The worker cannot receive a function, so the surface is sent as a plan grid of elevations at block spacing.
   - `reachOfComposites`, which skips blocks no sample can reach, works in the real frame and must get the same shift. The prototype switched it off.
3. **The surface:** `surfaceElevation` in `src/lib/flattenOnSurface.js` (made for the flattened variogram, #2710) reads a mesh. The ground is `modelGround`, that is, the terrain or
   the collars. Outside the surface's footprint a block has no level: leave it unestimated and count it in the result; never extend the surface silently.
4. **Variogram:** use the flattened one on the same surface. Kriging with a variogram from another frame would be wrong, so the two choices have to be one.
5. **Record:** the block model's record names the surface, its date and the reach. A surface changed later makes the estimate stale, as a changed domain does.
6. **Validation:** `crossValidate` with and without, in the result step: the user sees whether it helped on their own data.
7. **The grade shell** can use the same frame afterwards. Its grid is contoured, so the mesh vertices have to be moved back by `S(x, y)`.

## What it does not cover

- Steep or overturned bodies: a vertical shift needs one level for each x, y. Those need the distance to the surface along its normal, or a trend that varies in space.
- A body whose thickness changes a lot: proportional levels (from roof 0 to floor 1) would suit a seam with both contacts modelled. This is a later step.
- Faults: a surface with a step moves the samples beside it to the right level, but the search still reaches across the fault.

## Effort and order

Engine, worker grid and reach first, with tests that *Sea level* is bit for bit as before; then the select and the record; then the variogram tie and the offer. The grade
shell is its own row.

## Questions for Matt

1. Should the first version offer both the ground and modelled surfaces, or the ground only? Recommended: both. The figures above show that the modelled top is the safer
   choice, and it is the same engine work.
2. Should the dialog suggest the ground when the holes show it (the two spreads above), or stay silent until asked? Recommended: suggest, never switch by itself.
