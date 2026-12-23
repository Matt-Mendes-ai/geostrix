# Wallaby underground gold — real mine drilling, upholes and all (WAMEX report A124711, Western Australia)

98 underground diamond holes of the Wallaby gold deposit, about 28 km south-south-west of Laverton, Western Australia (28.86° S,
122.31° E), drilled from mine levels about 1.2 km below surface in 2019 and 2020, with their surveys, logs, oriented structures and
gold assays, from one open-file company report (A124711) in the State's WAMEX mineral drillhole database. The report has 752
underground holes; this sample is **one block of them**: the holes collared in a box 160 by 140 m and 100 m high. Everything here is
real company data as released by the State; **nothing is synthesized**. Company and personnel names from the source are not included.

What the data say (counted from these files, not taken from a label): the holes fan from shared positions, 40 of them upward, 6 to
496 m long, 12,960 m in all. Of 13,098 gold assays, 3,187 are above 1 g/t and 354 above 10 g/t; the median is 0.24 g/t. The most
logged rock code is `SMP` (78 % of logged metres), then `ISY` (10 %) and `IMZ` (7 %). The files have no code list; from the logging
comments, `SMP` is most likely the host conglomerate (clasts and sandstone beds are described), and this is an inference, not the
company's definition. The comments describe intrusions, shear zones, quartz and carbonate veins, biotite and hematite alteration,
and pyrite as by far the most often logged sulphide, with visible gold noted: structurally controlled, intrusion-associated lode gold.

Regenerate from the database export with:

```
node scripts/samples/build-wa-wallaby.mjs "<path to the report's export folder>"
```

Coordinates: **GDA94 / MGA zone 51 (EPSG:28351)**, with the company's collar elevations (-799 to -776 m, so about 1.2 km below the
ground surface near 397 m; the source calls its vertical datum "Nominal"). Do not replace them with terrain heights.

## Files

| File | Rows | What was taken |
|---|---:|---|
| `collars.csv` | 98 | hole_id, x, y, z (the company's elevation), length, hole_type, epsg. The type is the company's `DD` written as `UG diamond`: every collar is about 1.2 km below the ground, and GeoStrix must not build the ground from them |
| `survey.csv` | 2,713 | hole_id, depth, azimuth_true (degrees from true north, as the company's `Azimuth_TRUE`; GeoStrix turns them to grid north on import), dip (negative down, positive for upholes) |
| `litho.csv` | 7,929 | the first rock code of the log (`lithology`), the second (`lithology2`) and the logger's comment where there is one. Pre-collar (`NPRC`) and lost or unlogged core (`NLST`) are not rock and are left out |
| `alt.csv` | 7,571 | the first alteration code and its intensity (W, M, S, I) |
| `mnlgy.csv` | 479 | the first mineral code of the log and its amount code (the source gives no key) |
| `geotech.csv` | 12,895 | RQD (%) and core recovery (%), mostly on 1 m intervals |
| `structure.csv` | 1,229 | oriented core: depth, type, alpha, beta, comment. Beta is kept only where the company marked the bottom-of-hole line (699 rows) and is blank elsewhere. The source repeats these rows in two files; one copy is taken |
| `assays.csv` | 13,098 | gold in ppm. Each sample was analysed by one method (aqua regia, fire assay or ICP), so the method columns are joined into one; "<0.01" (below detection) and ">100" (over limit) are as the laboratory wrote them |

Not included: the report's other 654 underground holes and its surface holes, samples with no gold result (14), and magnetic
susceptibility (the report lists a file for it, but the State's database holds no readings).

## Licence and attribution

Derived from "Mineral exploration drillholes (open file)" (DMIRS-046), WAMEX company mineral drillhole database, © State of Western
Australia (Department of Energy, Mines, Industry Regulation and Safety) 2024, licensed under Creative Commons Attribution 4.0
International (https://creativecommons.org/licenses/by/4.0/). Changes: one block of one report's holes re-shaped into these CSVs
with GeoStrix's column names, the gold method columns joined, non-rock intervals and one comment left out, and depths rounded to the
centimetre; no value was altered. DEMIRS does not endorse GeoStrix. The source carries this disclaimer: the department and the State
cannot guarantee the accuracy, currency or completeness of the information; locations are as reported by the company.
