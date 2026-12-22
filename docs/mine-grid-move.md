# Moving a CRS project onto its mine grid (TASKS.csv #5304)

Design note, no code. Asked by Matt, 2026-12-21: import things in a CRS, then convert to the mine grid. A grade-control call on 2026-12-22 may change the scope.

## The end state already exists

A **local-grid project with a tie** (#2288) is the target: no CRS, a tie (scale, rotation, shift) to a real CRS, an optional RL datum. It already takes CRS files in through the tie, sends CRS exports out through it (#2322), and reads and writes files both ways (#2812, #5305). So the move turns a CRS project that has a mine grid (#2586) into that project. Nothing new is invented about how a grid behaves afterwards.

## The action

Maps > Project CRS > Mine grid beside this CRS > **Work on the mine grid**. Offered only for a CRS project whose mine grid has a tie.

1. A confirm step lists what will move (counts), what is resampled, the warnings below, and asks for the RL datum (blank: heights stay elevations).
2. It **saves a copy** as a new project and moves the copy. The CRS project is not touched.
3. The copy becomes a local-grid project: `crsSet: false`, `localGrid: { name, tie, rlOffset }`, `mineGrid` removed.
4. A report says what moved and how far bearings turned.

## What moves

`reprojectProject` (lib/projectReproject.js, behind "Reproject all data") already walks the objects and takes a custom transform (#2826), so positions use `projectToMine` and bearings turn from that same transform:

- **Holes:** collars, survey azimuths, structure logs, planned holes and targets.
- **Surface:** samples, outcrop structures, boundaries, map layers, survey points, DC/IP lines.
- **Sections and design:** sections and contacts, section images, design lines and strings, explicit-surface picks, pit outlines.
- **Models:** generated and imported surfaces, OMF objects, block-model cell centres, structural trends and field references.
- **Grids and Layout:** terrain, raster value grids and pictures, viewport and north-arrow anchors.

Four things need new work:

- **Terrain and rasters** are warped with proj4 definitions today. A tie has none, so they need the tie resample (`tieGridToLocal`, `tieImageToLocal`, nearest node) including the terrain's no-data mask.
- **Not moved today** (also true of "Reproject all data", worth its own row): the fence-series area (`viewerUiState.fenceArea`), named interpretations (their trend, run settings and packed unit block), and the Evidence overlay recipe. The camera is reset.
- **Project labels:** block-model `params.crs` and each map layer's `crsNote` must name the grid, not an EPSG code.
- **CRS-only tools** (terrain and satellite fetch, web layers, geology and claims lookups): each must work through the tie or say why not. To check before building.

## Undo, failure and rollback

- The new coordinates are a different frame, so Undo in the copy starts empty (as after "Reproject all data").
- Every field is computed before anything is applied, and applied once. A failure (an unbuildable CRS, a terrain that would come out empty, a raster that will not resample) leaves no copy and says why.
- Rollback is opening the original project, which was never changed. There is no "move back": "Reproject all data" needs a CRS, and two resamplings would coarsen grids.

## Rasters and block models on a rotated grid

- Rasters and terrain are resampled onto the grid's north. The box grows, corners are no-data, detail is not improved. A second resample never happens because the original stays.
- Block models keep their axes: cell centres move but cells are drawn square to the new grid, so at a large rotation neighbouring blocks overlap or gap on screen. Volumes and tonnage are unchanged. Estimates made in GeoStrix should be re-run on the grid, which gives properly aligned blocks.

## Keeping the tie for later

The tie is stored in the project (`localGrid.tie`, its own EPSG), so later CRS imports and exports need no setting up again. The RL datum is a display and export offset: stored heights stay elevations, as local grids do today. Terrain and GPS data stay consistent with them.

## Size

About three working days: the move and its confirm step (1 day), terrain and raster tie resample (1 day), the four gaps and tests with a synthetic rotated, scaled grid round-tripping to a millimetre (1 day).

## Questions for Matt

1. **Move the data, or only show and export grid coordinates?** Showing is far cheaper and loses nothing, but sections and blocks stay on CRS north. Recommendation: move, if grade control works in sections and benches along the grid; confirm on the call.
2. **Copy, or change the project in place?** Recommendation: copy. It needs no Undo and no reverse.
3. **RL datum: show grid RL (heights stay elevations), or rewrite every height?** Recommendation: show. Rewriting breaks the terrain and GPS data.
4. **Does grade control use imported block models on a rotated grid?** If yes, rotated blocks are a separate, larger job. Recommendation: ship the move with the warning first.
5. **What must come out in grid coordinates** (drill plan, pit design, dig lines, blocks)? #5305 covers CSV, shapefile and GeoTIFF. Recommendation: get the mine's list before adding formats.
