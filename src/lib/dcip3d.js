// TASKS.csv #643 — the request for a true 3D DC/IP inversion of several saved lines (python-sidecar app/geophys/dcip3d.py),
// and its result as block models. Each saved line already knows where it lies (its two points / station file, #602 /
// #634) and how its positions were chained (#539); here every electrode becomes a world point (x, y on the line, z on
// the ground: the surveyed station elevations, else the terrain, else the line's entered flat ground), and the
// along-line distances are kept for the flat-ground geometric factor the readings were computed with (#580).
// Pure: no React.
import { lineGeometry, terrainProfile, slopeToHorizontalFromProfile, slopeToHorizontalFromStations, readingsToHorizontal, suggestModelDepth, ipRequest, leaveOutNoFactor } from "./dcip.js"; // ipRequest: #2704
import { stationGroundProfile } from "./dcipStations.js";
import { terrainElevationAt, conductiveHotStops, spectrumStops, outsideDataRange } from "./inversion.js";
import { percentile, arrMin, arrMax } from "./arrayStats.js";
import { block3d, blockCells, investigationDepth } from "./dcip3dBlock.js";
import { receiverArea, extremeAway } from "./dcip3dExtreme.js"; // TASKS.csv #5980
import { surveyReach } from "./dcip3dReach.js";
import { packReadings } from "./dcip3dReadings.js"; // TASKS.csv #5984

const num = (v) => (v === "" || v == null ? NaN : Number(v));
export function interp(pts, x) { // pts [[x, y]] sorted by x; held at the ends
  if (x <= pts[0][0]) return pts[0][1];
  const n = pts.length;
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][0] <= x) lo = m; else hi = m; }
  const t = (x - pts[lo][0]) / (pts[hi][0] - pts[lo][0] || 1);
  return pts[lo][1] + t * (pts[hi][1] - pts[lo][1]);
}

// One saved line in 3D: { ok, reason?, readings (12 numbers per reading), chain, rho, ip, err, errKind, stations [[x, y, z]], spacing, depth }
// err / errKind: the file's error column and what the user said it measures in the 2D panel ("rhoPct" | "ipMvV", #683)
export function lineIn3d(entry, terrain) {
  const L = entry.line || {};
  const x0 = num(L.x0), y0 = num(L.y0), x1 = num(L.x1), y1 = num(L.y1);
  if (![x0, y0, x1, y1].every(Number.isFinite)) return { ok: false, reason: "not placed" };
  const slope = L.positions === "slope";
  const geom = lineGeometry([x0, y0], [x1, y1], slope ? 1 : num(L.scale) || 1);
  if (!geom) return { ok: false, reason: "not placed" };
  const st = L.stations?.list || [];
  let readings = entry.readings, toH = null;
  if (slope) {
    toH = st.length >= 2 ? slopeToHorizontalFromStations(st, [x0, y0], geom.u) : null;
    if (!toH && terrain) {
      const flat = entry.readings.flat().filter((v) => v != null);
      const prof = terrainProfile(terrain, geom, Math.min(0, arrMin(flat)) - 50, arrMax(flat) + 50, 400);
      if (prof) toH = slopeToHorizontalFromProfile(prof);
    }
    if (!toH) return { ok: false, reason: "slope distances need stations or a terrain" };
    readings = readingsToHorizontal(entry.readings, toH).readings;
  }
  const flat = readings.flat().filter((v) => v != null);
  const s0 = arrMin(flat), s1 = arrMax(flat);
  const stH = toH ? st.map((p) => ({ ...p, s: toH(p.s) })) : st;
  const prof = stationGroundProfile(stH, s0 - 1, s1 + 1);
  const zAt = (s) => {
    if (prof) return interp(prof, s);
    const [x, y] = geom.at(s);
    const t = terrain ? terrainElevationAt(terrain, x, y) : NaN;
    return Number.isFinite(t) ? t : num(L.ground);
  };
  const out = [];
  for (const r of readings) {
    const row = [];
    for (const s of r) {
      if (s == null) { row.push(null, null, null); continue; }
      const [x, y] = geom.at(s), z = zAt(s);
      if (!Number.isFinite(z)) return { ok: false, reason: "no ground elevation (stations, terrain or a flat ground)" };
      row.push(+x.toFixed(2), +y.toFixed(2), +z.toFixed(2));
    }
    out.push(row);
  }
  const pos = [...new Set(flat.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
  let spacing = Infinity;
  for (let i = 1; i < pos.length; i++) if (pos[i] - pos[i - 1] > 1e-6) spacing = Math.min(spacing, pos[i] - pos[i - 1]);
  const cut = leaveOutNoFactor({ readings: entry.readings, rho: entry.rho, ip: entry.ip, err: Array.isArray(entry.err) && entry.err.length === entry.rho.length ? entry.err : null }, entry.leftOut); // #5403; leftOut: the user's own, in 2D (#5625)
  return {
    // TASKS.csv #969 — chain is the FILE's positions (along the ground for a slope-chained line): the contractor's flat-ground
    // K came from those nominal spacings; the horizontal ones made K 1/cos(slope) too large (13 % at 30 deg). Electrodes are
    // still placed at the horizontal positions above.
    ok: true, keep: cut.keep /* #5984 */, readings: cut.keep.map((i) => out[i]), chain: cut.readings, rho: cut.rho, ip: cut.ip?.some((v) => v != null) ? cut.ip : null, // #4980
    err: cut.err, errKind: entry.opts?.errKind || null, left: cut.left, dropped: cut.dropped.length, // #929; left: #5403; dropped: #5625
    stations: st.filter((p) => [p.x, p.y, p.z].every(Number.isFinite)).map((p) => [p.x, p.y, p.z]),
    spacing: Number.isFinite(spacing) ? spacing : null, depth: suggestModelDepth(readings, [s0, s1], null),
  };
}

// The survey's electrode spacing: the smallest of the lines', to the nearest 5 m. The default cell comes from it, and the engine
// smooths cells finer than half of it over half of it (#5411). null when no line has one
export function surveySpacing(lines) {
  const least = lines.reduce((m, l) => (l.spacing > 0 ? Math.min(m, l.spacing) : m), Infinity);
  return Number.isFinite(least) ? Math.max(5, Math.round(least / 5) * 5) : null;
}

// Defaults for a set of placed lines. TASKS.csv #5432 — core cell = half the smallest electrode spacing (at one spacing the
// calculated readings were 5-11 % off and the model bent to fit them); `coarse`, the spacing itself, is what a run too large
// for the computer falls back to. Depth = the deepest of the lines' suggested model depths
export function suggest3d(lines) {
  const spacing = surveySpacing(lines), coarse = spacing ?? 25;
  const core = spacing ? Math.max(5, coarse / 2) : coarse;
  const depth = Math.max(coarse, ...lines.map((l) => l.depth || 0));
  return { core, coarse, depth: Math.round(depth) };
}

// TASKS.csv #5432 — estimate the default cell, then the coarser one when that run is over about 5 minutes or 2 GB (or
// refused). planAt(core) -> { ok, data, error }. -> the same, data carrying the cell to use and, as fellBack, the one passed over
export async function planDefaultCell({ core, coarse }, planAt) {
  const fine = await planAt(core), p = fine.data;
  const tooLarge = !fine.ok || !p.ok || p.seconds > 300 || p.peakRamBytes > 2e9;
  if (!tooLarge || !(coarse > core)) return fine.ok ? { ok: true, data: { ...p, core } } : fine;
  const rough = await planAt(coarse);
  return rough.ok ? { ok: true, data: { ...rough.data, core: coarse, fellBack: core } } : rough;
}

// Keep every `step`-th current position along each line (all of its readings): the cheaper preset (#643: half the
// current positions took the Woodjam run from ~1.7 to ~0.6 h with the same mesh class)
export function thin(line, step) { // exported: #5984
  if (!(step > 1)) return line;
  const key = (r) => `${r[0]},${r[1]},${r[2]},${r[3]},${r[4]},${r[5]}`;
  const order = [...new Set(line.readings.map(key))]; // #4983 — a Set: a list scanned per reading took a minute on 40,000
  const keep = new Set(order.filter((_, i) => i % step === 0));
  const idx = line.readings.map((r, i) => (keep.has(key(r)) ? i : -1)).filter((i) => i >= 0);
  return { ...line, ...(line.keep ? { keep: idx.map((i) => line.keep[i]) } : {}), readings: idx.map((i) => line.readings[i]), chain: idx.map((i) => line.chain[i]), rho: idx.map((i) => line.rho[i]), ip: line.ip ? idx.map((i) => line.ip[i]) : null, err: line.err ? idx.map((i) => line.err[i]) : null };
}

// TASKS.csv #929 — chargeability goes in only when every chosen line has one value per reading (the request used to drop
// it for the whole run on a length mismatch while the panel still offered the IP uncertainty)
export const linesHaveIp = (lines) => lines.length > 0 && lines.every((l) => Array.isArray(l.ip) && l.ip.length === l.rho.length);

// TASKS.csv #929 — the per-reading floors of the lines whose error column measures `kind` ("rhoPct" | "ipMvV"), null
// for every reading of the other lines, as the 2D request sends them (#683); null when no line has one
const errValue = (v) => { if (v == null || v === "") return null; const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : null; };
export function perReadingFloors(lines, kind) {
  if (!lines.some((l) => l.err && l.errKind === kind)) return null;
  return lines.flatMap((l) => (l.err && l.errKind === kind ? l.err.map(errValue) : l.rho.map(() => null)));
}

// The request: lines from lineIn3d (ok ones), terrain (optional, sampled under the survey for the air / ground surface)
export function build3dRequest(lines, terrain, { core, depth, step = 1, pct, floor, ipPct, ipFloor, maxIter = 12, geometricFactor = "flat", useIp = true }) {
  const parts = lines.map((l) => thin(l, step));
  const withIp = useIp && linesHaveIp(parts) && parts.some((l) => l.ip.some((v) => v != null)); // #4980 — thinning can leave none
  const flPct = perReadingFloors(parts, "rhoPct"), flIp = withIp ? perReadingFloors(parts, "ipMvV") : null; // #929
  const readings = parts.flatMap((l) => l.readings), chain = parts.flatMap((l) => l.chain), rho = parts.flatMap((l) => l.rho);
  const topo = parts.flatMap((l) => l.stations);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of readings) for (const k of [0, 3, 6, 9]) if (r[k] != null) { x0 = Math.min(x0, r[k]); x1 = Math.max(x1, r[k]); y0 = Math.min(y0, r[k + 1]); y1 = Math.max(y1, r[k + 1]); }
  let topoSkipped = 0; // TASKS.csv #927 — samples over the terrain's fill (or off it): the stations stand in there
  if (terrain) {
    const pad = 500, n = 40;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = x0 - pad + ((x1 - x0 + 2 * pad) * i) / n, y = y0 - pad + ((y1 - y0 + 2 * pad) * j) / n;
      const z = terrainElevationAt(terrain, x, y);
      if (Number.isFinite(z)) topo.push([+x.toFixed(1), +y.toFixed(1), +z.toFixed(2)]); else topoSkipped++;
    }
  }
  return {
    // ipRequest: TASKS.csv #2704 — a line's resistivity-only readings (ip null) go in with ipUse false
    readings, chain, rho, ...(withIp ? ipRequest(parts.flatMap((l) => l.ip)) || {} : {}), topo, ...(terrain ? { topoSkipped } : {}),
    mesh: { core: Number(core), depth: Number(depth) }, maxIter: Number(maxIter) || 12, geometricFactor,
    ...(surveySpacing(lines) ? { spacing: surveySpacing(lines) } : {}), // #5411
    uncertainty: { percent: num(pct) || 0, floor: num(floor) || 0, ...(flPct ? { floorPerReadingPercent: flPct } : {}) },
    ...(withIp ? { ipUncertainty: { percent: num(ipPct) || 0, floor: num(ipFloor) || 0, ...(flIp ? { floorPerReadingMvV: flIp } : {}) } } : {}),
  };
}

// TASKS.csv #5863 (it was two entries, Observed and Extrapolated: #1978) — one block model per property, whole from the ground to the model depth (#5395,
// dcip3dBlock.js). The blocks below the depth of investigation are marked `unmeasured`: their values are the regularization's, not data. How they show
// is on the model's card (model.unmeasured: "grey" as it opens, "hide", "colour"; lib/viewer/geomath.js). One colour scale for the three, from the
// measured blocks. No block is cut off by the Min / Max range on opening, and supportCutoff stays 0: a cut-off per block would punch holes in the
// shallow ground. lines: dcip3dReach.js lineElectrodes, null for an array. fields: [[field, method ("dc" | "ip"), property, name]]. -> [{ field, model, away: its strongest values that lie beside a far current electrode (#5980), range: outsideDataRange, null where no block is outside it (#5981) }]
// TASKS.csv #5395 — a run that ends above its target says so and names the finer cell (on Edinburgh Park 100 m cells
// stopped at 1.70x the target, 50 m reached it). -> null when both fits reached it, else { m }: the cell to try, or null.
// TASKS.csv #5432 — never a cell finer than `half`, half the electrode spacing (a quarter gave a larger model error and alternating
// cells), nor the one the fall-back passed over (`refused`). `check`: already that fine, so it is not the cell
export function aboveTarget(result, core, half = 0, refused) {
  const above = (r, target) => !!r && !(r.reachedTarget ?? r.phi_d / target <= 1.05);
  if (!above(result, result.target) && !above(result.ip, result.ip?.target ?? result.target)) return null;
  if (Number(core) <= half) return { m: null, check: true };
  const m = +Math.max(Number(core) / 2, half).toFixed(1);
  return { m: m >= 5 && !(m <= refused) ? m : null };
}

const SMOOTHING = "Between the survey lines the values are the inversion's smoothing, not data.";
// TASKS.csv #5864 — the default cut-off: 0.5 is the ground seen as well as at the depth the deepest tenth of the readings sense (dcip3d.py), at any cell
// size. It was 0.02 of the best-seen cell, which moved with the cell: the same readings reached 170 m with 100 m cells and 54 m with 17.5 m.
export const SEEN = 0.5;
// TASKS.csv #5896 — the cut-off to use on a result: an engine older than the app says nothing of its reference and still measures against the best-seen cell,
// where almost nothing reaches 0.5. It gets the 0.02 that went with that measure, as a 2D section does (dcip.js sectionCut), or the box where that is lower
export const supportCut = (result, cutoff) => { const cut = Number(cutoff) || 0; return result.supportReference ? cut : Math.min(cut, 0.02); };
// what a model's record says of its support: a model made before this has no supportMeasure
export const supportRecord = (result, per = "volume") => (result.supportReference ? { supportMeasure: `r / (1 + r), r = the cell's sensitivity per ${per} over that at ${result.supportReference.depthM} m under the electrodes, the depth the deepest tenth of the readings sense (half their signal from above it)` } : {});
// TASKS.csv #5979 — the sensitivity limit is a smoothed depth per column: how many blocks are inside it, how many of those do not reach the cut-off themselves, and how many below it do
export function limitCounts(cells, cut) {
  const n = { inside: 0, below: 0, outsideOver: 0 };
  for (const c of cells) { const over = c.support >= cut; if (!c.unmeasured) { n.inside++; if (!over) n.below++; } else if (over) n.outsideOver++; }
  return n;
}
const reachText = (r) => (r.side == null ? [] : [r.apart && `lines ${r.apart.map(Math.round).join(" to ")} m apart`, `data reach about ${Math.round(r.side)} m to each side and ${Math.round(r.down)} m down`]).concat(`${Math.round(100 * r.share)} % of the area is extrapolated`).filter(Boolean).join("; ");
// from: { dc, ip }: where each reading comes from (dcip3dReadings.js), and the readings are kept with their model (#5984)
export function voxel3dModels(result, { cut, request, lines = null, fields, params, maxCells, from = null }) {
  const out = [], block = block3d(result, request, fields.map((f) => f[0]), { maxCells }), area = receiverArea(request.readings);
  for (const [field, method, property, name] of fields) {
    const depths = block && cut > 0 ? investigationDepth(block, cut, field) : null, cells = blockCells(block, field, depths);
    if (!cells.length) continue;
    const seen = cells.filter((c) => !c.unmeasured), some = seen.length < cells.length, all = cells.map((c) => c.value), v = seen.length ? seen.map((c) => c.value) : all;
    const lo = percentile(v, 0.02), hi = percentile(v, 0.98), reach = some ? surveyReach(block, depths, lines) : null, limit = limitCounts(cells, cut);
    const away = (method === "dc" ? [true, false] : [false]).map((low) => ({ low, ...extremeAway(cells, area, low) })).filter((a) => a.electrodeM != null); // #5980
    const range = method === "dc" && request.rho ? outsideDataRange(all, request.rho, cells.map((c) => !c.unmeasured)) : null, n = range ? range.below + range.above : 0, p3 = (v) => +v.toPrecision(3); // #5981 — the 2D line's check (#2072): a warning, no value is changed
    const awayText = Object.fromEntries(away.map((a) => [a.low ? "lowestOutsideReceivers" : "highestOutsideReceivers", `${a.value}, ${Math.round(a.electrodeM)} m from a current electrode, outside the receivers' area; inside it the ${a.low ? "lowest" : "highest"} is ${a.inside ?? "none"}`]));
    const r = method === "dc" ? result : result.ip, readings3d = from?.[method] && r ? packReadings({ readings: request.readings, observed: method === "dc" ? request.rho : request.chargeability, predicted: r.predicted, error: r.standardDeviation, use: method === "dc" ? null : request.ipUse, of: from[method] }) : null; // #5984
    out.push({ field, away, range: n ? range : null, model: {
      name, property, method: `${method}-3d`, source: "simpeg", colorMode: "continuous", cells,
      min: lo, max: method === "dc" || hi > 0 ? hi : 1 /* #5986: zero everywhere, on the 0 to 1 its stops have */, stops: method === "dc" ? conductiveHotStops(lo, hi) : spectrumStops(0, hi), threshold: arrMin(all), rangeMax: arrMax(all),
      opacity: 0.85, supportCutoff: 0, ...(some ? { unmeasured: "grey", reach } : {}), ...(readings3d ? { readings3d } : {}),
      ...(out.length ? { visible: false } : {}), // #5601: one property at a time, else they draw through each other
      params: { ...params, voxel: `${+block.dx.toFixed(1)} m cells, ${+block.dz.toFixed(1)} m high, filled from the mesh, down to the model depth`,
        ...(some ? { extrapolated: `${cells.length - seen.length} of ${cells.length} blocks lie below the sensitivity limit (support ${cut}, by column, smoothed over neighbouring columns): their values are the inversion's extrapolation, a prediction to test`, sensitivityLimit: `${seen.length} blocks are inside it, ${limit.below} of them with support under ${cut}; ${limit.outsideOver} below it reach ${cut}` /* #5979 */, surveyReach: reachText(reach) } : {}),
        ...awayText, ...(n ? { outsideDataRange: `${n} of ${range.n} blocks inside the sensitivity limit are below 1/${range.factor} or above ${range.factor}x the apparent-resistivity range ${p3(range.dataMin)}-${p3(range.dataMax)} ohm·m (model ${p3(range.lo)}-${p3(range.hi)}): check the electrode positions, the return electrode and the readings that fit poorly` } : {}),
        interpretation: `${params?.interpretation || ""} ${SMOOTHING}`.trim() },
    } });
  }
  return out;
}
