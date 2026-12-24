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

To be added.
