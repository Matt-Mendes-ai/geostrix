# Heights from the ground or a surface (TASKS.csv #5543): how it is judged

Written 2026-12-23 (side 2), BEFORE any body below was made and before the engine was changed. Sections 1 to 4 are not changed afterwards; results go under section 5.

## 1. The bodies

Eleven made-up bodies, none used before, under hills about 60 m high unless stated. Host rock 0.05 with noise. Samples are 2 m long and hold the mean grade over their length.
Each body has two hole patterns: **a**, a 50 m grid, and **b**, an offset grid with about half the holes.

| | Body | Grade | Right surface | Holes |
|---|---|---|---|---|
| h1 | Blanket, 6 m thick, following the hills 12 m down | richest in the middle | Ground | vertical |
| h2 | Blanket, 8 m thick, 5 to 25 m down | richest near the top | Top of the body | vertical |
| h3 | Folded sheet, 8 m thick, folds 25 m high | richest in the middle | Top of the body | vertical |
| h4 | Sheet dipping 15 degrees, 8 m thick | changes along strike | Top of the body | vertical |
| h5 | Level sheet, 8 m thick, under hills | richest in the middle | Sea level: the ground is the wrong choice | vertical |
| h6 | Thick lens, up to 70 m (control) | in patches that ignore the top | Top of the body | vertical |
| h7 | Folded sheet, 3 to 14 m thick | richest near the base | Top of the body | vertical |
| h8 | Level sheet, 8 m thick, stepped 20 m by a fault | richest in the middle | Top of the body | vertical |
| h9, h10, h11 | Sheet, 8 m thick, dipping 45, 60 and 70 degrees | changes along dip | Top of the body | inclined, across the sheet |

- *Ground* is the ground from the collars alone, as the app makes it without a terrain.
- *Top of the body* is made by the app's own surface tool from one pick per hole: the top of the first sample at or above the cut-off. It is never taken from the truth.

## 2. The versions

All use inverse distance squared and two holes per block, the dialog's defaults. All are cut at the same true ground.

| | Version |
|---|---|
| **Today** | The dialog as it opens: sea level, its own cells and search, limited to the grade shell the guided Grade model makes from the same samples |
| **Heights** | Heights from the right surface, no shell; search 2.5 times the hole spacing across and 1.5 sample lengths up and down; cells a quarter of the spacing, one sample length high |
| Level | As *Heights*, at sea level. Shows what the surface alone does |
| Today, thin cells | As *Today* with the cells of *Heights*. Shows what the cells alone do |
| Ground | As *Heights*, from the ground, on every body |

If the guided tool makes no shell, *Today* runs without one, as the dialog does, and the case is marked.

## 3. The measures

- One cut-off per case for every version: the one the guided Grade model picks from the samples.
- Truth is each block's TRUE average grade on that version's own blocks, inside the drilled ground plus half a hole spacing. Blocks a version leaves empty count against it.
- Volume, mean grade and metal at or above the cut-off, estimated against true. Also the share of the reported volume whose true average is at or above the cut-off, because
  errors in opposite places can cancel in a total.
- Every case is reported. One run. A mistake in the test itself is corrected in the open, with both results shown.

## 4. What the results decide

1. **Go on or stop.** The thin draped and folded bodies are h1, h2, h3 and h7, eight cases. *Heights* is better than *Today* if (a) its metal error is the smaller in at least
   six of the eight, (b) its middle metal error is smaller, and (c) its middle volume error is no more than 5 points larger. If any of the three fails, work stops and Main is told.
2. **The thick control, h6.** If the metal error of *Heights* is over 5 points larger than *Today* in either pattern, Help says not to use a surface on thick bodies.
3. **The wrong choice, h5 with the ground.** Reported as it is. It sets how strongly Help warns.
4. **The steep limit, h9 to h11.** A dip passes if, in both patterns, the metal error of *Heights* is no more than 5 points larger than *Today*. The limit is halfway between the
   steepest dip that passes and the next one, or 70 degrees if all pass. If 45 degrees fails, the limit is 45 and Main is told. If the passes are out of order, the limit is a
   judgement and Help says so.

Not tested: kriging, moving least squares, real drilling, and surfaces from logs with wrong picks.

## 5. Results

Run once in Node on 2026-12-23, engine at edf0d7d53, no case dropped or changed. Not run in the app.

### By the rules above

1. **Go on or stop: STOP.** On the eight thin draped and folded cases the metal error of *Heights* is the smaller in only two (six were needed), and its middle metal error is
   7.1 % against 5.9 %. Rules (a) and (b) fail. Rule (c) holds: the middle volume error is 8 % against 52 %.
2. **Thick control:** the metal error is 5.4 points smaller in one pattern and 3.3 larger in the other, so the rule asks for no warning. The other measures do: volume is 19 to
   20 % too large against 1 to 5 %, and less of it is ore (82 % against 91 %).
3. **Wrong choice (h5 from the ground):** volume 80 to 90 % too large, and under half of it is ore. At sea level with the same search, 82 to 90 % is.
4. **Steep limit:** 45 degrees fails in pattern b (10.1 points; 3.0 in a). So the limit is 45 degrees. At 60 and 70 degrees it fails by up to 125 points. In five of these six
   cases over half the samples have no height, so the run would have been refused anyway.

### Every case

Volume error % / metal error % / share of the reported volume that is really ore %.

| | Cut-off | Today | Heights | Level | Today, thin cells | Ground |
|---|---|---|---|---|---|---|
| h1a | 0.34 | +73 / -5 / 55 | -13 / -11 / 89 | +65 / -9 / 50 | +82 / -5 / 53 | -13 / -11 / 89 |
| h1b | 0.34 | +75 / -14 / 47 | -21 / -17 / 83 | +46 / -20 / 42 | +76 / -13 / 47 | -21 / -17 / 83 |
| h2a | 0.298 | +57 / +0 / 62 | +6 / +2 / 92 | +65 / -3 / 57 | +66 / +0 / 59 | -2 / -15 / 84 |
| h2b | 0.3 | +15 / -7 / 72 | -8 / -9 / 92 | +46 / -18 / 50 | +58 / -10 / 54 | -4 / -20 / 77 |
| h3a | 0.366 | +50 / -5 / 65 | +5 / +2 / 93 | +56 / -10 / 59 | +64 / -5 / 60 | +28 / -30 / 53 |
| h3b | 0.49 | +29 / -23 / 59 | -8 / -6 / 91 | +7 / -36 / 58 | +24 / -26 / 59 | -13 / -48 / 51 |
| h4a | 0.27 | -2 / +1 / 96 | +6 / +3 / 86 | +50 / -12 / 42 | +35 / -0 / 74 | +34 / -29 / 49 |
| h4b | 0.27 | -1 / -7 / 89 | -10 / -8 / 86 | +38 / -29 / 37 | +24 / -10 / 72 | +16 / -38 / 43 |
| h5a | 0.27 | +32 / +1 / 76 | +22 / +7 / 82 | +22 / +7 / 82 | +72 / +5 / 58 | +80 / -14 / 46 |
| h5b | 0.25 | +95 / -0 / 47 | -0 / -6 / 90 | -0 / -6 / 90 | +73 / -5 / 52 | +90 / -20 / 38 |
| h6a | 0.32 | +5 / +8 / 91 | +19 / -2 / 82 | +18 / -2 / 84 | +14 / +8 / 86 | +23 / -4 / 81 |
| h6b | 0.38 | +1 / +4 / 91 | +20 / -7 / 81 | +18 / -10 / 83 | +6 / +5 / 89 | +22 / -12 / 80 |
| h7a | 0.285 | +43 / -2 / 69 | +12 / +2 / 85 | +51 / -4 / 61 | +55 / -2 / 64 | +43 / -23 / 53 |
| h7b | 0.23 | +55 / -7 / 59 | +4 / -8 / 81 | +72 / -10 / 50 | +62 / -9 / 55 | +57 / -26 / 43 |
| h8a | 0.343 | +55 / +4 / 64 | +9 / +6 / 85 | +10 / +4 / 91 | +60 / +2 / 62 | +53 / -18 / 52 |
| h8b | 0.461 | +21 / -12 / 74 | -4 / -5 / 83 | -5 / -10 / 93 | +34 / -15 / 65 | +10 / -36 / 56 |
| h9a | 0.31 | +15 / +12 / 85 | +4 / +15 / 69 | +4 / -17 / 23 | +10 / +8 / 85 | -12 / -35 / 31 |
| h9b | 0.34 | +8 / -3 / 83 | -11 / +13 / 63 | -22 / -36 / 24 | +2 / -0 / 82 | -40 / -52 / 32 |
| h10a | 0.514 | +6 / +0 / 84 | +29 / +25 / 58 | -27 / -38 / 23 | +8 / +2 / 77 | -41 / -52 / 29 |
| h10b | 0.45 | +6 / -14 / 77 | -10 / +20 / 64 | -58 / -61 / 30 | -9 / -8 / 76 | -64 / -68 / 34 |
| h11a | 0.662 | -2 / +5 / 89 | +41 / +57 / 48 | -42 / -44 / 25 | -2 / +8 / 83 | -49 / -52 / 28 |
| h11b | 0.7 | -16 / -17 / 86 | +96 / +142 / 25 | -58 / -53 / 20 | +29 / +47 / 53 | -68 / -65 / 23 |

- In 20 of the 22 cases the dialog does not limit *Today* to the grade shell. The body runs to the edge of the drilling, so part of the shell closes at the search radius, and
  such a shell is not chosen by default (#5521). Only the thick lens used it.
- h1 from the ground is short by 13 to 21 % because the ground from the collars stops at the outermost holes: 11 to 15 % of the block columns have no height.
- A body with an even dip gains nothing from a surface: at 15 degrees *Today*, which searches along the samples' plane, is as good or better.

### After the fact: why metal misled the first rule

These runs were added after the results were seen, so they explain the result and do not replace the rules. Same eight cases, middle errors.

| | Cut-off of the tool, 0.23 to 0.49 | Cut-off 1.0 |
|---|---|---|
| | volume / metal / really ore | volume / metal / really ore |
| Today | 52 / 6 / 61 % | 67 / 69 / 80 % |
| Today, limited to the shell by hand | 57 / 28 / 60 % | 38 / 25 / 52 % |
| Heights | 8 / 7 / 90 % | 8 / 8 / 89 % |

*Today* spreads the metal over about half as much rock again, at a grade 38 % too low. The two errors cancel at a low cut-off, and only there. At 1.0 it finds about a third of the
tonnes. Metal at one low cut-off was a poor first rule, and it was mine.

### Limits of this test

Every body has a sharp edge, a surface that can be picked in nearly every hole, and folds about 300 m long against holes 50 to 70 m apart. Real picks are fewer and less sure.
Only inverse distance was run.
