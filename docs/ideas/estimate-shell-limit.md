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

## 6. Results (2026-12-24)

All 18 cases had a shell and ran without error. Code: v0.2.40 plus the #5573, #5575 and #5612 changes, none of which touches this data. The shell was
built with no terrain loaded, as side 2 did; the truth stops at the true ground.

**By the rules of section 5: limiting harms on the gradual bodies and is mixed on thick and thin ones. The stated outcome is "do not limit by default; offer it".**

Middle figures, limited / not limited:

| Body type | Comparisons | Verdict | Volume error | Metal error | Grade error | Really ore | Overlap | Spread |
|---|---|---|---|---|---|---|---|---|
| T thick | 18 | mixed | 62 / 118 % | 72 / 102 % | 10 / 8 % | 62 / 41 % | 62 / 57 % | 11 / 48 % |
| G gradual | 18 | **harms** | 77 / 18 % | 67 / 13 % | 29 / 10 % | 95 / 81 % | 35 / 72 % | 12 / 52 % |
| N thin | 17 | mixed | 64 / 54 % | 48 / 24 % | 17 / 16 % | 68 / 38 % | 47 / 45 % | 14 / 50 % |

What each way gets wrong, at the shell's own cut-off (middle signed volume error, limited / not limited): thick +58 / +142 %, gradual -75 / -13 %,
thin -54 / +51 %.

- **Gradual bodies.** The guided cut-off is low on these halos (grade fades to it some 60 to 100 m out), and the shell covers far less than what is truly above
  it: on the two halos of the first layout the limited estimate reports 4.9 and 3.1 million m3 against a true 26.0 and 46.7. All six comparisons of
  that layout lose 79 to 95 %; the third layout loses least (15 to 49 %).
- **Thick bodies.** Limiting reports less and is closer on volume in 14 of 18, but on metal in only 11 of 18 (12 are needed), and on the second layout its middle volume error is higher, so it does not "help" by
  the rule. Both ways overstate the middle case.
- **Thin bodies.** Limiting usually under-reports, not limiting usually over-reports; more of what the limited one reports is really ore (68 against 38 %).
- **Spread.** Without the limit the middle case of every body type has about half its reported volume more than a hole spacing from any sample (much less
  on the third, densest layout). That is what the limit is for, and
  this study does not make it go away: a different bound (distance to samples, a drawn area) would be a different question.
- **Wall share** (decides nothing): shells with no artificial wall are mixed, so are those with up to 20 %; the single case above 20 % shows harm.

Limits of this study:

- The gradual bodies are made up as smooth halos that run on well past the holes' reach. The harm rests on that shape; the study cannot say how often a
  deposit is like it.
- Made-up bodies, three hole layouts, one estimator setting (inverse distance squared, as the dialog opens).
- The note above says five bodies were moved; the case-making run shows **seven** (T1a, T1b, T2b, T3b, G1b, N1a, N2a), all before any shell or estimate.
  Four are still met by fewer than 8 holes: T2b by 3, T1b by 6, T3b and N2a by 7.
- An independent count of the true volume by random points agreed within 6 % on the four cases checked (G1a, G1b, T1a, N1a).

Nothing is changed in the app. Today it limits by default when the element's closed grade shell is in the model, unless that shell misses over half its
composites or has over 20 % artificial wall (#3706, #5521, #5597). Turning that off is Matt's decision.

Every comparison (volume, grade and metal errors, really ore, overlap, spread, all in %):

| Case | Wall % | Cut-off | Lim. volume | grade | metal | ore | overlap | spread | Not lim. volume | grade | metal | ore | overlap | spread |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| T1a | 0 | c/2 | -54 | +26 | -42 | 96 | 61 | 17 | +87 | -9 | +70 | 51 | 67 | 72 |
| T1a | 0 | c | -48 | +16 | -40 | 92 | 62 | 18 | +67 | -2 | +63 | 57 | 72 | 68 |
| T1a | 0 | 2c | -34 | +3 | -32 | 79 | 63 | 18 | +44 | +6 | +53 | 63 | 74 | 58 |
| T1b | 1 | c/2 | +69 | +19 | +101 | 50 | 63 | 25 | +246 | -32 | +134 | 27 | 42 | 54 |
| T1b | 1 | c | +106 | +5 | +115 | 44 | 59 | 25 | +165 | -24 | +103 | 34 | 50 | 48 |
| T1b | 1 | 2c | +189 | -9 | +164 | 34 | 50 | 25 | +27 | -8 | +16 | 56 | 63 | 29 |
| G1a | 2 | c/2 | -86 | +54 | -78 | 98 | 25 | 25 | +21 | -3 | +18 | 68 | 74 | 85 |
| G1a | 2 | c | -81 | +23 | -77 | 92 | 29 | 25 | +17 | +0 | +17 | 72 | 77 | 83 |
| G1a | 2 | 2c | -79 | +14 | -76 | 90 | 31 | 24 | +18 | -1 | +17 | 71 | 77 | 83 |
| G1b | 3 | c/2 | -95 | +104 | -90 | 100 | 9 | 16 | -41 | +30 | -24 | 85 | 63 | 90 |
| G1b | 3 | c | -93 | +58 | -90 | 98 | 12 | 16 | -33 | +17 | -21 | 82 | 66 | 89 |
| G1b | 3 | 2c | -91 | +31 | -89 | 98 | 16 | 17 | -25 | +9 | -19 | 80 | 69 | 88 |
| N1a | 0 | c/2 | -81 | +89 | -64 | 96 | 31 | 20 | +0 | -5 | -5 | 37 | 37 | 66 |
| N1a | 0 | c | -77 | +68 | -61 | 84 | 32 | 21 | -14 | +3 | -11 | 34 | 32 | 64 |
| N1a | 0 | 2c | -51 | +39 | -32 | 46 | 30 | 20 | -16 | +13 | -5 | 30 | 28 | 51 |
| N1b | 2 | c/2 | -76 | +11 | -73 | 75 | 29 | 16 | +126 | -39 | +37 | 33 | 45 | 85 |
| N1b | 2 | c | -71 | -3 | -72 | 68 | 31 | 16 | +86 | -33 | +24 | 37 | 48 | 83 |
| N1b | 2 | 2c | -64 | -15 | -69 | 57 | 30 | 16 | +17 | -24 | -11 | 40 | 43 | 78 |
| T2a | 0 | c/2 | -32 | +16 | -21 | 81 | 65 | 4 | +118 | -7 | +102 | 42 | 57 | 49 |
| T2a | 0 | c | -28 | +11 | -20 | 78 | 65 | 4 | +119 | -8 | +102 | 41 | 57 | 49 |
| T2a | 0 | 2c | -21 | +4 | -18 | 73 | 65 | 4 | +118 | -8 | +100 | 41 | 57 | 49 |
| T2b | 17 | c/2 | +245 | +17 | +304 | 26 | 40 | 51 | +395 | -30 | +246 | 19 | 31 | 52 |
| T2b | 17 | c | +277 | +10 | +314 | 24 | 39 | 51 | +361 | -28 | +234 | 19 | 32 | 54 |
| T2b | 17 | 2c | +358 | -1 | +355 | 20 | 33 | 52 | +122 | -5 | +112 | 36 | 50 | 35 |
| G2a | 1 | c/2 | -79 | +66 | -64 | 99 | 35 | 14 | -18 | +14 | -7 | 79 | 71 | 52 |
| G2a | 1 | c | -69 | +27 | -61 | 95 | 45 | 14 | +2 | -3 | -2 | 69 | 70 | 50 |
| G2a | 1 | 2c | -59 | +7 | -56 | 88 | 52 | 13 | -0 | -5 | -5 | 72 | 72 | 41 |
| G2b | 0 | c/2 | -86 | +85 | -74 | 100 | 25 | 10 | -42 | +45 | -16 | 81 | 59 | 52 |
| G2b | 0 | c | -81 | +47 | -73 | 95 | 30 | 10 | -33 | +29 | -14 | 78 | 63 | 53 |
| G2b | 0 | 2c | -76 | +22 | -71 | 90 | 35 | 11 | -17 | +10 | -8 | 70 | 64 | 52 |
| N2a | 0 | c/2 | -85 | +107 | -68 | 36 | 10 | 14 | +115 | -16 | +80 | 9 | 12 | 53 |
| N2a | 0 | c | -69 | +66 | -48 | 23 | 11 | 14 | -12 | -3 | -15 | 14 | 13 | 21 |
| N2b | 0 | c/2 | -49 | +26 | -36 | 79 | 53 | 14 | +73 | -26 | +28 | 38 | 48 | 50 |
| N2b | 0 | c | -39 | +11 | -32 | 69 | 53 | 14 | +56 | -23 | +21 | 38 | 47 | 50 |
| N2b | 0 | 2c | -11 | -7 | -17 | 50 | 47 | 14 | +3 | -15 | -13 | 40 | 41 | 40 |
| T3a | 0 | c/2 | +1 | +11 | +13 | 87 | 88 | 0 | +36 | -10 | +22 | 69 | 80 | 13 |
| T3a | 0 | c | +11 | +4 | +15 | 82 | 86 | 0 | +24 | -4 | +19 | 74 | 82 | 11 |
| T3a | 0 | 2c | +18 | +1 | +19 | 76 | 82 | 0 | +10 | +2 | +12 | 78 | 82 | 9 |
| T3b | 2 | c/2 | +101 | +23 | +148 | 46 | 61 | 0 | +209 | -7 | +186 | 30 | 46 | 11 |
| T3b | 2 | c | +118 | +16 | +153 | 44 | 60 | 0 | +188 | -3 | +180 | 33 | 48 | 11 |
| T3b | 2 | 2c | +154 | +7 | +173 | 38 | 55 | 0 | +148 | +4 | +159 | 36 | 52 | 9 |
| G3a | 5 | c/2 | -46 | +54 | -16 | 100 | 70 | 0 | -0 | +10 | +10 | 87 | 87 | 8 |
| G3a | 5 | c | -26 | +19 | -12 | 94 | 80 | 0 | +5 | +6 | +11 | 86 | 88 | 7 |
| G3a | 5 | 2c | -15 | +8 | -9 | 90 | 83 | 0 | +8 | +4 | +12 | 87 | 90 | 6 |
| G3b | 48 | c/2 | -49 | +62 | -18 | 98 | 66 | 8 | -36 | +33 | -15 | 88 | 69 | 10 |
| G3b | 48 | c | -31 | +25 | -13 | 91 | 74 | 8 | -27 | +20 | -12 | 88 | 74 | 10 |
| G3b | 48 | 2c | -18 | +11 | -9 | 84 | 76 | 9 | -18 | +12 | -9 | 86 | 77 | 10 |
| N3a | 0 | c/2 | -16 | +47 | +23 | 86 | 78 | 0 | +63 | -4 | +57 | 52 | 65 | 27 |
| N3a | 0 | c | +2 | +31 | +34 | 79 | 80 | 0 | +46 | +3 | +50 | 53 | 63 | 26 |
| N3a | 0 | 2c | +65 | +17 | +92 | 46 | 58 | 0 | +37 | +10 | +51 | 48 | 55 | 25 |
| N3b | 0 | c/2 | +7 | +16 | +23 | 77 | 80 | 0 | +113 | -39 | +30 | 45 | 61 | 12 |
| N3b | 0 | c | +31 | +1 | +32 | 67 | 75 | 0 | +56 | -32 | +7 | 56 | 69 | 9 |
| N3b | 0 | 2c | +75 | -13 | +52 | 44 | 56 | 0 | -54 | -17 | -61 | 70 | 44 | 1 |
