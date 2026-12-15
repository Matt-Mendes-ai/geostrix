import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { smallGridCoordinates } from "./crsFromColumns.js"; // TASKS.csv #4059 — a headerless station file on a local grid is not a map position
import { arrMax } from "./arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array
// TASKS.csv #602 — DC/IP line stations: place the line and take the ground profile from the contractor's station /
// GPS file instead of only a terrain grid or one flat elevation.
//
// Found in #600: the 3 Firs 8575E pole-dipole line (ARIS 42648Z, real Woodjam IP) inverted against FLAT ground
// (980 m) because the panel took only a loaded terrain or one number, while the survey ships the station positions
// and elevations (3Firs_GPS.txt; n1_3Firs_UTM.dat with GRID_X / GRID_Y per station). The ground along that line
// falls ~25 m over 1.4 km; a flat air/ground boundary puts that into the near-surface resistivities.
//
// Two shapes are read:
//   1. GPS Utility waypoint files ("W 8575E 750N  10U 608587 5786735 Waypoint I E 1002.9"): name = "<line>
//      <station><N|S|E|W>", UTM zone, easting, northing, altitude. A waypoint that is not "<line> <station>" (the
//      pole "Infinite") is set aside and named in the notice. "M E WGS 84" gives the datum, so the zone becomes
//      EPSG:326zz / 327zz for reprojection into the project CRS.
//   2. Tables (CSV / tab / whitespace) with a station column (STN / station) and X / Y (GRID_X, easting...),
//      optionally Z (elev, alt, RL) and LINE.
// Station numbers are distances along the line in the line file's own chainage (S / W suffix = negative).

const ZONE = /^(\d{1,2})([C-HJ-NP-X])$/i;
const isNum = (t) => t != null && t !== "" && Number.isFinite(Number(t));

function stationNumber(tok) {
  const m = /^(-?\d+(?:\.\d+)?)([NSEW])?$/i.exec(String(tok).trim());
  if (!m) return null;
  const v = Number(m[1]);
  return m[2] && /[SW]/i.test(m[2]) ? -v : v;
}

function parseGpsUtility(lines) {
  const stations = [], other = [];
  let wgs84 = false, nad83 = false, zone = null, south = false; // nad83: #1326, 28944Z's BoundaryGPS.txt
  for (const raw of lines) {
    const l = raw.trim();
    if (/^M\s/.test(l) && /WGS\s*-?\s*84/i.test(l)) wgs84 = true;
    if (/^M\s/.test(l) && /NAD\s*-?\s*83/i.test(l)) nad83 = true;
    if (!/^W\s/.test(l)) continue;
    const t = l.split(/\s+/);
    const k = t.findIndex((x, i) => i >= 2 && ZONE.test(x) && isNum(t[i + 1]) && isNum(t[i + 2]));
    if (k < 0) continue;
    const name = t.slice(1, k).join(" ");
    const zm = ZONE.exec(t[k]);
    zone = zone ?? Number(zm[1]); south = zm[2].toUpperCase() < "N";
    const x = Number(t[k + 1]), y = Number(t[k + 2]);
    const zTok = t.slice(k + 3).find(isNum);
    const z = zTok != null ? Number(zTok) : null;
    const parts = name.split(/\s+/);
    const s = parts.length >= 2 ? stationNumber(parts[parts.length - 1]) : null;
    if (s == null) { other.push({ name, x, y, z }); continue; }
    stations.push({ line: parts.slice(0, -1).join(" "), s, x, y, z });
  }
  return { stations, other, epsg: wgs84 && zone ? (south ? 32700 : 32600) + zone : nad83 && zone && !south ? 26900 + zone : null, crsNote: zone ? `UTM zone ${zone}${wgs84 ? ", WGS 84" : nad83 ? ", NAD83" : ""}` : "" };
}

function parseTable(lines) {
  const split = (l) => (l.includes(",") ? l.split(",") : l.includes("\t") ? l.split("\t") : l.trim().split(/\s+/)).map((x) => x.trim().replace(/^"|"$/g, ""));
  const n = (h) => h.toLowerCase().replace(/[\s()._-]+/g, "");
  const pick = (hs, re) => hs.findIndex((h) => re.test(n(h)));
  for (let i = 0; i < Math.min(lines.length, 40); i++) {
    const hs = split(lines[i]);
    // xgrid / utmeasting / utmnorthing: a contractor's DCIP2D survey file (X_Grid, UTM_Easting, UTM_Northing, Elevation), #1348
    const si = pick(hs, /^(stn|station|sta|stat|stationm|chainage|xgrid|distance|dist)$/), xi = pick(hs, /^(x|gridx|east|easting|utme|e|xutm|utmx|utmeasting|eastingutm)$/), yi = pick(hs, /^(y|gridy|north|northing|utmn|n|yutm|utmy|utmnorthing|northingutm)$/);
    if (si < 0 || xi < 0 || yi < 0) continue;
    const zi = pick(hs, /^(z|elev|elevation|alt|altitude|rl|height|elevm|zm)$/), li = pick(hs, /^(line|lineid|linename)$/);
    const stations = [];
    for (const l of lines.slice(i + 1)) {
      if (!l.trim()) continue;
      const t = split(l);
      const s = stationNumber(t[si]), x = Number(t[xi]), y = Number(t[yi]);
      if (s == null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      stations.push({ line: li >= 0 ? t[li] : "", s, x, y, z: zi >= 0 && isNum(t[zi]) ? Number(t[zi]) : null });
    }
    return { stations, other: [], epsg: null, crsNote: "" };
  }
  return null;
}

// TASKS.csv #4059 — a station file with NO header, read by its shape (Zonge's <line>.utm.stn: station, map east, map north, elevation, tab-separated, one line per file).
// The line's name is the file's name without its extension and a 'Line_' prefix. -> { stations, other, epsg, crsNote } | { local: true } (its coordinates are a local grid) | null
function parseHeaderless(lines, name) {
  const rows = [];
  for (const l of lines) {
    const t = l.trim();
    if (!t) continue;
    const f = t.split(/[\t,;]+|\s+/).filter((x) => x !== "");
    if (f.length < 3 || f.length > 5 || !f.every(isNum)) return null;
    rows.push(f.map(Number));
  }
  if (rows.length < 2) return null;
  if (smallGridCoordinates(rows.map((r) => ({ x: r[1], y: r[2] })))) return { local: true };
  const line = String(name || "").replace(/^.*[\\/]/, "").replace(/\.(utm\.)?stn$/i, "").replace(/\.[a-z0-9]+$/i, "").replace(/^line[_ -]?/i, "");
  const hasZ = rows.some((r) => r.length >= 4 && r[3] !== 0);
  return { stations: rows.map((r) => ({ line, s: r[0], x: r[1], y: r[2], z: hasZ && r.length >= 4 ? r[3] : null })), other: [], epsg: null, crsNote: "" };
}

// -> { lines: { [line]: stations sorted by s }, other, epsg, crsNote } ; throws when nothing is readable.
export function parseStationFile(text, name = "This file") {
  const lines = String(text).split(/\r\n|\r|\n/);
  let res = lines.some((l) => /^W\s/.test(l.trim())) ? parseGpsUtility(lines) : null;
  if (!res || !res.stations.length) res = parseTable(lines) || res;
  if (!res || !res.stations.length) res = parseHeaderless(lines, name) || res; // #4059
  if (res?.local) throw new Error(tr("{name}: stations are on a local grid. Use the .utm.stn file.", { name }));
  if (!res || !res.stations.length) throw new Error(tr("{name} has no line stations GeoStrix can read (expected GPS waypoints named \"<line> <station>\", or a table with station, X and Y columns).", { name }));
  const byLine = {};
  for (const st of res.stations) (byLine[st.line] ||= []).push(st);
  for (const k of Object.keys(byLine)) {
    // one position per station (a file can repeat a station); the first wins
    const seen = new Set();
    byLine[k] = byLine[k].sort((a, b) => a.s - b.s).filter((st) => (seen.has(st.s) ? false : seen.add(st.s)));
  }
  return { lines: byLine, other: res.other, epsg: res.epsg, crsNote: res.crsNote };
}

// Which of the file's lines belongs to this DC/IP line: the one whose name appears in the line file's name or
// LINE values ("8575E.dat"), else the only one; null when it can't be told (the panel then asks).
export function matchStationLine(lineNames, ...hints) {
  if (lineNames.length === 1) return lineNames[0];
  const h = hints.filter(Boolean).map((x) => String(x).toLowerCase());
  const hit = lineNames.filter((ln) => ln && h.some((x) => x.includes(ln.toLowerCase())));
  return hit.length ? hit.sort((a, b) => b.length - a.length)[0] : null;
}

// Least-squares straight line through the stations: x = ax + bx·s, y = ay + by·s. The direction is (bx, by) / |·|;
// |(bx, by)| is the CHAINING SCALE — ground metres per file metre (0.985 = the chained distances are 1.5% long,
// common with slope chaining). The start is the fitted position of distance 0, so lineGeometry(start, end, scale)
// puts every station where it was surveyed (residuals = the scatter about that line).
export function fitStationLine(stations) {
  const st = stations.filter((p) => Number.isFinite(p.s) && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (st.length < 2 || st[0].s === st[st.length - 1].s) return null;
  const n = st.length, ms = st.reduce((a, p) => a + p.s, 0) / n, mx = st.reduce((a, p) => a + p.x, 0) / n, my = st.reduce((a, p) => a + p.y, 0) / n;
  let sss = 0, ssx = 0, ssy = 0;
  for (const p of st) { const d = p.s - ms; sss += d * d; ssx += d * (p.x - mx); ssy += d * (p.y - my); }
  const bx = ssx / sss, by = ssy / sss, scale = Math.hypot(bx, by);
  if (!(scale > 0)) return null;
  const u = [bx / scale, by / scale];
  const start = [mx - bx * ms, my - by * ms];
  const sMax = st[st.length - 1].s, sEnd = sMax > 0 ? sMax : sMax - st[0].s; // #4972 — a positive chainage, so the line keeps its direction
  const end = [start[0] + bx * sEnd, start[1] + by * sEnd];
  const res = st.map((p) => Math.hypot(p.x - (start[0] + bx * p.s), p.y - (start[1] + by * p.s)));
  // off-line scatter alone (as if the chainage were exact): the perpendicular distance to the fitted line
  const across = st.map((p) => Math.abs((p.x - mx) * -u[1] + (p.y - my) * u[0]));
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  return { start, end, u, scale, n, maxResidual: arrMax(res), rmsResidual: rms(res), maxAcross: arrMax(across), azimuth: ((Math.atan2(u[0], u[1]) * 180) / Math.PI + 360) % 360 };
}

// Ground profile [[s, z]] from the stations' elevations, extended flat to s0 / s1 (the mesh padding); null with
// fewer than two elevations.
export function stationGroundProfile(stations, s0, s1) {
  const pts = stations.filter((p) => Number.isFinite(p.z) && Number.isFinite(p.s)).map((p) => [p.s, p.z]).sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return null;
  const out = [];
  if (s0 < pts[0][0]) out.push([s0, pts[0][1]]);
  out.push(...pts);
  if (s1 > pts[pts.length - 1][0]) out.push([s1, pts[pts.length - 1][1]]);
  return out;
}

// TASKS.csv #1328 — one line's placement from station files, for importing many lines at once. files: [{ name, lines, epsg }] (parseStationFile). to(x, y, fromEpsg) -> [x, y] in the
// project CRS. The line form DcipPanel stores: { x0, y0, x1, y1, scale, ground, pts, stations }; null when no file has this line or it has too few stations to place.
export function linePlacement(lineName, files, to) {
  for (const f of files) {
    const k = matchStationLine(Object.keys(f.lines).filter((n) => n && f.lines[n].length >= 2), lineName);
    if (k == null || !String(lineName).toLowerCase().includes(String(k).toLowerCase())) continue;
    const list = f.lines[k].map((p) => { const [x, y] = to(p.x, p.y, f.epsg); return { s: p.s, x, y, z: p.z }; });
    const placed = placeFrom(list, f, k);
    if (placed) return placed;
  }
  // TASKS.csv #4076 — no line named alike: the same line NUMBER, when exactly one station line in all the files has it (a Zonge survey named its average
  // 476250N.avg and its station file 476250E.utm.stn: the same line). Only names that ARE a line number and a direction letter (a file called 3850_all is
  // not line 3850, #2020); two lines sharing the number (100N, 100E of a grid) are left for the user.
  const core = (s) => { const m = String(s ?? "").trim().match(/^(\d{3,})(?:\.\d+)?\s*[NSEW]$/i); return m ? m[1] : null; };
  const want = core(lineName), same = [];
  if (want) for (const f of files) for (const k of Object.keys(f.lines)) if (k && f.lines[k].length >= 2 && core(k) === want) same.push([f, k]);
  if (same.length === 1) { const [f, k] = same[0]; return placeFrom(f.lines[k].map((p) => { const [x, y] = to(p.x, p.y, f.epsg); return { s: p.s, x, y, z: p.z }; }), f, k); }
  return null;
}
// a line's placement from its stations (already in the project CRS): the fitted straight line, its chaining scale, the stations kept for the ground profile
function placeFrom(list, f, k) {
  const fit = fitStationLine(list);
  if (!fit) return null;
  const r1 = (v) => String(+v.toFixed(1));
  return { x0: r1(fit.start[0]), y0: r1(fit.start[1]), x1: r1(fit.end[0]), y1: r1(fit.end[1]), ground: "", scale: Math.abs(fit.scale - 1) > 0.002 ? String(+fit.scale.toFixed(4)) : "", pts: null, stations: { file: f.name, line: k, list } };
}
