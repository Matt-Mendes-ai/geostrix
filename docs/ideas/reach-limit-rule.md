# Which units the reach limit halves, told from the holes (TASKS.csv #5754)

Status: done 2026-12-25; the method and marks were written before the run. **No rule passes: the holes alone do not tell such a unit.** A study only:
nothing of it is in the app but one sentence in Help.

## The finding

The reach limit (#5590) stops a halo or closed body 0.75 of S from a logged sample inside it, S being the median distance from a hole to its
nearest neighbour. It was chosen on 172 made-up bodies on the bundled samples' real layouts, where it was the best of those tried. On 33 wider ones it leaves
about half the volume (measured in the same study branch): 6 of 33 are right with it on, 16 with it off.

The two sets differ in two ways, not one. The 172 are 2 to 4 S across (the longest way; middle 3.1) and lie close to drilled holes; the 33 are 5 to 8 S
across (5.9) and only had to lie inside the outline of the drilling, so the holes through them are farther apart than S says.

## Question

Can GeoStrix tell such a unit from what it knows before the run, the holes alone, and then switch the limit off or lengthen it?

## Signs

The holes near the unit are joined in triangles: a hole that hit stands where the middle of its longest run lies, one that missed where it crosses the
middle level of those. Slivers join nothing.

1. **Neighbouring holes that hit**: the largest patch of hits joined through the triangles.
2. **Share that hit**: hits over hits and the holes next to them that missed.
3. **Across the hits**: the longest way across the hits, over S.
4. **Spacing at the unit**: the side of the square with the area of the middle triangle pair at the hits, weighted by area, over S.

Each with two actions from a cut-off up: no limit, or a limit of 0.75 of the spacing at the unit (never less than today's). Eight rules, one cut-off each.

A ninth needs no sign and no cut-off, and is the simplest cure (Main, before any result was read): always 0.75 of the spacing at the unit, never less than
today's limit. It is judged by the same marks. No limit at all is shown beside it.

## Bodies (seeded; the script stays on the study branch `side5-5721c`, `scripts/studies/reach-limit-rule.mjs`)

| Set | Bodies | What |
|---|---|---|
| A | 172 | 2 to 4 S across, close to the holes, 12 real layouts |
| B | 174 | made-up lines, fences, clusters, dipping slabs |
| C | 33 | wide, four real layouts |
| C2 | 42 | wide, eight other real layouts (new) |
| D1 | 37 | wide, close to the holes, as A (new) |
| D2 | 57 | 2 to 4 S across, in sparse drilling, three holes or more (new) |

C2, D1 and D2 are never used to choose. D1 and D2 separate width from sparse drilling. A, B and C are split: every other body of each layout and
shape chooses the cut-off, the rest judge it. The bodies and their signs were counted before the marks were written; no volume was.

The cut-off chosen is the one with the most bodies right (0.7 to 1.3 of the truth), A, B and C counting equally, among those that keep at most
17 % too large (over 1.3) on each and A within 3 points of today's.

## Marks (halo route; the unit-body route is shown as a check)

1. A: over all 172 at least 68 % right and at most 17 % too large (Main); on the judging half within 3 points of today's.
2. C: at least 16 of 33 right and at most 17 % too large (Main); on the judging half at least as often right as with no limit.
3. B, judging half: right no less often than today, at most 17 % too large.
4. Shape. **Truly inside**: the share of the drawn volume that is in the body (Main's figure, shown for every set). It nearly always falls when a body
   grows, so it cannot judge alone. **Overlap**: the volume shared by the drawn and the true body over the volume of the two together; rock in the
   wrong place lowers it. On the judging halves the middle overlap must rise on C and not fall by more than 0.02 on A.
5. C2, D1 and D2: right no less often than today, at most 17 % too large, each.

A rule passes only with all. Nine are tried, so one that only just passes needs new bodies before it is built.

**The fallback**, if none passes: a second short message where a sign is high. The cut-off is the lowest that tells ten bodies or more of the choosing
half with the limit off better, in volume and in overlap both, on two of three. It must hold on two of three of the judging half. Bodies the limit hardly
changes (under 5 %) are left out.

## Results (515 bodies, halo route; the unit-body route agrees except where said)

Middle values. "Local" is the ninth rule, 0.75 of the spacing at the unit.

| Set | Volume over truth: limit on / off / local | Right | Too large | Truly inside | Overlap |
|---|---|---|---|---|---|
| A, close to the holes, 2 to 4 S (172) | 1.01 / 1.50 / 1.26 | 69 / 30 / 41 % | 17 / 61 / 47 % | 68 / 51 / 58 % | 0.54 / 0.43 / 0.47 |
| B, made-up lines, clusters, slabs (174) | 0.60 / 0.86 / 0.81 | 31 / 37 / 41 % | 2 / 18 / 12 % | 80 / 73 / 77 % | 0.38 / 0.45 / 0.45 |
| C, wide, four layouts (33) | 0.54 / 0.82 / 0.81 | 18 / 48 / 48 % | 0 / 9 / 9 % | 74 / 62 / 62 % | 0.34 / 0.37 / 0.37 |
| C2, wide, eight others (42) | 0.47 / 0.83 / 0.78 | 26 / 50 / 48 % | 0 / 10 / 5 % | 68 / 55 / 61 % | 0.32 / 0.31 / 0.33 |
| D1, wide, close to the holes (37) | 0.84 / 1.10 / 0.92 | 65 / 51 / 51 % | 3 / 30 / 22 % | 71 / 60 / 63 % | 0.47 / 0.41 / 0.43 |
| D2, 2 to 4 S, in sparse drilling (57) | 0.40 / 0.83 / 0.83 | 2 / 53 / 49 % | 0 / 12 / 9 % | 69 / 56 / 57 % | 0.24 / 0.34 / 0.31 |

**Sparse drilling is the main cause, not width.** A wide unit close to the holes keeps 0.84 of its volume with the limit on (D1). One of ordinary size
in sparse drilling keeps 0.40 (D2), less than the wide ones that raised the question. Width adds something: D1 is still below A.

**The shape gains little.** On the wide sets the limit off adds a third of the truth in volume, but the overlap hardly moves (C 0.34 to 0.37, C2 0.32 to
0.31): much of the added rock is in the wrong place. In sparse drilling (D2) it does gain, 0.24 to 0.34. On A it loses, 0.54 to 0.43.

### The rules

| Rule | From | A judged: right, too large (today 65, 22 %) | C: right of 33 | C2, D1, D2: right (today 26, 65, 2 %) | Marks failed |
|---|---|---|---|---|---|
| no limit, neighbouring holes that hit | 16 | 63, 24 % | 8 | 24, 54, 2 % | A, C, shape C, C2, D1 |
| local, the same | 16 | 63, 24 % | 8 | 21, 59, 2 % | A, C, shape C, C2, D1 |
| no limit, share that hit | 0.79 | 65, 22 % | 7 | 33, 59, 4 % | A, C, shape C, D1 |
| local, the same | 0.77 | 65, 22 % | 7 | 29, 62, 4 % | A, C, shape C, D1 |
| no limit, across the hits | 3.06 S | 61, 29 % | 16 | 45, 54, 5 % | A, D1 |
| local, the same | 3.00 S | 63, 27 % | 16 | 43, 54, 5 % | A, D1 |
| no limit, spacing at the unit | 3.99 S | 60, 27 % | 7 | 26, 65, 7 % | A, C, shape C |
| local, the same | 3.99 S | 60, 27 % | 7 | 26, 65, 7 % | A, C, shape C |
| always local (the simplest cure) | - | 39, 51 % | 16 | 48, 51, 49 % | A, shape A, D1 |
| always no limit (for comparison) | - | 29, 63 % | 16 | 50, 51, 53 % | A, B, shape A, D1 |

"Across the hits" comes nearest: it mends C and half mends C2, but makes more bodies of A and D1 too large, and does nothing for D2, where the
limit does the most harm.

**Why none can.** Looked at after the run: take the bodies with the same signs, less than 2.5 S across the hits and 1.5 to 3 S between the holes at the unit.
The 52 from A come out at 1.17 with the limit on and 2.11 off; the 29 from D2 at 0.44 and 0.89. To the holes they look alike; what differs is how far the
unit goes on into ground nobody drilled.

### The second message

Two signs keep the letter of the mark, two of three on the judging half: neighbouring holes that hit, from 9 (41 of 58), and across the hits, from 2.47 S
(48 of 72). **Neither should be built.** The hits are the made-up lines and clusters, the case #5721's message was made for. On the real layouts of the
judging half the message would be right on 6 of 23 and 8 of 32; on all real layouts on 32 of 108 and 58 of 162. The mark should have asked for the
real layouts apart; that this was seen only after the run is said here. Spacing at the unit just misses (9 of 14; real layouts 5 of 16).

### Limits

Made-up convex bodies with clean logs, on the holes of the samples. The sets are not a sample of real deposits, so no share here says how often a user meets
such a unit. The judging half of C is 11 bodies. On the unit-body route every rule fails too, and C with no limit is right on 14 of 33, not 16; there the message from neighbouring holes misses its mark (42 of 69).

## Decided (2026-12-25)

The default stays and there is no second message: any change that mends units in sparse drilling makes more of the ordinary ones too large. Help says at "Limit
reach" that where the holes at the unit are farther apart than in most of the project the body can come out at half its size or less, and to build it with the
limit off too and compare. The two volumes are not a bound: with the limit off it was still below the truth on 38 of the 57 bodies of D2.
