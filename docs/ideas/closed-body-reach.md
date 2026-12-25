# How far a closed body should reach (TASKS.csv #5590)

Status: run 2026-12-24, results at the end. A study only: no app code changes, and a change of volumes is Matt's decision.

## The finding

A review made a plug and a halo of known volume and built both at the default settings: 69 % and 78 % too large, about half of each
body outside the truth, while the app said 14 % and 22 % lie far from the logs.

## Method (`scripts/studies/closed-body-reach.mjs`, seeded)

- **Real hole layouts, made-up bodies.** The collars and surveys of the bundled samples; a body of known shape is placed among the
  holes and every hole is logged "in" or "other" all the way down. No noise in the log. (#5585 showed that rules tuned on made-up
  drilling can fail on real layouts, so the layouts are real from the start.)
- **The app's own steps**: the same sample points, automatic search and cell, inverse distance grid, 0.5 surface. Both default
  routes: **halo** (search 1.2 x the hole spacing S) and **unit body** (search from the logged run lengths, at most that).
- **The ground** is taken at the nearest collar's elevation, and nodes above it are cut.
- **Shapes**, sized in S: a plug (0.8–1.3 S across, 1.2–2.5 S half height), an irregular body (0.8–1.8 S each way, radius varied by
  30 %), a lens (1.2–2.5 x 1–2 x 0.15–0.35 S, dip 0–60°). Six of each per layout where the holes allow.
- **A body counts** when at least 5 holes cut it, at least half of it is below ground and 80 % of that part is within 0.75 S of a hole.
  It may reach the surface; it is measured below ground.

## Layouts, split before any run

Alternate names, so no choice can be tuned to the layouts that judge it. Three holes cannot hold a body (`gsq_carbo_creek`, left out).

- **Fit:** geomet, gsq_black_mountain, gsq_edinburgh_park, qld_century, wa_iron, wa_uranium, wa_zinc_copper.
- **Held out:** gsq_altia_south, gsq_cloncurry, qc_rouyn_noranda, wa_gold, wa_lead_zinc, wa_wallaby, yk_macpass.

Counted before anything was built. The first rule asked for the whole body below ground, and left five layouts with no body and the fit
half with two plugs, so it was changed to the one above. Now: 82 bodies on the fit layouts, 90 on five held-out ones;
`gsq_altia_south` (9 holes) and `gsq_cloncurry` (5) hold none.

## Part 1: the share the caveat states

**F** = the true share: the part of the body's volume outside the truth. Candidates, on today's body:

| Name | Share of the body |
|---|---|
| Q0 (today, "far from the logs") | farther than 50 m (or a cell) from any sample |
| Q1 (today, "beyond the drilling") | farther than S from any sample |
| Q2 | farther than S/2 from every sample inside the unit |
| Q3 | outside the outline (convex hull) of the samples inside the unit |
| Q4 | Q2 or Q3 |

**Marks.** The candidate with the smallest median |Q − F| on the fit layouts is the only one judged. It passes when, on the held-out
layouts, median |Q − F| is at most 0.10 and Q is at least F − 0.10 in 80 % of bodies (it rarely understates).

## Part 2: the default reach

| Name | Rule |
|---|---|
| R0 | today |
| R1, R2 | search x 0.75, x 0.5 (cell unchanged) |
| K75, K50, K35 | today's grid, then nothing farther than 0.75, 0.5, 0.35 S from a sample inside the unit |

Measured against the truth: **ratio** (body volume / true volume), **covered** (share of the truth inside the body), **honoured** (share
of the inside samples inside the body).

**Marks, for each route.** On the fit layouts the passing rule (a to e) with the smallest median |ln ratio| is chosen; only it is judged
on the held-out layouts, on all of:

- a. median ratio between 0.8 and 1.25;
- b. bodies with ratio under 0.7: no more than 10 points above R0's share;
- c. more bodies with ratio between 0.7 and 1.3 than R0 has;
- d. median covered no more than 0.10 under R0's;
- e. median honoured at least 0.9;
- f. on no held-out layout is the median |ln ratio| worse than R0's by more than 0.05.

If nothing passes, the table is the result and the default stays.

## Results (run 2026-12-24)

172 bodies (82 on the fit layouts, 90 on five held-out ones), each built by both routes. Medians unless said otherwise.

### Part 1: the caveat's share fails its marks, narrowly

At the default settings 55 % of a body lies outside the truth on the fit layouts and 43 % on the held-out ones.

| Candidate | fit: stated, error, not under | held out: stated, error, not under |
|---|---|---|
| Q0 (today, "far from the logs") | 0.13, 0.31, 0.35 | 0.00, 0.33, 0.05 |
| Q1 (today, "beyond the drilling") | 0.15, 0.38, 0.02 | 0.08, 0.32, 0.02 |
| Q2 (farther than S/2 from every sample inside the unit) | 0.62, 0.10, 0.90 | 0.46, 0.11, 0.79 |
| Q3 (outside the outline of the inside samples) | 0.80, 0.26, 1.00 | 0.68, 0.23, 0.99 |
| Q4 (Q2 or Q3) | 0.84, 0.31, 1.00 | 0.72, 0.28, 1.00 |

**Today's two figures understate badly.** Q2 is chosen on the fit layouts and misses both held-out marks by 0.01 (error 0.11 against
0.10, not under 0.79 against 0.80), so it fails. It is still far closer than today's figures.

### Part 2: stopping the body 0.75 of a hole spacing from an inside sample passes

K75 (today's grid, then nothing farther than 0.75 S from a sample inside the unit) is chosen on the fit layouts and passes all six
marks on the held-out ones, by both routes. No held-out layout is worse than today's by more than the mark.

Halo route (the unit-body route is within 0.02 of these on the ratio):

| | fit: today, K75 | held out: today, K75 |
|---|---|---|
| Body volume / true volume | 1.72, 1.05 | 1.35, 0.98 |
| Bodies within 0.7 to 1.3 of the truth | 18 %, 59 % | 41 %, 77 % |
| Share of the truth inside the body | 82 %, 73 % | 77 %, 73 % |
| Bodies under 0.7 of the truth | 10 %, 16 % | 8 %, 13 % |
| Share of the body outside the truth | 56 %, 34 % | 43 %, 29 % |

Shrinking the search instead does not do it: x 0.75 still leaves the bodies 15 to 32 % too large, and x 0.5 loses too much of the truth.
Clipping at 0.5 S or 0.35 S cuts the bodies to 0.6 and 0.3 of their volume.

### What it costs

**Thin bodies get worse.** By shape, held out, both routes together:

| Shape | ratio: today, K75 | under 0.7: today, K75 |
|---|---|---|
| Plug | 1.54, 1.12 | 0 %, 0 % |
| Irregular | 1.26, 0.98 | 0 %, 0 % |
| Lens (thickness 0.3 to 0.7 of a hole spacing) | 0.93, 0.75 | 27 %, 38 % |

A lens is already about right today in the middle, and the clip takes a quarter off it. On `wa_gold` and `wa_lead_zinc` the share of
bodies under 0.7 rises from 14 % to 22 % and from 8 % to 19 %.

The body still has 29 % of its volume outside the truth, so a caveat is still needed.

### Limits

- Made-up bodies, logged without noise, one body per log: compact or lens shaped, no folded or faulted units, no stacked seams.
- Two held-out layouts hold no body, so five judge the result.
- Only the two closed routes above. Grade shells and estimates were not tested.
- S is the hole spacing the app already works out.

## For Matt to decide

1. **The clip.** Stop halos and unit bodies 0.75 of a hole spacing from the nearest sample inside the unit. Volumes of new builds drop
   by about a quarter; plugs and irregular bodies come closer to the truth, thin lenses come out smaller than they should. Or leave the
   default.
2. **The caveat.** Whatever the clip, today's "far from the logs" share is far too low. Replacing it needs its own marks: Q2 did not
   pass these.

Nothing in the app changes until then.

## Built (2026-12-24)

Matt said yes to the clip. It is `clipToReach` in `src/lib/haloSupport.js`, on by default ("Limit reach" in the Alteration and
Modelling codes panes), for halos and closed bodies: the panes' buttons, the guided card and the AI tool. Grade shells and estimates are
not touched. Where it differs from the study:

- The app's own run gives the study's volumes on the same bodies: 18 body-and-route pairs from three layouts, ground cut off on both
  sides, worst difference 0.17 %.
- A halo's volume is withheld as before when most of what the search drew was far from the logs, whatever the limit then trims.
- It is not applied on cells as wide as the limit or wider (coarsened grids over wide or tightly drilled ground): they cannot hold it.
- "Beyond the drilling" is not recorded with the limit on (nothing can lie a whole spacing out), nor "Far from the logs" where the limit
  is under its distance: both would read 0 % by construction.
- Under a geology trend the limit is a true distance, the same in every direction. The study had no trend.
- The line to Veins / dykes needs more than thin runs (that alone is true of 203 of 225 codes on the samples): one run down most holes,
  the runs near one plane, not from the top of the hole, and in under half of the logged holes. It fires on 26 of 176 rock codes logged in
  3 or more holes on the samples, and on 91 % of the study's lenses against 12 % of its plugs and irregular bodies (before the last rule,
  which the study's near-body hole lists cannot test).

The panes' automatic settings on the bundled samples, each sample's most logged alteration code (halo) and two rock codes (body), volumes
in m3 before and after ("withheld" is said of the new build):

| sample | what | hole spacing (m) | before (m3) | after (m3) | change | notes |
|---|---|---|---|---|---|---|
| synthetic (root) | halo FRESH | 57 | 483,268 | 14,560 | -97 % | volume withheld, before and after: see below |
| synthetic (root) | body OBN | 57 | 31,966 | 31,966 | 0 % |  |
| synthetic (root) | body S4 | 57 | 3,054,087 | 1,278,285 | -58 % |  |
| gsq_altia_south | halo SI | 131 | 37,131,642 | 10,257,777 | -72 % | volume withheld |
| gsq_altia_south | body XPPS | 120 | 4,515,578 | 4,515,578 | 0 % |  |
| gsq_altia_south | body XPS | 120 | 1,776,757 | 1,776,757 | 0 % |  |
| gsq_black_mountain | body psammitic gneiss | 46 | 682,813 | 682,813 | 0 % |  |
| gsq_black_mountain | body greisen | 46 | 164,668 | 164,668 | 0 % |  |
| gsq_carbo_creek | body Clay | 1125 | 9,373,254 | 9,373,254 | 0 % |  |
| gsq_carbo_creek | body Psammite | 1125 | 2,343,484 | 2,343,484 | 0 % |  |
| gsq_cloncurry | body SCH | 440 | 1,785,652 | 1,785,652 | 0 % |  |
| gsq_cloncurry | body PSM | 440 | 651,941 | 651,941 | 0 % |  |
| gsq_edinburgh_park | halo PV | 228 | 697,614,183 | 214,522,587 | -69 % | volume withheld |
| gsq_edinburgh_park | body RHYL | 116 | 27,265,908 | 27,265,908 | 0 % | cells too coarse: not applied |
| gsq_edinburgh_park | body ANDS | 116 | 14,966,230 | 14,966,230 | 0 % |  |
| qc_rouyn_noranda | body MT | 66 | 64,551,304 | 64,551,304 | 0 % | cells too coarse: not applied, volume withheld |
| qc_rouyn_noranda | body V2J | 66 | 4,600,768,125 | 4,600,768,125 | 0 % | cells too coarse: not applied |
| qld_century | body BLSH | 144 | 12,138,183 | 12,138,183 | 0 % |  |
| qld_century | body LMST | 144 | 129,077,966 | 129,077,966 | 0 % |  |
| synthetic_flat_grid | body OBN | 50 | 4,466,244 | 4,466,244 | 0 % |  |
| synthetic_flat_grid | body V1 | 50 | 17,087,266 | 13,712,828 | -20 % |  |
| wa_gold | halo CLAY | 28 | 3,074,534 | 1,396,621 | -55 % |  |
| wa_gold | body HAQBC | 28 | 4,886,281 | 3,724,634 | -24 % |  |
| wa_gold | body HAQCS | 28 | 3,574,016 | 2,685,154 | -25 % |  |
| wa_iron | body ALU | 23 | 2,122,726 | 1,868,053 | -12 % |  |
| wa_iron | body BNAM | 23 | 1,364,301 | 1,354,773 | -1 % |  |
| wa_lead_zinc | body OSC | 46 | 1,463,747 | 1,463,747 | 0 % |  |
| wa_lead_zinc | body LST | 46 | 11,738,742 | 11,738,742 | 0 % |  |
| wa_uranium | halo SIL | 77 | 505,300,893 | 505,300,893 | 0 % | cells too coarse: not applied, volume withheld |
| wa_uranium | body SAN | 76 | 137,076,600 | 137,076,600 | 0 % | cells too coarse: not applied, volume withheld |
| wa_uranium | body SST | 76 | 401,105,118 | 401,105,118 | 0 % | cells too coarse: not applied |
| wa_wallaby | halo ASRC | 10 | 776,748 | 776,748 | 0 % | cells too coarse: not applied |
| wa_wallaby | body SMP | 10 | 3,575,792 | 3,575,792 | 0 % | cells too coarse: not applied |
| wa_wallaby | body ISY | 10 | 221,701 | 221,701 | 0 % | cells too coarse: not applied, volume withheld |
| wa_zinc_copper | halo se | 33 | 76,371,389 | 76,371,389 | 0 % | cells too coarse: not applied, volume withheld |
| wa_zinc_copper | body CS | - | - | - | - | not built, before and after: grid limit |
| wa_zinc_copper | body FD | 37 | 2,888,903 | 1,663,722 | -42 % |  |

So "about a quarter smaller" is the study's figure for compact, well-cut bodies. On the samples, halos lose far more (55 to 97 %): much of
what the search drew was a rim past the reach where only samples of the code are within the search radius. It does not depend on how many
holes log the code (CLAY is logged in 59 of 66). Closed bodies of thin units do not change (their search was already shorter than the limit).

**The root sample's FRESH, by hand.** A 4.4 to 12.3 m layer at the top of all six holes, 57 m apart: 44 logged metres times the spacing
squared is about 141,000 m3. All six holes give sample points (14, against 458 of other codes); no run is lost, the points are 1 or 0. The
envelope the search drew held 896 nodes: 46 within the 42 m limit, 850 between 44 and 68 m from any FRESH sample. The limit removes the 850
and touches none of the 46, so the envelope near the samples is what it was: about 15,000 m3, a tenth of the layer. Inverse distance with
long runs of other codes right under a thin layer outvotes it everywhere but at the collars; the layer is work for an implicit surface, not
a halo. The volume was withheld before because most of it was far from the logs, and the limit must not change that: the far-from-logs rule
reads the envelope the search drew, before the limit, so no halo goes from withheld to printed. (wa_gold CLAY for comparison: 1,697 logged
m times the spacing squared is 1.33 million m3, the clipped halo 1.40 million, the unclipped 3.07 million.)

# Between the holes (TASKS.csv #5721)

Status: run 2026-12-24, results at the end: the rule fails on the real layouts, and today's limit is the best of those tried. The method and marks
were written before the first run. A study only: nothing of it is in the app, and the choice is Matt's.

## The finding

The limit is 0.75 of S, the median distance from a hole to its nearest neighbour. On lines 100 m apart with a hole every 50 m, S is 50 m
and the limit 37.5 m, so a strip 25 m wide half-way between two lines is cut out of a body that both lines logged. On fences 200 m apart
with a hole every 25 m the body becomes a set of slabs.

## The rule on trial (B)

At each level of the grid, the points where the holes cross that level are joined in triangles (Delaunay). A node is kept where a corner
hole logged inside the unit at that level has at least a quarter of the weight in the node's triangle (barycentric), **or** where today's
limit keeps it. A triangle with three inside corners is so kept whole, whatever its shape, and one with an outside corner is kept up to
three quarters of the way to it, which is what 0.75 S means on an even grid. Past the holes nothing changes: 0.75 S, as today. Like
today's limit it only removes what the search drew; it adds nothing.

## Method (`scripts/studies/closed-body-reach.mjs --between real` and `--between patterns`, seeded)

- **The bundled samples' layouts**: the same 172 bodies, the same split. Nothing is fitted this time (one rule, no candidates), so both
  halves judge it.
- **Made-up patterns**, vertical holes on flat ground, W the wider spacing: lines 100 x 50 m, lines 160 x 40 m, fences 200 x 25 m, a
  cluster (a 100 m square grid with 49 holes 10 m apart in it), a single row 50 m apart. Bodies as before, sized in W, not in S: a body
  worth drilling at 200 m fences is wider than 25 m. Six of each shape. A body counts when at least 5 holes cut it (3 on the row).
- **A dipping body**: a slab half a W thick, 3 W along strike and down dip, at 30, 45 and 60 degrees, on the 100 x 50 lines and on a 100 m
  square grid, across and along the lines.

"Today" is the app since the limit (K75). Measured as before, and with the **number of pieces** (every body has one) and the worst body
each way: the largest and the smallest ratio of volume to the truth.

## Marks

The marks a to f above, with today in the place of R0, for each route:

- on the made-up patterns, all bodies together: a to e; and f on each pattern (no pattern worse by more than 0.05);
- on the samples' layouts, fit and held out apart: a, b, d, e, f, and for c no fewer bodies within 0.7 to 1.3 than today (drilling near an
  even grid should hardly change).

Two more, since the rule can only add to today's body: the largest ratio of any body is at most 1.25 times today's largest on the same
set, and the median number of pieces is not above today's.

## Second round (written 2026-12-24, after a first look and before its run)

The first run was stopped with the made-up patterns done and 108 of the samples' 172 bodies. B fails there: on uneven drilling a long
triangle with one inside corner is kept three quarters of the way to a hole that may be hundreds of metres off, and the volumes grow away
from the truth on both halves. Two narrower rules join it:

| Name | Between the holes a node is kept where |
|---|---|
| B | an inside corner has a quarter of the weight or more |
| B50 | the inside corners together have half of the weight or more (the half-way line between inside and outside holes) |
| B3 | all three corners are inside |

- **Choice:** on the fit layouts, among the rules that pass the marks there, the smallest median |ln ratio| on the made-up patterns.
  Only that one is judged on the held-out layouts. The first look had shown B, not the other two, on 54 held-out bodies.
- **Mark a on the patterns is dropped.** On the 160 x 40 lines and the 200 x 25 fences the search itself does not reach the next line (0.56
  and 0.29 of the truth before any limit), so a rule that only removes cannot pass it. It was a mark of the search, not of the rule.
- **A denser cluster is added**, 81 holes 10 m apart among 49 at 100 m: in the first cluster the wide holes were the larger half, S stayed
  100 m and nothing was tested.

**Third look (added after the second run).** The samples' bodies are sized to the short spacing S and the patterns' bodies to the wide one W,
and that alone could decide the result. So the three line patterns were run again with bodies sized to the short spacing (3 holes or more).

## Results (run 2026-12-24)

346 bodies: the samples' 172, 120 on the patterns, 54 small ones on the lines. Halo route; the unit-body route gives the same picture and
the same passes and fails, except that B also passes mark f on the small bodies there. Volume over truth.

**Lines help, real drilling is harmed.** "Too small" is under 0.7 of the truth, "too large" over 1.3.

| Set | | median | smallest, largest | too small | right | too large |
|---|---|---|---|---|---|---|
| The samples' layouts (172) | search alone | 1.50 | 0.04, 5.03 | 9 % | 30 % | 61 % |
| | **today** | **1.01** | 0.04, 2.08 | 15 % | **68 %** | 17 % |
| | B | 1.08 | 0.04, 2.86 | 12 % | 55 % | 33 % |
| | B50 | 1.05 | 0.04, 2.68 | 13 % | 58 % | 29 % |
| | B3 | 1.01 | 0.04, 2.08 | 15 % | 68 % | 17 % |
| Lines, wide bodies (54) | search alone | 0.56 | 0.26, 1.11 | 69 % | 31 % | 0 % |
| | **today** | **0.33** | 0.15, 0.76 | 94 % | **6 %** | 0 % |
| | B | 0.56 | 0.26, 1.09 | 69 % | 31 % | 0 % |
| | B50 | 0.55 | 0.26, 1.07 | 69 % | 31 % | 0 % |
| | B3 | 0.40 | 0.16, 0.86 | 81 % | 19 % | 0 % |
| Lines, small bodies (54) | search alone | 1.04 | 0.07, 1.90 | 30 % | 37 % | 33 % |
| | **today** | **0.63** | 0.05, 1.11 | 57 % | **43 %** | 0 % |
| | B | 1.02 | 0.07, 1.90 | 30 % | 37 % | 33 % |
| | B50 | 0.99 | 0.07, 1.86 | 31 % | 39 % | 30 % |
| | B3 | 0.63 | 0.05, 1.11 | 56 % | 44 % | 0 % |

By pattern, medians, with the number of pieces:

| Drilling | search alone | today | B | B50 | B3 |
|---|---|---|---|---|---|
| lines 100 x 50 | 0.98, 1 | 0.67, 3 | 0.95, 1 | 0.91, 1 | 0.71, 1 |
| lines 160 x 40 | 0.56, 3 | 0.33, 3 | 0.56, 3 | 0.55, 3 | 0.40, 3 |
| fences 200 x 25 | 0.28, 3 | 0.17, 2.5 | 0.28, 3 | 0.28, 3 | 0.20, 2.5 |
| cluster | 1.08, 1 | 1.08, 1 | 1.08, 1 | 1.08, 1 | 1.08, 1 |
| cluster, most of the holes | 0.35, 5 | 0.24, 5 | 0.35, 5 | 0.35, 5 | 0.27, 5 |
| single row 50 | 1.42, 1 | 0.84, 1 | 0.84, 1 | 0.84, 1 | 0.84, 1 |
| dipping slab, lines 100 x 50 | 0.96, 1.5 | 0.65, 3 | 0.95, 1.5 | 0.92, 1.5 | 0.69, 2 |
| dipping slab, square 100 | 0.95, 2 | 0.95, 2 | 0.95, 2 | 0.95, 2 | 0.95, 2 |
| small bodies, lines 100 x 50 | 0.87, 1 | 0.61, 2 | 0.85, 1 | 0.80, 1 | 0.61, 1.5 |
| small bodies, lines 160 x 40 | 1.17, 1 | 0.70, 1 | 1.17, 1 | 1.06, 1 | 0.70, 1 |
| small bodies, fences 200 x 25 | 1.07, 1 | 0.64, 1 | 1.07, 1 | 1.05, 1 | 0.64, 1 |

**Marks.** On the fit layouts B and B50 fail (fewer bodies near the truth than today; `geomet` and `wa_uranium` worse; the largest body
1.5 and 1.4 times today's). B3 alone passes there, so it alone was judged on the held-out layouts, where it passes by both routes. It
passes by changing next to nothing: every median on the samples' layouts is today's within 0.01. On the patterns all three pass; on the
small bodies only B3 does. For the record, B and B50 fail on the held-out layouts too (`qc_rouyn_noranda`, `wa_wallaby`, `yk_macpass`).
Worst case, `wa_uranium`: today's median 1.44, B 1.87, B50 1.83.

**Why.** Today's limit is short on lines and right on real drilling for one reason: the search draws too much on real layouts (1.50) and
the limit's shortness takes it off. A rule that spares the ground between holes gives back the part that belongs and the part that does
not; the holes alone do not say which. Real layouts are not told from lines by the ratio of the triangles' size to S either: 1.1 to 2.3 on
the samples (0.6 on `wa_wallaby`), 1.4 to 2.8 on the three line patterns.

### Limits

- Made-up bodies, logged without noise, compact or slab shaped. On the samples they are sized to S; a unit that really runs from line to
  line is better described by the wide bodies on the lines.
- The patterns are perfectly regular; real lines are not.
- Vertical holes on the patterns. No geology trend.
- B50 and B3, the denser cluster and the small bodies were added after a first look at B, as said above.

## Fourth round: the search over the triangles too (written 2026-12-24, before its run)

An outside review measured closed bodies in the app on made-up drilling and found the same fault. On 160 x 40 lines the body is in three walls
with the limit on and off, so the search is too short as well: point a) below, tried here as a second column.

- **The longer search.** At the level of the unit the holes are joined in triangles. Those with a corner logged inside give a spacing, the root
  of twice the triangle, and the middle one by area is taken (on a regular pattern this is the root of one hole's cell). The search is 1.2
  times that, never less than today's. Cells and the 0.75 S of the limit stay as they are.
- **The columns.** Today's limit, B, B50 and B3, each with today's search and with the longer one (marked +).
- **The bodies.** The same 172 on the samples' layouts and the same on the patterns, with the same seeds, and the review's six cases
  (`--between review`): boxes of known volume in vertical holes, and a vertical dyke 10 m thick drilled at 60 degrees on 50 m sections.
- **First, does the script give what the app gave?** Its "today" and "search alone" must be within 2 % of the review's readings with the
  limit on and off. If not, the difference is found before anything else is read.
- **Marks.** Those of the second round, on the samples' layouts and on the patterns, plus one: the review's even grid not more than 9 %
  over the truth, where today's is.

**Run so far (2026-12-25): the review's cases only.** The rest waits, since the spacing of the search is to be studied together with clusters. The
script gives the app's own volumes: every reading is matched to within 4 m³, so what it says of the app holds. Halo route, share of the truth and
pieces; the unit-body route is within 0.03 of it.

| Case | true, m³ | today | limit off | B | B + longer search | B3 + longer search |
|---|---|---|---|---|---|---|
| even grid 50 x 50 | 1,800,000 | 1.09, 1 | 1.40, 1 | 1.09, 1 | 1.09, 1 | 1.09, 1 |
| lines 60 x 50 | 1,080,000 | 0.93, 1 | 0.93, 1 | 0.93, 1 | 0.94, 1 | 0.94, 1 |
| lines 100 x 50 | 1,800,000 | 0.63, 3 | 0.93, 1 | 0.92, 1 | 0.94, 1 | 0.79, 1 |
| lines 160 x 40 | 2,304,000 | 0.32, 3 | 0.56, 3 | 0.56, 3 | 0.95, 1 | 0.60, 1 |
| 16 holes 10 m apart beside 100 m drilling | 2,400,000 | 0.02, 4 | 0.07, 4 | 0.05, 4 | 0.58, 1 | 0.26, 1 |
| vertical dyke, 50 m sections | 250,000 | 0.92, 10 | 1.87, 2 | 0.96, 6 | 0.96, 6 | 0.92, 10 |

The longer search does what no limit can on the 160 x 40 lines, and the even grid is unchanged. It is **not** shown to be safe: these are six regular
cases, B already failed on real layouts with the shorter search, and the longer one has not been run there. The dyke stays one disc per hole or
two under every column: it belongs in Veins / dykes.

## Telling the user instead (written 2026-12-24, before its run)

Main's decision on the results above: the limit stays, and B3 is not worth a change of volumes. What remains is option 3 below, a message
where the limit cuts ground between holes that are all inside the unit. Only measured, nothing built (`--told real`, `--told patterns`):

- on each body, the nodes the search drew, today's limit cut and B3 would keep, as a share of the body that is left;
- how many bodies would show the message at one node, 1, 5, 10 and 20 % of the body;
- what the volume does there with the limit off, and whether that is nearer the truth. A message that sends the user to a worse body is
  no better than none.

The message is worth having if some share shows it on less than a quarter of the bodies on the samples' layouts, on most of the bodies in
pieces on the lines, and more than half of the told bodies are nearer the truth with the limit off.

### Results (run 2026-12-25)

**It passes, at 5 % of the body.** Halo route; the unit-body route differs by at most two bodies.

| The cut ground is at least | samples' layouts (172) | made-up patterns (174) | volume with the limit off, over on (patterns) | nearer the truth with it off (patterns) |
|---|---|---|---|---|
| one node | 14 (8 %) | 69 (40 %) | 1.62 | 100 % |
| 1 % of the body | 2 (1 %) | 67 (39 %) | 1.62 | 100 % |
| **5 %** | **0** | **61 (35 %)** | **1.63** | **100 %** |
| 10 % | 0 | 50 (29 %) | 1.67 | 100 % |
| 20 % | 0 | 20 (11 %) | 1.70 | 100 % |

- **At one node it would mislead:** on the samples' layouts 14 bodies show it, their volume grows 1.42 times with the limit off, and only 29 %
  of them come nearer the truth. The share is what makes it honest.
- **Where it shows at 5 %:** 12 of 18 bodies on 100 x 50 lines, 16 of 18 on 160 x 40, 14 of 18 on 200 x 25 fences, 2 of 6 dipping slabs on lines, 16
  of 18 on the dense cluster, and one of 54 small bodies on lines. Never on an even grid, a single row or the first cluster. Of the review's six
  cases it shows on 100 x 50, 160 x 40 and the 16 holes.
- **Bodies in pieces:** it shows on 45 of the 85 on lines and fences, 44 of the 60 wide ones.
- **The ground it speaks of is in the true body** (median share 1.00).

What it cannot do:

- **Turning the limit off helps but seldom mends.** The told bodies go from 0.31 to 0.49 of the truth, 5 % to 25 % of them right, and only 13 of
  the 45 in pieces on lines become one: on 160 x 40 and 200 x 25 the search is too short as well. The message must not promise a whole body. The review's
  160 x 40 case goes from 0.32 to 0.56 and stays in three.
- **Zero on the samples is partly by design.** Bodies there are sized to the short hole spacing. A real unit running from line to line would show
  it, as it should; how many do is not known.
- The limit off also lets the body grow past the outer holes. On the told bodies that never outweighed the gain, but all of them are far too small
  to begin with.

## The other cases, not built and not tested

**a) The spacing the search uses.** On the 160 x 40 lines and the 200 x 25 fences the body is in slabs before any limit: the search is 1.2 S,
48 and 30 m, and the middle of the gap is 80 and 100 m from a hole. No rule about the limit can mend that. A spacing taken from the size of
the triangles (half the drilled ground has wider ones) would be about 80 and 71 m, a search of 96 and 85 m: enough for the first, not for
the second. On the samples it would lengthen the search 1.1 to 2.3 times on all but `wa_wallaby`, and there the search
alone already makes the middle body half as large again as the truth. It would change the default volume of nearly every body and needs a study of its own, search and
limit together.

**b) Past the holes, and clusters.** With 81 holes 10 m apart among 49 at 100 m, S is 10 m for the whole project: the search is 12 m, the limit
7.5 m, and the body is a quarter of the truth in five pieces. The rule brings it to 0.35, which is all the search draws. The cause is one
spacing for the whole project. A spacing per hole (from its own triangles, or its few nearest neighbours) would let the 100 m holes reach
as far as they should. Its danger is the one that failed B: a lone step-out hole has a wide spacing of its own, and would reach far into
undrilled ground. It needs an upper bound and marks of its own.

**Dipping units.** The triangles are drawn level by level, so a dipping body is judged by where the holes cross that level, not by which holes
cut the same bed. On a slab 50 m thick at 30 to 60 degrees that did no harm: the rule did as well as on upright bodies (0.65 to 0.92 or
0.95 on lines, three pieces to one or two). For a bed thinner than its drop from one line to the next (100 m at 45 degrees) the holes of
two lines are seldom inside at the same level, so the rule would do little and the bed stays in strips. That was not tested. Triangles in
the plane of the geology trend, where one is set, would be the way; without a trend such a unit belongs in Veins / dykes.

## For Matt to decide

1. **Keep today's limit (recommended; accepted by Main 2026-12-24).** On the real layouts it is the best of the four, and B and B50 would give nearly twice as many
   oversized bodies.
2. **B3 as well.** Harmless on every set here, but the gain on lines is small (0.67 to 0.71 at 100 x 50, 0.33 to 0.40 at 160 x 40).
3. **On evenly drilled lines, say so instead.** "Limit reach" can already be turned off, and on lines that gives the same body as B. A line of
   advice where the limit cuts ground between holes that are all inside the unit (B3's nodes) would tell the user when to think of it.
   Measured since (above): at 5 % of the body it shows on none of the 172 bodies on real layouts and on most of the bodies cut into walls on lines.
4. **Study a) and b) together**, as one question: which spacing, per hole or per project, for the search and the limit.
