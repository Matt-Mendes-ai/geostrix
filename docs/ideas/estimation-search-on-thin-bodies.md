# Grade estimation: a thinner search on thin bodies (study, TASKS.csv #5574)

Status: done; the candidate does NOT pass (results at the end). The criteria were written before any run. Nothing in the app changes from this study; it changes estimated grades, so Matt decides.

## The question

On #5571's made-up bodies the estimate's mean grade was 17 to 29 % low on thin bodies when the run was not limited to a grade shell. The search
ellipsoid is about 39 m across its short axis whatever the body's thickness, so waste on both sides is averaged in. Would a short axis taken from
the body's thickness give better grades without costing volume, contained metal or blocks?

## What is compared

- **Now:** the dialog's default search. The plane of the samples at the cut-off, the ratios capped at 6, the long axis that keeps the volume of the
  sphere of 2.5 times the sample spacing. Inverse distance squared, 1 to 16 samples, at least 2 holes, 10 m cells.
- **Candidate:** the same search and long axes, with the short axis cut to the body's thickness T when T is smaller than it is now. T is the
  thickness that half of the metres at the cut-off lie in, across the plane (`runThickness`). A body thicker than today's short axis keeps today's search.
- **Second candidate, for information only:** a short axis of T / 2. It cannot be adopted from this study, whatever it scores.

Each case is run in the three situations a user meets:

1. no grade shell in the model: the cut-off is the samples' 90th percentile, the whole grid is estimated;
2. a grade shell in the model, the run not limited to it: the shell's cut-off, the whole grid;
3. the run limited to the shell, the default when a sound shell is in the model (the true body stands in for the shell).

## Bodies (none used in #5571 or #5542), each under two hole patterns

Body grade about 2, host 0.02, 2 m samples, assayed to 30 m beyond the body.

| # | Body | Group |
|---|---|---|
| 1 | Sheet 6 m thick on a wavy surface (15 m up and down over 200 m) | thin, uneven |
| 2 | Vein that pinches and swells, 2 to 12 m, dip 55 | thin, uneven |
| 3 | Zone with no sharp edge, grade falling off over about 10 m each side, dip 30 | thin, gradual |
| 4 | 10 m sheet, dip 45, noisy grades (coefficient of variation about 1) | thin, noisy |
| 5 | Two 6 m sheets with 12 m of waste between, dip 25 | thin |
| 6 | 10 m sheet that steepens from dip 15 to 45 | thin, uneven |
| 7 | 20 m zone with a 4 m low-grade middle, dip 35 | thin |
| 8 | 90 m thick, dip 40, even grades | control |
| 9 | 90 m thick, dip 20, noisy grades (coefficient of variation about 1) | control |
| 10 | Vertical pipe, 160 by 120 m (first run: 80 by 60 m) | control |

Hole patterns: vertical holes on a 50 m grid; holes at -60 degrees on 40 by 60 m, alternate rows shifted. The inclined holes cross the dip. Four grid
positions each; the figure for a case is the mean of the four.

## Measures

Against the truth inside the outer holes, for blocks at or above grade 1: volume, mean grade, contained metal. Also the share of blocks whose centre is
in the true body and that get no estimate, and the mean absolute error of the block grades against the true block average.

## Criteria: the candidate is worth proposing only if ALL hold in situations 1 and 2 together

1. **Metal, thin bodies:** nearer the truth or within 2 points of now in at least three quarters of the cases, and the middle absolute error at least a
   quarter smaller.
2. **Mean grade, thin bodies:** the middle absolute error at least a quarter smaller.
3. **Volume:** the middle absolute error on thin bodies no more than 2 points larger, and no case more than 10 points further from the truth.
4. **No bad surprise:** no case's metal more than 10 points further from the truth.
5. **Blocks without an estimate:** the share in the true body no more than 2 points larger in any case.
6. **Controls:** volume, grade and metal each within 2 points of now on every control.

Situation 3 is judged on 4, 5 and 6 only, over all bodies: it is expected to change little.

If a criterion fails, the result is "not as it stands", and the table says which one and where. The rule is not adjusted and re-scored on these bodies.

## Corrections after the first run, before the second

The first run did not follow the design above in two places. The inclined holes ran down the dip instead of across it (two steep bodies then had no plane
and estimates several times too large, with either search), and the 80 by 60 m pipe was cut by one hole only, so no block of it was estimated. The holes now
run the other way and the pipe is 160 by 120 m. The bodies' other shapes, the candidate rule and the criteria are unchanged.

Added after seeing the first run, so for information only and not a criterion: the same figures against the true averages of the 10 m blocks. A 10 m block
over a 6 m sheet holds waste whatever the search, so part of the "low grade" is the block's own dilution.

## Result (second run): not as it stands

| Criterion, situations 1 and 2 | Result |
|---|---|
| 1 Metal, thin bodies | pass: nearer or within 2 points in 96 % of cases, middle error 31.5 → 15.9 % |
| 2 Mean grade, thin bodies | pass: middle error 27.2 → 15.4 % |
| 3 Volume | **fail**: middle error 15.2 → 2.6 %, but the pipe under inclined holes loses almost all of its volume |
| 4 No case's metal more than 10 points further | **fail**: the same pipe |
| 5 Blocks without an estimate | **fail**: +3.4 points on body 7 (vertical holes, no shell), and the same pipe |
| 6 Controls | **fail**: the pipe, and the noisy 90 m body by up to 3.1 points |

Situation 3 (limited to the shell, the default): 4 and 6 pass, 5 fails on the wavy sheet (+3.4 and +2.2 points).

Most failures are in situation 1, where the cut-off is only the samples' 90th percentile: a thick body with noisy grades then reads as 6 to 8 m thick, and the pipe as
0 m. Body 7 fails there too, and the wavy sheet fails limited to a shell, so a shell's cut-off alone does not mend the rule.

**At the scale of the blocks the gain turns into a loss** (information only, added after the first run). Against the true averages of the 10 m blocks the middle error of the metal on
thin bodies is 4.1 % with today's search and 6.0 % with the candidate, and the metal put in the wrong blocks grows from 9.8 to 24.4 %. A 10 m block over a 6 m sheet holds
waste; today's search happens to give about the grade such a block has, and a thinner one gives the grade of the sheet itself. So most of the "low grade" of
#5571's note is the dilution of the blocks, not a fault of the search.

Volume, grade and metal are errors in % (now → candidate); "block metal" is against the true block averages. The pipe's large volumes under vertical holes come from
the made-up sampling: holes that miss the body have no assays.

| Body | Holes | Situation | Short axis, m | Volume | Grade | Metal | No estimate, % | Block metal |
|---|---|---|---|---|---|---|---|---|
| 1 wavy sheet 6 m | vertical | 1 | 40.5 → 8 | -51 → -34 | -38 → -36 | -70 → -54 | +0 → +0 | -40 → -10 |
| 1 wavy sheet 6 m | vertical | 2 | 41 → 8 | -51 → -34 | -38 → -36 | -70 → -55 | +0 → +0 | -40 → -11 |
| 1 wavy sheet 6 m | inclined | 1 | 31 → 6.9 | -55 → -56 | -37 → -34 | -72 → -71 | +0 → +0 | -42 → -40 |
| 1 wavy sheet 6 m | inclined | 2 | 31 → 6.9 | -55 → -56 | -37 → -34 | -72 → -71 | +0 → +0 | -43 → -41 |
| 2 pinch and swell 2-12 m, dip 55 | vertical | 1 | 39.3 → 8 | -4 → +0 | -26 → -15 | -29 → -15 | +0 → +0 | +15 → +37 |
| 2 pinch and swell 2-12 m, dip 55 | vertical | 2 | 39.3 → 8 | -4 → +0 | -26 → -15 | -29 → -15 | +0 → +0 | +15 → +37 |
| 2 pinch and swell 2-12 m, dip 55 | inclined | 1 | 27.3 → 7.3 | -9 → -1 | -28 → -15 | -34 → -16 | +0 → +0 | +7 → +36 |
| 2 pinch and swell 2-12 m, dip 55 | inclined | 2 | 27.3 → 7.3 | -9 → -1 | -28 → -15 | -34 → -16 | +0 → +0 | +7 → +36 |
| 3 no sharp edge, dip 30 | vertical | 1 | 39.3 → 10.4 | +4 → +2 | -6 → -1 | -2 → +0 | +0 → +0 | +0 → +3 |
| 3 no sharp edge, dip 30 | vertical | 2 | 40.8 → 19 | +4 → +1 | -6 → -2 | -2 → -1 | +0 → +2 | +0 → +1 |
| 3 no sharp edge, dip 30 | inclined | 1 | 27.3 → 10 | +4 → +2 | -5 → -2 | -2 → +0 | +0 → +0 | +0 → +2 |
| 3 no sharp edge, dip 30 | inclined | 2 | 28.2 → 18 | +4 → +3 | -6 → -3 | -2 → -1 | +0 → +0 | +0 → +2 |
| 4 sheet 10 m, dip 45, noisy | vertical | 1 | 39.3 → 8.5 | -33 → -29 | -13 → -14 | -42 → -39 | +0 → +0 | -12 → -7 |
| 4 sheet 10 m, dip 45, noisy | vertical | 2 | 39.3 → 8.5 | -33 → -29 | -13 → -14 | -42 → -39 | +0 → +0 | -12 → -7 |
| 4 sheet 10 m, dip 45, noisy | inclined | 1 | 27.3 → 9.7 | -45 → -44 | -3 → +11 | -47 → -38 | +0 → +0 | -19 → -5 |
| 4 sheet 10 m, dip 45, noisy | inclined | 2 | 27.3 → 9.7 | -45 → -44 | -3 → +11 | -47 → -38 | +0 → +0 | -19 → -5 |
| 5 two 6 m sheets, dip 25 | vertical | 1 | 42.7 → 5.4 | -15 → +0 | -36 → -10 | -46 → -10 | +0 → +0 | -2 → +62 |
| 5 two 6 m sheets, dip 25 | vertical | 2 | 41 → 5.4 | -15 → +0 | -35 → -11 | -45 → -11 | +0 → +0 | -1 → +61 |
| 5 two 6 m sheets, dip 25 | inclined | 1 | 30.2 → 6 | -16 → +0 | -35 → -14 | -46 → -14 | +0 → +0 | -2 → +56 |
| 5 two 6 m sheets, dip 25 | inclined | 2 | 29.5 → 23.9 | -14 → -5 | -35 → -32 | -44 → -35 | +0 → +0 | +0 → +17 |
| 6 sheet 10 m, dip 15 to 45 | vertical | 1 | 45.5 → 10.5 | -1 → -1 | -28 → -23 | -29 → -24 | +0 → +0 | -6 → +1 |
| 6 sheet 10 m, dip 15 to 45 | vertical | 2 | 41.5 → 10.2 | -0 → -1 | -27 → -21 | -27 → -22 | +0 → +0 | -3 → +4 |
| 6 sheet 10 m, dip 15 to 45 | inclined | 1 | 30.7 → 10 | -2 → -2 | -26 → -21 | -28 → -23 | +0 → +0 | -5 → +3 |
| 6 sheet 10 m, dip 15 to 45 | inclined | 2 | 29.5 → 10 | -2 → -3 | -26 → -20 | -27 → -22 | +0 → +0 | -4 → +3 |
| 7 zone 20 m, low middle, dip 35 | vertical | 1 | 45.5 → 18 | +21 → +2 | -28 → -18 | -13 → -16 | +0 → +3 | -1 → -4 |
| 7 zone 20 m, low middle, dip 35 | vertical | 2 | 42.2 → 21.3 | +20 → +7 | -28 → -19 | -13 → -14 | +0 → +0 | -1 → -2 |
| 7 zone 20 m, low middle, dip 35 | inclined | 1 | 31.7 → 17.9 | +20 → +12 | -28 → -22 | -14 → -12 | +0 → +0 | -2 → -0 |
| 7 zone 20 m, low middle, dip 35 | inclined | 2 | 29.3 → 19.9 | +19 → +13 | -27 → -23 | -13 → -12 | +0 → +0 | -1 → -0 |
| 8 90 m thick, dip 40 | vertical | 1 | sphere → same | -2 → -2 | -7 → -7 | -9 → -9 | +2 → +2 | -6 → -6 |
| 8 90 m thick, dip 40 | vertical | 2 | 47.8 → 47.8 | +0 → +0 | -2 → -2 | -2 → -2 | +0 → +0 | +0 → +0 |
| 8 90 m thick, dip 40 | inclined | 1 | 44.3 → 44.3 | -4 → -4 | -2 → -2 | -7 → -7 | +4 → +4 | -4 → -4 |
| 8 90 m thick, dip 40 | inclined | 2 | 33.2 → 33.2 | -0 → -0 | -3 → -3 | -3 → -3 | +0 → +0 | -0 → -0 |
| 9 90 m thick, dip 20, noisy | vertical | 1 | 52.1 → 5.6 | -0 → -2 | -1 → +2 | -2 → -1 | +0 → +0 | +1 → +2 |
| 9 90 m thick, dip 20, noisy | vertical | 2 | 51.7 → 51.7 | -0 → -0 | -2 → -2 | -2 → -2 | +0 → +0 | +1 → +1 |
| 9 90 m thick, dip 20, noisy | inclined | 1 | 33.3 → 7.8 | -2 → -3 | -0 → +2 | -2 → -0 | +0 → +0 | +1 → +2 |
| 9 90 m thick, dip 20, noisy | inclined | 2 | 33.1 → 33.1 | -2 → -2 | -0 → -0 | -2 → -2 | +0 → +0 | +1 → +1 |
| 10 vertical pipe 160 x 120 m | vertical | 1 | sphere → same | +192 → +192 | -0 → -0 | +192 → +192 | +3 → +3 | +176 → +176 |
| 10 vertical pipe 160 x 120 m | vertical | 2 | sphere → same | +192 → +192 | -0 → -0 | +192 → +192 | +3 → +3 | +176 → +176 |
| 10 vertical pipe 160 x 120 m | inclined | 1 | 27.3 → 0 | +19 → -94 | -8 → -76 | +9 → -95 | +10 → +96 | +3 → -95 |
| 10 vertical pipe 160 x 120 m | inclined | 2 | sphere → same | +121 → +121 | -7 → -7 | +106 → +106 | +0 → +0 | +96 → +96 |
