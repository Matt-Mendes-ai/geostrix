# Plane search in grade estimates: keep it as it is? (#5350)

**Recommendation: keep today's rule and leave the plane search on.** It often finds a plane where there is none, but that costs the estimate very little. Losing a real plane costs much more.

## What was tested
450 made-up deposits, where the true grade of every 25 m block is known: three drill layouts (12 vertical holes, a fence of inclined holes, 16 irregular holes), with and without a mineralized zone. Another 600 with no zone, only to count false planes. The plan and settings were written down before these deposits were run.

- **Today:** search along the plane when the drilling does not explain it.
- **Check A:** also shuffle the samples, and keep the plane only if it stands out.
- **Check B:** the same, but shuffling whole holes.
- **Off:** always search in a sphere.

## Results

| | Today | Check A | Check B | Off |
|---|---|---|---|---|
| False planes, vertical holes (of 100) | 93 | 78 | 15 | 0 |
| False planes, fence (of 100) | 22 | 22 | 6 | 0 |
| False planes, irregular holes (of 100) | 67 | 60 | 8 | 0 |
| Correct planes kept (of 104) | 104 | 102 | 75 | 0 |
| Grade error, no zone | – | 0.1 % lower | 0.6 % lower | 0.6 % lower |
| Grade error, zone dipping 5° | – | 0.4 % higher | 5.8 % higher | 11.5 % higher |
| Grade error, zones dipping 45° and 75° | – | same | 0.1–0.2 % higher | about 2 % higher |

Grade error is the usual size of the miss per block (RMSE, inverse distance), compared with today, as a share of the mean grade. With kriging the picture is the same: a false plane costs up to 1.4 %, and turning the search off costs 16.6 % on the flat zone. Kriging could not run on 23 of the 450 deposits (no usable variogram).

- **Neither check passes the limits set beforehand** (at most 10 % false planes in every layout, at least 90 % of the correct planes kept). A lets too many false planes through. B loses more than a quarter of the correct ones.
- **Off by default is worst overall.**

## What this also shows
- Today's rule finds steep zones poorly: the right plane in 15 of 90 deposits with a 45° zone and 10 of 90 with a 75° zone. If the dip is known, setting the trend by hand is better.
- A plane shown by GeoStrix is a search direction, not evidence of a structure. The dialog could say so.

## Limits
Made-up deposits, one zone thickness (20 m), 25 m blocks, the dialog's default settings. Fewer or more samples per block were not tested.

## Matt's choice
1. **Keep it as it is, and add that one line to the dialog** (recommended).
2. Keep it as it is, no change.
3. Turn the plane search off by default.
