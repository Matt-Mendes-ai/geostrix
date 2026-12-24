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
