// TASKS.csv #784 — fetch the multiband imagery for a spectral index (#783) inside GeoStrix: search a public STAC
// catalogue for scenes over an area, then read ONLY that area's window of each band from the cloud-optimised GeoTIFFs
// (HTTP byte ranges through the main process, electron/main.js remote-sensing-fetch), stack the bands on one grid in
// the scene's own CRS and hand the importer an in-memory multiband GeoTIFF — the #783 path then does the index, the
// stretch, the kept values and the reprojection into the project CRS exactly as for a file the user downloaded.
//
// Sources, no account needed (checked 2026-10-20):
//   * Sentinel-2 L2A surface reflectance — Element 84 Earth Search (AWS Open Data, Copernicus free, full and open
//     access). Reflectance = DN x scale (+ offset only where the data still carry ESA's baseline-04.00 shift - see
//     s2Offset), and the scene classification band masks cloud, cloud shadow, snow, water and no-data.
//   * ASTER L1T (2000-2006, when its SWIR still worked) — Microsoft Planetary Computer, read with the anonymous token
//     its own token service issues. Thermal bands 10-14 at 90 m as at-sensor RADIANCE (DN -> W/m2/sr/um with ASTER's
//     fixed unit conversion coefficients), not emissivity: no atmospheric or temperature correction.
import { BaseClient, BaseResponse, fromCustomClient } from "geotiff";
import { writeGeoTiff } from "./geotiffWrite.js"; // TASKS.csv #1038 — geotiff.js header, one loop for the pixels
import { remoteSensingFetch, cancelledError, isCancelledError } from "./desktop.js"; // cancelledError: TASKS.csv #3963
import { reprojectXY, getProj4DefSync } from "./reproject.js";
import { reprojectGrid } from "./reprojectMore.js"; // TASKS.csv #3590
import { pointInRings } from "./mapLayers.js";
import { snowByNdsi, NDSI_SNOW_MIN, SNOW_MIN_GREEN } from "./snowTest.js"; // TASKS.csv #4051 — the second snow test
import { describeScene, rankAsterScenes, crossTrackAngle } from "./asterScenes.js"; // TASKS.csv #4052 — which ASTER scene first
import { treatTirBands } from "./tirDestripe.js"; // TASKS.csv #4052 — the thermal bands' stripes, speckle and cold pixels
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language

const EARTH_SEARCH = "https://earth-search.aws.element84.com/v1/search";
export const PC_SEARCH = "https://planetarycomputer.microsoft.com/api/stac/v1/search";
const PC_TOKEN = "https://planetarycomputer.microsoft.com/api/sas/v1/token/astersa/aster";

// Sentinel-2 band roles (spectralIndices.js SENSORS.sentinel2) -> Earth Search asset keys
const S2_ASSETS = { B2: "blue", B3: "green", B4: "red", B8: "nir", B11: "swir16", B12: "swir22", B6: "rededge2", B8A: "nir08", B1: "coastal", B5: "rededge1", B7: "rededge3" };
// ASTER TIR unit conversion coefficients (W m-2 sr-1 um-1 per DN), fixed for bands 10-14 (ASTER user handbook)
const ASTER_TIR_UCC = [0.006822, 0.00678, 0.00659, 0.005693, 0.005225];
// Sentinel-2 scene classification: classes masked out (no data, saturated, cloud shadow, water, cloud, cirrus, snow)
const SCL_MASK = { 0: "no data", 1: "saturated", 3: "cloud shadow", 6: "water", 8: "cloud", 9: "cloud", 10: "cirrus", 11: "snow" };

export const IMAGERY_SOURCES = {
  sentinel2: { label: "Sentinel-2 surface reflectance (10-20 m, 2017 onward)", sensor: "sentinel2", nativeM: 10 },
  aster_tir: { label: "ASTER thermal radiance (90 m, 2000-2006)", sensor: "aster_tir", nativeM: 90 },
};

// ---- geotiff.js client over the main-process fetch, with its own block cache ----
// geotiff.js's BlockedSource awaits setTimeout before every fetch, and Chromium throttles timers in a background window
// to about one a minute: measured, the scene-classification band took 125-163 s to open while the window was hidden,
// against ~1 s visible - a user switching to another program mid-fetch would wait minutes. So no BlockedSource: this
// client caches 64 KB-aligned blocks itself (neighbouring missing blocks fetched as one range, a block being fetched
// shared), with no timers at all.
const BLOCK = 65536;
class RsResponse extends BaseResponse {
  constructor(status, data, contentRange) { super(); this._status = status; this.data = data; this.contentRange = contentRange; }
  get status() { return this._status; }
  getHeader(name) { return /content-range/i.test(name) ? this.contentRange || undefined : undefined; }
  async getData() { return this.data.buffer.slice(this.data.byteOffset, this.data.byteOffset + this.data.byteLength); }
}
class RsClient extends BaseClient {
  constructor(url, stats) { super(url); this.stats = stats; this.blocks = new Map(); this.inflight = new Map(); this.size = null; }
  async fetchRange(a, b, signal) { // signal: TASKS.csv #3963 — the read of the job that asked for it
    const r = await remoteSensingFetch({ url: this.url, range: [a, b], signal });
    if (r.cancelled) throw cancelledError();
    if (!r.ok) throw new Error(r.message || tr("HTTP {status} reading {v}", { status: r.status, v: this.url.split("?")[0] }));
    if (this.stats) { this.stats.requests++; this.stats.bytes += r.data?.byteLength || 0; }
    const total = /\/(\d+)\s*$/.exec(r.contentRange || "");
    if (total) this.size = Number(total[1]);
    return r.data;
  }
  // geotiff.js hands each read's signal here (readRasters({ signal }), fromCustomClient(..., signal)): TASKS.csv #3963. The client is shared (a cell is
  // opened once per session), so the signal is per request, never kept on the client; a block another job's cancelled read was fetching is fetched again.
  async request({ headers = {}, signal } = {}, retried = false) {
    const m = /bytes=(\d+)-(\d+)/.exec(headers.Range || headers.range || "");
    if (!m) { const d = await this.fetchRange(0, 64 * 1024 * 1024 - 1, signal); return new RsResponse(200, d, ""); }
    let a = Number(m[1]), b = Number(m[2]);
    if (this.size != null) b = Math.min(b, this.size - 1);
    const first = Math.floor(a / BLOCK), last = Math.floor(b / BLOCK);
    // missing blocks, grouped into runs fetched as one range each
    const runs = [];
    for (let k = first; k <= last; k++) {
      if (this.blocks.has(k) || this.inflight.has(k)) continue;
      if (runs.length && runs[runs.length - 1][1] === k - 1) runs[runs.length - 1][1] = k; else runs.push([k, k]);
    }
    runs.forEach(([k0, k1]) => {
      const p = this.fetchRange(k0 * BLOCK, (k1 + 1) * BLOCK - 1, signal).then((d) => {
        for (let k = k0; k <= k1; k++) { const off = (k - k0) * BLOCK; if (off < d.byteLength) this.blocks.set(k, d.subarray(off, Math.min(off + BLOCK, d.byteLength))); this.inflight.delete(k); }
      }, (e) => { for (let k = k0; k <= k1; k++) this.inflight.delete(k); throw e; });
      for (let k = k0; k <= k1; k++) this.inflight.set(k, p);
    });
    try { await Promise.all([...new Set(Array.from({ length: last - first + 1 }, (_, i) => this.inflight.get(first + i)).filter(Boolean))]); }
    catch (e) { if (isCancelledError(e) && !(signal && signal.aborted) && !retried) return this.request({ headers, signal }, true); throw e; } // #3963 — another job's cancel
    if (this.size != null) b = Math.min(b, this.size - 1);
    const out = new Uint8Array(Math.max(0, b - a + 1));
    for (let k = first; k <= last; k++) {
      const blk = this.blocks.get(k);
      if (!blk) break; // past the end of the file
      const s0 = Math.max(a, k * BLOCK), s1 = Math.min(b, k * BLOCK + blk.byteLength - 1);
      if (s1 >= s0) out.set(blk.subarray(s0 - k * BLOCK, s1 - k * BLOCK + 1), s0 - a);
    }
    return new RsResponse(206, out, `bytes ${a}-${b}/${this.size ?? "*"}`);
  }
}
export const openCog = (href, stats, signal) => fromCustomClient(new RsClient(href, stats), {}, signal); // signal: TASKS.csv #3963 (the header reads) // no blockSize: no BlockedSource (see above); exported for copernicusDem.js (#814)

export async function stacSearch(url, body, signal) { // exported for nrcanDem.js (#815); signal: #3963
  const r = await remoteSensingFetch({ url, json: body, signal });
  if (r.cancelled) throw cancelledError();
  if (!r.ok) throw new Error(tr("The catalogue search failed ({v}).", { v: r.message || tr("HTTP {status}", { status: r.status }) }));
  return JSON.parse(new TextDecoder().decode(r.data));
}

const band0 = (a) => a?.["raster:bands"]?.[0] || {};

// The -0.1 reflectance offset ESA added with processing baseline 04.00 (DN - 1000). Earth Search lists offset -0.1 on
// every item, but where `earthsearch:boa_offset_applied` is true it has already folded the shift into the stored values,
// and items older than 04.00 never had it. MEASURED (Harry, 2026-07-20 baseline 05.12 vs 2021-07-31 pre-04.00, both
// flagged / listed the same): sunlit vegetation read red 0.023 and SWIR-1 0.128 without the offset - textbook forest -
// and the same in 2021; with it, red came out -0.077 and 80 % of an index's pixels were blank. So the offset is applied
// only to a 04.00+ item NOT marked as already harmonised.
export function s2Offset(properties, listedOffset) {
  const baseline = Number(String(properties?.["s2:processing_baseline"] ?? "").replace(/[^0-9.]/g, ""));
  if (!(baseline >= 4) || properties?.["earthsearch:boa_offset_applied"] !== false) return 0;
  return Number.isFinite(listedOffset) ? listedOffset : -0.1;
}

// Planetary Computer's blob store needs a short-lived read token, which its token service issues anonymously; kept until
// five minutes before it expires
const pcTokens = new Map(); // one per storage account: ASTER, NAIP (#838)
export async function signPc(href, tokenUrl = PC_TOKEN, signal) { // signal: #3963
  let pcToken = pcTokens.get(tokenUrl);
  if (!pcToken || Date.parse(pcToken.expiry) - Date.now() < 5 * 60 * 1000) {
    const r = await remoteSensingFetch({ url: tokenUrl, signal });
    if (r.cancelled) throw cancelledError();
    if (!r.ok) throw new Error(tr("Could not get a read token from the Planetary Computer ({v}).", { v: r.message || tr("HTTP {status}", { status: r.status }) }));
    const t = JSON.parse(new TextDecoder().decode(r.data));
    pcToken = { token: t.token, expiry: t["msft:expiry"] };
    pcTokens.set(tokenUrl, pcToken);
  }
  return `${href}${href.includes("?") ? "&" : "?"}${pcToken.token}`;
}

// Share (0-1) of the area a scene's footprint (GeoJSON Polygon / MultiPolygon in lon/lat) covers, on a 12 x 12 sample.
// Sentinel-2 comes as 110 km tiles, so an area on a tile edge is half empty in one item and whole in the next.
export function areaCoverage(geometry, bbox) {
  if (!geometry) return 1;
  const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  if (!polys.length) return 1;
  let inside = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
    const p = [bbox[0] + ((i + 0.5) / 12) * (bbox[2] - bbox[0]), bbox[1] + ((j + 0.5) / 12) * (bbox[3] - bbox[1])];
    if (polys.some((rings) => pointInRings(p, rings))) inside++;
  }
  return inside / 144;
}

// a Sentinel-2 L2A item of Earth Search -> the scene the fetches read
const s2SceneOf = (f, bbox) => ({
  source: "sentinel2", id: f.id, date: String(f.properties.datetime).slice(0, 10), cloud: f.properties["eo:cloud_cover"], epsg: f.properties["proj:epsg"], coverage: areaCoverage(f.geometry, bbox),
  bands: Object.fromEntries(Object.entries(S2_ASSETS).filter(([, k]) => f.assets[k]).map(([role, k]) => [role, { href: f.assets[k].href, scale: band0(f.assets[k]).scale ?? 0.0001, offset: s2Offset(f.properties, band0(f.assets[k]).offset) }])),
  baseline: f.properties["s2:processing_baseline"] || null,
  scl: f.assets.scl?.href || null,
});

// TASKS.csv #4051 — one scene again by its id (an index layer keeps the id of the scene it was made from): the same Earth Search catalogue, no new source
export async function sceneById(id, bbox, signal) {
  const d = await stacSearch(EARTH_SEARCH, { collections: ["sentinel-2-l2a"], ids: [id], limit: 1 }, signal);
  const f = (d.features || []).find((x) => x.id === id);
  if (!f) throw new Error(tr("The scene {id} is no longer in the catalogue.", { id }));
  return s2SceneOf(f, bbox);
}

// Scenes over bbox [lonMin, latMin, lonMax, latMax], the best covered first, then the fewest clouds. Sentinel-2: between `from` and `to`
// (ISO dates; summer avoids snow); ASTER: its whole 2000-2006 archive.
export async function searchScenes(source, bbox, { from, to, maxCloud = 20, limit = 12, newest = false, signal } = {}) { // newest: #816; signal: #3963
  if (source === "sentinel2") {
    const d = await stacSearch(EARTH_SEARCH, { collections: ["sentinel-2-l2a"], bbox, datetime: `${from}T00:00:00Z/${to}T23:59:59Z`, query: { "eo:cloud_cover": { lte: maxCloud } } /* #4999: 0 % is a real limit */, limit: 50, sortby: [newest ? { field: "properties.datetime", direction: "desc" } : { field: "properties.eo:cloud_cover", direction: "asc" }] }, signal);
    return (d.features || []).map((f) => s2SceneOf(f, bbox)).sort((a, b) => b.coverage - a.coverage || a.cloud - b.cloud).slice(0, limit);
  }
  if (source === "aster_tir") {
    // TASKS.csv #4052 (Macpass: "quartz from aster doesn't look right") — the archive is thin (35 scenes over Macpass in 2000-2006, only April / May ones under 20 % cloud: snow and cold
    // ground, where a thermal index shows stripes and noise), so no scene is cut by its cloud: they are ranked (lib/asterScenes.js) by coverage of the area, then a daytime scene of the
    // project's clear months, then the cloud limit, and each says its month and day / night
    const d = await stacSearch(PC_SEARCH, { collections: ["aster-l1t"], bbox, limit: 200 }, signal);
    const lat = (bbox[1] + bbox[3]) / 2, lon = (bbox[0] + bbox[2]) / 2;
    return rankAsterScenes((d.features || []).filter((f) => f.assets.TIR).map((f) => describeScene({
      source, id: f.id, date: String(f.properties.datetime).slice(0, 10), datetime: f.properties.datetime, sunElevation: f.properties["view:sun_elevation"], cloud: f.properties["eo:cloud_cover"], epsg: f.properties["proj:epsg"],
      coverage: areaCoverage(f.geometry, bbox), tir: f.assets.TIR.href, footprint: f.geometry,
    }, lat, lon)), { maxCloud }).slice(0, limit);
  }
  throw new Error(tr("Unknown imagery source {source}", { source }));
}

// The output grid: the area's box in the scene CRS at `cellM` metres or coarser, at most maxPx on its longest side
// TASKS.csv #4997 — the box is taken from points along every edge (a parallel curves in UTM: the corners alone missed the middle of the south
// edge), and width / height are rounded OUTWARD (rounding to the nearest cell cut up to half a cell off the east and south sides); the cap
// still holds, through the coarser cell
export function windowGrid(bbox, epsg, cellM, maxPx = 2000) {
  const edge = [];
  for (let i = 0; i <= 8; i++) { const x = bbox[0] + ((bbox[2] - bbox[0]) * i) / 8, y = bbox[1] + ((bbox[3] - bbox[1]) * i) / 8; edge.push([x, bbox[1]], [x, bbox[3]], [bbox[0], y], [bbox[2], y]); }
  const corners = edge.map(([x, y]) => reprojectXY(x, y, 4326, epsg));
  if (corners.some((c) => !c)) throw new Error(tr("EPSG:{epsg} is not a CRS GeoStrix can project to.", { epsg }));
  const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const cell = Math.max(cellM, Math.max(box[2] - box[0], box[3] - box[1]) / maxPx);
  const fit = (span) => Math.max(1, Math.ceil(span / cell - 1e-6)); // 1e-6 of a cell: a whole number of cells is not padded by one
  const width = fit(box[2] - box[0]), height = fit(box[3] - box[1]);
  return { box: [box[0], box[3] - height * cell, box[0] + width * cell, box[3]], width, height, cell };
}

// TASKS.csv #4992 — the cloud and shadow over the area from a Sentinel-2 scene classification (SCL 0 = no data, 8 / 9 / 10 cloud, 3 shadow):
// { cloud, shadow, valid (the classified share) }; cloud and shadow are null (unknown) when under half the area is classified, never 0
export const SCL_MIN_VALID = 0.5;
export function sclCover(scl, n) {
  let cloud = 0, shadow = 0, valid = 0;
  for (let i = 0; i < n; i++) { const c = scl[i]; if (!c) continue; valid++; if (c === 8 || c === 9 || c === 10) cloud++; else if (c === 3) shadow++; }
  const known = n > 0 && valid / n >= SCL_MIN_VALID;
  return { cloud: known ? cloud / valid : null, shadow: known ? shadow / valid : null, valid: n ? valid / n : 0 };
}
// the share of the area under cloud or shadow, or null when it is not known (no classification read, or too little of it)
export const coverBad = (cov) => (cov && Number.isFinite(cov.cloud) && Number.isFinite(cov.shadow) ? cov.cloud + cov.shadow : null);
// TASKS.csv #4992 — the newest clear scene: candidates are read newest first (fetchOne(scene) -> { masked: { cover } }) until one is MEASURED
// at or under maxAreaCloud; an unknown cover never counts as clear (it was taken as 0 %, and the next scene was never read). Keeps the lowest
// measured cover, else the newest. -> { scene, r, bad (null = unknown), tried: [{ date, bad, error? }] }
// TASKS.csv #4998 — a scene that cannot be read is noted and the next one read (one failed read ended the fetch); a cancel stops at once;
// when none can be read, one error lists them
export async function pickClearScene(candidates, fetchOne, { tries = 3, maxAreaCloud = 0.1, signal = null } = {}) {
  let best = null;
  const tried = [];
  for (const scene of candidates.slice(0, tries)) {
    let r;
    try { r = await fetchOne(scene); } catch (e) {
      if (isCancelledError(e) || signal?.aborted) throw e;
      tried.push({ date: scene.date, bad: null, error: e?.message || String(e) });
      continue;
    }
    const bad = coverBad(r?.masked?.cover);
    tried.push({ date: scene.date, bad });
    if (!best || (bad != null && (best.bad == null || bad < best.bad))) best = { scene, r, bad };
    if (bad != null && bad <= maxAreaCloud) break;
  }
  if (!best) throw new Error(tr("No scene could be read: {list}.", { list: tried.map((t) => `${t.date} (${t.error})`).join("; ") }));
  return { ...best, tried };
}

// Reads the scene over the area and returns { file (an in-memory multiband GeoTIFF), mapping (role -> band), note }.
// `roles` = the bands the index needs (Sentinel-2) - only those are downloaded.
// TASKS.csv #816 — `mask: false` reads the scene classification only to COUNT cloud / shadow over the area (returned as
// `cover`), not to blank pixels (a picture keeps its lakes and snow); `bandsOnly: true` returns the resampled bands
// (`out`) instead of building a GeoTIFF.
// TASKS.csv #4051 — `snow`: the second snow test (lib/snowTest.js) that runs with the classification mask, on unless `snow: false`; { min, minGreen } change its thresholds
// TASKS.csv #4052 — `tir`: the ASTER thermal bands' treatment (lib/tirDestripe.js treatTirBands), on unless `tir: false`; { smooth: false } keeps the pixels as they are
// The importer keeps an index's VALUES only when it needs no reprojection (#326: a picture resample is not a value
// re-grid), and the scenes come in WGS 84 / UTM while projects are often NAD83(CSRS) / UTM: so the stack is resampled
// here onto a grid in the project CRS (nearest pixel: reflectances and mask edges stay exactly as delivered).
// TASKS.csv #4829 — shared with a Sentinel-2 .SAFE folder read from disk (sentinel2Read.js). -> { out, note }
export function stackInCrs(out, targetEpsg) {
  const dst = Number(targetEpsg);
  if (!(dst && dst !== Number(out.epsg) && getProj4DefSync(out.epsg) && getProj4DefSync(dst))) return { out, note: "" };
  const h = out.scaleX / 2; // pixel-area stack -> its pixel-centre nodes
  const rp = reprojectGrid({ xmin: out.x0 + h, ymin: out.y1 - out.height * out.scaleY + h, xmax: out.x0 + out.width * out.scaleX - h, ymax: out.y1 - h, gridW: out.width, gridH: out.height, bands: out.bands }, getProj4DefSync(out.epsg), getProj4DefSync(dst), out.width, out.height, { nearest: true });
  const sx = (rp.bbox[2] - rp.bbox[0]) / Math.max(1, rp.gridW - 1), sy = (rp.bbox[3] - rp.bbox[1]) / Math.max(1, rp.gridH - 1);
  return { out: { width: rp.gridW, height: rp.gridH, bands: rp.bandsOut, epsg: dst, scaleX: sx, scaleY: sy, x0: rp.bbox[0] - sx / 2, y1: rp.bbox[3] + sy / 2 },
    note: tr(" Resampled (nearest pixel) from EPSG:{epsg} into the project's EPSG:{dst} so the values are kept.", { epsg: out.epsg, dst }) };
}
// a stack { width, height, bands, epsg, scaleX, scaleY, x0, y1 } as one Float32 multiband GeoTIFF File (NaN = no data)
export function stackFile(out, name) {
  const S = out.bands.length, m = out.width * out.height, data = new Float32Array(m * S);
  for (let i = 0; i < m; i++) for (let b = 0; b < S; b++) data[i * S + b] = out.bands[b][i];
  const buf = writeGeoTiff(data, {
    width: out.width, height: out.height, SamplesPerPixel: S, PlanarConfiguration: 1, BitsPerSample: Array(S).fill(32), SampleFormat: Array(S).fill(3),
    ModelPixelScale: [out.scaleX, out.scaleY, 0], ModelTiepoint: [0, 0, 0, out.x0, out.y1, 0], GTModelTypeGeoKey: 1, GTRasterTypeGeoKey: 1, ProjectedCSTypeGeoKey: out.epsg,
  });
  return new File([buf], name, { type: "image/tiff" });
}

export async function fetchSceneStack(scene, bboxLonLat, roles, { onProgress, maxPx = 2000, targetEpsg = null, mask = true, bandsOnly = false, snow = undefined, tir = undefined, signal } = {}) { // signal: #3963
  const src = IMAGERY_SOURCES[scene.source];
  const g = windowGrid(bboxLonLat, scene.epsg, src.nativeM, maxPx);
  const n = g.width * g.height;
  const stats = { requests: 0, bytes: 0, ms: 0 };
  const t0 = Date.now();
  const read = async (href, samples) => {
    const tiff = await openCog(href, stats, signal);
    return tiff.readRasters({ bbox: g.box, width: g.width, height: g.height, resampleMethod: "nearest", ...(samples ? { samples } : {}), fillValue: 0, signal });
  };
  const bands = [], mapping = {};
  let note = "", masked = null, snowStats = null, tirStats = null;
  if (scene.source === "sentinel2") {
    const want = roles.filter((r) => scene.bands[r]);
    const missing = roles.filter((r) => !scene.bands[r]);
    if (missing.length) throw new Error(tr("This scene has no {missing} band.", { missing: missing.join(", ") }));
    let done = 0;
    // #4051 — green and SWIR 1 for the NDSI test, read apart when the index does not use them
    const snowOn = snow !== false && mask && !!scene.scl && !!scene.bands.B3 && !!scene.bands.B11;
    const snowExtra = snowOn ? ["B3", "B11"].filter((r) => !want.includes(r)) : [];
    const total = want.length + snowExtra.length + (scene.scl ? 1 : 0);
    for (const r of want) {
      const { href, scale, offset } = scene.bands[r];
      const [dn] = await read(href);
      const v = new Float32Array(n);
      for (let i = 0; i < n; i++) v[i] = dn[i] === 0 ? NaN : dn[i] * scale + offset; // DN 0 = no data
      bands.push(v); mapping[r] = bands.length;
      onProgress?.(++done, total);
    }
    if (scene.scl && !mask) { // #816
      const [scl] = await read(scene.scl);
      masked = { cover: sclCover(scl, n) }; // #4992
      onProgress?.(total, total);
    } else if (scene.scl) {
      const [scl] = await read(scene.scl);
      masked = {};
      const skip = snowOn ? new Uint8Array(n) : null;
      for (let i = 0; i < n; i++) {
        const why = SCL_MASK[scl[i]];
        if (!why) continue;
        masked[why] = (masked[why] || 0) + 1;
        if (skip) skip[i] = 1;
        for (const b of bands) b[i] = NaN;
      }
      onProgress?.(total, total);
      const parts = Object.entries(masked).filter(([, c]) => c).map(([k, c]) => `${k} ${((100 * c) / n).toFixed(1)}%`);
      note = parts.length ? tr(" Masked with the scene classification: {parts}.", { parts: parts.join(", ") }) : tr(" The scene classification found no cloud, shadow, snow or water over the area.");
      if (snowOn) { // TASKS.csv #4051 — the NDSI test on the pixels the classification left: its snow is blanked from every band, and counted apart
        const min = Number.isFinite(snow?.min) ? snow.min : NDSI_SNOW_MIN, minGreen = Number.isFinite(snow?.minGreen) ? snow.minGreen : SNOW_MIN_GREEN;
        const bandNamed = async (r) => {
          if (mapping[r]) return bands[mapping[r] - 1];
          const { href, scale, offset } = scene.bands[r];
          const [dn] = await read(href);
          const v = new Float32Array(n);
          for (let i = 0; i < n; i++) v[i] = dn[i] === 0 ? NaN : dn[i] * scale + offset;
          onProgress?.(++done, total);
          return v;
        };
        const green = await bandNamed("B3"), swir = await bandNamed("B11");
        const t = snowByNdsi(green, swir, { min, minGreen, skip });
        for (let i = 0; i < n; i++) if (t.flags[i]) for (const b of bands) b[i] = NaN;
        snowStats = { scl: masked.snow || 0, ndsi: t.count, min, minGreen, pixels: n };
        note += tr(" Snow: {scl} pixels by the scene classification, {ndsi} more by the NDSI test (NDSI above {min}, green reflectance at least {green}).", { scl: snowStats.scl.toLocaleString(), ndsi: t.count.toLocaleString(), min, green: minGreen });
      }
    }
    note = tr(" Sentinel-2 L2A {id} ({date}, {v}% cloud over the whole tile), surface reflectance{v2}, read at {v3} m.{note}", { id: scene.id, date: scene.date, v: scene.cloud?.toFixed(1), v2: scene.baseline ? tr(" (processing baseline {baseline}{v})", { baseline: scene.baseline, v: Object.values(scene.bands)[0]?.offset ? tr(", baseline offset removed") : tr(", values already harmonised") }) : "", v3: Math.round(g.cell), note });
  } else if (scene.source === "aster_tir") {
    onProgress?.(0, 1);
    const tir = await read(await signPc(scene.tir, undefined, signal), [0, 1, 2, 3, 4]);
    tir.forEach((dn, k) => {
      const v = new Float32Array(n);
      for (let i = 0; i < n; i++) v[i] = dn[i] <= 1 ? NaN : (dn[i] - 1) * ASTER_TIR_UCC[k]; // DN 0 = fill
      bands.push(v); mapping[`B${10 + k}`] = k + 1;
    });
    onProgress?.(1, 1);
    note = tr(" ASTER L1T {v} ({date}, {cloud}% cloud over the scene), thermal bands 10-14 as at-sensor radiance, with no atmospheric or temperature correction (compare values within this scene only), {v2} m.", { v: scene.id.split("_").slice(0, 3).join("_"), date: scene.date, cloud: scene.cloud, v2: Math.round(g.cell) });
    if (tir !== false) { // TASKS.csv #4052 — the scan-line stripes, the speckle and the cold pixels
      let around = null;
      try { around = scene.footprint?.coordinates?.[0] ? crossTrackAngle(scene.footprint.coordinates[0].map(([lo, la]) => reprojectXY(lo, la, 4326, scene.epsg))) : null; } catch { around = null; }
      const t = treatTirBands(bands, g.width, g.height, { smooth: tir?.smooth !== false, around });
      bands.splice(0, bands.length, ...t.bands);
      tirStats = { angleDeg: t.angleDeg, stripesBefore: t.stripesBefore, stripesAfter: t.stripesAfter, cold: t.cold, valid: t.valid, smoothed: t.smoothed, width: g.width, height: g.height, cellM: g.cell };
      note += tr(" Thermal bands: scan-line stripes at {angle}° taken out (their level {before}% to {after}% of the signal){smooth}; {cold} of {valid} pixels colder than 0 °C at 10.7 µm left out as probably snow, ice, cloud or cold water. The thermal bands have no snow mask: thin or warm snow is not caught.",
        { angle: t.angleDeg, before: (100 * t.stripesBefore).toFixed(2), after: (100 * t.stripesAfter).toFixed(2), smooth: t.smoothed ? tr(", then a 3 × 3 mean (about {m} m)", { m: Math.round(3 * g.cell) }) : "", cold: t.cold.toLocaleString(), valid: t.valid.toLocaleString() });
    }
  }
  const out0 = { width: g.width, height: g.height, bands, epsg: Number(scene.epsg), scaleX: g.cell, scaleY: g.cell, x0: g.box[0], y1: g.box[3] };
  const { out, note: rpNote } = stackInCrs(out0, targetEpsg);
  note += rpNote;
  if (bandsOnly) { stats.ms = Date.now() - t0; return { out, mapping, note, grid: g, masked, snow: snowStats, tir: tirStats, stats }; } // #816
  const file = stackFile(out, `${scene.id}.tif`);
  stats.ms = Date.now() - t0;
  // TASKS.csv #5472 — what was done to a Sentinel-2 scene's values, kept with the layer (offsets in DN)
  const used = scene.source === "sentinel2" ? Object.keys(mapping).filter((r) => scene.bands[r]) : [];
  const made = used.length ? { made: { offsets: Object.fromEntries(used.map((r) => [r, Math.round(scene.bands[r].offset / scene.bands[r].scale)])), quantification: Math.round(1 / scene.bands[used[0]].scale), baseline: scene.baseline || "", ...(rpNote ? { resampled: "nearest" } : {}) } } : {};
  return { file, mapping, note, grid: g, masked, snow: snowStats, tir: tirStats, stats, ...made };
}

// TASKS.csv #4051 — the picture of a stack's red / green / blue (one 2nd-98th percentile stretch for the three, a gentle gamma): shared by the latest-scene fetch and the
// same-scene fetch. -> { dataUrl, bbox (in the stack's CRS), pixelM }
export function renderTrueColour(out, mapping) {
  const [R, G, B] = [out.bands[mapping.B4 - 1], out.bands[mapping.B3 - 1], out.bands[mapping.B2 - 1]];
  const m = out.width * out.height;
  // one stretch for the three bands, from a sample of finite values
  const sample = [];
  const step = Math.max(1, Math.floor(m / 60000));
  for (let i = 0; i < m; i += step) for (const band of [R, G, B]) if (Number.isFinite(band[i])) sample.push(band[i]);
  sample.sort((a, b) => a - b);
  const lo = sample.length ? sample[Math.floor(0.02 * sample.length)] : 0, hi = sample.length ? sample[Math.floor(0.98 * sample.length)] : 0.3;
  const span = Math.max(1e-6, hi - lo);
  const canvas = document.createElement("canvas");
  canvas.width = out.width; canvas.height = out.height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(out.width, out.height);
  const to8 = (v) => Math.round(255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / span)), 1 / 1.4));
  for (let i = 0; i < m; i++) {
    const ok = Number.isFinite(R[i]) && Number.isFinite(G[i]) && Number.isFinite(B[i]);
    img.data[4 * i] = ok ? to8(R[i]) : 0; img.data[4 * i + 1] = ok ? to8(G[i]) : 0; img.data[4 * i + 2] = ok ? to8(B[i]) : 0; img.data[4 * i + 3] = ok ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  const dataUrl = (() => { const w = canvas.toDataURL("image/webp", 0.9); return w.startsWith("data:image/webp") ? w : canvas.toDataURL("image/png"); })();
  const bbox = [out.x0, out.y1 - out.height * out.scaleY, out.x0 + out.width * out.scaleX, out.y1];
  const pixelM = Math.round(Math.max(out.scaleX, out.scaleY));
  return { dataUrl, bbox, pixelM };
}

// TASKS.csv #4051 — the SAME scene an index was made from, in true colour (B4 / B3 / B2, the same window and CRS), so the person sees what the index saw. Named with the
// scene's date. -> a raster-import-shaped { name, bbox, dataUrl, gridW, gridH, epsg, scene, pixelM, note }
export async function fetchSceneTrueColour(scene, bboxLonLat, { targetEpsg = null, maxPx = 2048, onProgress, signal } = {}) {
  const r = await fetchSceneStack(scene, bboxLonLat, ["B4", "B3", "B2"], { targetEpsg, maxPx, mask: false, bandsOnly: true, onProgress, signal });
  const { out } = r;
  const { dataUrl, bbox, pixelM } = renderTrueColour(out, r.mapping);
  return {
    name: `Sentinel-2 ${scene.date} true colour (${scene.id}, ≈ ${pixelM} m pixels)`,
    bbox, dataUrl, gridW: out.width, gridH: out.height, epsg: out.epsg, scene, pixelM: Math.max(out.scaleX, out.scaleY), areaCloud: coverBad(r.masked?.cover), // null = unknown (#4992)
    note: tr(" Scene {id}, {date}: the true colour of the scene the index was made from; snow, cloud and water shown as they are.", { id: scene.id, date: scene.date }),
  };
}

// TASKS.csv #816 — a natural-colour image from the most recent clear Sentinel-2 L2A scene over the area. Matt: "can we
// increase the sat image res?" then "go with latest sentinel-2". The EOX cloudless mosaic is a multi-year blend; this is
// one recent date at the same 10 m, so it shows this season's ground (new roads, pads, snow line, glacier edges).
// Scenes of the last `monthsBack` months under `maxTileCloud` % cloud (over the whole 110 km tile) that cover the area
// are tried newest first; for each, the scene classification over the AREA counts cloud and shadow, and the first under
// `maxAreaCloud` is kept (up to `tries` scenes; else the clearest of those read). Red / green / blue surface reflectance
// are stretched TOGETHER (one 2nd-98th percentile range for all three, so the colour balance is the scene's own) with a
// gentle gamma. Returns a raster-import-shaped { name, bbox, dataUrl, gridW, gridH, note, scene }.
export async function fetchLatestTrueColour(bboxLonLat, { targetEpsg = null, maxPx = 2048, monthsBack = 12, maxTileCloud = 30, maxAreaCloud = 0.1, tries = 3, onProgress, now = new Date(), signal } = {}) { // signal: #3963
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - monthsBack * 30.44 * 86400e3).toISOString().slice(0, 10);
  const found = await searchScenes("sentinel2", bboxLonLat, { from, to, maxCloud: maxTileCloud, limit: 50, newest: true, signal });
  const usable = found.filter((s) => s.coverage >= 0.98 && ["B2", "B3", "B4"].every((b) => s.bands[b]));
  const candidates = (usable.length ? usable : found.filter((s) => ["B2", "B3", "B4"].every((b) => s.bands[b]))).sort((a, b) => b.date.localeCompare(a.date) || a.cloud - b.cloud);
  if (!candidates.length) throw new Error(tr("No Sentinel-2 scene of the last {m} months covers this area with under {c}% cloud.", { m: monthsBack, c: maxTileCloud }));
  const { scene, r, bad, tried: seen } = await pickClearScene(candidates, (s) => fetchSceneStack(s, bboxLonLat, ["B4", "B3", "B2"], { targetEpsg, maxPx, mask: false, bandsOnly: true, onProgress, signal }), { tries, maxAreaCloud, signal }); // #4992, #4998
  const tried = seen.map((t) => `${t.date} ${t.error ? "×" : t.bad == null ? "?" : `${Math.round(100 * t.bad)}%`}`); // × = could not be read (#4998)
  const { out } = r;
  const { dataUrl, bbox, pixelM } = renderTrueColour(out, r.mapping);
  return {
    name: `Sentinel-2 ${scene.date} natural colour (≈ ${pixelM} m pixels)`,
    bbox, dataUrl, gridW: out.width, gridH: out.height, epsg: out.epsg, scene, pixelM: Math.max(out.scaleX, out.scaleY), // pixelM: #3251, said on the raster's card
    areaCloud: bad,
    note: bad == null ? tr(" Scene {id}, {date}: cloud unknown (tried: {tried}).", { id: scene.id, date: scene.date, tried: tried.join(", ") }) /* #4992 */ : tr(" Scene {id}, {date}: {pct}% cloud or shadow over your area (scenes tried, newest first: {tried}). Natural colour (red / green / blue surface reflectance stretched together).", { id: scene.id, date: scene.date, pct: Math.round(100 * bad), tried: tried.join(", ") }),
  };
}
