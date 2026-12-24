# Heights from a surface (TASKS.csv #5543): the third proof, on real hole layouts and terrain

Written 2026-12-23 (side 2), BEFORE any body below was made or any version was run. Sections 1 to 5 are not changed afterwards; results go under section 6.

Main asked for it: a vein rule passed made-up tests and then failed on real drilling. Here the holes and the ground are real; only the bodies and the grades are made up, because the
truth has to be known. The author knows the second proof: "Ground" from the collars gave a closer volume there, but its blocks were less often really ore than today's.

## 1. The layouts

Real collar positions, directions, lengths and surveys from three bundled samples, with made-up hole names.

| | Holes | Terrain |
|---|---|---|
| L1 | Rouyn-Noranda: the 700 m window with the most hole sites (about 42 holes, mostly inclined) | its own, 30 m grid |
| L2 | Black Mountain: all 24 holes, inclined | no terrain in that sample: placed on Perk-Rocky's, 30 m grid |
| L3 | Macpass: the 700 m window with the most hole sites (about 138 holes on about 79 sites) | no terrain in that sample: placed on Mount Raymond's, 90 m grid |

L2 and L3 are moved, not turned, to the place on the terrain (tried every 100 m) where the range of the ground at the collars is closest to the range of their real collar heights.

The true ground is the terrain plus relief the terrain does not show, about 2 m (one standard deviation) over 70 to 150 m; that figure is an assumption. Collars stand on the true ground.
The loaded terrain is the sample's file as it is.

## 2. The bodies, two of each on every layout (18 cases)

| | Body | a | b |
|---|---|---|---|
| A | Follows the ground: its top is the true ground averaged over 60 m, less 12 to 18 m | 5 m thick | 8 m, grade fading downward |
| B | Follows a surface that is not the ground: a folded contact under the area's mean slope | 6 m, folds one way, 320 m apart, 24 m high | 8 m, folds two ways, 400 m apart, 30 m high |
| C | Follows neither: an even dip | 6 m, 30 degrees | 8 m, 20 degrees |

B and C lie at half the holes' median vertical reach. If fewer than 8 holes meet a body, its depth is halved, and that is said. Samples are 2 m long and noisy, as before.

## 3. The versions

- **Today**: the dialog as it opens in v0.2.40, with its own cells, search and default grade shell limit.
- **Ground, terrain** and **Ground, collars**: "Heights from" the ground, as the dialog builds it with a terrain loaded and without one (no height outside the collars' outline).
- **Surface**: "Heights from" the top of the body made with the app's surface tool, one pick per hole.
- The three "Heights from" versions use the flat search of the earlier proofs, with cells a quarter of the hole spacing (at least 5 m) by 2 m.

## 4. The measures

Only the drilled volume counts, for every version and for the truth: blocks under the true ground with a sample within 50 m. Three cut-offs per case, the quarters of the true block
grades in the body. At each: errors of volume and metal against the truth on the version's own blocks; the share of the reported volume that is really ore; and the **overlap**, twice the
correct volume over the reported plus the true volume. The overlap is new: a version that reports a sliver of the body can have a good share of real ore and still miss nearly all of it.
A cut-off is left out if the true volume is under 1 % of the body.

## 5. The rules

A version **holds** against Today on a body type (6 cases, 18 comparisons) if all five are true; otherwise it **loses**.

1. Its volume error is lower in at least two thirds.
2. Its metal error is lower in at least two thirds.
3. Its overlap is higher in at least two thirds.
4. Its middle share of real ore is at most 10 points below Today's.
5. On no layout is its middle volume error higher than Today's.

What follows, from Main's message:

- Ground from collars on A: if it loses, "Ground" asks for a loaded terrain.
- Ground from a terrain on A: if it loses as well, Main takes it to Matt.
- Surface on B: if it loses, the whole option goes back to Main before any more work.
- C has no pass or fail. If a version is better than Today in fewer than half of the volume, metal and overlap comparisons, Help says plainly that it does harm on such a body.

## Change made before any score was read

2026-12-23. Macpass has holes drilled from underground (hole type UDDH, some of them upward). The first layout L3 put them on the hillside, and the app rightly gave no ground from such
collars, so its two cases stopped without a result. L3 now takes surface holes only, and its window is chosen again by the same rule: 92 holes, 148 m of relief at the collars. L1 and L2
have no such holes and are unchanged. The rule on depth was also applied as written, one halving: C1a is met by 7 holes and C2a by 4.

## 6. Results

All 18 cases ran, in Node, with the app's own code. By the rule on thin cut-offs, 5 or 6 of the 18 comparisons on each body type were left out, so 12 or 13 are scored.

| | Scored | Volume better | Metal better | Overlap better | Really ore, middle | By layout | |
|---|---|---|---|---|---|---|---|
| A, Ground from collars | 12 | 7 | 6 | 7 | 51 % (Today 53 %) | no layout worse | **loses** (rules 1, 2, 3) |
| A, Ground from a terrain | 12 | 8 | 8 | 12 | 66 % (Today 53 %) | no layout worse | **holds** |
| B, Surface | 13 | 12 | 12 | 13 | 74 % (Today 56 %) | no layout worse | **holds** |

Middle errors, version / Today:

| | Volume | Metal | Overlap |
|---|---|---|---|
| A, Ground from collars | 51 / 70 % | 56 / 75 % | 32 / 27 % |
| A, Ground from a terrain | 44 / 70 % | 49 / 75 % | 52 / 27 % |
| B, Surface | 50 / 88 % | 49 / 89 % | 50 / 20 % |

- **So "Ground" asks for a loaded terrain.** It passes rules 1 and 2 with nothing to spare (8 of 12, exactly two thirds); its overlap is better in all 12.
- Why the collars lose: 41 to 53 % of the block columns lie outside the collars' outline and get no height, and on Macpass the ground between the collars is about 11 m off, against 2 m
  for the terrain.
- The errors are large for every version: these are thin bodies cut by exploration drilling, not by a grid. The option makes the estimate less wrong, not right.
- "Position less exact" came from the second proof, where the ground was always made from the collars. With a terrain the position is better than Today's, so that line does not apply.
- **C, a body that follows neither:** Ground is better than Today in 11 of 36 (the same for both grounds), so it does harm there and Help must say so. The body's own top is better in 24 of
  36; on C1a and C2a the app refused it, because over half the samples had no height, and those count as losses.
- Only 7 and 4 holes meet C1a and C2a, so they say little.
- Checked by a second script with its own search, heights and truth on two cases (A2a on 60 % of the columns, A1b on 5 %): every volume error, share of ore and overlap within 6 points.
