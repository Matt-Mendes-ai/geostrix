// TASKS.csv #321 — renderer-side helpers for SimPEG potential-field modelling. Pure (no React, no
// three.js), Node-verified. The physics runs in the sidecar (python-sidecar/app/geophys/potential.py);
// this file prepares honest inputs for it and turns its output into a GeoStrix voxel model.
import { isGeographicCrs, isMetricProjectedEpsg } from "./reproject.js";
import { robustAnomalyMax } from "./surveyClean.js"; // TASKS.csv #1583
import { hexToRgb, rgbToHex, rgbToLab, labToRgb } from "./colorRamp.js";
import { PALETTES } from "./layers.js"; // TASKS.csv #5396
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { terrainNodeIsFill, terrainGroundAt } from "./viewer/geomath.js"; // TASKS.csv #927; terrainGroundAt: #1114

// ---------- grid convergence ----------
// trueNorthBearingInGridDeg / gridDeclination: in gridConvergence.js since TASKS.csv #3159, re-exported here.
export { trueNorthBearingInGridDeg, gridDeclination } from "./gridConvergence.js";
import { buildNearestGrid, nearestOther, strideSample } from "./nearestGrid.js"; // TASKS.csv #3803

// ---------- terrain ----------
// Bilinear terrain elevation, same convention as ViewerModule's sampleTerrainElevation (row 0 = north
// edge). Returns NaN outside the terrain instead of clamping to the edge value: for deciding which cells
// are underground an invented flat margin is worse than an explicit "not covered" (GIS review, #321). TASKS.csv #927 —
// and over filled nodes (the mean elevation of a DEM void or outside a TIN), which are no ground either.
// TASKS.csv #1114 — one bilinear sampler: this was a second copy of geomath.js terrainGroundAt (same #927 fill rule) that
// read index -1 on a terrain one node wide or tall
export const terrainElevationAt = terrainGroundAt;

// Terrain grid nodes (x, y, z) inside a box, thinned to at most maxPoints — the sidecar's active-cell
// test needs the ground surface over the whole mesh, padding included. TASKS.csv #927 — filled nodes are left out
// (`skipped` counts them): the stations' own elevations and the real nodes around them define the ground there.
export function terrainPoints(terrain, box, maxPoints = 40000) {
  const [xmin, ymin, xmax, ymax] = terrain.bbox;
  const { gridW, gridH, elevations } = terrain;
  const i0 = Math.max(0, Math.floor(((box[0] - xmin) / (xmax - xmin)) * (gridW - 1)));
  const i1 = Math.min(gridW - 1, Math.ceil(((box[2] - xmin) / (xmax - xmin)) * (gridW - 1)));
  const j0 = Math.max(0, Math.floor(((ymax - box[3]) / (ymax - ymin)) * (gridH - 1)));
  const j1 = Math.min(gridH - 1, Math.ceil(((ymax - box[1]) / (ymax - ymin)) * (gridH - 1)));
  const n = Math.max(1, (i1 - i0 + 1) * (j1 - j0 + 1));
  const step = Math.max(1, Math.ceil(Math.sqrt(n / maxPoints)));
  const out = [];
  let skipped = 0;
  for (let j = j0; j <= j1; j += step) {
    for (let i = i0; i <= i1; i += step) {
      if (terrainNodeIsFill(terrain, j * gridW + i)) { skipped++; continue; }
      out.push([xmin + (i / (gridW - 1)) * (xmax - xmin), ymax - (j / (gridH - 1)) * (ymax - ymin), elevations[j * gridW + i]]);
    }
  }
  return { points: out, skipped, spacing: Math.max((xmax - xmin) / (gridW - 1), (ymax - ymin) / (gridH - 1)) * step, covers: box[0] >= xmin && box[2] <= xmax && box[1] >= ymin && box[3] <= ymax };
}

// TASKS.csv #4131 — a ground built from the stations' own elevations (terrainFromSurveyElevations) is sent decimated (terrainPoints' stride),
// and the engine interpolates it linearly between the nodes it gets: on Blake River 170 of 504 stations came out up to 37.6 m below "their"
// ground and the inversion was refused, with the advice to build the ground from the stations (already done). A few stations' elevations also
// disagree with their neighbours' (two readings at one spot 315 m apart, one at 0.3 m among 300 m), so no smooth ground passes through them all.
// Each station's own ground ([x, y, z]) is added to the terrain points as an exact vertex, the lowest where several share a spot (to 0.1 m),
// so no station can come out below the ground it was built from.
// TASKS.csv #4138 — the survey's name inside "Ground from the {survey} stations", without a last word that already says stations
export const surveyNameForGround = (name) => String(name || "").replace(/\s+stations?\s*$/i, "").trim();

export function withStationGround(topoPoints, ground) {
  const best = new Map();
  for (const p of ground || []) {
    if (!p || !p.every(Number.isFinite)) continue;
    const k = `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`, b = best.get(k);
    if (!b || p[2] < b[2]) best.set(k, [p[0], p[1], p[2]]);
  }
  return [...(topoPoints || []), ...best.values()];
}

// ---------- stations ----------
// Keep one station per cell of a `spacing` grid (the one nearest the cell centre). Airborne data sampled
// every few metres along lines carries far more rows than an inversion can use — each row costs a full
// row of the sensitivity matrix — and adjacent readings add almost no new information (GIS/Micromine
// review, #321). Returns the kept indices so observed values and any line/fid columns stay aligned.
export function thinStationIndices(xs, ys, spacing) {
  if (!(spacing > 0)) return xs.map((_, i) => i);
  // TASKS.csv #3803 — a numeric cell key and two parallel stores (a string key and an object per point took ~0.9 s a pass on 250,000 points,
  // and suggestThinSpacing makes up to 60 passes)
  const slot = new Map(), bi = [], bd = [];
  for (let i = 0; i < xs.length; i++) {
    const cx = Math.floor(xs[i] / spacing), cy = Math.floor(ys[i] / spacing);
    const k = cx * 134217728 + cy; // exact for the cell indices of any projected coordinate at any spacing above a millimetre
    const dx = xs[i] - (cx + 0.5) * spacing, dy = ys[i] - (cy + 0.5) * spacing;
    const d = dx * dx + dy * dy;
    const s = slot.get(k);
    if (s === undefined) { slot.set(k, bi.length); bi.push(i); bd.push(d); } else if (d < bd[s]) { bi[s] = i; bd[s] = d; }
  }
  return bi.sort((a, b) => a - b);
}

// TASKS.csv #375 — the station cap the sidecar enforces (main.py MAX_STATIONS), and the smallest thinning
// spacing (rounded up to a friendly 1 / 1.5 / 2 / 2.5 / 3 / 4 / 5 / 6 / 8 step) that brings a survey under it.
export const MAX_STATIONS = 20000;
export function suggestThinSpacing(xs, ys, cap = MAX_STATIONS) {
  if (xs.length <= cap) return null;
  const s0 = Math.max(0.1, medianNearestSpacing(xs, ys) || 1);
  // TASKS.csv #3803 — the smallest step k (s = s0 x 1.15^k, k < 60) that brings the survey under the cap, found by halving the range of k instead
  // of trying every k in turn (the count falls as the spacing grows); the same answer in about 6 passes instead of up to 60
  const over = (k) => thinStationIndices(xs, ys, s0 * 1.15 ** k).length > cap;
  let lo = 0, hi = 60;
  if (!over(0)) hi = 0;
  else { while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (over(mid)) lo = mid; else hi = mid; } }
  const s = s0 * 1.15 ** hi;
  const mag = 10 ** Math.floor(Math.log10(s)), nice = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((v) => v >= s) || s;
  return { spacing: nice, stations: thinStationIndices(xs, ys, nice).length };
}

export function medianNearestSpacing(xs, ys, sample = 400) {
  const n = xs.length;
  if (n < 2) return null;
  const G = buildNearestGrid(xs, ys); // TASKS.csv #3803 — a grid search, not a scan of every point for each sampled one
  if (!G) return null;
  const d = strideSample(n, sample).map((i) => nearestOther(G, i)).filter(Number.isFinite).sort((a, b) => a - b);
  return d.length ? d[Math.floor(d.length / 2)] : null;
}

// ---------- pre-flight checks the renderer can do itself ----------
export function crsProblem(epsg) {
  const metric = isMetricProjectedEpsg(epsg);
  if (metric === true) return null;
  if (metric === false) return `The project CRS (EPSG:${epsg}) is ${isGeographicCrs(epsg) ? "geographic (degrees)" : "not in metres"}. Inversion needs a projected CRS in metres — set one in the status bar and reproject the survey on import.`;
  return `GeoStrix can't confirm EPSG:${epsg ?? "?"} is a projected CRS in metres, so it won't run an inversion on it.`;
}

export const formatBytes = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(0)} MB` : `${Math.round(b / 1e3)} kB`);

// ---------- results ----------
// Fit verdict in plain words. chi = phi_d / N (N = number of data): ~1 means the model fits the data to
// the stated uncertainty; well above 1 is under-fit (the model misses real signal, or the uncertainties
// are too small); well below 1 is over-fit (the model is chasing noise, or the uncertainties are too large).
// TASKS.csv #1116 — each verdict is whole sentences: `text` stays English (it is stored in the model's params and
// exported), `shown` is the same sentence in the interface language.
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const say = (key, vars = {}) => ({ text: fill(key, vars), shown: tr(key, vars) });
const join = (a, b) => (b ? { text: `${a.text} ${b.text}`, shown: `${a.shown} ${b.shown}` } : a);
export function fitVerdict(result) {
  const chi = result.phi_d / result.target, x = chi.toFixed(2), n = result.iterations;
  if (chi > 1.5) return { chi, level: "under", ...join(say("Did not reach the target fit (misfit {x}x the target) — the model does not explain the data to the uncertainty you entered. Treat it as unfinished.", { x }), result.fitChoice?.how === "stalled" ? say("Shown: iteration {k}. Later ones chased outliers.", { k: result.fitChoice.iteration }) : null) }; // #5598
  // TASKS.csv #536 — an overshoot by the solver's last step (beta halved past the target) is not the user's
  // uncertainty: the engine now returns an in-band iterate when it has one and says so in fitChoice.
  const fc = result.fitChoice;
  const over = fc ? (fc.lastPhi / result.target).toFixed(2) : "";
  const picked = fc?.how === "refined" ? say("The final solver step overshot to {over}x, so the step was redone with a smaller one instead.", { over })
    : fc?.how === "earlier" ? say("The final solver step overshot to {over}x, so the model from iteration {iteration} is used instead.", { over, iteration: fc.iteration }) : null;
  if (chi < 0.5 && fc?.overshot) return { chi, level: "over", ...say("Fits more closely than the stated uncertainty (misfit {x}x the target) because the solver's last step overshot the target — not necessarily a sign that the uncertainty is too large. The model is rougher than the data need; treat fine detail with caution.", { x }) };
  if (chi < 0.5) return { chi, level: "over", ...say("Fits more closely than the stated uncertainty (misfit {x}x the target) — likely fitting noise; the uncertainty may be set too large.", { x }) };
  // TASKS.csv #507 — "Reached" only when the run did reach it: the sidecar's reachedTarget (phi_d <= 1.05 N);
  // results without the flag (older saved sections) use the same test. A run that stopped at its iteration
  // limit at 1.05-1.5x used to be reported — and stored in provenance — as converged.
  const reached = result.reachedTarget ?? chi <= 1.05;
  if (!reached) return { chi, level: "close", ...say(n === 1 ? "Stopped after {n} iteration before reaching the target fit (misfit {x}x the target) — close, but not converged: run more iterations, or check the uncertainty you entered." : "Stopped after {n} iterations before reaching the target fit (misfit {x}x the target) — close, but not converged: run more iterations, or check the uncertainty you entered.", { n, x }) };
  return { chi, level: "ok", ...join(say(n === 1 ? "Reached the target fit (misfit {x}x the target) in {n} iteration." : "Reached the target fit (misfit {x}x the target) in {n} iterations.", { n, x }), picked) };
}

// TASKS.csv #2072 (review #2013, Woodjam) — the model against the data: resistivities the data see (shown[i]) that sit far outside
// the apparent-resistivity range are smoothing or noise artefacts, not resolved bodies. Line 3050E reached its target fit with a
// 0.017 ohm·m column at 200 m (data 16-224 ohm·m, the readings over it 98-132) and 30 % of its observed cells outside the range;
// the cell's own sensitivity is inflated by its own conductivity, so support alone cannot catch it. factor: 3 (1/3 to 3x).
// -> { n (cells counted), below, above, lo, hi (the model's values among them), dataMin, dataMax, factor } or null (no data)
export function outsideDataRange(values, dataValues, shown = null, factor = 3) {
  const d = (dataValues || []).filter((v) => Number.isFinite(v) && v > 0);
  if (!d.length || !values?.length) return null;
  let dataMin = Infinity, dataMax = -Infinity;
  for (const v of d) { if (v < dataMin) dataMin = v; if (v > dataMax) dataMax = v; }
  const low = dataMin / factor, high = dataMax * factor;
  let n = 0, below = 0, above = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v) || (shown && !shown[i])) continue;
    n++;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    if (v < low) below++; else if (v > high) above++;
  }
  return n ? { n, below, above, lo, hi, dataMin, dataMax, factor } : null;
}

// TASKS.csv #682 — the IP verdict: chargeability is a linearization about the recovered conductivity, so when the
// resistivity model did not fit (under or close to the target), the IP fit is marked unfinished whatever its own misfit.
// TASKS.csv #970 — moved here from DcipPanel so the 3D panel applies the same rule.
// TASKS.csv #5978 — judged on the readings the IP model used (ip.target): where some have no chargeability, the resistivity's count made the fit look better than it is.
// A result without that count (an older engine, a record made before) keeps the resistivity's
export const ipTarget = (result) => result.ip.target ?? result.target;
// TASKS.csv #5986 — IP readings without a signal, as the engine found them (ip.zeroModel): all zero, so the model is zero, or so weak that a model of zero fits them within
// their uncertainty, so what is drawn is the solver's and no finding. null: the readings need a chargeable body (or the engine is older and does not say)
export function ipNoSignal(ip) {
  if (!ip?.zeroModel) return null;
  return ip.zeroModel.readingsZero ? say("Every IP reading used is zero, so the IP model is zero everywhere.")
    : say("The IP readings need no chargeable body: a model of zero fits them too (misfit {x}x the target).", { x: (ip.zeroModel.phi_d / ip.target).toFixed(2) });
}
export function ipFitOf(result) {
  const none = ipNoSignal(result.ip);
  if (none && result.ip.zeroModel.readingsZero) return { level: "ok", chi: 0, reachedTarget: true, verdict: none.text, shown: none.shown }; // whatever the resistivity's fit
  const v = fitVerdict({ phi_d: result.ip.phi_d, target: ipTarget(result), reachedTarget: result.ip.reachedTarget, iterations: result.ip.iterations ?? result.ip.history?.length ?? 0, fitChoice: result.ip.fitChoice });
  const dc = fitVerdict(result);
  if (dc.level === "under" || dc.level === "close") { // not "over": an over-fitted resistivity model still explains the data
    const m = say("computed on a resistivity model that did not fit the data, so treat it as unfinished as well (its own misfit: {x}x the target).", { x: v.chi.toFixed(2) });
    const all = none ? join(none, { text: `IP: ${m.text}`, shown: `IP: ${m.shown}` }) : m;
    return { level: "dc-unfitted", chi: +v.chi.toFixed(3), reachedTarget: false, dcUnfitted: true, verdict: all.text, shown: all.shown };
  }
  if (none) return { level: "not-needed", chi: +v.chi.toFixed(3), reachedTarget: v.level === "ok", verdict: none.text, shown: none.shown };
  return { level: v.level, chi: +v.chi.toFixed(3), reachedTarget: v.level === "ok", verdict: v.text, shown: v.shown };
}

// TASKS.csv #1116 — the IP fit as stored in a model's params: English only (no interface-language copy)
export function ipFitStored(result) { const f = ipFitOf(result); delete f.shown; return f; }
// #5978 — what a record keeps of an IP fit: also the readings it was judged on and how many had no chargeability to use
const ipFitCount = (result) => { const target = ipTarget(result), left = Math.round(result.target - target); return { target, ...(left > 0 ? { readingsLeftOut: left } : {}) }; };
export const ipFitRecord = (result) => ({ phiD: result.ip.phi_d, ...ipFitCount(result), iterations: result.ip.iterations, ...(result.ip.zeroModel ? { zeroModel: { phiD: result.ip.zeroModel.phi_d, readingsZero: result.ip.zeroModel.readingsZero } } : {}), ...(result.ip.start ? { startValue: result.ip.start.value, startFrom: "median of the readings used" } : {}), ...ipFitStored(result) }); // zeroModel: #5986; startValue: #6113, in the readings' unit

// TASKS.csv #775 — SimPEG's magnetic tutorials: "a constant floor of 2 % of the maximum |TMI|, percent uncertainties
// avoided". Shown as a HINT beside the field, never filled in (#564: nothing physical is defaulted). The anomaly is
// measured about the mean, as the default base-level removal leaves it.
// TASKS.csv #1583 — the largest anomaly among readings that are not outliers (about the median, within 10 MADs): a 167,300 nT
// spike or a 2,105 nT dropout in a 56,500 nT survey made the hint 2,198 nT instead of the tens of nT the real data warrant
// TASKS.csv #5599 — for gravity too: SimPEG's gravity tutorial has the same 2 % (simpeg.xyz/user-tutorials/inv-gravity-anomaly-3d, read 2026-12-24)
export function simpegMagFloorHint(values) {
  const m = robustAnomalyMax(values);
  return m > 0 ? 0.02 * m : null;
}

// TASKS.csv #5599 — the readings with their base level off, as the engine takes it off (potential.py): "none" | "mean" | "plane" (least squares in x, y)
export function afterBaseLevel(values, xy, mode) {
  const n = values.length;
  if (!n || (mode !== "mean" && mode !== "plane")) return values;
  const mean = (f) => { let s = 0; for (let i = 0; i < n; i++) s += f(i); return s / n; };
  const v0 = mean((i) => values[i]);
  if (mode === "mean" || n < 4) return values.map((v) => v - v0);
  const x0 = mean((i) => xy[i][0]), y0 = mean((i) => xy[i][1]), X = (i) => xy[i][0] - x0, Y = (i) => xy[i][1] - y0;
  const xx = mean((i) => X(i) ** 2), yy = mean((i) => Y(i) ** 2), xy_ = mean((i) => X(i) * Y(i)), xv = mean((i) => X(i) * (values[i] - v0)), yv = mean((i) => Y(i) * (values[i] - v0));
  const det = xx * yy - xy_ * xy_;
  if (!(det > 1e-9 * xx * yy)) return values.map((v) => v - v0); // one line of stations: no plane
  const a = (xv * yy - yv * xy_) / det, b = (yv * xx - xv * xy_) / det;
  return values.map((v, i) => v - v0 - a * X(i) - b * Y(i));
}
// the misfit an EMPTY model has against the target, with these uncertainties (floor + percent of the value): at 1.05 or less the run has reached
// its target before it starts, and whatever it gives says nothing about the ground
export function emptyModelFit(data, { floor, percent }) {
  let s = 0;
  for (const d of data) s += (d / (floor + (percent / 100) * Math.abs(d))) ** 2;
  return data.length ? s / data.length : null;
}

// TASKS.csv #770 — the engine works in grid coordinates (the inducing field's declination was converted with
// gridDeclination: grid = true + convergence), so a recovered declination goes back to true north the same way.
export function trueDeclination(gridDeg, convergence) {
  if (gridDeg == null) return null; // #5493 — no direction: 0 is north
  return ((((gridDeg - (Number(convergence) || 0)) % 360) + 360) % 360);
}

// TASKS.csv #5492 — the shares of a block model's contrast that never reached the forward model, by cause (run.lost: above the terrain, outside
// the mesh, in blocks that overlap or are too thin), each named only when it is one: the message blamed the terrain for blocks lost to the lookup.
// -> { aboveGround?, outside?, overlapOrThin? } in whole %; {} below 10 % in all
export function modelLostShares(run) {
  const l = run?.lost, out = {};
  if (!l || l.outside + l.aboveGround + l.overlapOrThin < 0.1) return out;
  for (const k of ["aboveGround", "outside", "overlapOrThin"]) if (l[k] >= 0.02) out[k] = Math.round(100 * l[k]);
  return out;
}

// Sidecar result -> a GeoStrix voxel model (only core, below-ground cells are ever sent). support: how well the data see each cell
// (seenBody.js, #5877); an engine older than that gives it over the best-seen cell's, with a supportCutoff of 0.005.
export function resultToVoxelModel(result, meta) {
  const c = result.cells;
  const cells = c.value.map((v, i) => ({ x: c.x[i], y: c.y[i], z: c.z[i], dx: c.dx[i], dy: c.dy[i], dz: c.dz[i], value: v, support: c.support[i] }));
  const cut = result.mesh?.cutAtGround > 0 ? { cutCells: result.mesh.cutAtGround } : {}; // TASKS.csv #6083 (lib/cutCells.js)
  const property = result.method === "mag" ? "Recovered susceptibility (SI)" : "Recovered density contrast (g/cc)";
  // TASKS.csv #770 — a vector (remanence) inversion: the value is the magnetisation AMPLITUDE (SI-equivalent),
  // and each cell carries its own inclination / declination (grid north)
  if (result.magModel === "vector") {
    if (c.inc && c.dec) cells.forEach((cell, i) => { if (c.inc[i] != null) { cell.inc = c.inc[i]; cell.dec = c.dec[i]; } }); // null: no magnetization there, so no direction (#5493)
    const p = "Magnetization amplitude (SI)";
    return { name: `${p} — vector inversion of ${meta.surveyName}`, cells, source: "simpeg", property: p, method: result.method, style: "vector", ...cut };
  }
  const style = result.style === "compact" ? "compact" : "smooth"; // TASKS.csv #769
  return { name: `${property} — ${style} inversion of ${meta.surveyName}`, cells, source: "simpeg", property, method: result.method, style, ...cut };
}

// Base64 <-> Float32Array for compact project-file storage of model values (database review, #321): f32ToB64 / b64ToF32,
// in base64.js since TASKS.csv #3159 (the startup code needs them), re-exported here.
export { f32ToB64, b64ToF32 } from "./base64.js";

// ---------- colour ramps for recovered models (visual-design review, #321) ----------
// Interpolated in CIE Lab, 17 stops, because the voxel renderer lerps between stops in sRGB: dense stops
// keep that lerp from drifting off the perceptual path.
function labStops(anchors, values) {
  const labs = anchors.map((h) => rgbToLab(hexToRgb(h)));
  const n = values.length;
  return values.map((v, i) => {
    const t = (i / (n - 1)) * (labs.length - 1);
    const k = Math.min(labs.length - 2, Math.floor(t)), f = t - k;
    const lab = labs[k].map((c, j) => c + (labs[k + 1][j] - c) * f);
    return { value: v, color: rgbToHex(labToRgb(lab).rgb) };
  });
}
// Susceptibility (and other positive properties): pale -> saturated -> dark. Lightness FALLS with value so
// the strongest cells are the most salient on GeoStrix's light viewport, same logic as #306's grade ramp.
// TASKS.csv #322 — resistivity: log-spaced stops (it spans decades), conductive = warm / dark red, resistive =
// blue, the convention DC/IP sections are read in.
// TASKS.csv #535 — SEQUENTIAL, not diverging: the old dark red -> #f4f4f2 -> dark blue ramp put a near-white neutral
// (ΔE00 2.5 from the page) at the geometric middle of min..max, so mid-resistivity cells read as blank paper, the
// "neutral" moved with the data's extremes, and the low-support grey matched ~150-200 ohm·m. Now lightness rises
// monotonically with resistivity (L* 15 -> 83): conductive (the target) darkest and most salient, as the chargeability
// and susceptibility ramps do for their strong values; nowhere closer than ΔE00 11.5 to page white.
export const RESISTIVITY_ANCHORS = ["#4d0a12", "#a8262a", "#dd6a3a", "#e9b27c", "#b9d3e6"];
export function logStops(min, max, anchors = RESISTIVITY_ANCHORS, n = 17) {
  const lo = Math.log10(min > 0 ? min : 1), hi = Math.log10(max > min ? max : (min > 0 ? min : 1) * 10);
  return labStops(anchors, Array.from({ length: n }, (_, i) => 10 ** (lo + ((hi - lo) * i) / (n - 1))));
}
// TASKS.csv #702 — ONE ramp for grade models, whichever tool made them (IDW / nearest / geoML): viridis (the 3D
// view's default for a value with no stops, #382), log-spaced when the grades span two decades or more, so an
// IDW Au estimate and a geoML Au estimate of the same data read alike side by side. Geophysical properties keep
// their warm / log ramps below, so a grade model is never the same colours as a chargeability model.
export const GRADE_ANCHORS = ["#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725"];
export function gradeStops(min, max, n = 17) {
  if (min > 0 && max / min >= 100) return logStops(min, max, GRADE_ANCHORS, n);
  const lo = Number.isFinite(min) ? min : 0, hi = Number.isFinite(max) && max > lo ? max : lo + 1;
  return labStops(GRADE_ANCHORS, Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1)));
}
// TASKS.csv #702 — a ramp whose anchors sit at given values (not evenly spaced), densified in Lab like the others
export function labStopsAt(anchorStops, n = 17) {
  const a = [...anchorStops].sort((p, q) => p.value - q.value).map((s) => ({ value: s.value, lab: rgbToLab(hexToRgb(s.color)) }));
  const lo = a[0].value, hi = a[a.length - 1].value;
  return Array.from({ length: n }, (_, i) => {
    const v = lo + ((hi - lo) * i) / (n - 1);
    let k = 0; while (k < a.length - 2 && v > a[k + 1].value) k++;
    const f = a[k + 1].value > a[k].value ? (v - a[k].value) / (a[k + 1].value - a[k].value) : 0;
    const lab = a[k].lab.map((c, j) => c + (a[k + 1].lab[j] - c) * f);
    return { value: v, color: rgbToHex(labToRgb(lab).rgb) };
  });
}
export const SEQUENTIAL_ANCHORS = ["#fff7cc", "#f5b247", "#d9601a", "#8f1f3d", "#3d0d3a"];
export function sequentialStops(min, max, n = 17) {
  const lo = Number.isFinite(min) ? min : 0, hi = Number.isFinite(max) && max > lo ? max : lo + 1;
  return labStops(SEQUENTIAL_ANCHORS, Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1)));
}
// TASKS.csv #5396 — Matt: "legend should be spectrum by default". Inversion models, their 2D sections and pseudosections open
// on the full spectrum (layers.js), resistivity on its log scale with conductive in the hot colours. Density contrast stays
// diverging: its sign is the point.
export function spectrumStops(min, max, n = 17) {
  const lo = Number.isFinite(min) ? min : 0, hi = Number.isFinite(max) && max > lo ? max : lo + 1;
  return labStops(PALETTES.spectrum.colors, Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1)));
}
export const conductiveHotStops = (min, max) => logStops(min, max, [...PALETTES.spectrum.colors].reverse());
// Density contrast: diverging, anchored at ZERO with symmetric limits (+-max|value|), so 0 is always the
// neutral midpoint — the existing "diverging" palette spaces its stops between min and max, which puts
// the neutral colour at the mid-RANGE instead (an asymmetric -0.05..+0.30 range would show +0.12 as
// neutral and positive cells as negative).
export const DIVERGING_ANCHORS = ["#1d3f7a", "#5b8fc9", "#f4f4f2", "#e0885c", "#8a1d1d"];
export function divergingStops(absMax, n = 17) {
  const m = Number.isFinite(absMax) && absMax > 0 ? absMax : 1;
  return labStops(DIVERGING_ANCHORS, Array.from({ length: n }, (_, i) => -m + (2 * m * i) / (n - 1)));
}

// TASKS.csv #537 — what the forward-model maps show. The engine scores a forward run as obs − pred − b, with b the
// best-fit base level (#366), but the maps were given raw obs and pred: with an IGRF-removed level of ~150 nT the
// residual map was one flat colour, its RMS ≈ the base level (contradicting the "RMS left over" sentence above
// it), and the shared observed / predicted colour scale was stretched across both offsets. The predicted map is
// shown with b added (same level as the data), so residual = obs − (pred + b) and its RMS = the engine's.
export function forwardMapValues(observed, run) {
  const b = Number.isFinite(run?.baseLevel) ? run.baseLevel : 0;
  const predicted = (run?.predicted || []).map((p) => p + b);
  return { predicted, baseLevel: b };
}
// a symmetric colour range for a residual map without per-datum σ: the 98th percentile of |residual| (so one spike
// doesn't wash out the rest); with σ the residual is in σ units and ±3 is the scale
export function residualScale(resid, hasStd) {
  if (hasStd) return 3;
  const a = resid.map(Math.abs).filter(Number.isFinite).sort((x, y) => x - y);
  return a.length ? Math.max(a[Math.min(a.length - 1, Math.floor(0.98 * (a.length - 1)))], 1e-9) : 1;
}
