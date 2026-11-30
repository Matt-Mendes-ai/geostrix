// TASKS.csv #484 — which CSV columns hold a point survey's x / y / z / value. The first version only accepted
// EXACT header names (x, easting, mag, reading...), so a real ground-mag export with "Easting_X, Northing_Y,
// Elevation_Z, Raw_Mag_nT" was refused ("No usable rows found"). Headers are now split into words
// (Raw_Mag_nT -> raw, mag, nt; TMI_corr -> tmi, corr; EastingUTM -> easting, utm) and matched on those,
// exact names still winning. When a file has several plausible value channels, a processed one (corrected /
// levelled / residual...) is preferred over a raw one, and the caller is told which column it used.
// Anything that can't be matched falls back to the column picker, never a dead end.

// "Raw_Mag_nT" -> ["raw", "mag", "nt"]; "EastingUTM" -> ["easting", "utm"]; "X(m)" -> ["x", "m"]
import { gridXY } from "./gridColumns.js"; // TASKS.csv #2649

export function headerWords(h) {
  return String(h ?? "")
    .replace(/([a-z])([A-Z][a-z]|[A-Z]{2,})/g, "$1 $2") // MagRaw, EastingUTM — but not the unit in "nT"
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

// TASKS.csv #4239 (Kendal review) — an airborne file's own altitude of the sensor above sea level: Galt, GPS_Alt, Alt_GPS, MSL_Alt, GPS height. It IS an elevation (a helicopter's
// GPS height), so it is proposed for Z. Never the heights above ground (a radar or laser altimeter: Lalt, Ralt, RadAlt, Clearance, AGL), the terrain under the sensor (DTM, DEM) or a
// barometric altitude (pressure): those are other things (#451 handles the height above ground).
export function isGpsAltitudeName(h) {
  const w = headerWords(h);
  if (w.some((x) => ["radar", "ralt", "radalt", "lalt", "laser", "agl", "clearance", "dtm", "dem", "terrain", "bar", "baro", "pressure", "palt"].includes(x))) return false;
  if (w.some((x) => ["galt", "gpsalt", "gpsheight", "mslalt", "aslalt", "altgps"].includes(x))) return true;
  const has = (...a) => a.some((x) => w.includes(x));
  return has("gps", "msl", "asl", "amsl") && has("alt", "altitude", "height", "elev", "elevation", "z");
}

const ROLES = {
  x: { exact: ["x", "easting", "east", "utm_e", "utme", "e"], words: ["x", "easting", "east", "utme", "lon", "long", "longitude"] },
  y: { exact: ["y", "northing", "north", "utm_n", "utmn", "n"], words: ["y", "northing", "north", "utmn", "lat", "latitude"] },
  // not "alt"/"altitude": a radar/laser altimeter is height above ground, not an elevation (#451 handles AGL)
  z: { exact: ["z", "elevation", "elev"], words: ["z", "elevation", "elev", "rl"] },
  value: {
    exact: ["value", "val", "reading", "mag", "response"],
    words: ["value", "val", "reading", "response", "mag", "magnetic", "tmi", "rmi", "nt", "grav", "gravity", "bouguer", "cba", "res", "resistivity", "rho", "chargeability", "ip", "mx" /* #3425 — AppMx, apparent chargeability */, "appmx", "mvv", "rhoa", "apprho", "k", "th", "u", "tc", "dose", "eu", "eth", "uranium", "thorium", "potassium", "kpct" /* #2395 */, "susc", "susceptibility", "cond", "conductivity", "em"],
  },
  line: { exact: ["line", "line_no", "lineno", "line_number", "flight_line", "flightline"], words: ["line", "flightline"] },
  fid: { exact: ["fid", "fiducial", "fiducial_no"], words: ["fid", "fiducial"] },
  label: { exact: ["label", "channel", "field", "survey"], words: [] },
};
// Never the value column: identifiers, QC, time, geometry and instrument housekeeping.
const NOT_VALUE = ["id", "station", "stn", "flag", "qc", "time", "date", "hour", "utc", "gps", "sat", "sats", "hdop", "line", "fid", "fiducial", "x", "y", "z", "easting", "northing", "east", "north", "elevation", "elev", "lat", "lon", "long", "latitude", "longitude", "alt", "altitude", "height", "agl", "radar", "laser", "base", "diurnal", "heading", "speed", "error", "err", "std", "sd", "count", "number", "no", "index", "quality", "signal"];
const GEOGRAPHIC = ["lon", "long", "longitude", "lat", "latitude"];
const SECONDARY_VALUE = ["mx", "appmx", "mvv"]; // #3425 — apparent chargeability: the value alone, not beside another measurement
const PROCESSED = ["corr", "corrected", "lev", "levelled", "leveled", "final", "residual", "res", "rtp", "filtered", "reduced", "processed", "igrf", "tie"];

function pick(headers, role, taken) {
  const r = ROLES[role];
  const free = headers.filter((h) => !taken.has(h));
  const exact = free.find((h) => r.exact.includes(String(h).trim().toLowerCase()));
  if (exact) return { col: exact, candidates: [exact] };
  let cands = free.filter((h) => headerWords(h).some((w) => r.words.includes(w)));
  if (role === "value") cands = cands.filter((h) => !headerWords(h).some((w) => NOT_VALUE.includes(w)));
  else if (role === "x" || role === "y") cands = cands.filter((h) => !headerWords(h).some((w) => ["id", "station", "stn", "line", "offset", "error", "err"].includes(w)));
  // TASKS.csv #1351 — Poplar's airborne file: "ZFg_Step" (the fluxgate's Z component step) was taken as the elevation; a magnetometer
  // component or gradient channel is never one
  else if (role === "z") cands = cands.filter((h) => !headerWords(h).some((w) => ["fg", "fluxgate", "step", "comp", "component", "grad", "gradient", "gradiometer"].includes(w)));
  if (!cands.length && role === "z") { const g = free.find(isGpsAltitudeName); if (g) return { col: g, candidates: [g] }; } // #4239 — the sensor's GPS altitude when no plain elevation column is there
  if (!cands.length) return { col: "", candidates: [] };
  if (role === "x" || role === "y") { // projected coordinates first; longitude/latitude only when that is all there is
    const projected = cands.filter((h) => !headerWords(h).some((w) => GEOGRAPHIC.includes(w)));
    if (projected.length) return { col: projected[0], candidates: cands };
  }
  // TASKS.csv #3425 — an apparent-chargeability spelling (Mx, AppMx, MVV) is the value when it is the only measurement, but beside a
  // resistivity (a DC / IP file: 'MX_mVV' before 'RHO_ohmm') the resistivity stays the value and the Mx one is offered as the other measurement
  let pool = cands;
  if (role === "value" && cands.length > 1) {
    const main = cands.filter((h) => !headerWords(h).filter((w) => r.words.includes(w)).every((w) => SECONDARY_VALUE.includes(w)));
    if (main.length) pool = main;
  }
  if (role === "value" && pool.length > 1) {
    const processed = pool.filter((h) => headerWords(h).some((w) => PROCESSED.includes(w)) && !headerWords(h).includes("raw"));
    if (processed.length) return { col: processed[0], candidates: cands };
    const notRaw = pool.filter((h) => !headerWords(h).includes("raw"));
    if (notRaw.length) return { col: notRaw[0], candidates: cands };
  }
  return { col: pool[0], candidates: cands };
}

// -> { x, y, z, value, line, fid, label } column names ("" = not found), plus valueCandidates (every column
// that looked like a measurement), ok (x, y and value all found) and geographic (x/y are longitude/latitude).
export function guessGeophysColumns(headers) {
  const hs = (headers || []).filter((h) => h != null && String(h).trim() !== "");
  const taken = new Set();
  const out = {};
  // TASKS.csv #2649 (review #2486) — coordinate columns named for their grid (MGA_E / MGA_N, GDA94_East / GDA94_North, AMG_E ...), as the
  // collar import and Maps > A file read them (lib/gridColumns.js): when no plain X / Easting pair is there, the first map-grid pair is
  const grid = gridXY(hs);
  for (const role of ["x", "y", "z", "line", "fid", "label", "value"]) {
    if (role === "z" && grid && (!out.x || !out.y || out.gridPair)) {
      if (!out.x || !out.y) { for (const c of [out.x, out.y]) if (c) taken.delete(c); out.x = grid.x; out.y = grid.y; out.gridPair = true; taken.add(grid.x); taken.add(grid.y); }
    }
    const { col, candidates } = pick(hs, role, taken);
    out[role] = col || (role === "z" && out.gridPair && grid.z && !taken.has(grid.z) ? grid.z : col);
    if (out[role]) taken.add(out[role]);
    if (role === "value") out.valueCandidates = candidates;
  }
  if (!out.gridPair) delete out.gridPair;
  out.ok = !!(out.x && out.y && out.value);
  // x/y are longitude/latitude: the caller reprojects from WGS84 (EPSG:4326) unless told otherwise
  out.geographic = !!(out.x && out.y && [out.x, out.y].every((c) => headerWords(c).some((w) => GEOGRAPHIC.includes(w))));
  return out;
}

const num = (v) => (v === "" || v == null ? NaN : typeof v === "number" ? v : Number(String(v).trim()));

// TASKS.csv #4233 (Kendal review) — the .xyz doors took the first column whose name CONTAINED 'x' or 'lat' ('GPSFix' before 'X_WGS84', 'Lat_deg' before
// 'Y_WGS84'): a constant GPS-fix flag of 2 and the latitude were read as WGS 84 and the survey stored 7,400 km away. Now the CSV door's word match
// (projected before geographic), and never a column whose sampled values are all one value (a flag is no coordinate). rows: a sample of the
// readings (may be empty: then names only). -> { x, y } ("" = none)
export function guessXyColumns(headers, rows = []) {
  const hs = (headers || []).filter((h) => h != null && String(h).trim() !== "");
  const sample = (rows || []).slice(0, 2000);
  const varies = (c) => {
    if (!sample.length) return true;
    let first = null;
    for (const r of sample) { const v = num(r?.[c]); if (!Number.isFinite(v)) continue; if (first === null) first = v; else if (v !== first) return true; }
    return false; // one value, or none: not a coordinate
  };
  const g = guessGeophysColumns(hs);
  if (g.x && g.y && varies(g.x) && varies(g.y)) return { x: g.x, y: g.y };
  // a constant column gives way to a candidate that varies; when none does, the name match stands: a sample from one north-south line has one X
  // (found live: a 52.6 MB line file's first 512 KB lie on its first line)
  const out = { x: "", y: "" }, taken = new Set();
  for (const role of ["x", "y"]) {
    const tried = [];
    for (;;) { const { col } = pick(hs, role, taken); if (!col) break; taken.add(col); tried.push(col); if (varies(col)) { out[role] = col; break; } }
    if (!out[role] && tried.length) out[role] = tried[0];
    for (const c of tried) if (c !== out[role]) taken.delete(c);
  }
  return out;
}

// Rows -> point-survey points with the chosen columns (z blank/missing -> null, #365; line / fid kept, #327).
export function rowsToGeophysPoints(rows, cols) {
  return rows.map((r) => {
    const z = cols.z ? num(r[cols.z]) : NaN;
    const line = cols.line ? r[cols.line] : undefined;
    const fid = cols.fid ? r[cols.fid] : undefined;
    const label = cols.label ? r[cols.label] : undefined;
    return {
      x: num(r[cols.x]), y: num(r[cols.y]), z: Number.isFinite(z) ? z : null, value: num(r[cols.value]),
      label: label !== undefined && label !== "" ? String(label) : undefined,
      ...(line !== undefined && line !== "" ? { line: String(line) } : {}),
      ...(fid !== undefined && fid !== "" ? { fid: Number.isFinite(Number(fid)) ? Number(fid) : String(fid) } : {}),
    };
  });
}

// TASKS.csv #2848 (GSC review B15) — a station table (X / Y and a measurement, no hole column) dropped on the 3D View or Maps was offered only as a
// drillhole table and asked for a Hole ID: true when the headers read as a point survey, so the import dialog points to Geophysics > Point survey
export const looksLikeStationTable = (headers) => guessGeophysColumns(headers).ok;
