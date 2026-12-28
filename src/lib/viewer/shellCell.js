// TASKS.csv #5932 (usability review of v0.2.47) — the Cell box said 50 m while the build ran at 20: the grade shell's cell is chosen here, once, for the box (before the
// build, useShellCell.js) and for the run (modellingRuns.js runNumericModel), so the size shown is the size that runs. Moved from the run as it was; no result changed.
// A size the user typed is used as it is, 50 m too; with none ("" or null) the cell starts at NUMERIC_CELL_DEFAULT and is
//  - no coarser than the hole spacing (#5852);
//  - as fine as the body's thickness asks for (#5521; Tight and Trend, no cell height typed);
//  - grown to fit the block budget (#1416).
// Pure; no three.js.
import { NUMERIC_CELL_DEFAULT } from "../estimationConsts.js";
import { minMax } from "../layers.js";
import { sampleSpacing } from "../sampleSpacing.js";
import { defaultCellFor } from "./shellReach.js";
import { drilledBoxes, gradeBoxes } from "./shellBoxes.js";
import { THIN_MAX_BLOCKS, thinBodyCells, thinTrendCell } from "./thinBodyCells.js";

// points: the placed samples (real metres); gridPoints: the same in the grid's frame (the trend's or the flat search's warp, else points themselves);
// anisotropy: { enabled, flat, trend, scales }; cell: the size typed; height: the cell height typed; searchM, padM: the pane's; envelope: Smooth or Auto; budget: in blocks;
// refitAt (#3922): a cell read from the data, which the budget may grow as it does the untouched one.
// -> { cs, cz: the cell and its own height (null: a cube); by: "spacing" | "thin" | "budget" | null, what set the untouched cell; ... } and the grid's boxes and counts for the run
export function chooseShellCell({ points, gridPoints = points, cutoff, cell = null, height = null, searchM = 0, padM = 0, anisotropy = { enabled: false }, envelope = false, budget = Infinity, refitAt = null }) {
  const untouched = !(Number(cell) > 0), scl = anisotropy.enabled ? anisotropy.scales : null;
  // Grid extent: the sample points' own bounding box plus padding (not the collar box — assays
  // define where a grade shell can exist, and padding lets the shell close beyond the last hole).
  const xr = minMax(gridPoints.map((p) => p.x)), yr = minMax(gridPoints.map((p) => p.y)), zr = minMax(gridPoints.map((p) => p.z));
  const pad = Math.max(0, padM);
  const bounds = { xmin: xr.min - pad, xmax: xr.max + pad, ymin: yr.min - pad, ymax: yr.max + pad, zmin: zr.min - pad, zmax: zr.max + pad };
  let cs = Math.max(0.5, untouched ? NUMERIC_CELL_DEFAULT : Number(cell));
  // TASKS.csv #3062 — the cell height on its own (blank = cubic), as Estimation's; under a structural trend the cell stays the cube in
  // its frame (#3010). cellOf(c): the grid's cell for a real E x N of c. In a flat search's warp E / N and Z scale apart (dip 0: the
  // warp stays axis-aligned), so the grid's cell is the typed one in real metres.
  let cz = !anisotropy.enabled || anisotropy.flat ? (Number(height) > 0 ? Math.max(0.25, Number(height)) : null) : null;
  const cellOf = (c) => (anisotropy.flat ? { dx: c * scl.major, dy: c * scl.major, dz: (cz ?? c) * scl.minor } : { dx: c, dy: c, dz: anisotropy.enabled ? c : cz ?? c });
  const boxBlocks = (b, c) => { const g = cellOf(c), n = (a, z, d) => Math.max(1, Math.round((z - a) / Math.max(0.01, d))); return n(b.xmin, b.xmax, g.dx) * n(b.ymin, b.ymax, g.dy) * n(b.zmin, b.zmax, g.dz); }; // gridBlockCount per axis
  const blocksOf = (c) => gridBoxes.reduce((s, b) => s + boxBlocks(b.bounds, c), 0); // #3580 (a): over the drilled clusters' boxes (gridBoxes, below)
  const fitOf = (most, from) => { let c = Math.max(0.5, from); while (blocksOf(c) > most && c < 1e5) c = Math.ceil((c * 1.02) * 2) / 2; return c; }; // cellToFit per axis
  // TASKS.csv #292 — the search radius is never allowed to be unbounded any more. An unlimited
  // search made every sample a candidate for every cell: measured at 62,500 cells x 5,000 points
  // that is 81 s of blocked main thread (250 s at the MAX_BLOCKS cap), versus 0.2 s with a real
  // radius and the new spatial index. "Unlimited" is capped to the grid's own diagonal, which is
  // a mathematical no-op (no cell can be further than the diagonal from any in-grid sample) for
  // small projects and a genuine bound for large ones.
  const effectiveRadius = searchM > 0 ? searchM : Math.sqrt((bounds.xmax - bounds.xmin) ** 2 + (bounds.ymax - bounds.ymin) ** 2 + (bounds.zmax - bounds.zmin) ** 2);
  // TASKS.csv #656 — the samples sit in the volume-keeping warp, where 1 m along the major axis is
  // scales.major m. Searching a sphere of R there reached R / scales.major (248 m for R 150 at 3:2:1) along
  // the trend; searching R * scales.major makes the major semi-axis R and the ellipsoid R x R*int/max x
  // R*min/max — the block model's (estimation.js withTrend), so the two tools search the same neighbourhood.
  const searchInGrid = searchM > 0 && anisotropy.enabled ? searchM * scl.major : effectiveRadius;
  // TASKS.csv #3580 (a) — one grid per drilled cluster, not one box round all of them (lib/viewer/shellBoxes.js): clusters more than twice
  // the search (or the pad) apart share no node, so each gets its own box; the block budget counts those boxes, so the cells can be finer.
  // Each box's run still gets every sample: its nodes take the values the single box gave them.
  // TASKS.csv #3922 — a Tight shell's grid only round the composites at or above the cut-off (plus the search and the pad, or a cell), inside
  // those boxes: nodes further from them stay below the cut-off, so the shell is the same and ground with no grade costs no block. An envelope
  // (its indicators reach further) keeps the drilled boxes. Rebuilt after a refit (the margin holds a cell).
  const boxLink = 2 * Math.max(searchInGrid, pad);
  const drilledBoxList = drilledBoxes(gridPoints, { bounds, padM: pad, linkM: boxLink });
  const boxesAt = (c) => (envelope ? drilledBoxList : gradeBoxes(gridPoints, cutoff, { bounds, padM: pad, linkM: boxLink, drilled: drilledBoxList, marginM: searchInGrid + Math.max(pad, ((g) => Math.max(g.dx, g.dy, g.dz))(cellOf(c))) }));
  let gridBoxes = boxesAt(cs), by = null;
  const spacingM = sampleSpacing(points)?.medianM; // #3654 (4)
  // TASKS.csv #5852 — the untouched default cell is no coarser than the hole spacing (50 m cells over holes 25 m apart held no detail between them)
  const cellBySpacing = untouched && defaultCellFor(cs, spacingM) < cs;
  if (cellBySpacing) { cs = defaultCellFor(cs, spacingM); gridBoxes = boxesAt(cs); by = "spacing"; }
  // TASKS.csv #5521 — a body thinner than two of these cells (lib/viewer/thinBodyCells.js): the untouched default runs at the cells its thickness asks
  // for, within the budget; cells the user chose stay, and the Result step offers those
  let thinCells = null, thinRan = false;
  if (!envelope) {
    const czSet = cz, byTrend = anisotropy.enabled && !anisotropy.flat, maxBlocks = Math.min(THIN_MAX_BLOCKS, budget); // byTrend: #5544, one cube in the trend's frame
    thinCells = byTrend ? thinTrendCell(points, cutoff, anisotropy.trend, { cellM: cs, maxBlocks, blocksOf: (c) => { gridBoxes = boxesAt(c); return blocksOf(c); } })
      : thinBodyCells(points, cutoff, { cellM: cs, spacingM, searchM: searchM > 0 ? searchM : 200, maxBlocks, flat: !!anisotropy.flat, groups: drilledBoxList.map((g) => g.idx.map((i) => points[i])),
        blocksOf: (c, h) => { cz = h; gridBoxes = boxesAt(c); return blocksOf(c); } });
    cz = czSet;
    if (thinCells && thinCells.cell >= cs && (byTrend || thinCells.cellHeight >= (cz ?? cs))) thinCells = null; // already as fine
    if (thinCells && untouched && cz == null) { cs = thinCells.cell; cz = thinCells.cellHeight ?? null; thinRan = true; by = "thin"; }
    gridBoxes = boxesAt(cs);
  }
  let blocks = blocksOf(cs), cellRefit = false; // cellRefit: #2063 — the budget chose the cell: a smaller one is not on offer
  const wantCell = cs, neededAtWant = blocks; // #5852, #2223 — the cell before the budget (the default's, the spacing's or the body's), and its blocks
  // TASKS.csv #1416 (review #1352, Silvertip) — the untouched default (10 m) failed on Silvertip's three pads (2,152,305 blocks): as
  // Grade estimation does, it now runs at the cell size that fits the budget and says so; a cell size the user chose still stops the run
  if (blocks > budget && (untouched || Number(cell) === refitAt)) { // refitAt: #3922
    let fit = fitOf(budget, cs);
    // #3922 — the grade boxes' margin holds a cell: rebuilt at the new cell, and refitted again if they grew past the budget
    for (let k = 0; k < 4; k++) { gridBoxes = boxesAt(fit); if (blocksOf(fit) <= budget) break; fit = fitOf(budget, fit); }
    cs = fit; blocks = blocksOf(cs); cellRefit = true; if (untouched) by = "budget";
  }
  return { cs, cz, by, bounds, pad, effectiveRadius, searchInGrid, cellOf, boxBlocks, fitOf, drilledBoxList, gridBoxes, blocks, spacingM, cellBySpacing, thinCells, thinRan, cellRefit, wantCell, neededAtWant };
}
