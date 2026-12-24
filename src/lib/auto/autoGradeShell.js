// TASKS.csv #3898 — "Build it for me" for the grade shell: the cut-off from the grade distribution itself, and the shell's cell size from
// the drilling. The user still names the element; GeoStrix never assumes a deposit style or a "usual" cut-off for a metal.
//
// The cut-off is where the grades split into a low background and a higher population, on the logarithm of the grades (assays are
// skewed). First the threshold that leaves the two groups most apart (Otsu's method: the largest between-group variance); then, on the
// smoothed histogram, the lowest point between the peaks either side of it. When that valley drops below CLEAR_VALLEY of the smaller peak,
// the grades really are two groups and the cut-off sits in the valley (the natural break, even for a small high-grade group, where Otsu
// alone leans into the background). Otherwise there is no valley (one population, or a flat spread): the Otsu threshold is still given,
// with a note that it is the best split, not a natural one, rather than drawn as a confident shell.
//
// TASKS.csv #3922 (Matt: "should GeoStrix offer values read from the data? I think that's a better way to do it") — the cell and the search
// from the drilling, the grid only round the grade:
//  - the drill spacing: the median distance from a drill site to the next (collars within 2 m are one site), over the holes that carry
//    grades. A nearest-site distance is measured within a cluster, so clusters kilometres apart do not stretch it (#3898's block model boxed
//    the whole 21 km of Macpass and grew 500 m blocks);
//  - cells about half that spacing (rounded down to a whole 5 m above 20 m, a whole metre above 5 m), never under a quarter of it;
//  - the search about three spacings (rounded to 5 m), so a block reaches the holes round it: tied to the spacing, never to the cell;
//  - the blocks counted as the run counts them, over the boxes round the composites at or above the cut-off (lib/viewer/shellBoxes.js
//    gradeBoxes; the drilled clusters' boxes for an envelope shell); over the block budget the cells grow until they fit, and the reason says so;
//  - no measurable spacing (fewer than three drill sites carry grades): GeoStrix's standard settings (#3921: 50 m cells, a 200 m search),
//    said as such.
//
// input: { collars, samples: [{ hole_id, x, y, z, from, to, value }] (positions: desurveyed sample centres; vertical below the collar will do
//          for the cut-off, not for the blocks), unit: "g/t" | "%" | "ppm" ... (shown with the cut-off), tight (a Tight shell: default true),
//          budget (the block budget: GRADE_SHELL_BLOCK_BUDGET), padM (GRADE_SHELL_PAD_DEFAULT) }
// -> values: { cutoff, sharp (#5542: a sharp-edged body), cellSize, searchRadius, fromData, spacing, blocks, areas, refit, shareAbove (length-weighted, 0-1), holesAbove }
import { thin, fin, metres, siteSpacing, holesOf, autoResult, because, say } from "./autoCommon.js";
import { fmtNum } from "../i18n.js";
import { censoringFloor } from "../qaqc.js"; // TASKS.csv #4230
import { drilledBoxes, gradeBoxes, boxesBlocks } from "../viewer/shellBoxes.js";
import { thinBodyCells, thinTrendCell, THIN_MAX_BLOCKS } from "../viewer/thinBodyCells.js"; // TASKS.csv #5521
import { trendCellM } from "../trendCell.js"; // TASKS.csv #5544
import { floorBreak, edgeSharpness } from "./sharpBreak.js"; // TASKS.csv #5542
import { NUMERIC_CELL_DEFAULT, GRADE_SHELL_SEARCH_DEFAULT, GRADE_SHELL_PAD_DEFAULT, GRADE_SHELL_BLOCK_BUDGET } from "../estimationMeta.js";

export const CLEAR_VALLEY = 0.5;
const BINS = 64;
export const CELL_SHARE = 0.5, SEARCH_SPACINGS = 3;
// TASKS.csv #4204 (Kendal review) — a few holes fanned from pads far apart: cells of half the pad spacing gave a 4 x 2 x 2 grid and a 'shell' of 2 triangles. The
// spacing between holes is now read from the samples as well: the median distance from a sample to the nearest sample of another hole (holes from one pad
// part as they go down), and the smaller of that and the pad spacing sizes the cells and the search. The cells also keep at least MIN_CELLS_ACROSS across
// the drilled ground's middle dimension, and are never finer than two samples down the holes; the search never reaches past its longest side.
export const MIN_CELLS_ACROSS = 8, GAP_SAMPLES = 600;
// the median distance from a sample to the nearest sample of another hole (at most GAP_SAMPLES samples, evenly taken), or NaN
export function sampleGap(placed) {
  const pts = thin(placed, GAP_SAMPLES), d = [];
  for (const p of pts) { let best = Infinity; for (const q of pts) { if (q.hole_id === p.hole_id) continue; const e = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2; if (e < best) best = e; } if (Number.isFinite(best)) d.push(Math.sqrt(best)); }
  d.sort((a, b) => a - b);
  return d.length ? d[Math.floor(d.length / 2)] : NaN;
}
// the box of the placed samples: its three sides sorted, and the median sample length -> { dims: [small, mid, large], sampleM }
export function drilledExtent(placed) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of placed) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z; }
  const lens = placed.map((s) => (fin(s.to) && fin(s.from) && s.to > s.from ? s.to - s.from : NaN)).filter(fin).sort((a, b) => a - b);
  return { dims: [x1 - x0, y1 - y0, z1 - z0].sort((a, b) => a - b), sampleM: lens.length ? lens[Math.floor(lens.length / 2)] : 1 };
}

// -> { cut (a log10 grade), clear (a valley between two peaks), valley (its height / the smaller peak's) } | null
export function bestSplit(logs, weights) {
  let lo = Infinity, hi = -Infinity;
  for (const v of logs) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!(hi > lo)) return null;
  const w = new Float64Array(BINS), s = new Float64Array(BINS), width = (hi - lo) / BINS;
  let W = 0, S = 0;
  logs.forEach((v, i) => { const b = Math.min(BINS - 1, Math.floor((v - lo) / width)), k = weights[i]; w[b] += k; s[b] += k * v; W += k; S += k * v; });
  let w0 = 0, s0 = 0, best = -1, cutBin = -1;
  for (let b = 0; b < BINS - 1; b++) {
    w0 += w[b]; s0 += s[b];
    const w1 = W - w0;
    if (w0 <= 0 || w1 <= 0) continue;
    const between = (w0 * w1 / (W * W)) * (s0 / w0 - (S - s0) / w1) ** 2;
    if (between > best) { best = between; cutBin = b; }
  }
  if (cutBin < 0) return null;
  // the histogram smoothed over five bins, its peak on each side of the Otsu threshold, and the lowest point between them
  const h = Array.from(w, (_, b) => { let t = 0, n = 0; for (let k = Math.max(0, b - 2); k <= Math.min(BINS - 1, b + 2); k++) { t += w[k]; n++; } return t / n; });
  // a peak is a local maximum (a tail falling away from the other side's peak is not one); none on a side: that side's highest bin
  const isPeak = (b) => (b === 0 || h[b] >= h[b - 1]) && (b === BINS - 1 || h[b] >= h[b + 1]);
  const peakIn = (from, to) => { let p = -1; for (let b = from; b <= to; b++) if (isPeak(b) && (p < 0 || h[b] > h[p])) p = b; if (p < 0) { p = from; for (let b = from; b <= to; b++) if (h[b] > h[p]) p = b; } return p; };
  const p0 = peakIn(0, cutBin), p1 = peakIn(cutBin + 1, BINS - 1);
  let v = p0;
  for (let b = p0; b <= p1; b++) if (h[b] < h[v]) v = b;
  const valley = h[v] / Math.min(h[p0], h[p1]);
  const clear = valley < CLEAR_VALLEY && v > p0 && v < p1;
  return { cut: lo + (clear ? v + 0.5 : cutBin + 1) * width, clear, valley };
}

// a cell rounded DOWN to a step that reads as chosen (5 m from 20 m, 1 m from 5 m, else 0.5 m), and the next step up
export const cellStep = (v) => (v >= 20 ? Math.floor(v / 5) * 5 : v >= 5 ? Math.floor(v) : Math.max(0.5, Math.floor(v * 2) / 2));
const stepUp = (c) => (c >= 20 ? c + 5 : c >= 5 ? c + 1 : c + 0.5);
const searchStep = (v) => (v >= 20 ? Math.round(v / 5) * 5 : Math.max(1, Math.round(v)));

// the points of each drilled area, as the run parts them (#5521)
const areasOf = (points, search, padM) => { const b = { xmin: -Infinity, xmax: Infinity, ymin: -Infinity, ymax: Infinity, zmin: -Infinity, zmax: Infinity }; return drilledBoxes(points, { bounds: b, padM, linkM: 2 * Math.max(search, padM), maxShare: Infinity }).map((g) => g.idx.map((i) => points[i])); };

// the grid the run would make at a cell and a search: { blocks, areas, drilledBlocks } (lib/viewer/shellBoxes.js, as modellingRuns.js uses it)
export function shellBlocks(points, cutoff, { cell, height = null, search, padM = GRADE_SHELL_PAD_DEFAULT, tight = true }) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of points) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z; }
  const bounds = { xmin: x0 - padM, xmax: x1 + padM, ymin: y0 - padM, ymax: y1 + padM, zmin: z0 - padM, zmax: z1 + padM };
  const linkM = 2 * Math.max(search, padM);
  const h = height > 0 ? height : cell, size = { dx: cell, dy: cell, dz: h }; // height: #5521
  const drilled = drilledBoxes(points, { bounds, padM, linkM }), drilledBlocks = boxesBlocks(drilled, size);
  if (!tight) return { blocks: drilledBlocks, areas: drilled.length, drilledBlocks };
  const g = gradeBoxes(points, cutoff, { bounds, padM, linkM, drilled, marginM: search + Math.max(padM, cell, h) });
  return { blocks: boxesBlocks(g, size), areas: g.length, drilledBlocks };
}

// TASKS.csv #5074 (audit 37) — the cut-off rounded to the fewest figures (two or more) that leave every measured grade on the side of the split it was on:
// two figures always made 1.0 of a split among 1.001-1.0014 (all above) and 1.1 of one among 1.07-1.0704 (none above). -> { cutoff, digits }
export function splitCutoff(rawCut, values) {
  for (let p = 2; p <= 12; p++) {
    const r = +rawCut.toPrecision(p);
    if (values.every((v) => (v >= r) === (v >= rawCut))) return { cutoff: r, digits: p };
  }
  return { cutoff: rawCut, digits: 15 };
}

// hole, then depth, then grade: a stable order for thinning, whatever order the rows came in (#5073)
const byHoleDepth = (a, b) => (String(a.hole_id) < String(b.hole_id) ? -1 : String(a.hole_id) > String(b.hole_id) ? 1 : (Number(a.from) - Number(b.from)) || (Number(a.to) - Number(b.to)) || (a.value - b.value));

export function autoGradeShell({ collars = [], samples = [], unit = "", tight = true, trend = false, budget = GRADE_SHELL_BLOCK_BUDGET, padM = GRADE_SHELL_PAD_DEFAULT } = {}) {
  // TASKS.csv #5073 (audit 37) — the split and the support counts read EVERY eligible row (one histogram pass): thinning to every k-th row let the row order
  // decide what was seen (low and high grades alternating: every second row was a low grade). The geometry below is thinned from rows in hole and depth order.
  const pts = samples.filter((s) => fin(s.value) && s.value > 0);
  const holes = holesOf(pts), problems = [], notes = [];
  if (holes < 3) problems.push(holes === 1 ? say("Grades in only one hole: a grade shell needs grades in three or more holes.") : say("Grades in only {n} holes: a grade shell needs grades in three or more holes.", { n: holes }));
  if (pts.length < 20) problems.push(say("Only {n} samples with a grade above zero: too few to see where the grades split.", { n: pts.length }));
  if (problems.length) return autoResult(null, [], notes, problems);

  const len = (s) => (fin(s.to) && fin(s.from) && s.to > s.from ? s.to - s.from : 1); // length-weighted, as a run of samples is reported
  // TASKS.csv #4230 (Kendal review) — results below detection stored at the half-limit (or the limit) sit on one repeated minimum; with many of
  // the results there, the split fell between that spike and everything else, just above the floor. The split is read from the results above the file's
  // censoring floor (qaqc.js censoringFloor, the Geochem tools' rule); the floor samples still count as low grades below it.
  // TASKS.csv #5072 (audit 37) — a result reported '<' (lt) is a low grade of unknown value: it counts in the sampled length, below any cut-off, but
  // never places the split (forty '<' results at varying limits gave a cut-off of 1.2; a repeated minimum cannot see limits that vary)
  const uncensored = pts.filter((s) => !s.lt);
  const found = censoringFloor(uncensored.map((s) => s.value)), over = found ? uncensored.filter((s) => s.value > found.floor * (1 + 1e-9)) : uncensored;
  const floor = found && over.length ? found : null, measured = floor ? over : uncensored; // every grade one value: no floor, 'all the same' below
  if (measured.length < 20) return autoResult(null, [], notes, [say("Only {n} samples above the detection floor: too few to see where the grades split.", { n: measured.length })]);
  const split = bestSplit(measured.map((s) => Math.log10(s.value)), measured.map(len));
  if (!split) return autoResult(null, [], notes, [say("All the grades are the same: there is nothing to separate into a shell.")]);
  // TASKS.csv #5542 — the host all on the detection floor, a wide empty gap, then the body: the split of what is left fell inside the body (4.92 % in a lens of 3 to
  // 10 %). The body's own lower edge is the break, where the grade also steps across it along the holes; a gradual body (P1's 0.137 % would go to 0.013) keeps the split
  // the floor: the repeated lowest value, or the highest limit of the results reported '<' (stored at half of it), which are left out above
  const limit = pts.reduce((m, s) => (s.lt && 2 * s.value > m ? 2 * s.value : m), floor ? floor.floor : 0);
  const low = limit > 0 ? floorBreak(measured.map((s) => s.value), { floor: limit }) : null, onFloor = low != null && edgeSharpness(pts, low).sharp;
  const { cutoff, digits } = splitCutoff(onFloor ? low : 10 ** split.cut, measured.map((s) => s.value)), cText = fmtNum(cutoff, { maximumSignificantDigits: digits }); // #5074
  let wAll = 0, wAbove = 0;
  const above = new Set();
  // TASKS.csv #5079 (audit 37) — a measured zero is sampled length below the cut-off: left out of the log-scale split, but counted here (80 zeros beside
  // 40 samples left the share at 35 %, not 12 %). A missing assay is no sample and is not counted
  for (const s of samples) { if (!fin(s.value) || (s.value < 0 && !s.lt)) continue; const k = len(s); wAll += k; if (!s.lt && s.value >= cutoff) { wAbove += k; above.add(s.hole_id); } } // !lt: #5072
  const shareAbove = wAbove / wAll, holesAbove = above.size;
  if (holesAbove < 2) problems.push(say("Only one hole has grades above the cut-off ({c}): a shell around one hole would be a guess.", { c: `${cText} ${unit}`.trim() }));
  if (problems.length) return autoResult(null, [], notes, problems);

  const reasons = [];
  const seen = { c: `${cText} ${unit}`.trim(), p: fmtNum(100 * shareAbove, { maximumFractionDigits: shareAbove < 0.1 ? 1 : 0 }), h: holesAbove };
  reasons.push(onFloor ? because("cutoff", "Cut-off {c}: the low end of the body's grades, above the detection floor ({p} % of the sampled length is above it, in {h} holes).", seen) // TASKS.csv #5576
    : because("cutoff", "Cut-off {c}: where these grades split best into a low background and a higher group ({p} % of the sampled length is above it, in {h} holes).", seen));
  if (floor) notes.push(say("{p} % of the samples are on the detection floor ({f}): the cut-off is read from the rest.", { p: fmtNum(100 * floor.share, { maximumFractionDigits: 0 }), f: `${fmtNum(floor.floor, { maximumSignificantDigits: 3 })} ${unit}`.trim() }));
  const edge = edgeSharpness(pts, cutoff), sharp = edge.sharp && (onFloor || split.clear); // #5542 — a sharp-edged body
  if (sharp) notes.push(onFloor ? say("Sharp edges: check this shell against the holes.") : say("Sharp edges: this shell is likely too large.")); // the interpolated grade fades out past the edge; cut at the body's own lower edge the shell can be too small too
  if (!split.clear && !onFloor) notes.push(say("The grades do not split clearly into two groups: check this cut-off against your geology, or choose one yourself."));

  // #3922 — the drill spacing of the holes that carry grades
  const graded = new Set(pts.map((s) => s.hole_id));
  const { spacing } = siteSpacing(collars.filter((c) => graded.has(c?.hole_id)));
  const placedAll = pts.filter((p) => fin(p.x) && fin(p.y) && fin(p.z)).sort(byHoleDepth), placed = thin(placedAll); // #5073 — the same rows whatever the input order
  if (!(spacing > 0) || placed.length < 2) {
    reasons.push(because("cells", "Cells {c} x {c} m and a {r} m search: GeoStrix's standard grade-shell settings, because your data didn't give a clear drill spacing (fewer than three drill sites with grades). Change them in the grade shell pane.", { c: NUMERIC_CELL_DEFAULT, r: GRADE_SHELL_SEARCH_DEFAULT }));
    return autoResult({ cutoff, sharp, cellSize: NUMERIC_CELL_DEFAULT, searchRadius: GRADE_SHELL_SEARCH_DEFAULT, fromData: false, spacing: null, blocks: null, areas: null, refit: false, shareAbove, holesAbove }, reasons, notes, problems);
  }
  // #4204 — the spacing between holes as the samples see it, when it is the smaller; the drilled ground's own size as a guard
  const ext = drilledExtent(placed), gap = sampleGap(placed), between = fin(gap) && gap < spacing ? gap : spacing;
  const searchRadius = searchStep(Math.min(SEARCH_SPACINGS * between, Math.max(ext.dims[2], between)));
  const across = ext.dims[1] / MIN_CELLS_ACROSS, bySpacing = CELL_SHARE * between, held = between < spacing || across < bySpacing;
  const want = cellStep(Math.max(2 * ext.sampleM, Math.min(bySpacing, across))); // rounded down, it stays above a quarter of the spacing
  let cellSize = want, grid = shellBlocks(placed, cutoff, { cell: cellSize, search: searchRadius, padM, tight });
  // over the budget: the cells grow until the blocks fit (a cube-root guess, then a step at a time)
  for (let k = 0; k < 60 && grid.blocks > budget; k++) {
    const guess = cellStep(cellSize * Math.cbrt(grid.blocks / budget));
    cellSize = guess > cellSize ? guess : stepUp(cellSize);
    grid = shellBlocks(placed, cutoff, { cell: cellSize, search: searchRadius, padM, tight });
  }
  // TASKS.csv #5521 — a body thinner than two of those cells: cells from its thickness, across the plane it lies in; under a trend one cube in its frame (#5544)
  const thinCells = !tight ? null : trend?.ratios ? thinTrendCell(placed, cutoff, trend, { cellM: cellSize, runPoints: placedAll, maxBlocks: Math.min(THIN_MAX_BLOCKS, budget), blocksOf: (c) => shellBlocks(placed, cutoff, { cell: c, search: searchRadius, padM }).blocks }) : !trend ? thinBodyCells(placed, cutoff, { cellM: cellSize, spacingM: between, searchM: searchRadius, runPoints: placedAll, groups: areasOf(placed, searchRadius, padM), maxBlocks: Math.min(THIN_MAX_BLOCKS, budget), blocksOf: (c, h) => shellBlocks(placed, cutoff, { cell: c, height: h, search: searchRadius, padM }).blocks }) : null;
  if (thinCells) { cellSize = thinCells.cell; grid = shellBlocks(placed, cutoff, { cell: cellSize, height: thinCells.cellHeight, search: searchRadius, padM }); }
  const refit = cellSize > want;
  if (thinCells && !refit) reasons.push(because("cellSize", "Cells {c} m: the body above the cut-off is about {t} m thick.", { c: thinCells.cellHeight ? `${metres(cellSize)} x ${metres(cellSize)} x ${metres(thinCells.cellHeight)}` : trendCellM(trend, cellSize).map((v) => metres(Math.round(v * 10) / 10)).join(" x "), t: metres(thinCells.thickM) }));
  else if (refit) reasons.push(because("cellSize", "Cells {c} x {c} m: half your {s} m drill spacing ({w} m) would need more blocks than the {b}-block budget here, so the cells are the finest that fit.", { c: metres(cellSize), s: metres(spacing), w: metres(want), b: fmtNum(budget) }));
  else if (held) reasons.push(because("cellSize", "Cells {c} x {c} m: about half the {g} m between samples of neighbouring holes.", { c: metres(cellSize), g: metres(between), s: metres(spacing) })); // #4204
  else reasons.push(because("cellSize", "Cells {c} x {c} m: about half your {s} m drill spacing.", { c: metres(cellSize), s: metres(spacing) }));
  reasons.push(because("searchRadius", "Search {r} m: about three drill spacings, so each block reaches the holes round it.", { r: metres(searchRadius) }));
  if (tight && grid.blocks < 0.95 * grid.drilledBlocks) reasons.push(grid.areas === 1
    ? because("box", "The grid covers only the ground within the search of the grades above the cut-off: {n} blocks in one area, not the {d} the drilled ground would need.", { n: fmtNum(grid.blocks), d: fmtNum(grid.drilledBlocks) })
    : because("box", "The grid covers only the ground within the search of the grades above the cut-off: {n} blocks in {a} areas, not the {d} the drilled ground would need.", { n: fmtNum(grid.blocks), a: grid.areas, d: fmtNum(grid.drilledBlocks) }));
  return autoResult({ cutoff, sharp, cellSize, ...(thinCells?.cellHeight ? { cellHeight: thinCells.cellHeight } : {}), searchRadius, fromData: true, spacing, blocks: grid.blocks, areas: grid.areas, refit, shareAbove, holesAbove }, reasons, notes, problems);
}
