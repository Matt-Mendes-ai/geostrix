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

To be added.
