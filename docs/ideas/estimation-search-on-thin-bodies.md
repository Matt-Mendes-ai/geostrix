# Grade estimation: a thinner search on thin bodies (study, TASKS.csv #5574)

Status: criteria written before any run. Nothing in the app changes from this study; it changes estimated grades, so Matt decides.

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
