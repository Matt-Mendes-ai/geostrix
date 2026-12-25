# Spectra by depth (TASKS.csv #5634): design note

Written 2026-12-24. Nothing is built. From a user's request: see the reflectance spectrum at a depth or a core photo, with the
likely minerals, and keep a mineral log along the hole for alteration modelling.

## What the user brings

One of two plain tables, CSV or text:

- **One reading per row:** hole, depth (or from and to), then one column per wavelength, headed by the wavelength (nm or µm).
- **One reading per column:** the first column is the wavelength. A second small table, or a question in the import box, gives each
  column its hole and depth. Depths are never read out of column names without asking.

Reflectance may be 0–1, per cent or × 10,000: the box says which it took. Blanks, negatives and codes such as −999 are gaps.

**Instrument files.** I found no public page that gives the column layout of any vendor export, and I downloaded no file:

| Source | What public pages say | First version |
|---|---|---|
| ASD / TerraSpec | native `.asd` binary; its format document needs a Malvern sign-in. ViewSpec can export text, layout not found | a text export, if it is one of the two tables |
| HyLogger (TSG) | TSG exports CSV and imports spectra in rows or columns; export layout not found | the same |
| Corescan | mineral logs as CSV, reflectance as image cubes | the mineral logs already import (#3205); no cubes |

A reader for one vendor's file is worth writing once we hold a real one.

## Where it lives

- **Import data > Spectra.** Not the Hyperspectral tab, which is for images.
- **Strip log:** a Spectra track, one tick per reading in the colour of its match. A click opens the graph beside the log.
- **Core photo window:** a click on the photo already sets a depth (#5297). The nearest reading within that photo's interval is shown,
  with its own depth so the gap is visible.
- One graph component for both, loaded on first use: 0 kB at startup.

## The graph

Reflectance against wavelength. A **Continuum removed** switch (reflectance divided by its upper convex hull). The best match's
library curve drawn with it, and up to two others on request. The deepest absorptions are labelled in nm.

## Matching

`spectralMatch.js` and the bundled USGS subset, with one change: compare **absorption depths after continuum removal**, 1300–2500 nm,
not raw reflectance. Leave out of the reference list the minerals with nothing to see there (quartz, albite, pyrite, chalcopyrite,
sphalerite) and the two iron oxides, which belong to 400–1000 nm (a second pass there is not tested): 29 of 36 remain.

Checked with a throwaway script on the library's own spectra (brightness, tilt and noise added). This flatters any method: real
readings have wet core, other minerals and intimate mixtures.

| | Today's angle on reflectance | Continuum removed |
|---|---|---|
| One mineral, right one first | 298 of 320 (36 references) | 280 of 290 (29) |
| 50/50 mix of two, first is one of them | 17 of 45 | 37 of 45 |
| 50/50 mix, both in the first three | 15 of 45 | 15 of 45 |

With the short list: a single mineral scores an angle of 7° at the median (29° at the 90th percentile). Pure noise scores about 45°.
Muscovite with quartz is found first at 50 % quartz (18°), in 7 of 20 runs at 80 % (34°), and not at 90 %.

So the result reads **"Likely: muscovite (good match)"**, with "also close" names, and:

- good up to 15°, fair up to 30°, **no clear match** above that or when no absorption is deeper than 3 % after light smoothing;
- never a per cent, and never "second mineral": the table shows the second is unreliable;
- the help says plainly that quartz, feldspar and sulphides are not seen.

Also report the **white mica Al-OH wavelength** (the minimum between 2180 and 2230 nm) when that feature is there. It is what
geologists vector with. The 3 %, 15° and 30° limits are from made-up readings and need a real file to confirm them.

## The log

The match per depth is written as its own custom layer, **Spectral match**: mineral, angle, also close, Al-OH wavelength, deepest
absorption. It never touches the logged Alteration layer, and matching again replaces only this layer.

Being a custom layer, it needs no new consumer: strip log tracks, 3D colours, fence diagrams, evidence cards, the halo from a coded
custom layer (#1574) or from a numeric point field (#4210), and the unit source all read custom layers today.

## Size

Spectra are kept in the project, resampled to 2 nm and stored as 16-bit numbers: 350–2500 nm is 2.2 kB a reading.

| Readings | In memory | Added to the project file and each autosave |
|---|---|---|
| 1,000 | 2.2 MB | 2.9 MB |
| 5,000 | 10.8 MB | 14 MB |
| 20,000 | 43 MB | 57 MB |

Matching runs in a worker: 0.1 ms a reading at the library's 5 nm on this machine, so under a second for 5,000. Above about 20,000
readings the import should say what it will cost and offer every second reading.

## Order of work

1. Import, the track, the graph, the match and the log.
2. The core photo window.
3. A vendor reader, when there is a file.

## Questions for Matt

1. Can you get a real export, from the user who asked or elsewhere? Which instrument matters first? Without one, only the two plain
   tables are read and the match limits stay untested on real rock.
2. Keep the spectra inside the project (as above), or leave them in the source files and keep only the log?
3. A reading with a depth but no from / to: keep it as a point (my choice), or stretch it halfway to its neighbours, which a coded
   alteration halo needs?
4. Words for the match (good / fair / no clear match), or the angle as well?
5. Is the white mica wavelength in the first version? (I would include it.)

## Sources

Read as search-result summaries only; I did not open or download any of them.

- [ASD File Format v8 (Malvern Panalytical, sign-in)](https://www.malvernpanalytical.com/en/learn/knowledge-center/user-manuals/asd-file-format-v8)
- [TSG 8, what is new (CSIRO)](https://research.csiro.au/thespectralgeologist/wp-content/uploads/sites/128/2016/12/tsg8_whats_new.pdf)
- [Corescan deliverables (Minnesota DNR)](https://files.dnr.state.mn.us/lands_minerals/mpes_projects/402/videos/cs_vid4_deliverables.pdf)
- [A Corescan data release (USGS)](https://data.usgs.gov/datacatalog/data/USGS:5a048975e4b0dc0b45b50689)
- USGS Spectral Library Version 7 (Kokaly et al., 2017, Data Series 1035), the bundled subset.
