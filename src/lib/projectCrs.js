// TASKS.csv #615 — choosing the project CRS, anywhere on Earth. Matt: "we gotta give the user an option to assign a
// CRS to their project. Remember this will be used across the globe". A new project used to be silently EPSG:3156
// (NAD83(CSRS) UTM 9N, the Golden Triangle), and a collar CSV carries no CRS, so zone 10 data sat in zone 9 and
// online terrain came from ~400 km away (#614). The project now records whether the user chose its CRS
// (project.crsSet); these helpers find the candidates for a place and show where collars would land.
import { listSupportedCrs, pointTransform, crsName, registryInfo, registryCodes, crsAreaOf } from "./reproject.js";

export const utmZoneOf = (lon) => Math.min(60, Math.max(1, Math.floor((((lon + 180) % 360) + 360) % 360 / 6) + 1));

// The datum family a geologist working at (lon, lat) most likely uses, listed first. Rough boxes are enough: the
// rest of the zone's CRSs are still offered underneath.
function preferredFamilies(lon, lat) {
  if (lat > 41 && lon > -142 && lon < -52) return ["NAD83(CSRS)", "NAD83", "WGS 84"]; // Canada
  if (lat > 14 && lon > -170 && lon < -52) return ["NAD83", "WGS 84"]; // USA, Mexico
  if (lat < 13 && lat > -56 && lon > -93 && lon < -30) return ["SIRGAS 2000", "SAD69", "WGS 84"]; // Central / South America
  if (lat < -9 && lat > -45 && lon > 108 && lon < 160) return ["GDA2020", "GDA94", "WGS 84"]; // Australia
  if (lat > 34 && lon > -25 && lon < 45) return ["ETRS89", "WGS 84"]; // Europe
  return ["WGS 84"];
}

// TASKS.csv #835 — is (lon, lat) inside an EPSG area of use [w, s, e, n] (east < west crosses 180), grown by `pad` degrees
export function inArea(a, lon, lat, pad = 0) {
  if (!a) return true;
  const [w, s, e, n] = a;
  if (lat < s - pad || lat > n + pad) return false;
  const span = e >= w ? e - w : e + 360 - w;
  if (span + 2 * pad >= 360) return true;
  return ((((lon - (w - pad)) % 360) + 360) % 360) <= span + 2 * pad;
}
const areaSize = (a) => (a[2] >= a[0] ? a[2] - a[0] : a[2] + 360 - a[0]) * (a[3] - a[1]);

// Supported projected CRSs for the UTM (or MGA) zone at (lon, lat), regional datum first. Each: { code, name, zone }.
// With the EPSG registry loaded (#834) a zone has CRSs on datums from anywhere (GR96 is Greenland, La Canoa
// Venezuela; the hand-verified SAD69 / SIRGAS zones are South American): CRSs are kept only where their area of use reaches the place (1 degree of slack, as "roughly" is
// enough), and the ones EPSG publishes no datum shift for go last (#835).
export function crsCandidatesAt(lon, lat) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 84) return [];
  const zone = utmZoneOf(lon), hemi = lat >= 0 ? "N" : "S";
  const utm = new RegExp(`UTM zone ${zone}${hemi}\\b`), mga = new RegExp(`MGA zone ${zone}\\b`);
  const hits = listSupportedCrs().filter((c) => (utm.test(c.name) || (hemi === "S" && mga.test(c.name))) && inArea(crsAreaOf(c.code), lon, lat, 1));
  const fams = preferredFamilies(lon, lat);
  const rank = (c) => { const i = fams.findIndex((f) => c.name.startsWith(f + " ")); return i < 0 ? fams.length : i; };
  const late = (c) => { const r = registryInfo(c.code); return !r ? 0 : r.acc === null ? 2 : 1; }; // hand-verified, registry, no shift
  const out = hits.map((c) => ({ ...c, zone })).sort((a, b) => rank(a) - rank(b) || late(a) - late(b) || a.name.localeCompare(b.name));
  // the national grids that are not UTM, where they apply
  if (lat > 48 && lat < 60.1 && lon > -139.1 && lon < -114) out.push({ code: 3005, name: crsName(3005), zone: null });
  if (lat < -33 && lat > -48 && lon > 165 && lon < 179) out.unshift({ code: 2193, name: crsName(2193), zone: null }); // NZTM is the NZ standard
  return out.filter((c) => c.name);
}

// TASKS.csv #835 — the other projected CRSs EPSG defines for (lon, lat): provincial, state, national and local grids
// (Quebec Lambert, MTM, State Plane, British National Grid, Alberta 10TM...), from the registry once it has loaded.
// Continental and world projections (area over 2,500 square degrees) are left out, as are UTM / MGA zones (the list
// above). Most local first (by factor-of-two area bands), the regional datum first within a band, CRSs with no
// published datum shift last. Each: { code, name, noShift }.
export function localCrsAt(lon, lat, { exclude = [] } = {}) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return [];
  const skip = new Set(exclude), fams = preferredFamilies(lon, lat), out = [];
  for (const code of registryCodes()) {
    if (skip.has(code)) continue;
    const r = registryInfo(code);
    if (!r || r.geographic || !r.area || areaSize(r.area) > 2500 || !inArea(r.area, lon, lat, 0.05)) continue;
    const name = crsName(code);
    if (!name || /\b(UTM|MGA) zone \d/.test(name)) continue;
    const fi = fams.findIndex((f) => name.startsWith(f + " "));
    out.push({ code, name, noShift: r.acc === null, band: Math.round(Math.log2(Math.max(0.01, areaSize(r.area)))), fam: fi < 0 ? fams.length : fi });
  }
  out.sort((a, b) => a.noShift - b.noShift || a.band - b.band || a.fam - b.fam || a.name.localeCompare(b.name));
  return out.map(({ code, name, noShift }) => ({ code, name, noShift }));
}

// TASKS.csv #1149 — a table of samples with longitude and latitude columns (and no easting / northing, which the caller tries
// first): those two columns, when their values really are degrees. -> { x, y } column names, or null. Decimal values are
// required: a local grid numbered 1, 2, 3 under a column called "lat" is not latitude.
// TASKS.csv #2166 (WA drillhole review) — the WAMEX spellings: ll_long / lllongitude / long_gda / lat_gda / lllatitude ...
const LON_NAMES = ["longitude", "long", "lon", "lng", "longitude_dd", "long_dd", "lon_dd", "long_wgs84", "longitude_wgs84", "lon_wgs84", "x_lon", "dec_long", "decimal_longitude",
  "ll_long", "ll_lon", "ll_longitude", "lllongitude", "lllong", "dd_long", "long_gda", "lon_gda", "longitude_gda", "long_gda94", "longitude_gda94", "long_gda2020", "longitude_gda2020"];
const LAT_NAMES = ["latitude", "lat", "latitude_dd", "lat_dd", "lat_wgs84", "latitude_wgs84", "y_lat", "dec_lat", "decimal_latitude",
  "ll_lat", "ll_latitude", "lllatitude", "lllat", "dd_lat", "lat_gda", "latitude_gda", "lat_gda94", "latitude_gda94", "lat_gda2020", "latitude_gda2020"];
// #2166 — the datum the column names give: GDA94 (EPSG:4283) for _gda / _gda94, GDA2020 (EPSG:7844) for _gda2020, else WGS 84
const datumOfLonLat = (x, y) => { const s = `${x} ${y}`.toLowerCase(); return /gda_?2020/.test(s) ? 7844 : /gda/.test(s) ? 4283 : 4326; };
export function lonLatColumns(headers, rows) {
  const norm = (h) => String(h).trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
  const pick = (names) => names.map((n) => headers.find((h) => norm(h) === n)).find(Boolean);
  const x = pick(LON_NAMES), y = pick(LAT_NAMES);
  if (!x || !y) return null;
  const vals = (c, max) => { const v = (rows || []).map((r) => r[c]).filter((q) => q !== "" && q != null).map(Number); return v.length && v.every((q) => Number.isFinite(q) && Math.abs(q) <= max) ? v : null; };
  const lon = vals(x, 180), lat = vals(y, 90);
  return lon && lat && (lon.some((v) => !Number.isInteger(v)) || lat.some((v) => !Number.isInteger(v))) ? { x, y, epsg: datumOfLonLat(x, y) } : null; // epsg: #2166
}

// TASKS.csv #1148 — the middle of a project whose x and y ARE longitude and latitude: the collars, else the samples, else the
// terrain's box, else the map layers. { lon, lat } or null.
export function degreesCentre({ collars = [], surfaceSamples = [], terrain = null, mapLayers = [] } = {}) {
  const mid = (pts) => {
    const ok = pts.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= 360 && Math.abs(p.y) <= 90);
    if (!ok.length) return null;
    const m = (k) => ok.map((p) => p[k]).sort((a, b) => a - b)[ok.length >> 1];
    return { lon: m("x"), lat: m("y") };
  };
  const box = Array.isArray(terrain?.bbox) ? [{ x: (terrain.bbox[0] + terrain.bbox[2]) / 2, y: (terrain.bbox[1] + terrain.bbox[3]) / 2 }] : [];
  const layer = (mapLayers || []).flatMap((l) => (l.features || []).flatMap((f) => (f.parts || [f.geometry || []]).flat().map((p) => ({ x: p?.[0], y: p?.[1] }))));
  return mid(collars) || mid(surfaceSamples) || mid(box) || mid(layer);
}

// Where the collars' centre would be on Earth if they were in `epsg`: { lon, lat } or null.
// TASKS.csv #2463 (review #2325, WA uranium) — the Project CRS page placed the project at its FIRST collar (an outlier 8 km from the drilling)
// while its own landing note used the collars' median: one point for both, the median easting and northing of the points. -> { x, y } | null
export function medianPoint(points) {
  const pts = (points || []).filter((c) => Number.isFinite(c?.x) && Number.isFinite(c?.y));
  if (!pts.length) return null;
  const xs = pts.map((c) => c.x).sort((a, b) => a - b), ys = pts.map((c) => c.y).sort((a, b) => a - b);
  return { x: xs[xs.length >> 1], y: ys[ys.length >> 1] };
}
// TASKS.csv #5334 — where a project in feet is: the middle of its holes, samples, terrain or map layers, as { lon, lat }, for the move to metres
export function footCentre({ collars, surfaceSamples, terrain, mapLayers } = {}, epsg) {
  const b = terrain?.bbox, layer = (mapLayers || []).flatMap((l) => (l.features || []).slice(0, 500).flatMap((f) => (f.parts || [f.geometry || []]).flat().slice(0, 50).map((p) => ({ x: p?.[0], y: p?.[1] }))));
  return collarCentreLonLat(collars, epsg) || collarCentreLonLat(surfaceSamples, epsg) || (Array.isArray(b) ? collarCentreLonLat([{ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }], epsg) : null) || collarCentreLonLat(layer, epsg);
}
export function collarCentreLonLat(collars, epsg) {
  const pts = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
  if (!pts.length || !epsg) return null;
  const T = pointTransform(epsg, 4326);
  if (!T) return null;
  const xs = pts.map((c) => c.x).sort((a, b) => a - b), ys = pts.map((c) => c.y).sort((a, b) => a - b);
  const [lon, lat] = T(xs[xs.length >> 1], ys[ys.length >> 1]);
  return Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180.0001 ? { lon, lat } : null;
}

// TASKS.csv #2892 (review #2876, WA iron) — a point typed just east of 120° E (zone 51) offered only zone-51 CRSs, though the collars'
// eastings are zone-50 values: picking one put them 607 km away, with no way on but retyping. With collars, the candidates are the typed
// point's zone AND both neighbours, each with where the collars land, nearest to the typed point first. -> [{ code, name, zone, km }]
// (km null: the collars do not fit that CRS; those last)
// TASKS.csv #4635 (audit GS-15) — the shortest signed longitude difference b - a in degrees, east positive, in (-180, 180]: across the
// 180th meridian 179.9 E to 179.9 W is +0.2, not -359.8 (the true zone ranked third at 39,932 km). Used by the three distances below.
export function lonDelta(a, b) {
  const d = (((b - a) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

export function crsCandidatesByLanding(lon, lat, collars) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return [];
  const seen = new Set(), list = [];
  for (const d of [0, -6, 6]) for (const c of crsCandidatesAt(lon + d, lat)) if (!seen.has(c.code)) { seen.add(c.code); list.push(c); }
  const coslat = Math.cos((lat * Math.PI) / 180);
  const out = list.map((c, i) => {
    const p = collarCentreLonLat(collars, c.code);
    const km = p ? Math.round(Math.hypot((p.lat - lat) * 111, lonDelta(lon, p.lon) * 111 * coslat)) : null;
    return { ...c, km, i };
  });
  out.sort((a, b) => (a.km === null) - (b.km === null) || (a.km ?? 0) - (b.km ?? 0) || a.i - b.i);
  return out.map(({ i, ...c }) => c);
}

// TASKS.csv #2181 (review #2174, WA gold) — the landing check used the median only: 3 collars on a local grid among 5 in MGA landed 400 km
// away and passed as "1 km from where you said". -> { far, total, km } : the collars more than `maxKm` from the median landing point.
export function collarSpread(collars, epsg, maxKm = 50) {
  const pts = (collars || []).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
  const mid = collarCentreLonLat(pts, epsg);
  if (!mid || pts.length < 2) return null;
  const T = pointTransform(epsg, 4326);
  let far = 0, worst = 0;
  for (const c of pts) {
    const [lon, lat] = T(c.x, c.y);
    const km = Number.isFinite(lon) && Number.isFinite(lat) ? Math.hypot((lat - mid.lat) * 111.2, lonDelta(mid.lon, lon) * 111.2 * Math.cos((mid.lat * Math.PI) / 180)) : Infinity;
    if (km > maxKm) { far++; worst = Math.max(worst, Number.isFinite(km) ? km : worst); }
  }
  return { far, total: pts.length, km: Math.round(worst) };
}

// TASKS.csv #2999 — how far, and in which of eight directions, the second place lies from the first ({ lon, lat } each): { km, dir } with dir a
// compass key ("N" ... "NW"); km to the nearest 1 (good to ~1 % here, as collarSpread)
export function offsetFrom(a, b) {
  if (!a || !b) return null;
  const dn = (b.lat - a.lat) * 111.2, de = lonDelta(a.lon, b.lon) * 111.2 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const deg = (Math.atan2(de, dn) * 180) / Math.PI, dir = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((deg + 360) % 360) / 45) % 8];
  return { km: Math.round(Math.hypot(dn, de)), dir };
}

export const formatLonLat = ({ lon, lat }) => `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "E" : "W"}`;

// "52.2, -121.3", "52.2 N 121.3 W", "-23.5 -46.6" -> { lat, lon } (lat first, as people say it), or null.
const latLonMatch = (text) => /^(-?\d+(?:[.,]\d+)?)\s*°?\s*([NS])?[\s,;]+(-?\d+(?:[.,]\d+)?)\s*°?\s*([EW])?$/.exec(String(text || "").trim().toUpperCase());
// TASKS.csv #4637 (audit GS-17) — a minus sign with N or E contradicts itself ("-12 N -34 E" was read as 12 S 34 W): "sign", else null.
// A matching minus ("-12 S") stays allowed, as before.
export function latLonProblem(text) {
  const m = latLonMatch(text);
  return m && ((m[2] === "N" && m[1].startsWith("-")) || (m[4] === "E" && m[3].startsWith("-"))) ? "sign" : null;
}
export function parseLatLon(text) {
  const m = latLonMatch(text);
  if (!m || latLonProblem(text)) return null; // latLonProblem: #4637
  let lat = Number(m[1].replace(",", ".")), lon = Number(m[3].replace(",", "."));
  if (m[2] === "S") lat = -Math.abs(lat);
  if (m[4] === "W") lon = -Math.abs(lon);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// TASKS.csv #1235 — a collar file in longitude / latitude: X and Y stayed unmapped, and the Import button did nothing visible. As #1149 does for
// surface samples: the columns mapped, the Source CRS WGS 84, and the usual reprojection into the project CRS. Nothing changes when X or Y matched.
export function lonLatForCollars(target, mapping, headers, rows) {
  if (target !== "collars" || mapping.x || mapping.y) return null;
  const ll = lonLatColumns(headers, rows);
  return ll ? { mapping: { ...mapping, x: ll.x, y: ll.y }, sourceEpsg: String(ll.epsg || 4326) } : null; // the datum the names give: #2166
}
