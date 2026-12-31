// TASKS.csv #117 — grade estimation into block models. Micromine-specialist AND Leapfrog-specialist
// audits both independently flagged this as the top gap: GeoStrix could import/display someone else's
// pre-built block model (voxel.js) but had no in-app engine to populate one FROM composited assays —
// the actual "resource estimation" step. Depends on downhole compositing (#118, implemented alongside
// this) as its input: estimation should run on regularized composites, not raw variable-length sample
// intervals, exactly like every real workflow (Micromine/Leapfrog/Datamine) does it.
//
// Originally two methods — nearest-neighbour and inverse-distance weighting — and NOT ordinary kriging (now added,
// #709: see the end of this note). Kriging needs a fitted variogram model (nugget/sill/range from an experimental
// variogram the user would build and fit interactively) as a genuine prerequisite step, not just a
// harder formula substituted in the same loop; shipping a kriging button without that would produce
// numbers that look like a real estimate but aren't backed by one, which is worse than not having the
// button. NN/IDW are complete, defensible estimation methods in their own right (IDW in particular is
// still routinely used for early-stage/scoping estimates). The variogram-modelling UI now exists (#147, the Variogram
// tool fits nugget / sill / range); TASKS.csv #709 adds ordinary kriging with it (method "ok", okEstimate below):
// point kriging at the block centre with the nearest maxSamples composites, the kriging variance reported per block.
import { worldReach, verticalReach, gridShape, segmentReach, compositesToSegments, segmentReachOnHeights } from "./blockReach.js"; // segmentReach, compositesToSegments: #2694 // TASKS.csv #1416
import { makePointIndex } from "./nearestIndex.js"; // TASKS.csv #2596
import { buildMeshQuery, isPointInsideMesh } from "./meshQuery.js"; // TASKS.csv #3784 — the blocks whose metal is credited
import { MAX_BLOCKS, MAX_BLOCK_BUDGET, SUPPORT_COLORS, ESTIMATION_METHODS } from "./estimationMeta.js"; // #552; budget: #625
import { padRuleM, padSites } from "./holeSpacing.js"; // TASKS.csv #4293 — the one drill-site pad rule
export { MAX_BLOCKS, SUPPORT_COLORS, ESTIMATION_METHODS };
import { pointOnTrace } from "./desurvey.js";
import { experimentalVariogram, fitVariogramModel, suggestLagDistance, suggestBetweenHoleLag, variogramModelValue, variogramStationarity } from "./variogram.js"; // #709; #1027
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { crossValStats } from "./crossValRows.js"; // TASKS.csv #4963
import { fitDrift, driftTermsOf } from "./drift.js"; // TASKS.csv #4964
import { samplesTouchBlock, blockHalfEdges } from "./samplesRound.js"; // TASKS.csv #6135
import { surfaceFrame, surfaceReachMask, farthestAlong, ACROSS } from "./surfaceFrame.js"; // TASKS.csv #5990 — distances along a surface
import { surfaceThroughOre } from "./oreSurface.js"; // #5990 — the hole-out check makes a made surface again

// Squared distance below which a query point counts as sitting ON a sample: every non-nearest-neighbour
// method here is an EXACT interpolator, i.e. it must return the sample's own value at the sample's
// position rather than a weighted average that happens to be near it.
const EXACT_D2 = 1e-6;

// Turn composited (or raw) downhole intervals into world-space sample points {x,y,z,value,hole_id,from,to}
// by desurveying each hole once and interpolating each interval's midpoint depth along the trace.
// Composites/intervals whose hole has no collar, or whose midpoint falls outside the hole's traced
// range, are skipped (not enough information to place them in 3D) — the caller is told how many were
// dropped (`dropped`, of which `beyondTrace` were deeper than the trace) so that isn't a silent gap.
// TASKS.csv #571 — "outside the traced range" was not actually checked: pointOnTrace clamps a depth past the
// end of the trace onto the trace's last point, so a sample deeper than the hole's length (a typo, a wrong
// hole, a hole with no length whose trace stops at its last survey) was stacked at the bottom of the hole.
// `method` (TASKS.csv #135) is the project's selected desurvey method, forwarded verbatim to the
// injected desurveyHole — estimation samples MUST sit on the same trace the 3D view draws, or an
// isosurface silently stops lining up with the holes that produced it. Omitting it falls back to
// minimum curvature inside desurveyHole, i.e. the pre-#135 behaviour.
// TASKS.csv #2694 — the blocks any composite reaches, counted on its composites' runs (segments) rather than one sphere per composite:
// the same mask (widened by a tolerance of an eighth of the smallest cell, so it never leaves out a reached block) at a fraction of the
// work on long, densely composited holes. The noReach comparison (#1416) still gives the same estimates.
function reachOfComposites(points, bounds, cell, searchRadius, trend, heights = null, surface = null) {
  if (surface) return surfaceReachMask(points, bounds, cell, searchRadius, frameOf(surface)); // #5990
  const R = worldReach(searchRadius, trend), rz = verticalReach(searchRadius, trend); // #2418
  const c = cell && typeof cell === "object" ? cell : { dx: cell, dy: cell, dz: cell };
  const tol = Math.max(0, Math.min(c.dx, c.dy, c.dz) / 8);
  // TASKS.csv #2696 — under a structural trend, the search's own (tilted) ellipsoid, not the sphere of its major semi-axis
  const metric = trend?.basis && trend?.scales ? { basis: trend.basis, scales: trend.scales } : null;
  if (heights) return segmentReachOnHeights(compositesToSegments(points.map(onLevel), tol), bounds, cell, R, heights.level, { margin: tol, rz }); // #5543
  return segmentReach(compositesToSegments(points, tol), bounds, cell, R, { margin: tol, rz, metric });
}

export function samplePointsFromIntervals(intervals, collars, survey, desurveyHole, method) {
  // TASKS.csv #5054 — ids compared as text: geoML sends "7" while a collar read as a number kept 7, the lookup missed, and the clip lost its support
  const collarById = new Map(collars.map((c) => [String(c.hole_id), c]));
  const surveyByHole = new Map();
  survey.forEach((s) => { const k = String(s.hole_id); if (!surveyByHole.has(k)) surveyByHole.set(k, []); surveyByHole.get(k).push(s); });
  const traceCache = new Map();

  const points = [];
  let dropped = 0;
  let clamped = 0; // TASKS.csv #270 (LOW-4)
  let beyondTrace = 0; // TASKS.csv #571
  intervals.forEach((iv) => {
    if (iv.from == null || iv.to == null || iv.avgGrade == null) { dropped++; return; }
    const hk = String(iv.hole_id);
    if (!traceCache.has(hk)) {
      const collar = collarById.get(hk);
      traceCache.set(hk, collar ? desurveyHole(collar, surveyByHole.get(hk) || [], method) : null);
    }
    const trace = traceCache.get(hk);
    if (!trace || !trace.length) { dropped++; return; }
    const mid = (iv.from + iv.to) / 2;
    if (mid > trace[trace.length - 1].md + 0.01 || mid < trace[0].md - 0.01) { dropped++; beyondTrace++; return; } // #571
    const p = pointOnTrace(trace, mid);
    if (!p) { dropped++; return; }
    // TASKS.csv #270 (LOW-4) — a negative grade is a data error (validateAssays already flags them as
    // a QC issue), never a real concentration. Letting one through drags an IDW average below zero and
    // moves the isosurface's cutoff boundary, so clamp at zero here — the single place every estimation
    // entry point funnels through — and report the count so the clamping is visible, not silent.
    let value = iv.avgGrade;
    if (value < 0) { value = 0; clamped++; }
    // TASKS.csv #262 — carry length/coverage through so makeCellEstimator can length-weight. A 0.2 m
    // domain-break residual composite must NOT influence a block as much as a full 2.0 m composite.
    const length = iv.length != null ? iv.length : (iv.to - iv.from);
    points.push({
      x: p.x, y: p.y, z: p.z, value, hole_id: iv.hole_id, from: iv.from, to: iv.to,
      length: Number.isFinite(length) && length > 0 ? length : null,
      coverage: iv.coverage != null ? iv.coverage : null,
      domain: iv.domain != null ? iv.domain : null, // TASKS.csv #260 — kept for domain-restricted search
    });
  });
  return { points, dropped, clamped, beyondTrace };
}


// Estimate grade into a regular block grid from `samplePoints`. Returns { cells, blocksEstimated,
// blocksSkipped } where cells are {x,y,z (center), dx,dy,dz, value, nSamples} ready to hand straight
// to store.jsx's addVoxelModel — same cell shape voxel.js's importers already produce, so the result
// renders through the exact same voxel viewer with no separate code path. A block with fewer than
// `minSamples` points inside its search radius gets NO cell at all (rather than an extrapolated/zero
// value) — an empty region of the grid should read as "not estimated", not "estimated at zero grade".
// TASKS.csv #650 — a structural trend turns the spherical search into an ellipsoid: samples and each query point
// are expressed in the trend's own axes and scaled (opts.trend = { basis: { major, semiMajor, minor }, scales }, from
// lib/trend.js trendBasis + trendSearchScales: major 1, so the search radius is the major semi-axis and the
// others are radius x int / max and radius x min / max). Distances, and therefore the neighbour search, the
// IDW weights and the MLS fit, all happen in that frame; blocks stay on their real grid.
function trendFrame(trend, center) {
  if (!trend?.basis || !trend?.scales) return null;
  const { major: a, semiMajor: b, minor: c } = trend.basis, s = trend.scales;
  return (x, y, z) => {
    const dx = x - center.x, dy = y - center.y, dz = z - center.z;
    return [(dx * a.x + dy * a.y + dz * a.z) * s.major, (dx * b.x + dy * b.y + dz * b.z) * s.semiMajor, (dx * c.x + dy * c.y + dz * c.z) * s.minor];
  };
}
// TASKS.csv #4852 — the radius that means 'no limit': the farthest any sample lies from any corner of the grid, measured in the search frame (a trend
// stretches distances, so the grid's own diagonal left out samples inside the grid). pointSets: the run's points and its members'.
export function unlimitedReach(pointSets, bounds, trend = null, surface = null) {
  if (surface) return farthestAlong(pointSets, bounds, frameOf(surface)); // #5990
  const mid = { x: (bounds.xmin + bounds.xmax) / 2, y: (bounds.ymin + bounds.ymax) / 2, z: (bounds.zmin + bounds.zmax) / 2 };
  const f = trendFrame(trend, mid) || ((x, y, z) => [x, y, z]);
  const corners = [];
  for (const x of [bounds.xmin, bounds.xmax]) for (const y of [bounds.ymin, bounds.ymax]) for (const z of [bounds.zmin, bounds.zmax]) corners.push(f(x, y, z));
  let far2 = 0;
  for (const set of pointSets) for (const p of set) {
    const [x, y, z] = f(p.x, p.y, p.z);
    for (const c of corners) { const d2 = (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2; if (d2 > far2) far2 = d2; }
  }
  return Math.sqrt(far2) * 1.001 + 1e-6;
}
// TASKS.csv #709 — the variogram ordinary kriging uses: the one given (nugget, sill, range), or one fitted to these
// composites (omnidirectional). `pts` are already in the search frame (after a trend's warp), so a fitted range is the
// range along the trend's major axis. TASKS.csv #1027 — the lag is a quarter of the median spacing BETWEEN holes, 24 lags
// (out to 6x that spacing). It was the nearest composite on a stride subsample, a multiple of the downhole spacing: 2 m
// with 6 Harry holes and 12 m with 37, fitted ranges of 19 m and 78 m for the same element. On Harry's 24 and 37 holes
// this rule fits Au 61 / 72 m and Cu 142 / 73 m (a fixed 25 m lag: 59 / 77 and 189 / 80); a full-spacing lag put the
// whole sill in the first bin (pure nugget). betweenHoleM is returned for the run summary's warning.
// TASKS.csv #3273 (Galore Creek review) — the run-time fit kriged 11,308 blocks on 'r² 0.17' and said 'weak' only afterwards. Under this
// r² (the Variogram tool's own 'Weak fit' threshold, #1742) a run that passes askOnWeakFit stops before kriging, with the fit on the error.
export const WEAK_FIT_R2 = 0.5;
// TASKS.csv #4111 — a Gaussian variogram with no nugget makes the kriging system singular (every block fell back to IDW² on synthetic holes:
// another method, said only as a count) and with a tiny one gives strong negative weights (#4109): its nugget is at least this share of the sill
export const GAUSSIAN_MIN_NUGGET = 0.01;
const gaussianFloor = (vg) => (vg.model === "gaussian" && !(vg.nugget >= GAUSSIAN_MIN_NUGGET * vg.sill) ? { ...vg, nugget: GAUSSIAN_MIN_NUGGET * vg.sill, nuggetRaisedFrom: vg.nugget } : vg);
function resolveVariogram(pts, given, cellSize) {
  const v = given || {};
  const model = pts[0]?.s4 !== undefined ? "exponential" /* #5990: distances along a surface are four numbers, and a spherical or Gaussian model is not used there */ : v.model || "spherical";
  const between = suggestBetweenHoleLag(pts);
  const betweenHoleM = between != null ? +between.toFixed(1) : null;
  if ([v.nugget, v.sill, v.range].every((x) => Number.isFinite(x)) && v.sill > 0 && v.range > 0) return gaussianFloor({ model, nugget: Math.min(Math.max(0, v.nugget), v.sill), sill: v.sill, range: v.range, fitted: false, betweenHoleM }); // #4111
  const lag = (between ? between / 4 : suggestLagDistance(pts)) || cellSize?.dx || 10;
  const ev = experimentalVariogram(pts, { lagDistance: lag, nLags: between ? 24 : 12 });
  const fit = fitVariogramModel(ev.bins, { model });
  if (!fit || !(fit.sill > 0) || !(fit.range > 0)) throw new Error(tr("Enter the nugget, sill and range, or choose them with the Variogram tool: these composites give no range (too few pairs, or pure nugget)."));
  let nugget = Math.min(Math.max(0, fit.nugget), fit.sill), nuggetFrom = null;
  // TASKS.csv #1572 (review #1497, Lawyers) — the omnidirectional fit runs on a stride subsample whose closest pairs sit several
  // composites apart (16 m on Lawyers, 50,653 composites / 6,000), so its nugget is read off lags that hold no short pair.
  // The downhole variogram over EVERY composite sees the composite-length lags; its nugget-to-sill ratio is carried onto the
  // omnidirectional sill when the subsample's first pair lag lies beyond the downhole spacing.
  const dhLag = suggestLagDistance(pts);
  if (ev.subsampled && dhLag > 0 && ev.firstPairLag != null && ev.firstPairLag > 1.5 * dhLag) {
    const dv = experimentalVariogram(pts, { lagDistance: dhLag, nLags: 12, holeMode: "downhole" });
    const df = dv.nPairsUsed >= 30 ? fitVariogramModel(dv.bins, { model }) : null;
    if (df && df.sill > 0) { const ratio = Math.min(1, Math.max(0, df.nugget / df.sill)); nugget = ratio * fit.sill; nuggetFrom = { ratio: +ratio.toFixed(3), lagM: +dhLag.toFixed(2), pairs: dv.nPairsUsed, firstPairLagM: +ev.firstPairLag.toFixed(1) }; }
  }
  const st = variogramStationarity(ev, fit); // #1576 — no sill, or a range past the measured lags
  // TASKS.csv #1742 (review #1645, Copley) — the auto fit's quality goes with it: Cu spherical 886 m at 51 % nugget, Au pure nugget, and no r² said
  return gaussianFloor({ model, nugget, sill: fit.sill, range: fit.range, fitted: true, rSquared: Number.isFinite(fit.rSquared) ? +fit.rSquared.toFixed(3) : null, lagM: +lag.toFixed(2), betweenHoleM, nuggetFrom, stationarity: { noSill: st.noSill, rising: st.rising, endRatio: st.endRatio != null ? +st.endRatio.toFixed(2) : null, rangeBeyond: st.rangeBeyond, reliableLagM: st.reliableLagM != null ? +st.reliableLagM.toFixed(1) : null } }); // #4111
}

// TASKS.csv #5543 — opts.heights: heights measured from the ground or a surface. { level: its elevation per block column, x fastest, NaN where it has none };
// each sample carries its own in `level` (lib/estimationHeights.js, the same function for both). The search runs on z - level, then in the trend's frame;
// q gives null where a block has no height.
const onLevel = (p) => ({ ...p, z: p.z - p.level });
function withHeights(samplePoints, opts) {
  const { bounds, cellSize: c, heights, ...rest } = opts, { nx, ny, dx, dy } = gridShape(bounds, c), L = heights.level;
  if (L?.length !== nx * ny) throw new Error("heights: not one per column of this block grid"); // a caller's mistake, never a user's
  const t = withTrend(samplePoints.map(onLevel), rest), f = t.q || ((x, y, z) => [x, y, z]);
  const at = (x, y) => { const i = Math.floor((x - bounds.xmin) / dx), j = Math.floor((y - bounds.ymin) / dy); return i >= 0 && j >= 0 && i < nx && j < ny ? L[i + nx * j] : NaN; };
  return { pts: t.pts.map((p, i) => ({ ...p, wx: samplePoints[i].x, wy: samplePoints[i].y, wz: samplePoints[i].z })), q: (x, y, z, s = at(x, y)) => (Number.isFinite(s) ? f(x, y, z - s) : null) };
}
// TASKS.csv #5990 (Matt, 2026-12-28) — opts.surface: { vertices, indices, across }: distances along a surface (lib/surfaceFrame.js). A point is four numbers there: x, y, z take the
// first three, `s4` the fourth, and a distance adds its square. Without a surface no point has an s4 and every distance is worked out as before, to the last digit.
const frames = new WeakMap();
const frameOf = (surface) => { if (!frames.has(surface)) frames.set(surface, surfaceFrame(surface, { across: surface.across })); return frames.get(surface); };
function withSurface(samplePoints, opts) {
  const f = frameOf(opts.surface);
  if (!f) return { pts: samplePoints, q: null };
  return { pts: samplePoints.map((p) => { const [x, y, z, s4] = f(p.x, p.y, p.z); return { ...p, x, y, z, s4, wx: p.x, wy: p.y, wz: p.z }; }), q: f };
}
// TASKS.csv #6135 — a block's half edges in the frame the search works in
function halfEdgesOf(tw, opts, cell) { const p = tw.pts[0]; return blockHalfEdges(cell, tw.q, p && [p.wx ?? p.x, p.wy ?? p.y, p.wz ?? p.z], opts.surface ? opts.surface.across || ACROSS : 0); }
// the estimator asked at a real position: through the search frame, the real position kept for the drift (#4964)
function askAt(tw, est0) {
  if (!tw.q) return est0;
  return (x, y, z, level) => { const c = tw.q(x, y, z, level); return c ? est0(c[0], c[1], c[2], x, y, z, c[3]) : null; }; // null: no height there (#5543); c[3]: #5990
}
function withTrend(samplePoints, opts) {
  if (opts.surface && samplePoints.length) return withSurface(samplePoints, opts); // #5990 — in place of a trend and of heights
  if (opts.heights && samplePoints.length) return withHeights(samplePoints, opts); // #5543
  if (!opts.trend || !samplePoints.length) return { pts: samplePoints, q: null };
  const n = samplePoints.length;
  const center = samplePoints.reduce((m, p) => ({ x: m.x + p.x / n, y: m.y + p.y / n, z: m.z + p.z / n }), { x: 0, y: 0, z: 0 });
  const f = trendFrame(opts.trend, center);
  if (!f) return { pts: samplePoints, q: null };
  // wx/wy/wz: the real position, so a distance reported in metres (nearestSampleM, #710) is measured in metres
  return { pts: samplePoints.map((p) => { const [x, y, z] = f(p.x, p.y, p.z); return { ...p, x, y, z, wx: p.x, wy: p.y, wz: p.z }; }), q: f };
}

// TASKS.csv #3938 (#3791's leftover: Estimation's time left read 'about 10 s' with 45 s to go, then climbed) — the run's progress was the share
// of z-slices done, and the blocks within reach crowd into the middle slices: the near-empty top slices went by first and the run looked fast.
// The share done is now the share of the blocks WITHIN REACH done (the work), slice by slice. mask: the reach mask (nx * ny * nz, x fastest);
// -> a Float64Array of the cumulative share after each z-slice, or null (no mask, or nothing in reach: the slices' share, as before). Pure.
export function reachProgress(mask, nx, ny, nz) {
  if (!mask || !(nx > 0 && ny > 0 && nz > 0)) return null;
  const per = nx * ny, out = new Float64Array(nz);
  let cum = 0;
  for (let iz = 0; iz < nz; iz++) { const a = iz * per, b = Math.min(mask.length, a + per); for (let i = a; i < b; i++) if (mask[i]) cum++; out[iz] = cum; }
  if (!cum) return null;
  for (let iz = 0; iz < nz; iz++) out[iz] /= cum;
  return out;
}

// TASKS.csv #4112 — the kriging counts, one shape for the block model (estimateBlockModel) and the Grade shell's grid (estimateDenseGrid): the
// shell path returned none, so a shell kriged with negative weights, clamps or IDW fallbacks said none of it. clampedLow: #4110 (was
// clampedNegative, #1412: the floor is now the poorest sample used, not zero); clampedHigh: #4108; beyondRange: #1027
export const newOkCounts = () => ({ kriged: 0, exact: 0, negativeWeights: 0, fallbackIdw: 0, beyondRange: 0, clampedLow: 0, clampedHigh: 0 }); // driftHeld (#4964): only in a run with a drift, below
export function countOk(okCounts, r) {
  if (!okCounts || !r?.okMode) return;
  okCounts[r.okMode]++;
  if (r.okNeg) okCounts.negativeWeights++;
  if (r.okFar) okCounts.beyondRange++;
  if (r.okLow) okCounts.clampedLow++;
  if (r.okHigh) okCounts.clampedHigh++;
  if (r.okResidual) okCounts.residualHeld = (okCounts.residualHeld || 0) + 1; // #6052 — likewise
  if (r.okDriftHeld) okCounts.driftHeld = (okCounts.driftHeld || 0) + 1; // #4964 — the key only when a drift was held
}
// TASKS.csv #6055 with #5990 — opts.leaveOut: the estimate without that hole. A surface GeoStrix drew through every hole's ore (surface.made) is drawn again without it, as in the hole-out
// check; surfaceMade: "again", or "whole" when it could not be. Any other surface stays
function estimateWithout(points, { leaveOut, ...opts }) {
  const w = surfaceWithout(points, opts), surface = w?.of ? w.of(leaveOut) : opts.surface;
  return { ...estimateBlockModel(points.filter((p) => p.hole_id !== leaveOut), { ...opts, surface }), ...(w ? { surfaceMade: w.of && !w.kept ? "again" : "whole" } : {}) };
}
export function estimateBlockModel(samplePoints, opts) {
  if (opts.leaveOut != null) return estimateWithout(samplePoints, opts);
  const { bounds, cellSize, method = "idw2", searchRadius = null, minSamples = 1, maxSamples = 16, minHoles = 1, maxPerHole = 0, lengthWeight = true, restrictToDomain = false, noCodeAsDomain = false } = opts; // noCodeAsDomain: #2541
  // TASKS.csv #1416 — the blocks any composite can reach (lib/blockReach.js): the budget counts them, the loop skips the rest
  // (opts.noReach: the whole box, for the tests that hold the two equal)
  const reachInfo = opts.noReach ? null : reachOfComposites(samplePoints, bounds, cellSize, searchRadius, opts.trend, opts.heights, opts.surface); // #2694; heights: #5543; surface: #5990
  const { dx, dy, dz, nx, ny, nz, totalBlocks } = gridDims(bounds, cellSize, opts.maxBlocks, reachInfo); // maxBlocks: #626
  // TASKS.csv #6055 — opts.only: just these blocks (their numbers, ix + nx * (iy + ny * iz)), each estimated as in the whole run
  const reachMask = reachInfo?.mask || null, mask = opts.only ? onlyMask(opts.only, reachMask, nx * ny * nz) : reachMask;
  if (!samplePoints.length) return { cells: [], blocksEstimated: 0, blocksSkipped: totalBlocks, singleHoleCells: 0 };
  const doneAfter = opts.onProgress ? reachProgress(mask, nx, ny, nz) : null; // #3938 — the blocks within reach done, not the slices
  // TASKS.csv #3163 (split from #3014) — a set's members on the same sample points as this run: opts.members = { values: [per member, a value per
  // sample point, in samplePoints' order], unsampled: [per member, its unsampled drill points, or null] }. Each block then also gives every
  // member's value from the SAME search and weights (nearest-neighbour, IDW, MLS; not kriging, whose weights come from each member's own
  // variogram), and each member's near-unsampled flag from its own unsampled points: one search for N elements instead of N searches.
  // Columns only (the worker's form): columns.mv[m], columns.nu[m].
  const mem = opts.members?.values?.length && method !== "ok" && opts.columns ? opts.members : null;
  if (mem) samplePoints = samplePoints.map((p, i) => ({ ...p, _mi: i }));
  // TASKS.csv #3784 — opts.carry: each sample's share of the metal the estimate puts in the blocks (lib/metalCarriers.js), in samplePoints' order;
  // opts.carryInside ({ positions, indices }): only the blocks inside that solid are credited (the dialog keeps those)
  // TASKS.csv #6055 — opts.byHole: instead, block by block, each hole's part of that metal: byHole { holes, start, hole, part }, in the blocks' order
  const carry = opts.carry || opts.byHole ? new Float64Array(samplePoints.length) : null, holeParts = opts.byHole ? { holes: [], at: new Map(), start: [0], hole: [], part: [] } : null;
  if (carry) samplePoints = samplePoints.map((p, i) => ({ ...p, _ck: i }));
  // TASKS.csv #6096 — each member's samples credited with the member's own metal (its values, this search's weights): memberCarry, one array per member
  const memberCarry = opts.carry && mem ? mem.values.map(() => new Float64Array(samplePoints.length)) : null;
  const carryQ = carry && opts.carryInside?.positions?.length ? buildMeshQuery(opts.carryInside.positions, opts.carryInside.indices) : null;
  const carryState = { open: true };

  // TASKS.csv #709 — kriging needs a variogram (resolveVariogram), in the same frame the search works in
  // TASKS.csv #4964 — kriging with a drift: the least-squares drift through the composites (real coordinates) comes off their values here, the
  // variogram (given, or fitted below) is the residuals', and the drift is added back at each block, held at the composites' range along each term
  const dr = method === "ok" ? driftModel(samplePoints, opts.drift, opts) : null; // opts: by domain, #6052
  if (dr) samplePoints = dr.points;
  const tw0 = method === "ok" ? withTrend(samplePoints, opts) : null;
  const variogram = method === "ok" ? resolveVariogram(tw0.pts, opts.variogram, cellSize) : null;
  if (variogram?.fitted && opts.askOnWeakFit && variogram.rSquared != null && variogram.rSquared < WEAK_FIT_R2) throw Object.assign(new Error(tr("The automatic variogram fit is weak.")), { weakFit: variogram }); // #3273
  const estOpts = { ...(dr ? { driftAt: dr.at } : {}) /* #4964 */, method, searchRadius, minSamples, maxSamples, minHoles, maxPerHole, lengthWeight, restrictToDomain, noCodeAsDomain, highGrade: opts.highGrade || null /* #3816 */, variogram, supportRef: opts.supportRef, materialHoles: !!opts.materialHoles, nearHoleM: Math.max(dx, dy, dz), ...(opts.holeBracket === false ? { holeBracket: false } : {}) }; // holeBracket: #3275 (false: the samples-used class, for comparison) // supportRef: #1411; materialHoles: #1573; nearHoleM: #3255
  // TASKS.csv #91/#92 — support classification is opt-in and OFF by default: it widens the neighbour
  // search and adds per-cell work, so it must never be paid for by a caller that didn't ask. `bracketTol`
  // is half a cell, so bracketing has to be real at the scale the block model is drawn at.
  const tw = tw0 || withTrend(samplePoints, opts); // #650
  const est0 = makeCellEstimator(tw.pts, { ...estOpts, carry, carryState /* #3784 */, support: !!opts.support, bracketTol: Math.min(dx, dy, dz) / 2, blockHalf: opts.support ? halfEdgesOf(tw, opts, { dx, dy, dz }) : null /* #6135 */, zRange: true, usedPoints: !!opts.unsampledPoints?.length || !!mem?.unsampled?.some((u) => u?.length), logShare: !!opts.logShare, creditedPoints: !!holeParts, ...(mem ? { memberValues: mem.values, memberCarry } : {}) }); // zRange: #2417; usedPoints: #2596, #2721; memberValues: #3163
  const est = askAt(tw, est0); // the real position too: #4964
  const wantSupport = !!opts.support;
  // TASKS.csv #2417 / #2542 — a block whose whole height lies above (1) or below (2) every sample informing it: the estimate carried
  // grade up or down the holes into metres no sample of them reaches (unsampled core, the top of selectively sampled aircore)
  const beyondOf = (r, cz) => (r.zHi == null ? 0 : cz - dz / 2 > r.zHi ? 1 : cz + dz / 2 < r.zLo ? 2 : 0);
  const beyondCounts = { above: 0, below: 0 };
  // TASKS.csv #2596 (review #2486, WA lithium: a third of the pit-grade blocks) — opts.unsampledPoints: drilled metres with no sample of the
  // element (points along the holes). A block is flagged when one of them is nearer to it than its nearest sample: the grade was carried
  // across drilling that was never sampled (unknown, not barren). Real (unwarped) distances; off when no such points are given.
  const unsIdx = opts.unsampledPoints?.length ? makePointIndex(opts.unsampledPoints, Math.max(5, 2 * Math.max(dx, dy, dz))) : null;
  // the nearest sample is the nearest of those informing the block (real positions: wx under a trend), so no second search
  const nearUnsampledOf = (r, cx, cy, cz, idx = unsIdx) => { // idx: #3163 — a member's own unsampled points
    if (!idx || !r.used?.length) return 0;
    let dS = Infinity;
    for (const u of r.used) { const p = u.p, d = Math.hypot((p.wx ?? p.x) - cx, (p.wy ?? p.y) - cy, (p.wz ?? p.z) - cz); if (d < dS) dS = d; }
    return idx.anyWithin(cx, cy, cz, dS) ? 1 : 0;
  };
  const memUns = mem ? mem.values.map((_, m) => (mem.unsampled?.[m]?.length ? makePointIndex(mem.unsampled[m], Math.max(5, 2 * Math.max(dx, dy, dz))) : null)) : null; // #3163
  let nearUnsampledBlocks = 0, conflictBlocks = 0; // conflictBlocks: #4704
  // TASKS.csv #2721 — opts.logShare: the points carry logFrac (the share of their metres filled from a picked log); a block's share of its
  // value from the log is the share its informing samples' weights give it: exact for NN, IDW and a block on a sample; for kriging the positive
  // weights, and for the local trend (MLS) IDW2's, are an approximation
  const logShareOf = (r) => r.logShare || 0; // #4854 — worked out beside the value, from the same weights
  // TASKS.csv #710 — under a trend the search distance is in the trend's scaled frame (30 m across the minor axis of
  // a 3:2:1 trend reads 90); the support index rightly uses it (how far inside the search ellipsoid), but the value
  // saved as nearestSampleM must be metres, from the sample's real position to the block centre.
  const nearestM = (s, cx, cy, cz) => (tw.q && s.nearestPoint?.wx != null ? Math.hypot(s.nearestPoint.wx - cx, s.nearestPoint.wy - cy, s.nearestPoint.wz - cz) : s.nearest);
  // TASKS.csv #661 — opts.columns: write typed columns (the worker transfers them) instead of one object per block
  const asColumns = !!opts.columns;
  const cells = asColumns ? null : [];
  let n = 0;
  const cap = asColumns ? (opts.only ? opts.only.length : mask ? reachInfo.reach : totalBlocks) : 0; // #1416 — sized to the reachable blocks
  const col = asColumns ? {
    x: new Float64Array(cap), y: new Float64Array(cap), z: new Float64Array(cap), value: new Float64Array(cap),
    nSamples: new Uint16Array(cap), nHoles: new Uint16Array(cap), holeShare: new Float64Array(cap).fill(NaN), // holeShare: #1617 (Float64: the cells built from columns equal the object cells)
    ...(wantSupport ? { support: new Uint8Array(cap).fill(255), supportIndex: new Float64Array(cap), nearestSampleM: new Float64Array(cap), oneSided: new Uint8Array(cap) /* #4231 */ } : {}),
    ...(method === "ok" ? { kv: new Float64Array(cap) } : {}), // #709 — kriging variance
    beyond: new Uint8Array(cap), // #2417
    ...(opts.unsampledPoints?.length ? { nearUnsampled: new Uint8Array(cap) } : {}), // #2596
    ...(opts.logShare ? { fromLog: new Float32Array(cap) } : {}), // #2721
    ...(restrictToDomain ? { domainCode: new Int32Array(cap).fill(-1) } : {}), // #3014 — an index into domainNames, -1 = no code
  } : null;
  const mv = mem ? mem.values.map(() => new Float64Array(cap)) : null, mnu = mem ? memUns.map((ix) => (ix ? new Uint8Array(cap) : null)) : null; // #3163
  const domainNames = [], domainIdx = new Map(); // #3014
  const domainCodeOf = (d) => { if (d == null) return -1; let k = domainIdx.get(d); if (k === undefined) { k = domainNames.length; domainNames.push(d); domainIdx.set(d, k); } return k; };
  // TASKS.csv #3255 — the blocks a drillhole passes through (a composite inside, real positions) and the holes along them: counted estimated or
  // left empty, so a run that leaves the best-informed blocks empty says so
  const pierced = new Map(); // block index -> Set(hole_id)
  for (const p of samplePoints) {
    const ix = Math.floor((p.x - bounds.xmin) / dx), iy = Math.floor((p.y - bounds.ymin) / dy), iz = Math.floor((p.z - bounds.zmin) / dz);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) continue;
    const k = ix + nx * (iy + ny * iz);
    let h = pierced.get(k); if (!h) pierced.set(k, (h = new Set())); h.add(p.hole_id);
  }
  const piercedDone = new Set();
  let blocksSkipped = 0;
  let domainTieBlocks = 0; // #6053
  let noCodeBlocks = 0; // TASKS.csv #2541 — left out because the nearest composite has no domain code
  let singleHoleCells = 0; // TASKS.csv #258 — surfaced in the run summary
  let dominatedCells = 0; // TASKS.csv #676 — 2+ holes, but one carries >= 95 % of the weight
  const mlsCounts = { full: 0, reduced: 0, idw: 0 }; // TASKS.csv #516
  const okCounts = newOkCounts(); // TASKS.csv #709; its keys: newOkCounts (#4112)
  const supportCounts = { interpolated: 0, extrapolated: 0, unsupported: 0, searchLimited: 0, oneSided: 0 }; // oneSided: #3275

  for (let iz = 0; iz < nz; iz++) {
    const cz = bounds.zmin + (iz + 0.5) * dz;
    for (let iy = 0; iy < ny; iy++) {
      const cy = bounds.ymin + (iy + 0.5) * dy;
      const rowBase = nx * (iy + ny * iz);
      for (let ix = 0; ix < nx; ix++) {
        if (mask && !mask[rowBase + ix]) { blocksSkipped++; if (wantSupport) supportCounts.unsupported++; continue; } // #1416 — out of every composite's reach: no search
        const cx = bounds.xmin + (ix + 0.5) * dx;
        if (carryQ) carryState.open = isPointInsideMesh(carryQ, { x: cx, y: cy, z: cz }); // #3784
        const r = est(cx, cy, cz);
        if (!r || r.skip) { blocksSkipped++; if (r?.skip === "noCode") noCodeBlocks++; else if (r?.skip) domainTieBlocks++; if (wantSupport) supportCounts.unsupported++; continue; } // no estimate IS the unsupported class; skip: #2541
        if (r.nHoles === 1) singleHoleCells++;
        else if (method !== "nn" && r.domShare >= DOMINANT_SHARE) dominatedCells++; // #676; #1423 — not for NN, one sample always carries it all
        if (r.mlsMode) mlsCounts[r.mlsMode]++; // #516
        countOk(okCounts, r); // #709; #1027; #4110; #4108
        if (r.support) {
          supportCounts[r.support.cls]++;
          if (r.support.cls === SUPPORT_EXTRAPOLATED && r.support.dataBracketed) supportCounts.searchLimited++;
          if (r.support.oneSided) supportCounts.oneSided++; // #3275
        }
        if (pierced.has(rowBase + ix)) piercedDone.add(rowBase + ix); // #3255
        const by = beyondOf(r, cz); // #2417
        if (by === 1) beyondCounts.above++; else if (by === 2) beyondCounts.below++;
        const nu = nearUnsampledOf(r, cx, cy, cz); // #2596
        if (nu) nearUnsampledBlocks++;
        if (r.conflict) conflictBlocks++; // #4704
        const fl = logShareOf(r); // #2721
        if (holeParts) creditHoles(holeParts, r.credited, carry); // #6055
        if (asColumns) {
          col.beyond[n] = by;
          if (col.nearUnsampled) col.nearUnsampled[n] = nu; // #2596
          if (col.fromLog) col.fromLog[n] = fl; // #2721
          if (col.domainCode) col.domainCode[n] = domainCodeOf(r.domain); // #3014
          if (mv) for (let m = 0; m < mv.length; m++) { mv[m][n] = r.mv[m]; if (mnu[m]) mnu[m][n] = nearUnsampledOf(r, cx, cy, cz, memUns[m]); } // #3163
          col.x[n] = cx; col.y[n] = cy; col.z[n] = cz; col.value[n] = r.value; col.nSamples[n] = r.nSamples; col.nHoles[n] = r.nHoles;
          col.holeShare[n] = r.nHoles === 1 ? 1 : r.domShare ?? NaN; // #1617 — the dominant hole's share, for the pit's single-hole count
          if (col.kv) col.kv[n] = r.kv ?? NaN;
          if (r.support) { col.support[n] = SUPPORT_CODES[r.support.cls]; col.supportIndex[n] = r.support.index; col.nearestSampleM[n] = nearestM(r.support, cx, cy, cz); if (r.support.oneSided) col.oneSided[n] = 1; } // oneSided: #4231
          n++;
          continue;
        }
        const cell = { x: cx, y: cy, z: cz, dx, dy, dz, value: r.value, nSamples: r.nSamples, nHoles: r.nHoles };
        if (r.nHoles === 1) cell.holeShare = 1; else if (Number.isFinite(r.domShare)) cell.holeShare = r.domShare; // #1617
        if (r.kv != null) cell.kv = r.kv; // #709
        if (by) cell.beyond = by === 1 ? "above" : "below"; // #2417
        if (nu) cell.nearUnsampled = true; // #2596
        if (fl > 0) cell.fromLog = fl; // #2721
        if (restrictToDomain) cell.domain = r.domain ?? null; // #3014
        if (r.support) {
          cell.support = r.support.cls;
          cell.supportIndex = r.support.index;
          cell.nearestSampleM = nearestM(r.support, cx, cy, cz);
          if (r.support.oneSided) cell.oneSided = true; // #4231 — between holes, but estimated from one side
        }
        cells.push(cell);
      }
    }
    opts.onProgress?.(doneAfter ? doneAfter[iz] : (iz + 1) / nz); // #520 — once per z-slice (the estimation worker relays it); doneAfter: #3938
  }
  // #661 — trimmed to the blocks actually estimated (slice copies, so the spare capacity is freed with the originals)
  const columns = asColumns ? Object.fromEntries([["n", n], ["dx", dx], ["dy", dy], ["dz", dz], ...Object.entries(col).map(([k, a]) => [k, a.slice(0, n)]), ...(col.domainCode ? [["domainNames", domainNames]] : []), ...(mv ? [["mv", mv.map((a) => a.slice(0, n))], ["nu", mnu.map((a) => (a ? a.slice(0, n) : null))]] : [])]) : null; // domainNames: #3014; mv / nu: #3163
  // #3255 — { blocks, estimated, holes, holesEmpty: [hole ids with no estimated block along them] }
  const holeHit = new Map();
  for (const [k, hs] of pierced) for (const h of hs) holeHit.set(h, (holeHit.get(h) || false) || piercedDone.has(k));
  const piercedBlocks = { blocks: pierced.size, estimated: piercedDone.size, holes: holeHit.size, holesEmpty: [...holeHit].filter(([, v]) => !v).map(([h]) => h) };
  return { ...(asColumns ? { columns } : { cells }), ...(holeParts ? { byHole: { holes: holeParts.holes, start: Uint32Array.from(holeParts.start), hole: Uint32Array.from(holeParts.hole), part: Float64Array.from(holeParts.part) } } /* #6055 */ : carry ? { carry, ...(memberCarry ? { memberCarry } : {}) /* #6096 */ } : {}) /* #3784 */, ...(dr ? { drift: dr.info } : {}) /* #4964 */, ...(unsIdx ? { nearUnsampledBlocks } : {}) /* #2596 */, piercedBlocks /* #3255 */, ...(conflictBlocks ? { conflictBlocks } : {}) /* #4704 */, blocksEstimated: asColumns ? n : cells.length, blocksSkipped, noCodeBlocks, domainTieBlocks, singleHoleCells, dominatedCells, grid: { nx, ny, nz }, blocksInReach: reachMask ? reachInfo.reach : totalBlocks, supportCounts: wantSupport ? supportCounts : null, beyondCounts /* #2417 */, mlsCounts: method === "mls1" ? mlsCounts : null, ...(method === "ok" ? { okCounts, variogram } : {}) };
}

// TASKS.csv #142 — the grid sizing + per-cell NN/IDW math shared by estimateBlockModel (sparse cell
// list, for block models) and estimateDenseGrid (dense array, for isosurface extraction). Factored out
// so the two entry points can't drift apart: the numeric grade-shell tool must produce the SAME grade
// at a given grid position that the block-model tool would, or the two would disagree about where a
// cutoff envelope sits.
function gridDims(bounds, cellSize, maxBlocks = MAX_BLOCKS, reach = null) {
  const limit = Math.min(MAX_BLOCK_BUDGET, Math.max(1, Number(maxBlocks) || MAX_BLOCKS)); // #625
  const { dx, dy, dz, nx, ny, nz, total: totalBlocks } = gridShape(bounds, cellSize);
  // TASKS.csv #1416 — a block model holds only the blocks it estimates: its budget is the blocks within reach of a composite
  if (reach?.tooBig) {
    throw new Error(tr("Use a larger cell size or a smaller extent: at this cell size the grid's box would be {totalBlocks} blocks ({nx}×{ny}×{nz}), too many to even mark which ones the composites reach.", { totalBlocks: totalBlocks.toLocaleString(), nx, ny, nz }));
  }
  if (reach?.mask) {
    if (reach.reach > limit) throw new Error(tr("Use a larger cell size, a smaller search radius or a larger block budget: {reach} blocks lie within the search radius of the composites ({totalBlocks} in the grid's box, {nx}×{ny}×{nz}), over the {limit}-block limit for an in-app estimate.", { reach: reach.reach.toLocaleString(), totalBlocks: totalBlocks.toLocaleString(), nx, ny, nz, limit: limit.toLocaleString() }));
    return { dx, dy, dz, nx, ny, nz, totalBlocks };
  }
  if (totalBlocks > limit) {
    throw new Error(tr("Block grid would be {totalBlocks} blocks ({nx}×{ny}×{nz}) — over the {limit}-block limit kept for a responsive in-app estimation pass. Use a larger cell size or a smaller extent.", { totalBlocks: totalBlocks.toLocaleString(), nx, ny, nz, limit: limit.toLocaleString() }));
  }
  return { dx, dy, dz, nx, ny, nz, totalBlocks };
}

// TASKS.csv #292 — uniform-grid spatial index over the sample points. makeCellEstimator's old linear
// scan was O(cells x samples): measured at 62,500 cells x 5,000 points, 1,068 ms with a 50 m radius and
// 81,376 ms with none, and at the MAX_BLOCKS cap the unbounded case ran for ~250 s of blocked main
// thread. A full k-d tree isn't needed: bucket the points on a uniform grid, then walk outward from the
// query cell's own bucket one Chebyshev ring at a time (see makeCellEstimator's query loop for the
// stopping rule, which is what makes this exact rather than approximate).
//
// The bucket edge is chosen from the DATA's own extent, not from the search radius: bucketing at the
// radius sounds natural but collapses to a single bucket exactly in the case that hurts most (a huge or
// "unlimited" radius), which is how the first version of this fix still froze on a real 117,312-block
// run. Aiming at roughly a handful of points per bucket keeps the ring walk cheap at any radius.
function buildSampleIndex(samplePoints, searchRadius) {
  const n = samplePoints.length;
  if (!n) return null;
  let xmin = Infinity, ymin = Infinity, zmin = Infinity, xmax = -Infinity, ymax = -Infinity, zmax = -Infinity;
  for (let i = 0; i < n; i++) {
    const p = samplePoints[i];
    if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x;
    if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y;
    if (p.z < zmin) zmin = p.z; if (p.z > zmax) zmax = p.z;
  }
  const spread = Math.max(xmax - xmin, ymax - ymin, zmax - zmin);
  if (!(spread > 0)) return null; // every sample at one position — nothing to index
  // ~8 points per bucket on average if the points were uniformly spread; clamped so a huge dataset
  // can't produce an absurd number of buckets and a tiny one doesn't get a single bucket.
  // ~2 points per bucket if the points were uniformly spread. Finer than it sounds: the ring walk
  // below stops as soon as the answer is settled, so smaller buckets mean it stops sooner and with far
  // fewer candidates to sort — the dominant cost in the unbounded-radius case.
  const perAxis = Math.max(2, Math.min(160, Math.round(Math.cbrt(n / 2)) || 2));
  let size = spread / perAxis;
  // ...but never coarser than the search radius when there is one: a bucket wider than the radius makes
  // even the first ring scan points that can never qualify (measured: 1,105 ms vs 227 ms on the same
  // 62,500-cell x 2,000-point run with a 50 m radius). Floor it so a very small radius on a very large
  // property can't ask for an unreasonable number of buckets.
  if (searchRadius > 0 && Number.isFinite(searchRadius) && searchRadius < size) {
    size = Math.max(searchRadius, spread / 256);
  }
  const nbx = Math.floor((xmax - xmin) / size) + 1;
  const nby = Math.floor((ymax - ymin) / size) + 1;
  const nbz = Math.floor((zmax - zmin) / size) + 1;
  // TASKS.csv #1210 — a number, not "x,y,z": a string built and hashed per lookup, up to 125 lookups per block, dominated a run that was mostly empty blocks.
  // Callers only ask inside the populated box (the ring walk's lo / hi), so the key cannot wrap.
  const key = (bx, by, bz) => bx + nbx * (by + nby * bz);
  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    const p = samplePoints[i];
    const k = key(Math.floor((p.x - xmin) / size), Math.floor((p.y - ymin) / size), Math.floor((p.z - zmin) / size));
    let arr = buckets.get(k);
    if (!arr) { arr = []; buckets.set(k, arr); }
    arr.push(p);
  }
  return { size, xmin, ymin, zmin, xmax, ymax, zmax, nbx, nby, nbz, buckets, key };
}

// TASKS.csv #642 — which candidates an estimate uses. With minHoles > 1 no single hole may supply more than
// ceil(maxSamples / minHoles) of them (the "max samples per hole" every resource package has). #258's check used to
// count distinct holes among the nearest maxSamples only — and beside a hole composited at 2 m all 16 nearest come
// from that one hole, so every node near the data was rejected: Woodjam Cu (50 m cells, 150 m search, min holes 2)
// estimated 116 of 122,317 nodes, all isolated, and the grade shell "never crossed" 300 ppm although half the
// composites are above it. Counting holes anywhere in the radius instead would have passed those nodes with a
// value still taken from one hole — exactly what #258 exists to stop. `candidates` must be sorted by distance.
// TASKS.csv #676 — a block whose dominant hole carries at least this share of the weight is effectively one hole's
export const DOMINANT_SHARE = 0.95;

// a composite's weight in an average: its length times the part of it that was sampled (1 with no length, or with lengthWeight off)
const compositeWeight = (p, lengthWeight) => (lengthWeight && p.length != null && p.length > 0 ? p.length * (p.coverage > 0 && p.coverage < 1 ? p.coverage : 1) : 1);

// TASKS.csv #2106 — the per-block tallies recounted from the blocks KEPT after the dialog's trims (a modelled volume, a design-string
// area, the terrain). Only the volume trim recounted, so the terrain cut (on by default) left '15,416 of the estimated blocks (102%)
// were informed by only ONE drillhole' beside 15,113 blocks on Woodjam. Unsupported blocks have no cell: their grid count is kept,
// except after a volume trim (#1410: inside or outside cannot be told, so they are not counted). -> { singleHoleCells, dominatedCells,
// supportCounts (or undefined when the run did not classify support) }
export function retallyKeptCells(cells, { method, supportCounts, dropUnsupported = false } = {}) {
  let singleHoleCells = 0, dominatedCells = 0, oneSidedKept = 0;
  const sc = supportCounts ? { interpolated: 0, extrapolated: 0, unsupported: dropUnsupported ? 0 : supportCounts.unsupported || 0, searchLimited: 0 } : undefined;
  for (const c of cells) {
    if (c.nHoles === 1) singleHoleCells++;
    else if (method !== "nn" && c.nHoles > 1 && c.holeShare >= DOMINANT_SHARE) dominatedCells++;
    if (sc && (c.support === SUPPORT_INTERPOLATED || c.support === SUPPORT_EXTRAPOLATED)) sc[c.support]++;
    if (c.oneSided === true && c.support === SUPPORT_INTERPOLATED) oneSidedKept++; // #4231
  }
  if (sc) { sc.searchLimited = Math.min(supportCounts.searchLimited || 0, sc.extrapolated); if (supportCounts.oneSided != null) sc.oneSided = oneSidedKept; } // #4231 — the kept blocks' own flags (both callers pass a fresh run's blocks) // oneSided: #3275, only for counts that carry it (a run saved before has none)
  return { singleHoleCells, dominatedCells, supportCounts: sc };
}
// TASKS.csv #1573 (review #1497, Lawyers) — a "second hole" counts toward min distinct holes only when it carries a material
// share of the weight: 21AGBDD013's near-zero grades 48 m away satisfied "2 holes" beside a 16 m bonanza intercept 23-39 m
// down 21AGBDD040, and the block became 13.3 g/t on one hole's say-so. Material = at least 1 - DOMINANT_SHARE (5 %) of the
// inverse-distance weight (length x 1 / d^power), the estimator's own weighting.
export const MATERIAL_SHARE = 1 - DOMINANT_SHARE;
// TASKS.csv #3255 — does #1573's 5 % share rule apply to this block? Only with Min distinct holes 2+ and the rule ticked, and only for a block whose
// nearest used composite is farther than nearHoleM (the block's largest side; in the search's frame under a trend) from its centre
export function useMaterialRule(minHoles, wantMaterial, nearHoleM, used) {
  if (!(minHoles > 1 && wantMaterial)) return false;
  if (!(nearHoleM > 0) || !used?.length) return true;
  let d2 = Infinity;
  for (const u of used) if (u.d2 < d2) d2 = u.d2;
  return d2 > nearHoleM * nearHoleM;
}
export function materialHoles(used, power = 2) {
  const w = new Map(); let total = 0;
  for (const s of used) { const wi = (s.len ?? 1) / Math.pow(Math.max(s.d2, EXACT_D2), (power ?? 2) / 2); w.set(s.hole_id, (w.get(s.hole_id) || 0) + wi); total += wi; }
  const out = new Set();
  for (const [h, wi] of w) if (total > 0 && wi / total >= MATERIAL_SHARE - 1e-9) out.add(h);
  return out;
}
// TASKS.csv #709 — maxPerHole: an explicit "max samples per hole" (Micromine's search setting); 0 / missing = only the
// implicit cap from min distinct holes (#642). The smaller of the two applies.
export function perHoleCap(maxSamples, minHoles, maxPerHole = 0) {
  let cap = minHoles > 1 ? Math.max(1, Math.ceil(maxSamples / minHoles)) : Infinity;
  if (maxPerHole > 0) cap = Math.min(cap, Math.floor(maxPerHole));
  return cap;
}
export function selectUsed(candidates, maxSamples, minHoles = 1, maxPerHole = 0) {
  const cap = perHoleCap(maxSamples, minHoles, maxPerHole);
  if (cap === Infinity) return candidates.slice(0, maxSamples);
  const used = [], perHole = new Map();
  for (let i = 0; i < candidates.length && used.length < maxSamples; i++) {
    const d = candidates[i], n = perHole.get(d.hole_id) || 0;
    if (n >= cap) continue;
    perHole.set(d.hole_id, n + 1);
    used.push(d);
  }
  return used;
}

// TASKS.csv #91/#92 — the neighbour search (spatial index + Chebyshev ring walk + the `settled`
// stopping rule) factored out of makeCellEstimator so the support classifier can reuse the EXACT same
// neighbourhood the estimator used. This is pure code motion out of makeCellEstimator: it returns the
// candidate list sorted by squared distance, and every constraint decision (minSamples, the domain
// restriction, maxSamples truncation, minHoles) stays with the caller, unchanged. Two consumers seeing
// different neighbourhoods would make the support class a statement about a different estimate than
// the one actually reported, which is precisely the sort of quiet disagreement #257/#258 were about.
//
// Returns (cx, cy, cz) => Array<{ d2, value, hole_id, len, domain }> sorted ascending by d2.
const TIE_M = 1e-6; // #6053 — two distances closer than this are one distance: rounding, not geology
const tieD2 = (d2) => { const d = Math.sqrt(d2) + TIE_M; return d * d; };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byPlace = ({ p: a }, { p: b }) => (a.wx ?? a.x) - (b.wx ?? b.x) || (a.wy ?? a.y) - (b.wy ?? b.y) || (a.wz ?? a.z) - (b.wz ?? b.z) || byText(String(a.hole_id), String(b.hole_id)) || a.value - b.value || byText(String(a.domain), String(b.domain));
// TASKS.csv #6053 — a block's domain: its nearest sample's. Where samples of several codes are equally near, those codes are compared by their second
// nearest sample, then their third, up to maxSamples. dists: sorted; seen: every sample nearer than this is in the list
// -> { domain }, DOMAIN_TIE, or null (the samples seen do not settle it)
function blockDomain(dists, maxSamples, seen = Infinity) {
  const lim = tieD2(dists[0].d2), first = dists[0].domain ?? null;
  let k = 1; while (k < dists.length && dists[k].d2 <= lim && (dists[k].domain ?? null) === first) k++;
  if (k === dists.length || dists[k].d2 > lim) return lim <= seen * seen ? { domain: first } : null;
  const by = new Map();
  for (const d of dists) { const c = d.domain ?? null; if (d.d2 <= lim && !by.has(c)) by.set(c, []); by.get(c)?.push(Math.sqrt(d.d2)); }
  let left = [...by];
  for (let r = 0; r < maxSamples; r++) {
    let min = Infinity; for (const [, a] of left) if (a[r] < min) min = a[r];
    if (min + TIE_M > seen) return null;
    if (min === Infinity) break;
    left = left.filter(([, a]) => a[r] <= min + TIE_M);
    if (left.length === 1) return { domain: left[0][0] };
  }
  return DOMAIN_TIE;
}
function makeNeighbourGatherer(samplePoints, opts = {}) {
  const { searchRadius = null, minSamples = 1, maxSamples = 16, minHoles = 1, maxPerHole = 0, lengthWeight = true, restrictToDomain = false, noCodeAsDomain = false } = opts;
  const r2 = searchRadius != null ? searchRadius * searchRadius : null;
  // TASKS.csv #3816 (#3784) — a high-grade search restriction: a composite at or above opts.highGrade.min informs only the blocks within `factor` of the search radius
  // (a spike is not spread over the whole neighbourhood). It is simply not a candidate beyond that, so the stopping test of the ring walk stays exact.
  const hg = opts.highGrade && Number.isFinite(opts.highGrade.min) && opts.highGrade.factor > 0 && opts.highGrade.factor < 1 && r2 != null ? { min: opts.highGrade.min, r2: opts.highGrade.radiusM > 0 ? opts.highGrade.radiusM ** 2 : r2 * opts.highGrade.factor * opts.highGrade.factor } : null; // radiusM: #4852
  const index = buildSampleIndex(samplePoints, searchRadius);
  // TASKS.csv #262 — a composite's own length is its declared support; weighting by length/d^p is the
  // standard length-weighted IDW. Missing/unknown length falls back to 1 (i.e. old behaviour) rather
  // than dropping the sample.
  // TASKS.csv #976 — a composite weighs its ASSAYED length (window x coverage): a 2 m window with 5 cm assayed weighed 2 m.
  // Raw intervals carry no coverage and weigh their length, as before.
  const lenOf = (p) => compositeWeight(p, lengthWeight);

  // TASKS.csv #3256 (Galore Creek review: the dialog's defaults, 500 m search, ran over five minutes on 14 holes) — the walk keeps the
  // candidates as squared distances and point references in buffers reused across blocks (it made an object for every composite in reach,
  // ~3,000 a block, then sorted them all); a candidate object is made only for those that can be used (inside the radius the walk settled at)
  let D2 = new Float64Array(1024), P = new Array(1024), n = 0, qx = 0, qy = 0, qz = 0, q4 = 0;
  const four = samplePoints[0]?.s4 !== undefined; // #5990 — the walk goes by three of the numbers: with the fourth a point is never nearer, so it stays exact
  // #3256 — without a domain rule the stopping test reads running figures kept as points are added (the `need` nearest, the nearest, and
  // with a per-hole cap each hole's `cap` nearest), not a scan of every candidate on every ring
  const need = Math.max(maxSamples, minSamples, minHoles, 1), cap = perHoleCap(maxSamples, minHoles, maxPerHole);
  const inc = restrictToDomain ? null : { top: [], nearest: Infinity, count: 0, perHole: cap !== Infinity ? new Map() : null, cap };
  const consider = (p) => {
    const ddx = p.x - qx, ddy = p.y - qy, ddz = p.z - qz;
    let d2 = ddx * ddx + ddy * ddy + ddz * ddz;
    if (four) d2 += (p.s4 - q4) ** 2;
    if (r2 != null && d2 > r2) return;
    if (hg && d2 > hg.r2 && (p.rawValue ?? p.value) >= hg.min) return; // #3816; rawValue: #4853
    if (more) { // #6133
      if (more.used.has(p.hole_id) || (more.domain !== undefined && (p.domain ?? null) !== more.domain)) return;
      const s = more.siteKey(p.hole_id);
      if (!more.sites.has(s) && !(nearSite.get(s) <= d2)) nearSite.set(s, d2);
    }
    if (n === D2.length) { const g = new Float64Array(n * 2); g.set(D2); D2 = g; P.length = n * 2; }
    D2[n] = d2; P[n] = p; n++;
    if (inc) {
      inc.count++;
      if (d2 < inc.nearest) inc.nearest = d2;
      const top = inc.top;
      if (top.length < need) { let j = top.length - 1; top.push(d2); while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; } top[j + 1] = d2; }
      else if (d2 < top[need - 1]) { let j = need - 2; while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; } top[j + 1] = d2; }
      if (inc.perHole) {
        let a = inc.perHole.get(p.hole_id);
        if (!a) inc.perHole.set(p.hole_id, (a = []));
        if (a.length < cap) { let j = a.length - 1; a.push(d2); while (j >= 0 && a[j] > d2) { a[j + 1] = a[j]; j--; } a[j + 1] = d2; }
        else if (d2 < a[cap - 1]) { let j = cap - 2; while (j >= 0 && a[j] > d2) { a[j + 1] = a[j]; j--; } a[j + 1] = d2; }
      }
    }
  };
  // TASKS.csv #6133 — more: { used: Set of hole ids, siteOf, sites: Set of site keys, need, domain (undefined: no domain rule) } asks for the nearest sample of each hole NOT used, on past
  // the radius the first walk settled at, until `need` holes of other sites lie within the radius scanned completely, or to the search radius
  let more = null; const nearSite = new Map();
  const gather = (cx, cy, cz, c4 = 0, ask = null) => {
    more = ask; nearSite.clear();
    n = 0; qx = cx; qy = cy; qz = cz; q4 = c4;
    if (inc) { inc.top.length = 0; inc.nearest = Infinity; inc.count = 0; inc.perHole?.clear(); }
    gather.cut = false; // #6133 — true: the walk stopped before the search radius
    let keepD2 = Infinity; // #3256 — the settled radius: no candidate beyond it can be used (Infinity: the walk did not settle, all are kept)

    if (index) {
      // TASKS.csv #1210 — a block farther than the search from the box around all the samples has no candidates: Woodjam, 194,616 blocks at a 50 m search, 32 estimated
      if (r2 != null) {
        const ex = cx < index.xmin ? index.xmin - cx : cx > index.xmax ? cx - index.xmax : 0;
        const ey = cy < index.ymin ? index.ymin - cy : cy > index.ymax ? cy - index.ymax : 0;
        const ez = cz < index.zmin ? index.zmin - cz : cz > index.zmax ? cz - index.zmax : 0;
        if (ex * ex + ey * ey + ez * ez > r2) return [];
      }
      const b = index.size;
      const bx = Math.floor((cx - index.xmin) / b);
      const by = Math.floor((cy - index.ymin) / b);
      const bz = Math.floor((cz - index.zmin) / b);
      // Offsets that stay inside the populated bucket box. A grid cell can sit far outside the data
      // (padding, or a sparse property), and without this the walk spends its whole time looking up
      // buckets that cannot exist — the single biggest cost in the unbounded-radius case, since every
      // ring is O(ring^2) lookups.
      const loX = -bx, hiX = index.nbx - 1 - bx;
      const loY = -by, hiY = index.nby - 1 - by;
      const loZ = -bz, hiZ = index.nbz - 1 - bz;
      // Chebyshev distance from this query bucket to the nearest / furthest bucket that can hold data.
      const axisMin = (lo, hi) => (lo <= 0 && hi >= 0 ? 0 : Math.min(Math.abs(lo), Math.abs(hi)));
      const startRing = Math.max(axisMin(loX, hiX), axisMin(loY, hiY), axisMin(loZ, hiZ));
      const dataRing = Math.max(Math.abs(loX), Math.abs(hiX), Math.abs(loY), Math.abs(hiY), Math.abs(loZ), Math.abs(hiZ));
      const ringsForRadius = searchRadius != null ? Math.ceil(searchRadius / b) + 1 : Infinity;
      const maxRing = Math.min(dataRing, ringsForRadius);
      // Walk outward one Chebyshev ring at a time. After scanning every ring up to r, any point not yet
      // seen lies in a bucket at ring r+1 or beyond, hence at distance >= r * b from anywhere inside the
      // query's own bucket — so once the candidates in hand settle the answer within r * b, no later
      // ring can change it and the walk stops. That is what makes this exact rather than approximate,
      // while typically touching only a couple of rings.
      const visit = (ox, oy, oz) => {
        const arr = index.buckets.get(index.key(bx + ox, by + oy, bz + oz));
        if (arr) for (let i = 0; i < arr.length; i++) consider(arr[i]);
      };
      for (let ring = startRing; ring <= maxRing; ring++) {
        const x0 = Math.max(-ring, loX), x1 = Math.min(ring, hiX);
        const y0 = Math.max(-ring, loY), y1 = Math.min(ring, hiY);
        const z0 = Math.max(-ring, loZ), z1 = Math.min(ring, hiZ);
        for (let ox = x0; ox <= x1; ox++) {
          const onX = ox === -ring || ox === ring;
          for (let oy = y0; oy <= y1; oy++) {
            const onY = oy === -ring || oy === ring;
            if (onX || onY) {
              for (let oz = z0; oz <= z1; oz++) visit(ox, oy, oz);
            } else {
              if (-ring >= z0 && -ring <= z1) visit(ox, oy, -ring);
              if (ring !== -ring && ring >= z0 && ring <= z1) visit(ox, oy, ring);
            }
          }
        }
        const safeD2 = (ring * b) * (ring * b);
        if (more) { let k = 0; for (const d2 of nearSite.values()) if (tieD2(d2) <= safeD2) k++; if (k >= more.need) { keepD2 = safeD2; break; } continue; } // #6133
        const st = inc ? settledRunning(inc, safeD2, maxSamples, need) : settled(D2, P, n, safeD2, maxSamples, minSamples, minHoles, restrictToDomain, maxPerHole, noCodeAsDomain);
        if (st) { if (st === SETTLED) { keepD2 = safeD2; gather.cut = true; } break; }
      }
    } else {
      for (let i = 0; i < samplePoints.length; i++) consider(samplePoints[i]);
    }

    // `p` is carried by REFERENCE (not copied coordinates) so the moving-least-squares fit and the support classifier can see each
    // sample's position
    const dists = [];
    for (let i = 0; i < n; i++) {
      if (D2[i] > keepD2) continue;
      const p = P[i];
      dists.push({ d2: D2[i], value: p.value, hole_id: p.hole_id, len: lenOf(p), domain: p.domain ?? null, p });
    }
    dists.sort((a, b) => a.d2 - b.d2);
    // TASKS.csv #6053 — samples equally near stand in the order of their places, not of the rows, so no limit and no method picks by row order
    for (let i = 0, j; i < dists.length - 1; i = j) {
      const lim = tieD2(dists[i].d2); j = i + 1;
      while (j < dists.length && dists[j].d2 <= lim) j++;
      if (j - i > 1) { const run = dists.slice(i, j).sort(byPlace); for (let k = i; k < j; k++) dists[k] = run[k - i]; }
    }
    return dists;
  };
  return gather;
}

// Returns a function (cx, cy, cz) => { value, nSamples, nHoles } | null (null = not enough samples /
// not enough distinct holes in range, i.e. "not estimated" — never a zero/extrapolated value).
//
// opts: { method, searchRadius, minSamples, maxSamples, minHoles, lengthWeight, restrictToDomain }
const DOMAIN_TIE = Object.freeze({ skip: "domainTie" }); // #6053 — no estimate: samples of two codes stay equally near
const NO_CODE = Object.freeze({ skip: "noCode" }); // #2541 — no estimate: the block's nearest composite has no domain code
// TASKS.csv #6055 — the blocks asked for, among those a composite can reach
function onlyMask(only, reach, total) {
  const m = new Uint8Array(total);
  for (const k of only) if (k >= 0 && k < total && (!reach || reach[k])) m[k] = 1;
  return m;
}
// one block's credits (carryInto, below) as each hole's part of them; carry is left at 0 for the next block
function creditHoles(b, points, carry) {
  const from = b.hole.length;
  let t = 0;
  for (const { p } of points) {
    const v = carry[p._ck];
    if (!(v > 0)) continue;
    carry[p._ck] = 0; t += v;
    let h = b.at.get(p.hole_id); if (h === undefined) { h = b.holes.length; b.at.set(p.hole_id, h); b.holes.push(p.hole_id); }
    let k = from; while (k < b.hole.length && b.hole[k] !== h) k++;
    if (k === b.hole.length) { b.hole.push(h); b.part.push(0); }
    b.part[k] += v;
  }
  for (let k = from; k < b.part.length; k++) b.part[k] /= t;
  b.start.push(b.hole.length);
}
// TASKS.csv #3784 — a block's value credited to the samples that made it: each one's weight (the method's: NN and an exact hit are one sample; kriging
// its positive weights; MLS the IDW2 weights its fallback uses) times its grade, scaled to the block's value
function carryInto(carry, used, value, method, power, okRes, hit, val = (q) => q.value) {
  const v = Math.max(0, value);
  if (!(v > 0) || !used.length) return;
  if (hit) { let t = 0; for (const s of hit.on) t += s.len * Math.max(0, val(s)); for (const s of hit.on) carry[s.p._ck] += (v * s.len * Math.max(0, val(s))) / t; return; }
  if (method === "nn") { carry[used[0].p._ck] += v; return; }
  const kw = method === "ok" && okRes?.weights ? okRes.weights : null, pw = method === "mls1" || method === "ok" ? 2 : power;
  let t = 0;
  for (let i = 0; i < used.length; i++) t += (kw ? Math.max(0, kw[i]) : used[i].len / Math.pow(used[i].d2, pw / 2)) * Math.max(0, val(used[i]));
  if (!(t > 0)) return;
  for (let i = 0; i < used.length; i++) carry[used[i].p._ck] += (v * (kw ? Math.max(0, kw[i]) : used[i].len / Math.pow(used[i].d2, pw / 2)) * Math.max(0, val(used[i]))) / t;
}

// TASKS.csv #4704 — the samples lying on the block centre (the head of the sorted candidates), as their length-weighted mean. Where they disagree
// (two holes, one point) the first one found was taken, so the input order chose the grade, with a kriging variance of 0: the mean is used
// instead, `spread` (their weighted variance) stands as the variance and the block is flagged `conflict`
function collocated(candidates) {
  const on = [];
  for (let i = 0; i < candidates.length && candidates[i].d2 < EXACT_D2; i++) on.push(candidates[i]);
  let w = 0, sum = 0, lo = Infinity, hi = -Infinity;
  for (const s of on) { w += s.len; sum += s.len * s.value; if (s.value < lo) lo = s.value; if (s.value > hi) hi = s.value; }
  if (!(hi > lo)) return { on, value: lo, spread: 0, conflict: false };
  const value = sum / w;
  let spread = 0;
  for (const s of on) spread += (s.len * (s.value - value) ** 2) / w;
  return { on, value, spread, conflict: true };
}

// TASKS.csv #4710 — which samples a block is made from, or that it gets none (null; NO_CODE): one rule for the estimate and for the support class
// (the classifier had its own copy, which weighed the material-hole rule by power 2 whatever the method and knew nothing of noCodeAsDomain).
// -> (sorted dists, further) => null | NO_CODE | { candidates, used, holes, cellDom }; further(ask): #6133, the gatherer's second walk at this block (null: dists is everything within the search)
function sampleChooser(samplePoints, opts) {
  const { minSamples = 1, maxSamples = 16, minHoles = 1, maxPerHole = 0, restrictToDomain = false, noCodeAsDomain = false, materialHoles: wantMaterial = false } = opts; // materialHoles: #1573; noCodeAsDomain: #2541
  const power = methodPower(opts.method || "idw2");
  const sitesOf = siteCounter(samplePoints, minHoles); // #4231
  return (dists, further = null) => {
    if (dists.length < minSamples) return null;

    // TASKS.csv #260 — REAL domain-restricted search. "Honor domain" previously only stopped a single
    // composite from spanning two domains; the interpolation search itself was a plain Euclidean sphere
    // through every point regardless of geology, so grade was smeared out of a mineralised unit into
    // barren host across a hangingwall contact or a fault (diluting in-situ grade AND inflating shell
    // volume outward across the contact). With this on, the cell adopts the domain of its NEAREST
    // composite — a nearest-neighbour domain model, the simplest defensible way to assign a domain to
    // a point in space from downhole-only domain logging — and then only ever sees composites carrying
    // that same domain. A cell whose nearest composite has no logged domain is left un-estimated rather
    // than quietly falling back to the unrestricted search.
    let candidates = dists, cellDom; // cellDom: #3275 — the block's domain for the hole test (undefined without a domain rule)
    if (restrictToDomain) {
      // TASKS.csv #2541 (review #2486, WA lithium) — a block whose nearest composite has no code was deleted in silence (one 500 m block fell from
      // 30.5 Mt to 11.0 Mt). It is now counted (skip: "noCode"), or, with noCodeAsDomain, estimated from the composites with no code as a domain
      const own = blockDomain(dists, maxSamples); // #6053
      if (own.skip) return own;
      const cellDomain = own.domain;
      if (cellDomain == null && !noCodeAsDomain) return NO_CODE;
      cellDom = cellDomain == null ? null : cellDomain;
      candidates = cellDomain == null ? dists.filter((d) => d.domain == null) : dists.filter((d) => d.domain === cellDomain);
      if (candidates.length < minSamples) return null;
    }
    const used = selectUsed(candidates, maxSamples, minHoles, maxPerHole); // #642 — per-hole cap when minHoles > 1
    if (used.length < minSamples) return null; // #4703 — Min samples counts the samples used, after the per-hole and Max samples limits

    // TASKS.csv #258 — minimum DISTINCT drillholes. minSamples counts sample points, and a single hole
    // composited at 2 m supplies ~25 of them inside a 50 m radius, so it can never express "at least
    // two holes must see this block" — the first sanity constraint any resource practitioner applies.
    // #1573 — a hole with under 5 % of the weight is not a second hole; TASKS.csv #3255 (Galore Creek review) — but not for a block within about a
    // cell of its nearest composite: with holes ~200 m apart no second hole carries 5 % there, so the blocks the holes pass through were left
    // empty (41 of 321) while blocks far out were kept. Such a block counts every hole in reach, and #1617's share flags it one-hole.
    const holes = useMaterialRule(minHoles, wantMaterial, opts.nearHoleM, used) ? materialHoles(used, power ?? 2) : new Set(used.map((s) => s.hole_id));
    if (sitesOf(holes, used) < minHoles) { // #4231 — holes of one pad whose samples here lie together count once
      const byShare = holes.size && useMaterialRule(minHoles, wantMaterial, opts.nearHoleM, used), other = byShare ? null : withOtherSites(used, candidates, sitesOf, maxSamples, minHoles, cellDom, further); // the 5 % rule stays as it was
      return other && { candidates, used: other, holes: new Set(other.map((s) => s.hole_id)), cellDom };
    }
    return { candidates, used, holes, cellDom };
  };
}

// TASKS.csv #6133 (Codex, spatial review of 0.2.49) — the sample places filled up by holes that count as too few: two holes of one pad 1 m apart took all 12, so the block had no
// estimate with a third hole inside the search, and had one when either of the two was taken away. The same without a pad: 16 places at 4 a hole are 4 holes, never the 5 asked for.
// The nearest choice that meets the minimum: the same samples, and the nearest sample of the nearest hole that counts as another, as many holes as are missing, in the places of the
// farthest samples (a hole or pad group always keeps one). A hole is judged by its nearest sample only: a pad's fan 100 m down is not used to pass by its collar (#4231).
// -> the samples, nearest first; null: no such hole within the search, the block stays blank
function withOtherSites(used, candidates, sitesOf, maxSamples, minHoles, domain, further) {
  if (used.length < maxSamples || maxSamples < minHoles) return null; // places left: every hole in reach is in already
  const all = used.slice(), inUse = new Set(used.map((s) => s.hole_id));
  let count = sitesOf(inUse, all);
  const take = (list) => {
    const tried = new Set(inUse);
    for (const d of list) {
      if (count >= minHoles) return;
      if (tried.has(d.hole_id)) continue;
      tried.add(d.hole_id);
      const c = sitesOf(new Set([...inUse, d.hole_id]), [...all, d]);
      if (c > count) { all.push(d); inUse.add(d.hole_id); count = c; }
    }
  };
  if (further) take(further({ used: new Set(inUse), sites: new Set([...inUse].map(sitesOf.siteKey)), siteKey: sitesOf.siteKey, need: minHoles - count, domain })); else take(candidates);
  if (count < minHoles) return null;
  const group = sitesOf.groups(inUse, all), left = new Map();
  for (const s of all) { const g = group.get(s.hole_id); left.set(g, (left.get(g) || 0) + 1); }
  for (let i = all.length - 1; i >= 0 && all.length > maxSamples; i--) { const g = group.get(all[i].hole_id), k = left.get(g); if (k > 1) { left.set(g, k - 1); all.splice(i, 1); } }
  return all;
}

// TASKS.csv #4964 — the drift for kriging (lib/drift.js): fitted by least squares to the composites in real coordinates; -> null (no drift asked,
// or none can be fitted: then plain ordinary kriging, and the run says so through `info.unfitted`) or { points: the residuals (rawValue keeps
// the grade, for the high-grade restriction and the metal carriers), at(x, y, z) -> { v, held }: the drift at a real position, held at the
// composites' range along each term (held: it would have been extrapolated), info: what the run reports }
// TASKS.csv #6052 — by (restrictToDomain): a trend of each domain's own, as each domain is kriged from its own samples; one trend through them all read
// the step between two domains as a gradient inside both. Then at(x, y, z, domain), and info.domains / info.noTrend say what each domain got: one
// with too few samples (fitDrift's rule) has no trend, its mean standing in so that the residuals' variogram does not see its level. at() also gives
// low and top, the domain's lowest and highest grade (without the domain rule: of all the samples), which the final grade is held within, and
// flat where no trend was fitted: a residual held there is a grade held.
function driftModel(points, drift, by = {}) {
  const terms = driftTermsOf(drift);
  if (!terms.length) return null;
  const span = (pts) => { let low = Infinity, top = -Infinity; for (const p of pts) if (Number.isFinite(p.value)) { if (p.value < low) low = p.value; if (p.value > top) top = p.value; } return { low, top }; };
  const one = (pts) => {
    const D = fitDrift(pts, terms);
    if (!D) return null;
    const lo = {}, hi = {}, s = span(pts);
    for (const t of terms) { lo[t] = Infinity; hi[t] = -Infinity; for (const p of pts) { const v = p[t]; if (v < lo[t]) lo[t] = v; if (v > hi[t]) hi[t] = v; } }
    const at = (x, y, z) => {
      const c = { x, y, z }; let held = false;
      for (const t of terms) { if (c[t] < lo[t]) { c[t] = lo[t]; held = true; } else if (c[t] > hi[t]) { c[t] = hi[t]; held = true; } }
      return { v: D.at(c.x, c.y, c.z), held, ...s };
    };
    return { at, D, info: { coef: D.coef, centre: D.centre, scale: D.scale, range: Object.fromEntries(terms.map((t) => [t, [lo[t], hi[t]]])) } };
  };
  const less = (p, d) => (Number.isFinite(p.value) ? { ...p, rawValue: p.rawValue ?? p.value, value: p.value - d } : p);
  if (!by.restrictToDomain) {
    const m = one(points);
    return m ? { points: points.map((p) => less(p, m.D.at(p.x, p.y, p.z))), at: m.at, info: { terms, ...m.info } } : { points, at: () => ({ v: 0, held: false, flat: true }), info: { terms, unfitted: true } };
  }
  const groups = new Map(), models = new Map(), domains = [], noTrend = [];
  for (const p of points) { const k = p.domain ?? null, g = groups.get(k); if (g) g.push(p); else groups.set(k, [p]); }
  for (const [k, pts] of [...groups].sort(([a], [b]) => (a == null ? 1 : b == null ? -1 : a < b ? -1 : 1))) {
    const m = one(pts), ok = pts.filter((p) => Number.isFinite(p.value)), mean = ok.reduce((s, p) => s + p.value, 0) / (ok.length || 1), s = span(pts);
    models.set(k, m || { at: () => ({ v: mean, held: false, flat: true, ...s }), D: { at: () => mean } });
    if (k == null && !by.noCodeAsDomain) continue; // no block is made from these
    domains.push({ domain: k, samples: pts.length, ...m?.info });
    if (!m) noTrend.push(k);
  }
  return {
    points: points.map((p) => less(p, models.get(p.domain ?? null).D.at(p.x, p.y, p.z))), at: (x, y, z, dom) => models.get(dom ?? null).at(x, y, z),
    info: { terms, domains, ...(noTrend.length ? { noTrend } : {}), ...(noTrend.length === domains.length ? { unfitted: true } : {}) },
  };
}

function makeCellEstimator(samplePoints, opts = {}) {
  const {
    method = "idw2", maxSamples = 16, restrictToDomain = false,
  } = opts;
  const power = methodPower(method); // null => nearest-neighbour or MLS (handled below)
  // TASKS.csv #91/#92 — when support classification is asked for, it is computed from THIS SAME
  // neighbour search rather than from a second pass. Two passes cost ~2.8x the un-classified run
  // (measured 642 ms -> 1,808 ms on a 40,664-node / 5,000-sample grid); fusing them brings it to ~1.7x,
  // and it also removes any possibility of the class describing a different neighbourhood than the value
  // it is attached to. The gather is widened to `bracketMax` so `dataBracketed` has a deterministic
  // neighbourhood to look at — a superset, so the nearest-maxSamples used set, and therefore every
  // estimated value, is bit-for-bit identical either way (asserted in verification).
  const wantSupport = !!opts.support;
  const bracketTol = opts.bracketTol || 0;
  const bracketMax = Math.max(maxSamples, Math.min(64, maxSamples * 4));
  const gather = makeNeighbourGatherer(samplePoints, wantSupport ? { ...opts, maxSamples: bracketMax } : opts);
  const holeBr = wantSupport && opts.holeBracket !== false ? makeHoleBracketer(samplePoints, { searchRadius: opts.searchRadius, step: Math.max(bracketTol, 1), tol: bracketTol, half: opts.blockHalf }) : null; // #3275; blockHalf: #6135
  const pick = sampleChooser(samplePoints, opts);

  const shareIds = [], shareW = []; // #676 — scratch for the dominant-hole share, reused across blocks
  const MV = opts.memberValues?.length && method !== "ok" ? opts.memberValues : null; // #3163
  // TASKS.csv #4964 — rx / ry / rz: the block's real position (cx / cy / cz are in a structural trend's search frame), for the drift
  return (cx, cy, cz, rx = cx, ry = cy, rz = cz, c4 = 0) => { // c4: #5990, the fourth number along a surface
    const dists = gather(cx, cy, cz, c4);
    const picked = pick(dists, gather.cut ? (ask) => gather(cx, cy, cz, c4, ask) : null);
    if (!picked || picked.skip) return picked;
    const { candidates, used, holes, cellDom } = picked;

    let value, mlsMode = null, okRes = null, resGap = 0; // resGap: #6052 — how far a residual was moved to stay within its samples' (below: up)
    const hit = used[0].d2 < EXACT_D2 ? collocated(candidates) : null; // #4704
    if (hit) {
      value = hit.value; // every method here is an EXACT interpolator at a sample position
    } else if (method === "nn") {
      value = used[0].value; // nearest-neighbour
    } else {
      if (method === "mls1") {
        // TASKS.csv #516 — rank-deficient neighbourhoods (every sample on one section plane, or one line) used to
        // fall back to IDW² silently; now the trend is fitted inside the samples' own plane / line, and only a
        // truly degenerate neighbourhood falls back — counted either way (mlsMode) for the run summary.
        const m = mlsLinear(used, cx, cy, cz);
        if (m) { value = m.value; mlsMode = m.rank === 3 ? "full" : "reduced"; }
        else { value = idwValue(used, 2); mlsMode = "idw"; }
      } else if (method === "ok") {
        // TASKS.csv #709 — a singular system (two composites at one position with no nugget) falls back to IDW2, counted
        const k = okEstimate(used, cx, cy, cz, opts.variogram);
        if (k) { value = k.value; okRes = k; } else { value = idwValue(used, 2); okRes = { fallback: true }; }
        // TASKS.csv #1412 (review #1352) — negative weights let a kriged grade fall below zero (-0.0016 % Zn on Silvertip). TASKS.csv #4110 —
        // and below the poorest sample it was made from (zero was the floor: 875 synthetic blocks read under their lowest sample). A kriged
        // grade lies within the samples it was made from: below the poorest it is set to that one, above the richest (#4108: a Gaussian
        // variogram with a small nugget kriged over twice the highest sample) to that one, each counted
        { // under a drift these are residuals, counted apart below: #6052. No option turns it off: the old `nonNegative` was never passed, and a signed variable (a log below zero) is held within its own samples, not at 0
          let low = Infinity, top = -Infinity; for (const u of used) { if (u.value < low) low = u.value; if (u.value > top) top = u.value; }
          if (opts.driftAt) { const v = Math.min(Math.max(value, low), top); resGap = v - value; value = v; }
          else { // TASKS.csv #6137 — a difference in the last digits (samples of one grade) is set right without being counted as a grade that was held
            const tol = 1e-9 * (Math.abs(low) + Math.abs(top));
            if (value < low) { if (low - value > tol) okRes = { ...okRes, clampedLow: true }; value = low; }
            else if (okRes && !okRes.fallback && value > top) { if (value - top > tol) okRes = { ...okRes, clampedHigh: true }; value = top; }
          }
        }
      } else {
        value = idwValue(used, power);
      }
    }
    // TASKS.csv #4964 — kriging with a drift: the samples carry residuals (value minus the drift), so the drift at the block (held at the
    // composites' range along each term) is added back here. TASKS.csv #6052 — the residual was held within those of the samples used, above; the GRADE is
    // then held within its domain's samples: -7.88 g/t came from samples of 1 and 100 with counts of 0. Not within the samples used: that cut a true
    // gradient past the end of a hole. Each hold is counted; a difference in the last digits is set right without being counted
    let driftHeld = false, resHeld = false, heldLow = false, heldHigh = false;
    if (opts.driftAt && value != null) {
      const d = opts.driftAt(rx, ry, rz, cellDom); value += d.v; driftHeld = d.held;
      const low = d.low ?? -Infinity, top = d.top ?? Infinity, tol = d.low == null ? 0 : 1e-9 * (Math.abs(low) + Math.abs(top) + Math.abs(d.v)); // no low: no drift could be fitted, plain kriging
      if (Math.abs(resGap) > tol) { if (!d.flat) resHeld = true; else if (resGap > 0) heldLow = true; else heldHigh = true; }
      if (value < low) { heldLow ||= low - value > tol; value = low; } else if (value > top) { heldHigh ||= value - top > tol; value = top; }
    }
    if (value == null || !Number.isFinite(value)) return null;
    const out = { value, nSamples: used.length, nHoles: holes.size };
    if (driftHeld) out.okDriftHeld = true; // #4964
    if (resHeld) out.okResidual = true; // #6052
    if (heldLow) out.okLow = true; else if (heldHigh) out.okHigh = true; // #6052
    if (opts.carry && opts.carryState?.open) carryInto(opts.carry, used, value, method, power, okRes, hit, opts.driftAt ? (q) => q.p?.rawValue ?? q.value /* #4964: shares by the grades, not the residuals */ : undefined); // #3784
    if (MV) out.mv = memberValuesAt(MV, used, method, power, mlsMode, cx, cy, cz, hit); // #3163
    if (MV && opts.memberCarry && opts.carryState?.open) for (let m = 0; m < MV.length; m++) carryInto(opts.memberCarry[m], used, out.mv[m], method, power, null, hit, (q) => MV[m][q.p._mi]); // #6096
    if (hit?.conflict) out.conflict = true; // #4704
    if (restrictToDomain) out.domain = cellDom; // TASKS.csv #3014 — the domain the block took (its nearest composite's), kept on the block
    // TASKS.csv #2417 — the elevation range of the samples used (real elevations: wz under a trend), for the block's "above or
    // below every sample that informs it" flag
    if (opts.zRange) { let lo = Infinity, hi = -Infinity; for (const u of used) { const z = u.p.wz ?? u.p.z; if (z < lo) lo = z; if (z > hi) hi = z; } out.zLo = lo; out.zHi = hi; }
    if (opts.creditedPoints) out.credited = hit ? hit.on : used; // #6055
    if (opts.usedPoints) out.used = used; // #2596 — the samples informing the block (their real positions), for the nearest-unsampled flag
    // TASKS.csv #676 — passing "min distinct holes" says nothing about how much the second hole counts: 1 m from hole A
    // with hole B 60 m away, B's eight samples carried 0.09 % of the IDW weight. The dominant hole's share of the
    // weight (the method's own distance weights; MLS uses IDW2's; NN and an exact hit are one sample) is reported.
    if (holes.size > 1) {
      let share = 1;
      if (hit?.conflict) { // #4704 — the collocated samples' length shares
        const by = new Map(); let tot = 0;
        for (const s of hit.on) { tot += s.len; by.set(s.hole_id, (by.get(s.hole_id) || 0) + s.len); }
        share = 0; for (const v of by.values()) if (v > share) share = v; share /= tot;
      } else if (method !== "nn" && !hit) {
        // at most maxSamples entries: per-hole sums in two small reused arrays, no Map per block
        // TASKS.csv #934 — a kriged block weighs by its kriging weights (the positive ones: a negative weight is a
        // screening artefact, not a hole's contribution); it used Math.pow(d2, null / 2) = 1, i.e. sample lengths only,
        // so a block next to one hole never read as dominated. A kriging fallback is IDW2, as its value is.
        const kw = method === "ok" && okRes && okRes.weights ? okRes.weights : null;
        const pw = method === "mls1" || method === "ok" ? 2 : power;
        let tot = 0, nh = 0;
        for (let i = 0; i < used.length; i++) {
          const w = kw ? Math.max(0, kw[i]) : used[i].len / Math.pow(used[i].d2, pw / 2), h = used[i].hole_id;
          tot += w;
          let k = 0; while (k < nh && shareIds[k] !== h) k++;
          if (k === nh) { shareIds[nh] = h; shareW[nh] = 0; nh++; }
          shareW[k] += w;
        }
        let top = 0; for (let k = 0; k < nh; k++) if (shareW[k] > top) top = shareW[k];
        share = tot > 0 ? top / tot : 1;
      }
      out.domShare = share;
    }
    if (opts.logShare) { // #2721, #4854
      const on = hit ? hit.on : method === "nn" ? [used[0]] : used;
      const kw = !hit && method === "ok" && okRes?.weights ? okRes.weights : null, pw = method === "mls1" || method === "ok" ? 2 : power;
      let num = 0, den = 0;
      for (let i = 0; i < on.length; i++) {
        const u = on[i], w = kw ? Math.max(0, kw[i]) : hit || method === "nn" ? u.len : u.len / Math.pow(u.d2, pw / 2), v = w * Math.max(0, u.p.rawValue ?? u.value);
        den += v; num += v * (u.p.logFrac || 0);
      }
      if (den > 0) out.logShare = num / den;
    }
    if (mlsMode) out.mlsMode = mlsMode; // #516
    if (method === "ok") { // #709 — an exact hit has no kriging error at that point
      if (!okRes) { out.okMode = "exact"; out.kv = hit?.spread ?? 0; } // #4704
      else if (okRes.fallback) out.okMode = "fallbackIdw";
      else {
        out.okMode = "kriged"; out.kv = okRes.kv; if (okRes.negative) out.okNeg = true; if (okRes.clampedLow) out.okLow = true; if (okRes.clampedHigh) out.okHigh = true;
        // #1027 — the nearest composite beyond the range: every covariance to the block is 0, so the "kriged" value is a
        // redundancy-weighted mean of the neighbours
        let m2 = Infinity; for (const u of used) if (u.d2 < m2) m2 = u.d2;
        if (Math.sqrt(m2) > opts.variogram.range) out.okFar = true;
      }
    }
    if (wantSupport) out.support = supportFrom(candidates, used, holes, cx, cy, cz, bracketTol, bracketMax, opts.supportRef > 0 ? opts.supportRef : opts.searchRadius, opts.supportRef > 0, holeBr ? holeBr(cx, cy, cz, cellDom) : null); // supportRef: #1411; holeBr: #3275
    return out;
  };
}

// TASKS.csv #3275 (Galore Creek review) — 'between holes' from the hole traces within the search, not from the samples used: on the same holes
// and lattice 2 % of the copper blocks were 'interpolated' (16 samples at 8 a hole are two 16 m runs of core) against 24 % of the specific-
// gravity blocks (144 short pieces spread down the holes), so the class measured how closely a hole is sampled, not how it is drilled.
// A block is between holes when the sample points within the search radius, from at least two holes, lie on both sides of it along x, y and
// z (by more than `tol`, half a cell, as before). Each hole's points are thinned to one every `step` m along it, which changes nothing
// about which sides they lie on but keeps the test cheap; the walk goes nearest bucket first and stops once all six sides and two holes are
// seen. With a domain rule, only the points of the block's domain count (undefined: no domain rule). -> (x, y, z, domain) => boolean
// TASKS.csv #4213 (Kendal review: 5 holes at 3 drill sites) — two holes of one pad (a shared collar, or collars a few metres apart) are one drill site: a block
// whose samples come from one pad only is not 'between holes'. Each hole's top sample stands for its collar; tops are grouped as the Estimation dialog's
// drill-site count groups collars (lib/holeSpacing.js padSites: a tenth of the spacing, 3 to 25 m, the same pads in any order: #4851). -> Map(hole_id -> site index)
export function drillSitesOf(byHole) { return sitesAndPad(byHole).siteOf; }
function sitesAndPad(byHole) {
  const tops = [];
  for (const [id, arr] of byHole) { let t = arr[0]; for (const q of arr) if (q.z > t.z || (q.z === t.z && (q.x - t.x || q.y - t.y) < 0)) t = q; tops.push({ id, x: t.x, y: t.y }); } // #4851 — a flat hole: not whichever sample came first
  const padM = padRuleM(tops); // TASKS.csv #4293 — the one pad rule (this took the median nearest-top distance over every pair: all-pairs, and its own edge cases)
  const { of } = padSites(tops, padM), siteOf = new Map();
  for (const t of tops) if (of.has(t)) siteOf.set(t.id, of.get(t).k);
  return { siteOf, padM };
}
// TASKS.csv #4231 (Kendal review; Main's rule B, 2026-11-30) — Min distinct holes: holes of one pad count once where the samples they give the
// block lie within the pad distance of each other. The rule is about samples that are not independent: near a shared collar two holes sample
// the same rock, while fans spread apart at depth keep counting as separate holes (counting pads outright cost the open Macpass sample, fanned
// from underground stations, 57 of its 468 drilled blocks at a 40 m search).
// -> (Set of hole ids, used: the block's samples used [{ hole_id, p }]) => the holes counted (holes.size when minHoles is 1 or no two share a pad)
// .siteKey(hole) names a hole's pad (the hole itself when it is on none); .groups(holes, used) -> Map(hole -> the group it counts in): #6133
export function siteCounter(samplePoints, minHoles) {
  const bySize = (holes) => holes.size;
  bySize.siteKey = (h) => h; bySize.groups = (holes) => new Map([...holes].map((h) => [h, h]));
  if (!(minHoles > 1)) return bySize;
  const byHole = new Map();
  const X = (p) => p.wx ?? p.x, Y = (p) => p.wy ?? p.y, Z = (p) => p.wz ?? p.z; // the real frame under a trend
  for (const p of samplePoints) { if (!Number.isFinite(X(p)) || !Number.isFinite(Y(p)) || !Number.isFinite(Z(p))) continue; let a = byHole.get(p.hole_id); if (!a) byHole.set(p.hole_id, (a = [])); a.push({ x: X(p), y: Y(p), z: Z(p) }); }
  const { siteOf, padM } = sitesAndPad(byHole);
  if (new Set(siteOf.values()).size === siteOf.size) return bySize;
  const pad2 = padM * padM, bySite = new Map(), pts = new Map();
  const near = (a, b) => { for (const p of a) for (const q of b) if ((X(p) - X(q)) ** 2 + (Y(p) - Y(q)) ** 2 + (Z(p) - Z(q)) ** 2 <= pad2) return true; return false; };
  const count = (holes, used = [], group = null) => {
    bySite.clear();
    for (const h of holes) { const s = siteOf.get(h); if (s === undefined) continue; let a = bySite.get(s); if (!a) bySite.set(s, (a = [])); a.push(h); }
    let n = holes.size, shared = false;
    for (const hs of bySite.values()) if (hs.length > 1) shared = true;
    if (!shared) return n;
    pts.clear();
    for (const u of used) { const p = u.p || u; let a = pts.get(u.hole_id); if (!a) pts.set(u.hole_id, (a = [])); a.push(p); }
    for (const hs of bySite.values()) {
      if (hs.length < 2) continue;
      // groups of the pad's holes whose samples here lie within the pad distance (joined pairwise): each group counts once
      const grp = hs.map((_, i) => i), root = (i) => { while (grp[i] !== i) i = grp[i] = grp[grp[i]]; return i; };
      for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
        const ri = root(i), rj = root(j);
        if (ri !== rj && near(pts.get(hs[i]) || [], pts.get(hs[j]) || [])) { grp[rj] = ri; n--; }
      }
      if (group) hs.forEach((h, i) => group.set(h, hs[root(i)]));
    }
    return n;
  };
  count.siteKey = (h) => { const s = siteOf.get(h); return s === undefined ? h : `site\u0000${s}`; };
  count.groups = (holes, used) => { const g = new Map([...holes].map((h) => [h, h])); count(holes, used, g); return g; };
  return count;
}
export const ONE_SIDE_GAP = 19; // sectors of 10 degrees: two holes facing each other across the block leave 17 or 18
// the longest run of empty sectors round the circle (36 bits in two halves)
function widestGap(lo, hi) {
  let first = -1, last = -1, gap = 0;
  for (let s = 0; s < 36; s++) if (s < 18 ? lo & (1 << s) : hi & (1 << (s - 18))) { if (first < 0) first = s; else gap = Math.max(gap, s - last - 1); last = s; }
  return first < 0 ? 36 : Math.max(gap, first + 36 - last - 1);
}
// two unit vectors across the holes' common direction (the main axis of their first-to-last sample lines; vertical when there is none)
function acrossHoles(holes) {
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (const a of holes) { let p = a[0], q = a[0]; for (const s of a) { if (s.z < p.z || (s.z === p.z && s.x < p.x)) p = s; if (s.z > q.z || (s.z === q.z && s.x > q.x)) q = s; } const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, L = Math.hypot(x, y, z); if (!(L > 0)) continue; xx += (x * x) / L; xy += (x * y) / L; xz += (x * z) / L; yy += (y * y) / L; yz += (y * z) / L; zz += (z * z) / L; }
  let w = [1e-3, 1e-3, 1];
  for (let k = 0; k < 40; k++) { const t = [xx * w[0] + xy * w[1] + xz * w[2], xy * w[0] + yy * w[1] + yz * w[2], xz * w[0] + yz * w[1] + zz * w[2]], L = Math.hypot(...t); if (!(L > 0)) break; w = t.map((c) => c / L); }
  const L = Math.hypot(...w) || 1; w = w.map((c) => c / L);
  const e = Math.abs(w[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], d = e[0] * w[0] + e[1] * w[1], u = [e[0] - d * w[0], e[1] - d * w[1], -d * w[2]], M = Math.hypot(...u), [a, b, c] = u.map((k) => k / M);
  return [a, b, c, w[1] * c - w[2] * b, w[2] * a - w[0] * c, w[0] * b - w[1] * a];
}
// half: the block's half edges in this frame (lib/samplesRound.js); a cube of `tol` when none is given
function makeHoleBracketer(points, { searchRadius = null, step = 1, tol = 0, half = null } = {}) {
  const byHole = new Map();
  for (const p of points) { if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue; let a = byHole.get(p.hole_id); if (!a) byHole.set(p.hole_id, (a = [])); a.push(p); }
  const siteOf = drillSitesOf(byHole); // #4213 — 'two holes' is two drill sites
  const X = [], Y = [], Z = [], H = [], D = [];
  let hid = 0, xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity, zmin = Infinity, zmax = -Infinity;
  const s2 = Math.max(step, 1e-6) ** 2;
  for (const [holeId, arr] of byHole) {
    hid = siteOf.get(holeId) ?? hid; // #4213 — the hole's drill site, not the hole
    // along the hole: by the distance from one end of it (the point farthest from the first)
    const a0 = arr[0]; let end = a0, far = -1;
    for (const q of arr) { const d = (q.x - a0.x) ** 2 + (q.y - a0.y) ** 2 + (q.z - a0.z) ** 2; if (d > far) { far = d; end = q; } }
    const ord = arr.map((q) => [(q.x - end.x) ** 2 + (q.y - end.y) ** 2 + (q.z - end.z) ** 2, q]).sort((u, v) => u[0] - v[0]);
    let last = null;
    for (let i = 0; i < ord.length; i++) {
      const q = ord[i][1];
      if (last && i < ord.length - 1 && (q.x - last.x) ** 2 + (q.y - last.y) ** 2 + (q.z - last.z) ** 2 < s2 && q.domain === last.domain) continue;
      X.push(q.x); Y.push(q.y); Z.push(q.z); H.push(hid); D.push(q.domain ?? null); last = q; // ?? null: #4710, as the gatherer reads it
      if (q.x < xmin) xmin = q.x; if (q.x > xmax) xmax = q.x; if (q.y < ymin) ymin = q.y; if (q.y > ymax) ymax = q.y; if (q.z < zmin) zmin = q.z; if (q.z > zmax) zmax = q.z;
    }
    hid++;
  }
  const n = X.length;
  if (!n) return () => 0;
  // TASKS.csv #5522 — are the drill holes within the search round the block, or all to one side of it? Seen along the holes (across their common
  // direction), the widest angle with no hole in it: over ONE_SIDE_GAP sectors of 10 degrees they are on one side. It was judged on the 16 samples kept, which at 8 a
  // hole are the two nearest holes: 10 % of the blocks of a 40-hole porphyry were 'between holes' where half lie inside the drilling.
  const [ux, uy, uz, vx, vy, vz] = acrossHoles(byHole.values());
  const r = searchRadius > 0 && Number.isFinite(searchRadius) ? searchRadius : Infinity, r2 = r * r;
  const diag = Math.hypot(xmax - xmin, ymax - ymin, zmax - zmin) || 1;
  const B = Math.max(step, Number.isFinite(r) ? r / 2 : diag / 4, diag / 64);
  const key = (i, j, k) => (i * 4096 + j) * 4096 + k;
  const grid = new Map();
  for (let q = 0; q < n; q++) { const kk = key(Math.floor((X[q] - xmin) / B), Math.floor((Y[q] - ymin) / B), Math.floor((Z[q] - zmin) / B)); let b = grid.get(kk); if (!b) grid.set(kk, (b = [])); b.push(q); }
  const R = Number.isFinite(r) ? Math.ceil(r / B) : Math.ceil(diag / B) + 1;
  const offs = [];
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) offs.push([i, j, k, i * i + j * j + k * k]);
  offs.sort((u, v) => u[3] - v[3]);
  // TASKS.csv #6135 — and with a plane tilted any way between them and the whole block: their outline against the block, exactly. It is tried on the nearest samples first
  // (once they touch the block, all of them do), each time on twice as many. The holes are read every `step` (half a block): where the search cuts a hole its last half block
  // can be missed, and the block is then marked (43 of 15,511 on seven projects), never the other way round
  const edges = half || [[tol, 0, 0], [0, tol, 0], [0, 0, tol]], seen = new Float64Array(3 * n);
  return (cx, cy, cz, domain) => {
    const bi = Math.floor((cx - xmin) / B), bj = Math.floor((cy - ymin) / B), bk = Math.floor((cz - zmin) / B);
    let nx = false, px = false, ny = false, py = false, nz = false, pz = false, h1 = -1, two = false, lo = 0, hi = 0, round = false, m = 0, next = 16; // lo / hi: the 36 sectors seen, 18 bits each
    for (let o = 0; o < offs.length; o++) {
      const b = grid.get(key(bi + offs[o][0], bj + offs[o][1], bk + offs[o][2]));
      if (!b) continue;
      for (let t = 0; t < b.length; t++) {
        const q = b[t];
        if (domain !== undefined && D[q] !== domain) continue;
        const ox = X[q] - cx, oy = Y[q] - cy, oz = Z[q] - cz;
        if (ox * ox + oy * oy + oz * oz > r2) continue;
        seen[3 * m] = ox; seen[3 * m + 1] = oy; seen[3 * m + 2] = oz; m++;
        if (ox < -tol) nx = true; else if (ox > tol) px = true;
        if (oy < -tol) ny = true; else if (oy > tol) py = true;
        if (oz < -tol) nz = true; else if (oz > tol) pz = true;
        if (!two) { if (h1 < 0) h1 = H[q]; else if (H[q] !== h1) two = true; }
        if (!round) {
          const a = ox * ux + oy * uy + oz * uz, b2 = ox * vx + oy * vy + oz * vz;
          if (a * a + b2 * b2 <= tol * tol) round = true; // a hole through the block
          else { const s = Math.min(35, Math.floor(((Math.atan2(b2, a) + Math.PI) * 18) / Math.PI)); if (s < 18) lo |= 1 << s; else hi |= 1 << (s - 18); }
        }
      }
      if (two && nx && px && ny && py && nz && pz && m >= next && (round || (round = widestGap(lo, hi) <= ONE_SIDE_GAP))) {
        if (samplesTouchBlock(seen, m, edges)) return 2;
        next = 2 * m;
      }
    }
    if (!(two && nx && px && ny && py && nz && pz)) return 0;
    return (round || widestGap(lo, hi) <= ONE_SIDE_GAP) && samplesTouchBlock(seen, m, edges) ? 2 : 1; // 1: between holes along x, y and z, but all of them to one side
  };
}

// TASKS.csv #91/#92 — the classification itself, shared by makeCellEstimator's fused path and by the
// standalone makeSupportClassifier (which exists so a mesh's VERTICES can be classified after the fact,
// where there is no grid pass to fuse into). `candidates` is the sorted in-radius list, `used` its
// nearest-maxSamples prefix — i.e. exactly the samples that produced the estimate.
// farUnsupported (#1411): with no search radius, `searchRadius` is a reference distance from the data (the caller's supportRef), and an
// estimate farther than it from every sample, not bracketed, is classed unsupported: on Silvertip a block 1 km from any hole was
// "extrapolated", like one 25 m away, and the support index never fell below 0.39 (scored against the 2.4 km grid diagonal).
function supportFrom(candidates, used, holes, cx, cy, cz, bracketTol, bracketMax, searchRadius, farUnsupported = false, betweenHoles = null) { // betweenHoles: #3275
  let anyNegX = false, anyPosX = false, anyNegY = false, anyPosY = false, anyNegZ = false, anyPosZ = false;
  const allHoles = new Set();
  const wide = candidates.length > bracketMax ? candidates.slice(0, bracketMax) : candidates;
  for (let i = 0; i < wide.length; i++) {
    const p = wide[i].p;
    const ox = p.x - cx, oy = p.y - cy, oz = p.z - cz;
    if (ox < -bracketTol) anyNegX = true; else if (ox > bracketTol) anyPosX = true;
    if (oy < -bracketTol) anyNegY = true; else if (oy > bracketTol) anyPosY = true;
    if (oz < -bracketTol) anyNegZ = true; else if (oz > bracketTol) anyPosZ = true;
    allHoles.add(wide[i].hole_id);
  }
  const dataBracketed = anyNegX && anyPosX && anyNegY && anyPosY && anyNegZ && anyPosZ && allHoles.size >= 2;

  let negX = false, posX = false, negY = false, posY = false, negZ = false, posZ = false;
  let octMask = 0;
  for (let i = 0; i < used.length; i++) {
    const p = used[i].p;
    const ox = p.x - cx, oy = p.y - cy, oz = p.z - cz;
    if (ox < -bracketTol) negX = true; else if (ox > bracketTol) posX = true;
    if (oy < -bracketTol) negY = true; else if (oy > bracketTol) posY = true;
    if (oz < -bracketTol) negZ = true; else if (oz > bracketTol) posZ = true;
    octMask |= 1 << ((ox >= 0 ? 1 : 0) | (oy >= 0 ? 2 : 0) | (oz >= 0 ? 4 : 0));
  }
  let nOctants = 0;
  for (let b = 0; b < 8; b++) if (octMask & (1 << b)) nOctants++;
  const bracketed = { x: negX && posX, y: negY && posY, z: negZ && posZ };
  // Two distinct holes is part of the definition, not an extra constraint: one hole is a line, and a
  // line cannot bracket a point in 3-space no matter how many composites are strung along it.
  const usedSurround = bracketed.x && bracketed.y && bracketed.z && holes.size >= 2;
  // TASKS.csv #3275 — with the hole bracketer, 'interpolated' is 'between holes' (the traces in the search surround it); a block between holes
  // with all those holes to one side of it is counted apart (oneSided; #5522), whatever the class says
  // TASKS.csv #5522 — one-sided by the holes within the search (betweenHoles 1), no longer by the samples kept
  const isInterp = betweenHoles == null ? usedSurround : betweenHoles > 0;
  const oneSided = betweenHoles === 1;
  const nearest = Math.sqrt(used[0].d2);
  const far = farUnsupported && !isInterp && nearest > searchRadius;
  return {
    cls: isInterp ? SUPPORT_INTERPOLATED : far ? SUPPORT_UNSUPPORTED : SUPPORT_EXTRAPOLATED,
    code: isInterp ? 2 : far ? 0 : 1,
    nearest, nearestPoint: used[0].p, nSamples: used.length, nHoles: holes.size, nOctants, bracketed, dataBracketed: betweenHoles == null ? dataBracketed : false, oneSided, // #3275 — dataBracketed (the 64 nearest) only without the hole test
    nHolesWide: allHoles.size, nWide: wide.length,
    index: supportIndex({ nearest, nHoles: holes.size, nOctants, searchRadius }),
  };
}

// ---------------------------------------------------------------------------------------------
// TASKS.csv #91 / #92 — data-support classification.
//
// #91 asks every estimated region to say which of three things it is:
//   INTERPOLATED — the position is BRACKETED by data: the informing composites lie on BOTH sides of it
//                  along all three axes, and come from at least two distinct drillholes. This is the
//                  only class where the estimate is an interpolation in the literal sense.
//   EXTRAPOLATED — an estimate WAS produced (samples were in range and every constraint passed), but
//                  the data all lie to one side: the value is being carried outward from the data, not
//                  between it. Everything below the deepest intercept, and everything outboard of the
//                  last hole in a section, lands here.
//   UNSUPPORTED  — no estimate at all: too few samples, or too few distinct holes, inside the search
//                  radius. Already how the estimator behaves (it returns null rather than a zero) —
//                  this just gives that state a name so it can be counted and drawn.
//
// This generalises the two findings the NI 43-101/QP review (#257, #258) landed. #257 established that
// a grade shell can close against the SEARCH-RADIUS WALL and still report a confident watertight
// tonnage; #258 that a huge share of blocks can be informed by a single hole (88% of blocks on the real
// Harry Property dataset). Both are special cases of the same thing: the output looks equally confident
// everywhere, while the data behind it is not. Classifying every cell, and reporting the split, makes
// that visible for the whole model rather than only at the shell boundary.
//
// WHY AXIS BRACKETING, and its honest limits. The bracket test is "is there a sample with a negative
// offset AND a sample with a positive offset, on each of x, y, z". That is a deliberately conservative
// approximation of the convex-hull test #91's notes describe: hull containment is the exact statement,
// but an exact 3-D hull test per cell (240 candidate separating planes for a 16-point neighbourhood) is
// far too expensive to run at MAX_BLOCKS, and axis bracketing is strictly WEAKER — every hull-interior
// point is axis-bracketed, so this can call a point interpolated that a hull test would not, but never
// the reverse. It is also grid-axis dependent, which for a rotated deposit means it under-reports
// "interpolated" rather than over-reports it. Under-reporting support is the safe direction to err.
//
// `bracketTol` guards the case that would otherwise be a lie: samples down ONE near-vertical hole have
// tiny, sign-random x/y offsets, and a naive sign test would call a cell alongside that hole "bracketed"
// on the strength of centimetre-scale survey wobble. An offset must exceed bracketTol on an axis to
// count as bracketing it — callers pass half the cell size, so bracketing has to be real at the scale
// the model is actually drawn at.
export const SUPPORT_INTERPOLATED = "interpolated";
export const SUPPORT_EXTRAPOLATED = "extrapolated";
export const SUPPORT_UNSUPPORTED = "unsupported";
// Green / amber / red, as the design doc asked for.
export const SUPPORT_CODES = { unsupported: 0, extrapolated: 1, interpolated: 2 };

// TASKS.csv #92 — the CONTINUOUS sibling of the 3-bucket classification above.
//
// NAMING, DELIBERATELY: this is the "Data Support Index", not a confidence interval, not a probability,
// and not an estimation variance. It is a geometric heuristic computed from three things the search
// neighbourhood actually knows — how far the nearest composite is, how many distinct holes informed the
// cell, and how well the samples surround it — combined as a geometric mean of three 0–1 sub-scores:
//
//   fDist  = 1 - (nearest sample distance / search radius),  clamped to [0,1]
//   fHoles = min(nHoles, 3) / 3
//   fGeom  = min(occupied octants, 6) / 6
//   index  = cbrt(fDist * fHoles * fGeom)
//
// A geometric mean, not an average, so that any single component going to zero takes the index with it:
// a cell 5 m from a composite but informed by one hole from one direction is NOT well supported, and an
// arithmetic mean would let its distance term hide that.
//
// What it is NOT, and must never be presented as: kriging variance. Ordinary kriging derives an
// estimation variance from a FITTED VARIOGRAM — a measured model of how the grade itself decorrelates
// with distance. Nothing here measures grade continuity at all; the index would return exactly the same
// number for a nuggety vein and a smoothly-zoned porphyry drilled on the same pattern. It answers "how
// much data is near this cell and how well does it surround it", which is a question about the DRILL
// PATTERN, not about the deposit. Labelling that as confidence would be exactly the overclaiming the QP
// review (#257–#270) spent its effort removing from this app. All UI copy must call it data support.
export function supportIndex({ nearest, nHoles, nOctants, searchRadius }) {
  const fDist = Number.isFinite(searchRadius) && searchRadius > 0
    ? Math.max(0, Math.min(1, 1 - nearest / searchRadius))
    : 1; // no bounded radius => distance carries no information here; say so rather than invent a scale
  const fHoles = Math.min(nHoles, 3) / 3;
  const fGeom = Math.min(nOctants, 6) / 6;
  const prod = fDist * fHoles * fGeom;
  return prod <= 0 ? 0 : Math.cbrt(prod);
}

// Returns (x, y, z) => { cls, code, nearest, nSamples, nHoles, nOctants, bracketed:{x,y,z}, index }.
// Takes the SAME opts object as makeCellEstimator so the classification describes the neighbourhood the
// estimate was actually built from — pass the estimator's own opts through verbatim, plus `bracketTol`.
export function makeSupportClassifier(samplePoints, opts = {}) {
  const { searchRadius = null, maxSamples = 16, bracketTol = 0 } = opts;
  // The WIDER neighbourhood used only for `dataBracketed` (see supportFrom). It must be an explicit,
  // bounded number, not "everything in the search radius": makeNeighbourGatherer's ring walk stops as
  // soon as the nearest `maxSamples` are provably settled, so extra candidates beyond that are an
  // artefact of which buckets the walk happened to touch — reading them would make dataBracketed depend
  // on bucket geometry rather than on the data. Caught in verification: a cell with all four holes
  // inside a 400 m search radius reported only one hole in its neighbourhood.
  const bracketMax = Math.max(maxSamples, Math.min(64, maxSamples * 4));
  const gather = makeNeighbourGatherer(samplePoints, { ...opts, maxSamples: bracketMax });
  const holeBr = opts.holeBracket !== false ? makeHoleBracketer(samplePoints, { searchRadius, step: Math.max(bracketTol, 1), tol: bracketTol, half: opts.blockHalf }) : null; // #3275; blockHalf: #6135
  const pick = sampleChooser(samplePoints, opts); // #4710 — the estimator's rule
  const none = {
    cls: SUPPORT_UNSUPPORTED, code: 0, nearest: Infinity, nSamples: 0, nHoles: 0,
    nOctants: 0, bracketed: { x: false, y: false, z: false }, dataBracketed: false,
    nHolesWide: 0, nWide: 0, index: 0,
  };

  return (cx, cy, cz) => {
    const dists = gather(cx, cy, cz), picked = pick(dists, gather.cut ? (ask) => gather(cx, cy, cz, 0, ask) : null);
    if (!picked || picked.skip) return none;
    const { candidates, used, holes, cellDom } = picked;
    return supportFrom(candidates, used, holes, cx, cy, cz, bracketTol, bracketMax, opts.supportRef > 0 ? opts.supportRef : searchRadius, opts.supportRef > 0, holeBr ? holeBr(cx, cy, cz, cellDom) : null); // supportRef: #1411; holeBr: #3275
  };
}

// TASKS.csv #91 — one-line human summary of a classification tally, used verbatim in run notices and in
// the surface panel so the wording can't drift between them.
// TASKS.csv #2071 (review #2013, Woodjam) — opts.tool "shell": the Grade shell has no Max samples or samples-per-hole control (it takes the
// 16 nearest samples), so its advice names what its pane does have
// TASKS.csv #2066 (review #2013, Woodjam) — beyond: the blocks out of every composite's reach (supportBeyondReach). They are counted
// unsupported in the grid (#1416 keeps the counts the same with or without the reach mask) but are not part of the estimate, so the
// shares are of the blocks within reach: '14,732,059 unsupported (100%)' beside a dialog that said only 25,490 blocks count
export function supportInReach(counts, beyond = 0) {
  if (!counts) return counts;
  const b = Math.max(0, Math.min(Number(beyond) || 0, counts.unsupported || 0));
  return b ? { ...counts, unsupported: (counts.unsupported || 0) - b } : counts;
}
// the blocks of a run's grid that lie out of reach: { grid: { nx, ny, nz } } or { nx, ny, nz }, with blocksInReach
export function supportBeyondReach(run) {
  const g = run?.grid || run;
  if (!g || !Number.isFinite(run?.blocksInReach)) return 0;
  return Math.max(0, g.nx * g.ny * g.nz - run.blocksInReach);
}
export function summarizeSupport(counts0, { tool = "estimate", beyond = 0 } = {}) {
  const counts = supportInReach(counts0, beyond);
  const total = (counts.interpolated || 0) + (counts.extrapolated || 0) + (counts.unsupported || 0);
  if (!total) return "no cells classified";
  const pct = (n) => `${Math.round((100 * (n || 0)) / total)}%`;
  let s = `${(counts.interpolated || 0).toLocaleString()} interpolated (${pct(counts.interpolated)}), `
    + `${(counts.extrapolated || 0).toLocaleString()} extrapolated (${pct(counts.extrapolated)}), `
    + `${(counts.unsupported || 0).toLocaleString()} unsupported (${pct(counts.unsupported)})`;
  // TASKS.csv #3275 — the class is 'between holes' (the traces within the search surround the cell); the cells whose estimate drew on samples
  // (#5522: whose holes in the search are all to one side) are said apart. searchLimited (the 64 nearest composites surround it) stays for runs saved before.
  if (counts.oneSided) {
    s += `. Of the interpolated cells (between holes along x, y and z), ${counts.oneSided.toLocaleString()} have every sample within the search on one side of them, and are not counted as interpolated in a grade-tonnage table`;
  }
  if (counts.searchLimited) {
    s += `. Of the extrapolated cells, ${counts.searchLimited.toLocaleString()} DO have data surrounding them among the nearest composites the search read (up to 64) — the neighbourhood simply never reached it (every sample used came from nearer composites in fewer holes). ${tool === "shell" ? "Longer composites would convert those (a grade shell takes the 16 nearest samples per cell; Max samples and samples per hole are set in Estimate grade into block model)." : "Raising max samples, lengthening composites, or limiting samples per hole would convert those."}`;
  }
  return s;
}

// TASKS.csv #87 — method table. Kept in one place so the estimator, the modal's dropdown and the
// parameter-provenance stamp can never disagree about what a stored `method` string means.
// Ordinary kriging ("ok") is here since TASKS.csv #709, with its variogram resolved up front (resolveVariogram).
// TASKS.csv #709 — ordinary kriging at one point. Covariance C(h) = sill - gamma(h) (C(0) = sill: the nugget is a
// jump at h > 0). Solves the (n+1) x (n+1) system [C 1; 1' 0] [w; mu] = [c0; 1] by Gaussian elimination with
// partial pivoting (n <= maxSamples, so at most a few dozen unknowns). Returns { value, kv, negative } or null when
// the system is singular. kv = sill - sum(w c0) - mu: the kriging variance, in the grade's squared units.
export function okEstimate(used, cx, cy, cz, vg) {
  const n = used.length;
  if (!n) return null;
  if (n === 1) return { value: used[0].value, kv: Math.max(0, 2 * (vg.sill - covAt(Math.sqrt(used[0].d2), vg))), negative: false, weights: [1] }; // w = 1, mu = c0 - sill
  const m = n + 1;
  // TASKS.csv #1027 — covariances divided by the sill (the weights are unchanged). Unscaled, the unbiasedness row's pivot
  // is ~n / sill while the singularity test was 1e-12 x sill: with a grade variance in the millions (Cu in ppm2, Woodjam
  // sill 3.55M) every system was declared singular and fell back to IDW2.
  const s = vg.sill, four = used[0].p.s4 !== undefined; // four: #5990
  const A = new Float64Array(m * m), b = new Float64Array(m);
  for (let i = 0; i < n; i++) {
    const pi = used[i].p;
    for (let j = i; j < n; j++) {
      const pj = used[j].p;
      const c = (i === j ? s : covAt(four ? Math.hypot(pi.x - pj.x, pi.y - pj.y, pi.z - pj.z, pi.s4 - pj.s4) : Math.hypot(pi.x - pj.x, pi.y - pj.y, pi.z - pj.z), vg)) / s;
      A[i * m + j] = c; A[j * m + i] = c;
    }
    A[i * m + n] = 1; A[n * m + i] = 1;
    b[i] = covAt(Math.sqrt(used[i].d2), vg) / s;
  }
  A[n * m + n] = 0; b[n] = 1;
  const rhs = Float64Array.from(b);
  for (let col = 0; col < m; col++) {
    let piv = col, best = Math.abs(A[col * m + col]);
    for (let r = col + 1; r < m; r++) { const v = Math.abs(A[r * m + col]); if (v > best) { best = v; piv = r; } }
    if (best < 1e-12) return null; // scaled system: covariances in units of the sill
    if (piv !== col) {
      for (let k = 0; k < m; k++) { const t = A[col * m + k]; A[col * m + k] = A[piv * m + k]; A[piv * m + k] = t; }
      const t = rhs[col]; rhs[col] = rhs[piv]; rhs[piv] = t;
    }
    const d = A[col * m + col];
    for (let r = col + 1; r < m; r++) {
      const f = A[r * m + col] / d;
      if (f === 0) continue;
      for (let k = col; k < m; k++) A[r * m + k] -= f * A[col * m + k];
      rhs[r] -= f * rhs[col];
    }
  }
  const x = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) {
    let s = rhs[r];
    for (let k = r + 1; k < m; k++) s -= A[r * m + k] * x[k];
    x[r] = s / A[r * m + r];
  }
  let value = 0, wc = 0, negative = false;
  for (let i = 0; i < n; i++) { value += x[i] * used[i].value; wc += x[i] * b[i]; if (x[i] < -1e-9) negative = true; }
  if (!Number.isFinite(value)) return null;
  return { value, kv: Math.max(0, s * (1 - wc - x[n])), negative, weights: x }; // weights: #934 (x[0..n-1]; x[n] is the multiplier, in sill units)
}
function covAt(h, vg) { return h <= 0 ? vg.sill : vg.sill - variogramModelValue(h, vg); }

function methodPower(method) {
  return method === "idw3" ? 3 : method === "idw1" ? 1 : method === "idw2" ? 2 : null;
}

// Length-weighted inverse-distance. TASKS.csv #262 — weight is length / d^power.
// TASKS.csv #3163 — a set's members' values at a block from the samples and weights its own value used (values[m][point._mi]): the nearest
// sample's (NN), the exact hit's, IDW with the same weights, or MLS refitted to the member's values on the same neighbourhood (its fallback,
// IDW², when the primary's fit fell back). The same arithmetic as the primary's, so a member estimated this way equals its own run.
function memberValuesAt(MV, used, method, power, mlsMode, cx, cy, cz, hit) {
  const M = MV.length, out = new Array(M);
  const at = (m, s) => MV[m][s.p._mi];
  if (hit) { for (let m = 0; m < M; m++) out[m] = collocated(hit.on.map((s) => ({ ...s, value: at(m, s) }))).value; return out; } // #4704
  if (method === "nn") { for (let m = 0; m < M; m++) out[m] = at(m, used[0]); return out; }
  const idw = (m, pw) => { let wSum = 0, vSum = 0, lo = Infinity, hi = -Infinity; for (let i = 0; i < used.length; i++) { const s = used[i], w = s.len / Math.pow(s.d2, pw / 2), v = at(m, s); wSum += w; vSum += w * v; if (v < lo) lo = v; if (v > hi) hi = v; } return wSum > 0 ? heldWithin(vSum / wSum, lo, hi) : null; }; // held: #6137
  for (let m = 0; m < M; m++) {
    if (method === "mls1") {
      if (mlsMode === "idw") { out[m] = idw(m, 2); continue; }
      const r = mlsLinear(used.map((s) => ({ ...s, value: at(m, s) })), cx, cy, cz);
      out[m] = r ? r.value : idw(m, 2);
    } else out[m] = idw(m, power);
  }
  return out;
}
// TASKS.csv #6137 — a weighted mean lies within its samples: twelve samples of 5 % gave 4.999999999999999 %, and a 5 % cut-off then counted no
// block. Held there, samples of one grade give that grade exactly.
const heldWithin = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
function idwValue(used, power) {
  let wSum = 0, vSum = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < used.length; i++) {
    const s = used[i];
    const w = s.len / Math.pow(s.d2, power / 2);
    wSum += w; vSum += w * s.value;
    if (s.value < lo) lo = s.value; if (s.value > hi) hi = s.value;
  }
  return wSum > 0 ? heldWithin(vSum / wSum, lo, hi) : null;
}

// TASKS.csv #87 — moving least squares, degree 1: weighted-least-squares fit of v ≈ a + b·dx + c·dy +
// e·dz through the neighbourhood, using the SAME singular weights (length / d²) as IDW², evaluated at
// the cell centre (offsets are relative to it, so the answer is just `a`). Two properties that make
// this a genuinely different method rather than IDW with extra steps:
//   * it reproduces a linear grade trend EXACTLY, where IDW cannot (IDW's estimate is always a convex
//     combination of the samples, so it flattens a trend and puts a bullseye on every hole);
//   * singular weights make it an exact interpolator at a sample position, same as IDW.
// Returns null when the normal equations are singular — fewer than 4 samples, or a degenerate
// neighbourhood (all samples down one straight hole is the common real case), where a plane is not
// determined. The caller falls back to IDW² rather than emitting a fitted-looking number from an
// underdetermined system.
// The result is clamped to [min, max] of the samples used: an unclamped local plane will happily
// extrapolate a negative grade, or a grade above anything ever assayed, at the edge of a neighbourhood.
function mlsLinear(used, cx, cy, cz) {
  if (used.length < 4) return mlsReduced(used, cx, cy, cz); // #516 — too few for a 3D plane; maybe enough in-plane
  // Normal equations for the 4-parameter model, built directly (M is 4x4 symmetric).
  const M = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const rhs = [0, 0, 0, 0];
  let vMin = Infinity, vMax = -Infinity, scale = 0;
  const wMax = largestWeight(used); // #5315
  for (let i = 0; i < used.length; i++) {
    const s = used[i];
    const p = s.p;
    const b = [1, p.x - cx, p.y - cy, p.z - cz];
    const w = s.len / s.d2 / wMax;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) M[r * 4 + c] += w * b[r] * b[c];
      rhs[r] += w * b[r] * s.value;
    }
    if (s.value < vMin) vMin = s.value;
    if (s.value > vMax) vMax = s.value;
    const m = Math.max(Math.abs(b[1]), Math.abs(b[2]), Math.abs(b[3]));
    if (m > scale) scale = m;
  }
  const sol = solve4(M, rhs, scale);
  if (sol == null) return mlsReduced(used, cx, cy, cz); // #516 — rank-deficient: fit within the samples' subspace
  const a = sol[0];
  if (!Number.isFinite(a)) return null;
  return { value: a < vMin ? vMin : a > vMax ? vMax : a, rank: 3 };
}

// TASKS.csv #5315 — the fits are made on weights divided by the largest one. A fit is the same whatever the weights are multiplied by, but the
// singularity test (below) is not: length / distance² is tiny at a few hundred metres, and a good system read as singular.
function largestWeight(used) {
  let w = 0;
  for (let i = 0; i < used.length; i++) { const v = used[i].len / used[i].d2; if (v > w) w = v; }
  return w > 0 && Number.isFinite(w) ? w : 1;
}

// TASKS.csv #516 — the linear trend fitted inside the samples' OWN subspace when they don't span 3D: holes drilled
// on one section give coplanar samples, and the 4-parameter fit is singular whatever the data. The weighted
// spread of the sample offsets is eigen-decomposed (3x3 Jacobi); axes with real spread are kept (a plane = 2, a
// line = 1) and the value is fitted as v = a + Σ g_k (offset · axis_k) — `a` is the trend's value at the cell's
// projection onto the samples' plane / line (nothing can be said about the trend across it). Rank 0 (all samples
// at one point) returns null -> IDW².
function mlsReduced(used, cx, cy, cz) {
  const n = used.length;
  if (n < 2) return null;
  let W = 0; const m = [0, 0, 0];
  const off = used.map((s) => [s.p.x - cx, s.p.y - cy, s.p.z - cz]);
  const wMax = largestWeight(used); // #5315
  const w = used.map((s) => s.len / s.d2 / wMax);
  for (let i = 0; i < n; i++) { W += w[i]; for (let k = 0; k < 3; k++) m[k] += w[i] * off[i][k]; }
  for (let k = 0; k < 3; k++) m[k] /= W;
  const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] += w[i] * (off[i][r] - m[r]) * (off[i][c] - m[c]) / W;
  const { values, vectors } = jacobiEigen3(C);
  const top = Math.max(...values);
  if (!(top > 0)) return null;
  const axes = [0, 1, 2].filter((k) => values[k] > 1e-6 * top).sort((a, b) => values[b] - values[a]).slice(0, 2).map((k) => [vectors[k * 3], vectors[k * 3 + 1], vectors[k * 3 + 2]]);
  const k = axes.length, dim = k + 1;
  if (n < dim) return null;
  const M = new Array(dim * dim).fill(0), rhs = new Array(dim).fill(0);
  let vMin = Infinity, vMax = -Infinity, scale = 0;
  for (let i = 0; i < n; i++) {
    const b = [1, ...axes.map((ax) => off[i][0] * ax[0] + off[i][1] * ax[1] + off[i][2] * ax[2])];
    for (let r = 0; r < dim; r++) { for (let c = 0; c < dim; c++) M[r * dim + c] += w[i] * b[r] * b[c]; rhs[r] += w[i] * b[r] * used[i].value; }
    const v = used[i].value; if (v < vMin) vMin = v; if (v > vMax) vMax = v;
    for (let j = 1; j < dim; j++) scale = Math.max(scale, Math.abs(b[j]));
  }
  const sol = solveN(M, rhs, dim, scale);
  if (!sol || !Number.isFinite(sol[0])) return null;
  const a = sol[0];
  return { value: a < vMin ? vMin : a > vMax ? vMax : a, rank: k };
}

// symmetric 3x3 eigen-decomposition (cyclic Jacobi); vectors are the columns k -> vectors[k*3 .. k*3+2]
function jacobiEigen3(S) {
  const A = S.slice(), V = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = Math.abs(A[1]) + Math.abs(A[2]) + Math.abs(A[5]);
    if (off < 1e-14 * (Math.abs(A[0]) + Math.abs(A[4]) + Math.abs(A[8]) + 1e-300)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      const apq = A[p * 3 + q];
      if (Math.abs(apq) < 1e-300) continue;
      const theta = (A[q * 3 + q] - A[p * 3 + p]) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = A[k * 3 + p], akq = A[k * 3 + q]; A[k * 3 + p] = c * akp - s * akq; A[k * 3 + q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = A[p * 3 + k], aqk = A[q * 3 + k]; A[p * 3 + k] = c * apk - s * aqk; A[q * 3 + k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = V[k * 3 + p], vkq = V[k * 3 + q]; V[k * 3 + p] = c * vkp - s * vkq; V[k * 3 + q] = s * vkp + c * vkq; }
    }
  }
  return { values: [A[0], A[4], A[8]], vectors: [V[0], V[3], V[6], V[1], V[4], V[7], V[2], V[5], V[8]] };
}

// Gaussian elimination with partial pivoting, n x n (n <= 3 here); singular -> null (same threshold idea as solve4)
function solveN(Min, rhs, n, scale) {
  const A = Min.slice(), b = rhs.slice();
  const tol = 1e-9 * Math.max(1, Math.abs(A[0])) * Math.max(1e-6, scale * scale);
  for (let col = 0; col < n; col++) {
    let piv = col, best = Math.abs(A[col * n + col]);
    for (let r = col + 1; r < n; r++) { const v = Math.abs(A[r * n + col]); if (v > best) { best = v; piv = r; } }
    if (!(best > tol)) return null;
    if (piv !== col) {
      for (let c = 0; c < n; c++) { const t = A[col * n + c]; A[col * n + c] = A[piv * n + c]; A[piv * n + c] = t; }
      const t = b[col]; b[col] = b[piv]; b[piv] = t;
    }
    for (let r = col + 1; r < n; r++) {
      const f = A[r * n + col] / A[col * n + col];
      for (let c = col; c < n; c++) A[r * n + c] -= f * A[col * n + c];
      b[r] -= f * b[col];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let c = r + 1; c < n; c++) s -= A[r * n + c] * x[c]; x[r] = s / A[r * n + r]; }
  return x;
}

// Gaussian elimination with partial pivoting on a 4x4 system. `scale` is the neighbourhood's own
// spatial extent, used to set a singularity threshold that is meaningful in the system's units rather
// than an absolute epsilon (a 0.5 m cell grid and a 500 m one produce wildly different magnitudes).
function solve4(Min, rhs, scale) {
  const A = Min.slice(), b = rhs.slice();
  const tol = 1e-9 * Math.max(1, Math.abs(A[0])) * Math.max(1e-6, scale * scale);
  for (let col = 0; col < 4; col++) {
    let piv = col, best = Math.abs(A[col * 4 + col]);
    for (let r = col + 1; r < 4; r++) { const v = Math.abs(A[r * 4 + col]); if (v > best) { best = v; piv = r; } }
    if (!(best > tol)) return null;
    if (piv !== col) {
      for (let c = 0; c < 4; c++) { const t = A[col * 4 + c]; A[col * 4 + c] = A[piv * 4 + c]; A[piv * 4 + c] = t; }
      const t = b[col]; b[col] = b[piv]; b[piv] = t;
    }
    for (let r = col + 1; r < 4; r++) {
      const f = A[r * 4 + col] / A[col * 4 + col];
      if (f === 0) continue;
      for (let c = col; c < 4; c++) A[r * 4 + c] -= f * A[col * 4 + c];
      b[r] -= f * b[col];
    }
  }
  const x = [0, 0, 0, 0];
  for (let r = 3; r >= 0; r--) {
    let s = b[r];
    for (let c = r + 1; c < 4; c++) s -= A[r * 4 + c] * x[c];
    x[r] = s / A[r * 4 + r];
  }
  return x;
}

// TASKS.csv #292 — the ring walk's stopping rule. `safeD2` is the squared distance below which the
// candidate set is already complete (nothing unscanned can be nearer). The answer is settled once the
// samples that will actually be USED all sit inside that distance and every count constraint that
// could still change with more candidates is satisfied:
//   * we hold at least maxSamples candidates and the maxSamples-th nearest is inside safeD2 (any
//     further point is further away than all of them, so it could never enter the used set), and
//   * with a domain restriction, that must hold for the cell's own domain — which is itself decided by
//     the nearest candidate, so that nearest candidate must be inside safeD2 too.
// Conservative by construction: when it can't prove completeness it simply keeps walking, ending in the
// worst case at the same full scan the old code always did.
// #3256 — settled() without a domain rule, from the gatherer's running figures (the same answers: the kth nearest, the nearest, and with a
// per-hole cap the maxSamples-th smallest of the holes' cap nearest)
function settledRunning(inc, safeD2, maxSamples, need) {
  if (safeD2 <= 0 || !inc.count) return 0;
  if (inc.nearest > safeD2) return 0;
  const kth = inc.count >= need ? inc.top[Math.min(maxSamples, need) - 1] : Infinity;
  if (!inc.perHole) return kth <= safeD2 ? SETTLED : 0;
  if (kth > safeD2) return 0;
  const top = [];
  for (const a of inc.perHole.values()) for (const d2 of a) {
    if (top.length < maxSamples) { let j = top.length - 1; top.push(d2); while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; } top[j + 1] = d2; }
    else if (d2 < top[maxSamples - 1]) { let j = maxSamples - 2; while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; } top[j + 1] = d2; }
  }
  return top.length >= maxSamples && top[maxSamples - 1] <= safeD2 ? SETTLED : 0;
}
// -> 0 (walk on), SETTLED (every candidate that can be used lies within safeD2), or SETTLED_KEEP_ALL (stop, but keep what was found: the
// block gets no estimate: its nearest sample has no code, or two codes tie). TASKS.csv #6059 — with noCodeAsDomain the samples with no code are a domain
// like any other: the walk stopped here too, and the block was made from those met so far, not from the nearest
const SETTLED = 1, SETTLED_KEEP_ALL = 2;
function settled(D2, P, n, safeD2, maxSamples, minSamples, minHoles, restrictToDomain, maxPerHole = 0, noCodeAsDomain = false) {
  if (safeD2 <= 0 || !n) return 0;
  const need = Math.max(maxSamples, minSamples, minHoles, 1);
  // kth smallest d2 among the entries passing `keep`, or Infinity if there aren't k of them. A bounded
  // insertion buffer rather than a sort: this runs once per ring per cell, and sorting the whole
  // candidate list each time was itself a measurable share of the run.
  const kthAndNearest = (keep) => {
    const top = []; // ascending, at most `need` entries
    let nearest = Infinity, count = 0;
    for (let i = 0; i < n; i++) {
      if (keep && !keep(P[i])) continue;
      const d2 = D2[i];
      count++;
      if (d2 < nearest) nearest = d2;
      if (top.length < need) {
        let j = top.length - 1;
        top.push(d2);
        while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; }
        top[j + 1] = d2;
      } else if (d2 < top[need - 1]) {
        let j = need - 2;
        while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; }
        top[j + 1] = d2;
      }
    }
    return { kth: count >= need ? top[Math.min(maxSamples, need) - 1] : Infinity, nearest, count };
  };

  const all = kthAndNearest(null);
  if (all.nearest > safeD2) return 0; // even the nearest sample isn't settled yet
  // #642 — with a per-hole cap the used set can reach past the nearest maxSamples (other holes' samples further
  // out), so it is settled only once the capped selection is full and its furthest member is inside safeD2.
  // Short of that the walk goes on to the search radius (where it stops anyway).
  const cap = perHoleCap(maxSamples, minHoles, maxPerHole), capped = cap !== Infinity;
  // TASKS.csv #662 — the capped selection takes maxSamples entries from the distance-sorted list, so its furthest
  // member is never nearer than the maxSamples-th nearest candidate overall (nor than that within one domain, a
  // subset). While that one is outside safeD2 the capped set cannot be settled either: answer without the sort.
  // Measured before this: min holes 2 made a 976k-node grade-shell grid 2.7x and a 1M block model 4.3x slower.
  if (capped && all.kth > safeD2) return 0;
  // TASKS.csv #3256 — the capped selection (selectUsed: the nearest first, at most `cap` from a hole, up to maxSamples) is the maxSamples
  // smallest among each hole's `cap` nearest: per-hole bounded buffers, then the maxSamples-th of them, instead of filtering and sorting the
  // whole candidate list on every ring (two thirds of a 500 m run's time)
  const cappedSettled = (keep) => {
    const per = new Map();
    for (let i = 0; i < n; i++) {
      const p = P[i];
      if (keep && !keep(p)) continue;
      const d2 = D2[i];
      let a = per.get(p.hole_id);
      if (!a) per.set(p.hole_id, (a = []));
      if (a.length < cap) { let j = a.length - 1; a.push(d2); while (j >= 0 && a[j] > d2) { a[j + 1] = a[j]; j--; } a[j + 1] = d2; }
      else if (d2 < a[cap - 1]) { let j = cap - 2; while (j >= 0 && a[j] > d2) { a[j + 1] = a[j]; j--; } a[j + 1] = d2; }
    }
    const top = [];
    for (const a of per.values()) for (const d2 of a) {
      if (top.length < maxSamples) { let j = top.length - 1; top.push(d2); while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; } top[j + 1] = d2; }
      else if (d2 < top[maxSamples - 1]) { let j = maxSamples - 2; while (j >= 0 && top[j] > d2) { top[j + 1] = top[j]; j--; } top[j + 1] = d2; }
    }
    return top.length >= maxSamples && top[maxSamples - 1] <= safeD2 ? SETTLED : 0;
  };
  if (capped && !restrictToDomain) return cappedSettled(null);
  if (restrictToDomain) {
    const lim = tieD2(all.nearest);
    let dom, tie = false;
    for (let i = 0; i < n; i++) if (D2[i] <= lim) { const c = P[i].domain ?? null; if (dom === undefined) dom = c; else if (c !== dom) tie = true; }
    if (lim > safeD2) return 0; // one as near may lie in the next ring: #6053
    if (tie) {
      const own = blockDomain(Array.from({ length: n }, (_, i) => ({ d2: D2[i], domain: P[i].domain })).sort((a, b) => a.d2 - b.d2), maxSamples, Math.sqrt(safeD2));
      if (!own) return 0;
      if (own.skip) return SETTLED_KEEP_ALL;
      dom = own.domain;
    }
    if (dom == null && !noCodeAsDomain) return SETTLED_KEEP_ALL; // this cell gets rejected outright; more candidates can't change that
    if (capped) return cappedSettled((p) => (p.domain ?? null) === dom);
    const inDom = kthAndNearest((p) => (p.domain ?? null) === dom);
    return inDom.kth <= safeD2 ? SETTLED : 0;
  }
  return all.kth <= safeD2 ? SETTLED : 0;
}

// TASKS.csv #4963 (Matt, 2026-12-14, after the PyVista post on pyvista-krige: the idea of a hold-out score, no code from it) — cross-validation
// for Grade estimation: each hole's composites estimated from the OTHER holes with the run's own search, method, variogram, trend and domain
// rule, so two variograms, or kriging against IDW, can be compared with a number. A hole is left out whole: its own composites a metre away
// would otherwise predict it and flatter every method alike. A point with no hole id is left out alone. Each hole left out costs one rebuild
// of the neighbour search over the rest, so on big data a stable sample is checked: at most CROSSVAL_MAX_GROUPS holes and CROSSVAL_MAX_POINTS
// composites, chosen by a hash of each hole id and position (the same sample in any file order, and for any settings, so two runs compare like
// with like). A variogram fitted automatically is fitted once on every composite, unless opts.refitVariogram (TASKS.csv #5554): then, when the run's
// own fit is given (variogram.fitted), it is fitted again without each hole left out; a hole without which no range can be fitted keeps the full one,
// counted in keptFit. -> { n, skipped, holes, totalHoles, totalPoints, capped,
// meanError (estimate - actual), rmse, mae, correlation (Pearson; null under 3 pairs or no spread), actual, estimate (Float64Array, n),
// holeIds (n), xyz (Float64Array, 3n), variogram,
// average: TASKS.csv #5382 — what the plain average gives at the same composites (Float64Array, n): the mean of the OTHER holes' composites as
// this run takes them (capped, weighted by length with lengthWeight, and with restrictToDomain only those of the domain the estimate used there),
// so the reader sees whether the estimate does better than no estimate at all. opts.log10 (a log10 run): the mean of the values in data units,
// surfaceMade: TASKS.csv #5990 — opts.surface.made { grade } says GeoStrix drew the surface through the ore of these holes: it already knew where the left-out hole's ore lies, so
// it is made again without each hole that has ore. "each": so it was (but for the keptSurface holes, too few being left); "all": it was not (over CROSSVAL_REMAKE_HOLES holes in
// ore, where the check would take minutes, or it is no longer what these composites give). No made: no word of it }
// how: TASKS.csv #6128 — under kriging, only when some of the pairs are not kriging's: how each was estimated (Uint8Array, n; crossValRows.js HOW)
export const CROSSVAL_REMAKE_HOLES = 400;
function surfaceWithout(pts, opts) {
  const made = opts.surface?.made; if (!made) return null;
  const g = made.grade, f = Number.isFinite(g) ? frameOf(opts.surface) : null, ore = f ? pts.map((p) => (opts.log10 ? { ...p, value: 10 ** p.value } : p)) : [], holes = new Set(ore.filter((p) => p.value >= g).map((p) => p.hole_id));
  if (!holes.size || holes.size > CROSSVAL_REMAKE_HOLES) return { how: "all" };
  // the same surface from the same composites? a cap, other samples or an edit since would make the check judge another one
  const now = surfaceThroughOre(ore, g), V = now.vertices; let n = 0, off = 0;
  if (V) for (let i = 0; i < V.length; i += 21) { n++; if (Math.abs(f.offset(V[i], V[i + 1], V[i + 2])) > 0.05 * now.spacingM) off++; }
  if (!n || off > 0.05 * n) return { how: "all" };
  return { how: "each", kept: 0, of(hole) { if (!holes.has(hole)) return opts.surface; const s = surfaceThroughOre(ore.filter((p) => p.hole_id !== hole), g); if (s.vertices) return { vertices: s.vertices, indices: s.indices, across: opts.surface.across }; this.kept++; return opts.surface; } };
}
export const CROSSVAL_MAX_POINTS = 2000, CROSSVAL_MAX_GROUPS = 200;
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export function crossValidate(samplePoints, opts = {}) {
  const { method = "idw2", searchRadius = null, minSamples = 1, maxSamples = 16, minHoles = 1, maxPerHole = 0, lengthWeight = true, restrictToDomain = false, noCodeAsDomain = false } = opts;
  const maxPoints = opts.maxPoints || CROSSVAL_MAX_POINTS, maxGroups = opts.maxGroups || CROSSVAL_MAX_GROUPS;
  const pts = (samplePoints || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z) && Number.isFinite(p.value));
  const keys = pts.map((p, i) => (p.hole_id != null ? `h\u0000${p.hole_id}` : `p\u0000${p.x}|${p.y}|${p.z}|${i}`));
  const groups = new Map();
  pts.forEach((p, i) => { const k = keys[i]; let g = groups.get(k); if (!g) groups.set(k, (g = [])); g.push(i); });
  const order = [...groups.keys()].map((k) => ({ k, h: fnv(k) })).sort((a, b) => a.h - b.h || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
  // an even share of the composites per hole, so a few long holes do not take the whole budget
  const chosen = [];
  const nG = Math.min(maxGroups, order.length), share = Math.max(1, Math.floor(maxPoints / Math.max(1, nG)));
  for (const { k } of order.slice(0, nG)) {
    let idx = groups.get(k);
    if (idx.length > share) idx = idx.map((i) => ({ i, h: fnv(`${keys[i]}|${pts[i].x}|${pts[i].y}|${pts[i].z}`) })).sort((a, b) => a.h - b.h || a.i - b.i).slice(0, share).map((o) => o.i);
    chosen.push({ k, idx });
  }
  const targets = chosen.reduce((s, g) => s + g.idx.length, 0);
  // TASKS.csv #4964 — under a drift the variogram is the residuals' (fitted on every composite when not given); each hole left out gets a drift
  // fitted without it, below
  const drift0 = method === "ok" ? driftModel(pts, opts.drift, opts) : null; // opts: by domain, #6052
  const tw = withTrend(pts, opts);
  const variogram = method === "ok" && pts.length ? resolveVariogram(drift0 ? withTrend(drift0.points, opts).pts : tw.pts, opts.variogram, opts.cellSize) : null;
  const cs = opts.cellSize || {};
  const estOpts = { method, searchRadius, minSamples, maxSamples, minHoles, maxPerHole, lengthWeight, restrictToDomain, noCodeAsDomain, highGrade: opts.highGrade || null, variogram, materialHoles: !!opts.materialHoles, nearHoleM: Math.max(cs.dx || 0, cs.dy || 0, cs.dz || 0) || undefined };
  // #5382 — [weight, weighted value] over every composite and per hole, by domain (one key without the domain rule); the other holes' = all - the hole's
  const domOf = (p) => (restrictToDomain ? p?.domain ?? null : null), ALL = new Map(), OWN = new Map();
  pts.forEach((p, i) => {
    const w = compositeWeight(p, lengthWeight), v = opts.log10 ? 10 ** p.value : p.value;
    let own = OWN.get(keys[i]); if (!own) OWN.set(keys[i], (own = new Map()));
    for (const m of [ALL, own]) { const s = m.get(domOf(p)); if (s) { s[0] += w; s[1] += w * v; } else m.set(domOf(p), [w, w * v]); }
  });
  const othersMean = (k, dom) => { const a = ALL.get(dom), o = OWN.get(k)?.get(dom) || [0, 0]; return (a[1] - o[1]) / (a[0] - o[0]); };
  const average = new Float64Array(targets), actual = new Float64Array(targets), estimate = new Float64Array(targets), xyz = new Float64Array(3 * targets), holeIds = [], how = method === "ok" ? new Uint8Array(targets) : null; // #6128
  const domains = pts.some((p) => p.domain != null) ? { logged: [], used: [] } : null; // #5481 — per pair, for the CSV
  const refit = !!(opts.refitVariogram && opts.variogram?.fitted && variogram);
  let n = 0, skipped = 0, done = 0, holesScored = 0, keptFit = 0;
  const remade = surfaceWithout(pts, opts); // #5990
  for (const g of chosen) {
    let rest = [], twg = tw;
    for (let i = 0; i < pts.length; i++) if (keys[i] !== g.k) rest.push(tw.pts[i]);
    const own = remade?.of?.(pts[g.idx[0]].hole_id);
    if (own && own !== opts.surface && rest.length) { twg = withTrend(pts.filter((_, i) => keys[i] !== g.k), { ...opts, surface: own }); rest = twg.pts; } // #5990
    let dg = null;
    if (drift0 && rest.length) { // #4964 — the residuals of a drift fitted to the other holes (rest is in the search frame: wx / wy / wz are real)
      dg = driftModel(rest.map((q) => (q.wx != null ? { ...q, x: q.wx, y: q.wy, z: q.wz } : q)), opts.drift, opts);
      rest = rest.map((q, k) => ({ ...q, value: dg.points[k].value, rawValue: dg.points[k].rawValue }));
    }
    let vg = variogram;
    if (refit && rest.length) { try { vg = resolveVariogram(rest, { model: variogram.model }, opts.cellSize); } catch { keptFit++; } } // #5554
    const est0 = rest.length ? makeCellEstimator(rest, { ...estOpts, variogram: vg, usedPoints: restrictToDomain /* #5382: the domain the estimate used */, ...(dg ? { driftAt: dg.at } : {}) }) : null;
    const before = n;
    for (const i of g.idx) {
      const p = pts[i];
      const r = est0 ? askAt(twg, est0)(p.x, p.y, p.z, p.level /* #5543 */) : null;
      if (!r || r.skip || !Number.isFinite(r.value)) { skipped++; continue; }
      average[n] = othersMean(g.k, domOf(r.used?.[0]));
      if (domains) { domains.logged.push(p.domain ?? null); domains.used.push(domOf(r.used?.[0])); }
      if (how) how[n] = r.okMode === "fallbackIdw" ? 2 : r.okMode === "exact" ? 1 : 0; // #6128
      actual[n] = p.value; estimate[n] = r.value; xyz[3 * n] = p.x; xyz[3 * n + 1] = p.y; xyz[3 * n + 2] = p.z; holeIds.push(p.hole_id ?? null); n++;
    }
    if (n > before) holesScored++; // #5481 — a hole none of whose composites got an estimate is not scored
    done++;
    opts.onProgress?.(done / chosen.length);
  }
  const A = actual.slice(0, n), E = estimate.slice(0, n);
  return {
    skipped, holes: chosen.length, holesScored, holesNoEstimate: chosen.length - holesScored, domains, totalHoles: groups.size, totalPoints: pts.length, capped: chosen.length < groups.size || targets < pts.length,
    ...crossValStats(A, E), actual: A, estimate: E, average: average.slice(0, n), xyz: xyz.slice(0, 3 * n), holeIds, variogram, ...(how?.subarray(0, n).includes(2) ? { how: how.slice(0, n) } : {}) /* #6128 */, ...(refit ? { keptFit } : {}), ...(remade ? { surfaceMade: remade.how, ...(remade.kept ? { keptSurface: remade.kept } : {}) } : {}) /* #5990 */,
  };
}

// TASKS.csv #142 — dense-grid sibling of estimateBlockModel for the numeric (grade-shell) implicit
// model. Same bounds/cellSize/method/search options and the same per-cell math, but returns EVERY grid
// position as a flat Float64Array indexed [ix + nx * (iy + ny * iz)] (x fastest), with un-estimated
// cells (too few samples inside the search radius) set to NaN. marchingCubes.js needs a full regular
// lattice — a sparse cell list has no way to say "this position was skipped" vs. "this position is
// zero grade", and a false zero at the edge of the estimated region would show up as a fake
// grade-shell wall there. Node positions are the CELL CENTERS (bounds.xmin + (ix + 0.5) * dx, etc.),
// identical to estimateBlockModel's cell centers, so a grade shell extracted from this grid sits
// exactly where the equivalent block model's cutoff boundary would.
export function estimateDenseGrid(samplePoints, opts) {
  const { bounds, cellSize, method = "idw2", searchRadius = null, minSamples = 1, maxSamples = 16, minHoles = 1, maxPerHole = 0, lengthWeight = true, restrictToDomain = false, noCodeAsDomain = false } = opts; // noCodeAsDomain: #2541
  const { dx, dy, dz, nx, ny, nz, totalBlocks } = gridDims(bounds, cellSize, opts.maxBlocks); // maxBlocks: #625
  const values = new Float64Array(totalBlocks).fill(NaN);
  const origin = { x: bounds.xmin + 0.5 * dx, y: bounds.ymin + 0.5 * dy, z: bounds.zmin + 0.5 * dz };
  const out = { nx, ny, nz, bounds, cellSize: { dx, dy, dz }, origin, values, estimated: 0, skipped: totalBlocks, singleHoleCells: 0 };
  if (!samplePoints.length) return out;

  const dr = method === "ok" ? driftModel(samplePoints, opts.drift, opts) : null; // #6052 — the plan preview sent its drift here and it was left out
  if (dr) { samplePoints = dr.points; out.drift = dr.info; }
  const twK = method === "ok" ? withTrend(samplePoints, opts) : null; // #709 — kriging works on grade shells too
  const variogram = method === "ok" ? resolveVariogram(twK.pts, opts.variogram, cellSize) : null;
  if (variogram) out.variogram = variogram;
  const estOpts = { ...(dr ? { driftAt: dr.at } : {}), method, searchRadius, minSamples, maxSamples, minHoles, maxPerHole, lengthWeight, restrictToDomain, noCodeAsDomain, highGrade: opts.highGrade || null /* #3816 */, variogram, supportRef: opts.supportRef, materialHoles: !!opts.materialHoles, nearHoleM: Math.max(dx, dy, dz), ...(opts.holeBracket === false ? { holeBracket: false } : {}) }; // holeBracket: #3275 (false: the samples-used class, for comparison) // supportRef: #1411; materialHoles: #1573; nearHoleM: #3255
  // TASKS.csv #91/#92 — opt-in per-node data-support classification, OFF by default so no existing
  // caller pays for it. When on, the grid carries two extra parallel arrays on the same
  // [ix + nx * (iy + ny * iz)] indexing as `values`, so a mesh extracted from this grid can be coloured
  // by support with no second interpolation pass and no risk of the two disagreeing.
  const wantSupport = !!opts.support;
  // TASKS.csv #1416 — nodes out of every sample's reach stay NaN without a search (the grid itself is kept whole: marching
  // cubes needs every node, so the budget here is still the box's)
  const denseReach = opts.noReach ? null : reachOfComposites(samplePoints, bounds, { dx, dy, dz }, searchRadius, opts.trend, null, opts.surface); // #2694; surface: #5990
  const denseMask = denseReach ? denseReach.mask : null;
  const denseDone = opts.onProgress ? reachProgress(denseMask, nx, ny, nz) : null; // #3938
  const tw = twK || withTrend(samplePoints, opts); // #650
  const est0 = makeCellEstimator(tw.pts, { ...estOpts, support: wantSupport, bracketTol: Math.min(dx, dy, dz) / 2, blockHalf: wantSupport ? halfEdgesOf(tw, opts, { dx, dy, dz }) : null /* #6135 */ });
  const est = askAt(tw, est0); // the real position too, for the drift: #6052
  const supportCode = wantSupport ? new Uint8Array(totalBlocks) : null; // 0 unsupported / 1 extrapolated / 2 interpolated
  const supportIdx = wantSupport ? new Float32Array(totalBlocks) : null;
  const supportCounts = { interpolated: 0, extrapolated: 0, unsupported: 0, searchLimited: 0, oneSided: 0 }; // oneSided: #3275
  let estimated = 0;
  let singleHoleCells = 0, dominatedCells = 0; // dominatedCells: #676
  const okCounts = method === "ok" ? newOkCounts() : null; // TASKS.csv #4112
  for (let iz = 0; iz < nz; iz++) {
    const cz = origin.z + iz * dz;
    for (let iy = 0; iy < ny; iy++) {
      const cy = origin.y + iy * dy;
      const rowBase = nx * (iy + ny * iz);
      for (let ix = 0; ix < nx; ix++) {
        const cx = origin.x + ix * dx;
        const r = denseMask && !denseMask[rowBase + ix] ? null : est(cx, cy, cz); // #1416
        if (wantSupport) {
          // A cell the estimator refused IS the unsupported class, by definition — no separate query.
          const sup = r && r.support;
          supportCode[rowBase + ix] = sup ? sup.code : 0;
          supportIdx[rowBase + ix] = sup ? sup.index : 0;
          supportCounts[sup ? sup.cls : SUPPORT_UNSUPPORTED]++;
          if (sup && sup.cls === SUPPORT_EXTRAPOLATED && sup.dataBracketed) supportCounts.searchLimited++;
          if (sup && sup.oneSided) supportCounts.oneSided++; // #3275
        }
        if (!r || r.skip) continue; // skip: #2541
        if (r.nHoles === 1) singleHoleCells++;
        else if (method !== "nn" && r.domShare >= DOMINANT_SHARE) dominatedCells++; // #676; #1423 — not for NN, one sample always carries it all
        values[rowBase + ix] = r.value;
        if (r.conflict) out.conflictNodes = (out.conflictNodes || 0) + 1; // #4704
        countOk(okCounts, r); // #4112
        estimated++;
      }
    }
    opts.onProgress?.(denseDone ? denseDone[iz] : (iz + 1) / nz); // #520; denseDone: #3938
  }
  out.estimated = estimated;
  out.skipped = totalBlocks - estimated;
  out.singleHoleCells = singleHoleCells;
  out.dominatedCells = dominatedCells; // #676
  if (okCounts) out.okCounts = okCounts; // #4112 — absent for the other methods, as before
  out.supportCode = supportCode;
  out.supportIndex = supportIdx;
  out.supportCounts = wantSupport ? supportCounts : null;
  out.blocksInReach = denseMask ? denseReach.reach : totalBlocks; // #2066 — the share denominators
  return out;
}
