# Does limiting a block estimate to its grade shell help? (TASKS.csv #5613)

Written 2026-12-24 (side 4), BEFORE any body below was made or any estimate was run. Sections 1 to 5 are not changed afterwards; results go under section 6.

#5597 compared rules for WHEN a shell limits an estimate by default, within half a hole spacing of the drilling, and could not separate them (side 2,
`estimate-shell-default.md`). The question here is the one before it: does the limit help at all? It exists because grade otherwise spreads across the whole grid,
so it is scored over the whole grid.

## 1. The layouts

The three of side 2's third proof (`estimation-heights-proof-3.md`): real collar positions, directions, lengths and surveys from bundled samples (Rouyn-Noranda,
Black Mountain, Macpass surface holes), with made-up hole names. Only the bodies and grades are made up.

## 2. The bodies, two of each on every layout (18 cases)

Each is bounded in plan, so it has an edge to find; 2 m samples with noise, on a barren host.

| | Body | a | b |
|---|---|---|---|
| T | Thick, sharp edges | a lens 40 m thick, dipping 20 degrees, about 60 % of the drilled area across | a pod 80 x 80 x 40 m |
| G | Gradual: the grade fades with distance, no edge | a flat halo, half grade at 20 m above and below | a steep halo (60 degrees), half grade at 25 m |
| N | Thin | a 6 m sheet dipping 30 degrees | an 8 m folded sheet |

Each body lies at half the holes' median vertical reach. If fewer than 8 holes meet it, its depth is halved, and that is said.

## 3. The two versions

The shell is the guided Grade model's own, unchanged, with its own cut-off c. Grade estimation then runs as the dialog opens in v0.2.40, on the same grid both times:

- **Limited** to that shell (samples and blocks inside it), whatever its artificial wall. The wall share is recorded.
- **Not limited.**

A case with no shell is listed and not scored.

## 4. The measures

Over the whole grid of the not-limited estimate. The truth is the body itself on blocks of the same size, so both versions are scored against the same figures.
Three cut-offs: c / 2, c and 2c; one is left out when the true volume above it is under 1 % of the volume above c / 2.

- error of the volume and of the contained metal reported above the cut-off;
- error of the mean grade;
- really ore: the share of the reported volume that is truly above the cut-off;
- overlap: twice the correct volume over reported plus true volume;
- spread (not scored against the truth): the share of the reported volume more than one hole spacing from every sample.

## 5. The rules, fixed now

On one body type (6 cases, up to 18 comparisons), limiting **helps** if all four hold, and **harms** if all four hold the other way round:

1. Its volume error is lower in at least two thirds.
2. Its metal error is lower in at least two thirds.
3. Its overlap is higher in at least two thirds.
4. On no layout is its middle volume error higher.

Anything else is **mixed**. What follows, for Matt to decide:

- Harms on no body type and helps on at least two: keep a limit by default.
- Harms on T or G: do not limit by default; offer it.
- Anything else: the data do not decide it. The table is given with the spread, so the choice rests on what each way gets wrong.

The split at 20 % artificial wall (#5597's line) is reported as well, but decides nothing: it was not designed for.

## Change made before any score was read

2026-12-24. Section 2 did not say where in plan a body lies. It was first put at the mean of the holes' positions at its depth, which falls between holes: five bodies (both
pods on two layouts and two thin sheets) were still met by fewer than 8 holes after halving the depth, one by none. Those five are moved, at the halved depth, to the hole
position with the most others within 40 m. No shell or estimate had been run. One pod (second layout) is still met by only 3 holes and one by 6 or 7.
