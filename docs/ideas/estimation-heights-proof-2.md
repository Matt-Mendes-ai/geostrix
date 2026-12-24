# Heights from a surface (TASKS.csv #5543): the second proof

Written 2026-12-23 (side 2), BEFORE any body below was made. Sections 1 to 4 are not changed afterwards; results go under section 5.

The first proof (`estimation-heights-proof.md`) failed its metal rule. The explanation, that metal at one low cut-off hides two errors that cancel, came after the results, so it
is tested here on new bodies. The author knows the first results. If this rule fails too, the option stays out of the app.

## 1. The bodies

New shapes under new hills. Samples are 2 m long and noisy, as before. Pattern **a** is a 50 m grid of vertical holes, pattern **b** an offset grid with about half of them.

| | Body | Surface used |
|---|---|---|
| g1 | Blanket, 5 m thick, 10 m below the hills | Ground, from the collars |
| g2 | Blanket following the hills, 4 to 10 m thick, grade fading out downward, no sharp base | Ground, from the collars |
| g3 | Sheet, 7 m thick, folded in two directions | Top of the body |
| g4 | Sheet, 8 m thick, in tighter folds, 220 m apart and 20 m high | Top of the body |
| g5 | Folded lens, 10 m thick, thinning to nothing inside the drilling | Top of the body |
| g6 | Folded sheet, 8 m thick, with barren windows over about a third of it | Top of the body |
| g7 | Sheet, 8 m thick, dipping an even 10 degrees (should not win) | Top of the body |
| g8 | Thick domed body, up to 50 m (should not win) | Top of the body |

*Top of the body* is made as before: the app's own surface tool, one pick per hole at the first sample at or above the cut-off the guided Grade model picks from the samples.

## 2. The versions

- **Heights**, as in the first proof.
- **Today**: the dialog as it opens, with its own cells and search, and with the grade shell only if the dialog would use it by default.
- **Today with the shell**: the same, limited to that grade shell in every case.

## 3. The measures

- Three cut-offs per body, from the truth: the lower quarter, the middle and the upper quarter of the true average grades of the blocks at least half inside the body, with the cells
  of *Heights*. The same three grades are used for every version.
- At each: volume, mean grade and metal, as a relative error against the TRUE averages of the version's own blocks; and the share of the reported volume that is really ore. A
  version that reports nothing above a cut-off has an error of 100 % and a share of 0.
- A cut-off is not scored for a case if the true volume on either version's own blocks is under 1 % of the body. Such cases are listed.

## 4. The rules

**1. Does the option go in?** Over g1 to g6, two patterns and three cut-offs: 36 comparisons for each of the four measures. *Heights* must meet all of these, against *Today* and,
separately, against *Today with the shell*:

- (a) for each measure, better in at least two thirds of the comparisons;
- (b) for each measure, a better middle value over all of them;
- (c) for each measure at each single cut-off, a middle value no more than 5 points worse.

One miss is a fail, and then the option stays out.

**2. The bodies where it should not win.** If *Heights* is better than *Today* in more than half of the comparisons on g7 or on g8, Help's advice for that kind of body is wrong
and is rewritten.

**3. A warning before the run.** Take one height per hole, the middle height of its samples at or above the guided cut-off. Its scatter is half the distance between the 16th and
84th percentile over the holes. Warn when the scatter above the chosen surface is larger than the scatter about the holes' own best plane at sea level, which is what today's
search follows. Judged on g1 to g8 for the ground and for the body's top, 32 checks:

- a warning is right if the ore share at the middle cut-off is over 5 points below *Today*; silence is right if it is over 5 points above; anything between is not counted;
- the warning is built if it is right in at least 80 % of the counted checks. The plain version, scatter in elevation without the plane, is reported beside it.

One run. Every case is reported. A mistake in the test itself is corrected in the open, with both results shown.

## 5. Results

All 16 cases ran, in Node on the app's own code, not in the app window. The run was paused after 9 cases for the v0.2.40 release and then finished; no case was run twice and no rule was
changed. Two separate scripts counted the rules and agree.

**Rule 1: passed. The option goes in.** Middle values over the 36 comparisons, sizes of the errors in %:

| | Heights | Today | better than Today | Today with the shell | better than it |
|---|---|---|---|---|---|
| volume | 13 | 89 | 36 of 36 | 87 | 35 of 36 |
| mean grade | 2 | 9 | 30 of 36 | 12 | 30 of 36 |
| metal | 16 | 90 | 36 of 36 | 82 | 36 of 36 |
| really ore, % | 78 | 70 | 24 of 36 | 59 | 27 of 36 |

At each single cut-off every middle value was better too, so (c) holds.

**What the pass does not say:**

- The ore share against Today is exactly on the two-thirds line. One comparison fewer would have been a fail.
- That share depends on the surface. With the body's top (g3 to g6) it is better than Today in 22 of 24. With the ground (g1, g2) in only 2 of 12: there the volume is far closer to
  the truth (3 to 29 % off, against 20 to 98 %), but less of it lies in the right place. The ground here is made from the collars alone.
- Today's volume errors are mostly far too LOW at these cut-offs, because its search averages the thin body with the waste beside it. In the first proof, at one low cut-off, they were
  mostly too high.
- On the lens that ends inside the drilling (g5), about 30 % of the grid had no height, and *Heights* reported 35 to 49 % too little at the two higher cut-offs.

**Rule 2: Help's advice changes for both.**

- g7, even dip of 10 degrees: *Heights* was better in 12 of the 16 comparisons, against the expectation. The advice to keep sea level for evenly dipping bodies is dropped. Two
  comparisons at the upper cut-off were not scored, because Today's own blocks hold almost no true volume above it.
- g8, thick dome: better in 14 of 24, but only 2 of 6 on volume and 2 of 6 on metal. It reported 8 to 54 % too little; about 30 % of the grid had no height. So neither is clearly
  right for thick bodies.

**Rule 3: no warning before the run.** It was right in 14 of 27 counted checks (52 %), and the plain version in 15 of 27 (56 %); 80 % was needed.

Every case: signed errors in % for volume / mean grade / metal, then the share that is really ore, %:

| Case | cut-off | Heights | Today | Today with the shell |
|---|---|---|---|---|
| g1a blanket on the hills | 1 | -14 / -2 / -16 / 74 | -82 / -19 / -86 / 75 | -68 / -22 / -75 / 60 |
| g1a blanket on the hills | 2 | -16 / -3 / -18 / 62 | -94 / -2 / -95 / 75 | -93 / -4 / -93 / 65 |
| g1a blanket on the hills | 3 | -29 / -1 / -30 / 48 | -96 / +7 / -96 / 53 | -96 / +3 / -95 / 53 |
| g1b blanket on the hills | 1 | -20 / +2 / -18 / 56 | -91 / -20 / -93 / 68 | -89 / -21 / -91 / 60 |
| g1b blanket on the hills | 2 | -11 / -2 / -12 / 40 | -97 / -6 / -97 / 75 | -96 / -5 / -96 / 67 |
| g1b blanket on the hills | 3 | -19 / -1 / -20 / 33 | -98 / +6 / -98 / 69 | -98 / +4 / -98 / 60 |
| g2a blanket fading downward | 1 | -18 / +5 / -14 / 84 | -20 / -30 / -44 / 70 | +92 / -23 / +48 / 46 |
| g2a blanket fading downward | 2 | -13 / +4 / -9 / 70 | -84 / -9 / -85 / 79 | -54 / -14 / -61 / 54 |
| g2a blanket fading downward | 3 | +3 / +2 / +4 / 50 | -93 / +2 / -92 / 60 | -89 / -1 / -89 / 56 |
| g2b blanket fading downward | 1 | -26 / +10 / -18 / 72 | -36 / -31 / -56 / 56 | +96 / -33 / +32 / 35 |
| g2b blanket fading downward | 2 | -18 / +10 / -10 / 52 | -88 / -11 / -89 / 70 | -78 / -15 / -82 / 55 |
| g2b blanket fading downward | 3 | +12 / +5 / +17 / 31 | -95 / -1 / -95 / 56 | -94 / -1 / -94 / 59 |
| g3a folded in two directions | 1 | +3 / -3 / 0 / 91 | -54 / -24 / -65 / 79 | +32 / -27 / -4 / 54 |
| g3a folded in two directions | 2 | -7 / -1 / -7 / 87 | -90 / -5 / -90 / 80 | -85 / -7 / -86 / 75 |
| g3a folded in two directions | 3 | -17 / +1 / -16 / 78 | -96 / +13 / -95 / 63 | -93 / +2 / -93 / 65 |
| g3b folded in two directions | 1 | -8 / -1 / -10 / 89 | -71 / -25 / -78 / 69 | 0 / -29 / -29 / 44 |
| g3b folded in two directions | 2 | -9 / -2 / -10 / 82 | -94 / -6 / -95 / 78 | -90 / -10 / -91 / 59 |
| g3b folded in two directions | 3 | -18 / 0 / -19 / 69 | -96 / +1 / -96 / 56 | -97 / +3 / -97 / 62 |
| g4a tighter folds | 1 | +3 / 0 / +3 / 91 | -35 / -24 / -50 / 76 | +78 / -25 / +34 / 49 |
| g4a tighter folds | 2 | -1 / +2 / +1 / 87 | -85 / -7 / -86 / 86 | -69 / -9 / -72 / 69 |
| g4a tighter folds | 3 | +5 / +2 / +7 / 72 | -93 / 0 / -93 / 71 | -89 / +1 / -89 / 62 |
| g4b tighter folds | 1 | -7 / +1 / -6 / 84 | -53 / -26 / -65 / 64 | +60 / -23 / +23 / 45 |
| g4b tighter folds | 2 | -7 / +2 / -5 / 71 | -90 / -9 / -91 / 72 | -67 / -14 / -72 / 53 |
| g4b tighter folds | 3 | -1 / +2 / +1 / 52 | -96 / +1 / -96 / 70 | -95 / +2 / -94 / 68 |
| g5a folded lens | 1 | -8 / -9 / -16 / 94 | +58 / -23 / +22 / 52 | +58 / -23 / +22 / 52 |
| g5a folded lens | 2 | -35 / -1 / -36 / 96 | -58 / -13 / -64 / 68 | -58 / -13 / -64 / 68 |
| g5a folded lens | 3 | -38 / -1 / -39 / 90 | -91 / -2 / -91 / 74 | -91 / -2 / -91 / 74 |
| g5b folded lens | 1 | -10 / -10 / -19 / 92 | +55 / -21 / +23 / 48 | +55 / -21 / +23 / 48 |
| g5b folded lens | 2 | -34 / -5 / -37 / 93 | -54 / -17 / -62 / 59 | -54 / -17 / -62 / 59 |
| g5b folded lens | 3 | -49 / -2 / -50 / 95 | -95 / -5 / -96 / 71 | -95 / -5 / -96 / 71 |
| g6a folded | 1 | 0 / -7 / -7 / 89 | -24 / -24 / -42 / 74 | +77 / -25 / +32 / 48 |
| g6a folded | 2 | -20 / -2 / -22 / 90 | -80 / -9 / -82 / 80 | -66 / -11 / -70 / 67 |
| g6a folded | 3 | -32 / +1 / -32 / 80 | -91 / 0 / -91 / 64 | -89 / +1 / -89 / 64 |
| g6b folded | 1 | -1 / -8 / -9 / 78 | -50 / -26 / -63 / 68 | +64 / -29 / +15 / 40 |
| g6b folded | 2 | -17 / -6 / -21 / 78 | -88 / -10 / -90 / 73 | -79 / -13 / -82 / 58 |
| g6b folded | 3 | -44 / -2 / -45 / 71 | -95 / -1 / -95 / 58 | -94 / +1 / -94 / 60 |
| g7a even dip of 10 deg | 1 | +1 / -2 / -2 / 95 | -4 / +8 / +4 / 89 | +89 / +6 / +101 / 52 |
| g7a even dip of 10 deg | 2 | -6 / -1 / -7 / 92 | +320 / +12 / +372 / 18 | +538 / +10 / +604 / 12 |
| g7a even dip of 10 deg | 3 | -15 / +1 / -14 / 81 | - / - / - / 0 | - / - / - / 0 |
| g7b even dip of 10 deg | 1 | -8 / -1 / -10 / 94 | -30 / 0 / -30 / 94 | +81 / +4 / +88 / 48 |
| g7b even dip of 10 deg | 2 | -10 / -1 / -11 / 89 | -8 / +9 / +1 / 18 | +193 / +6 / +210 / 17 |
| g7b even dip of 10 deg | 3 | -16 / 0 / -16 / 77 | - / - / - / 0 | - / - / - / 0 |
| g8a thick dome | 1 | -30 / +1 / -30 / 93 | +6 / +3 / +9 / 86 | +6 / +3 / +9 / 86 |
| g8a thick dome | 2 | -31 / +2 / -30 / 78 | +18 / +3 / +22 / 69 | +18 / +3 / +22 / 69 |
| g8a thick dome | 3 | -8 / -2 / -10 / 58 | +77 / 0 / +77 / 45 | +77 / 0 / +77 / 45 |
| g8b thick dome | 1 | -45 / -2 / -46 / 92 | +7 / +1 / +8 / 84 | +7 / +1 / +8 / 84 |
| g8b thick dome | 2 | -54 / +1 / -54 / 73 | +8 / +2 / +9 / 67 | +8 / +2 / +9 / 67 |
| g8b thick dome | 3 | -46 / -1 / -47 / 47 | +70 / -3 / +65 / 35 | +70 / -3 / +65 / 35 |
