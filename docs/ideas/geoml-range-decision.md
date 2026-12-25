# geoML grade models: fix the P10–P90 range, or update geoML?

**Decision for Matt:** may we fix the range on the geoML version we have, and publish a new add-on build (0.1.9) for it?

**Recommendation: yes. Stay on geoML 0.10.15 and don't update to 0.12.3.**

## Why

The P10–P90 range of our geoML grade models is far too narrow. It should hold the true block grade 80 % of the time; it holds it about half the time or less. The main cause is a setting we turned off to save time. We can turn it on for the range only, and leave everyone's average grades as they are.

## What we measured

30 made-up grade fields where the true grade is known: 12 holes 100 m apart, 50 m blocks. "Metal" is above each field's median block grade.

| | Mean grade | Error per block | Metal | Truth inside P10–P90 |
|---|---|---|---|---|
| **Every block = the sample average** | 3 % high (−1 to +8) | 55 % | – | – |
| geoML now (0.10.15) | 8 % low (−12 to −4) | 49 % | 17 % low (−29 to −6) | 47 % |
| **geoML now + second prediction for the range** | same as now | same as now | same as now | 87 % (10 fields, Fast) |
| geoML 0.12.3 | 8 % high (+2 to +14) | 50 % | 22 % high (+7 to +37) | 84 % |
| GeoStrix kriging, default settings | 6 % high (+1 to +11) | 71 % | 11 % high (+2 to +20) | – |

In brackets: the 95 % interval. The first row matters most: at this hole spacing, no method is much better than the plain average of the samples. Help should say so.

## What a user would notice

- A new tick, "P10–P90 range", off by default. On 92,000 blocks it adds about 1 minute on Fast and 2.5 minutes with Detailed's sizes, and about 1.3 GB of memory. The peak was 2.6 GB on Fast and 3.5 GB with Detailed's sizes, so it should fit a computer with 8 GB. Half as many blocks used almost the same memory. (One run each, on this computer.)
- With it, the P90 − P10 model is wider than today: about three times in the 10 test fields with 12 holes, about 1.4 times in a densely drilled one. The average often sits below the middle of the range; that is normal for skewed grades, and Help would say so.
- The range and the shells come from the same trained model and the same prediction, so they agree with each other.
- Without it, no P90 − P10 model and no P10 / P90 shells.
- Grade, tonnes and metal don't change.
- Older range models and shells stay, with one line: "Range too narrow. Run again."
- With the new app and today's add-on (0.1.8), the tick is greyed out with a note to update. A grade run no longer adds the narrow range model or its shells. The rock model and the grade work as now.

## The option I reject: update to geoML 0.12.3

It gives a similar range, but it would also raise metal above the cutoff by about 40 points (it rose in all 30 fields), with no smaller error per block. Users would see their tonnes and metal jump without a better estimate.

## What this doesn't fix

- Today's average grade reads about 8 % low on these fields. Updating doesn't fix it: 0.12.3 was closer to the truth in 16 of 30.
- geoML learns a range of over 300 m where the truth is 90 m. That is a separate task (#5346).
- The fields are all one style, and the new range was tested on 10 of them. Its 87 % is with Fast; with Standard it was 77 %, against 32 % today. Real deposits will differ.
