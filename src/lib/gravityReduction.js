// TASKS.csv #1985 — the app's side of the gravity reductions (the maths is python-sidecar/app/geophys/pfields.py "gravred")
import { f32ToB64 } from "./inversion.js";
import { terrainNodeIsFill } from "./viewer/geomath.js";

// TASKS.csv #4932 (Codex audit 29, GS-284) — every finite z was taken as the station's elevation, whatever the survey says z is: a 50 m
// clearance over 1,000 m terrain put the GRS67 free-air anomaly at 45° 308.6 mGal low. The stations with an elevation by the survey's z meaning
// (zMeaning): "agl" only once converted (z = terrain + height, the height kept in zAgl; z null where the terrain did not reach), "none" none,
// else (elevation, or not stated) every finite z.
export function gravityStations(pts, zMeaning) {
  if (zMeaning === "none") return [];
  if (zMeaning === "agl") return pts.filter((r) => Number.isFinite(r.zAgl) && Number.isFinite(r.z));
  return pts.filter((r) => Number.isFinite(r.z));
}

// TASKS.csv #4933 (Codex audit 29, GS-285) — the reductions read every survey as mGal: a free-air anomaly stored as 1,000 µGal went in as
// 1,000 mGal. The factor from a survey's units to mGal: none stated is mGal (as before); units that are not gravity's give null (refused).
const MGAL_PER = [[/^mgal$/, 1], [/^(µ|μ|u|micro)gal$/, 0.001], [/^gal$/, 1000], [/^(gu|g\.u\.|(µ|μ|u)m\/s(²|2|\^2))$/, 0.1], [/^m\/s(²|2|\^2)$/, 1e5]];
export function gravityUnitScale(units) {
  const u = String(units ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (!u) return 1;
  const hit = MGAL_PER.find(([re]) => re.test(u));
  return hit ? hit[1] : null;
}

// TASKS.csv #4940 (Codex audit 29, GS-292) — the result surveys were named by the source alone, so a GRS67 run replaced a WGS84 run's surveys (and
// back) without a word. A GRS67 run from observed gravity says so in both names; a WGS84 run keeps the names it always had (a free-air input has
// no normal gravity to name). A rerun of the same convention still replaces its own result. -> the names' ending: " (GRS67)" or ""
export const conventionSuffix = ({ input, normal }) => (input === "observed" && normal === "grs67" ? " (GRS67)" : "");

// absolute gravity is ~978,000-983,000 mGal; an anomaly is tens to hundreds
export const looksAbsoluteGravity = (median) => Number.isFinite(median) && median > 900000;

// the terrain as the engine's grid: nodes at the bbox (row 0 north), as terrain grids are kept; no-data fill nodes are NaN (#4648: the
// engine fills the enclosed ones and leaves the outer ones out of the coverage)
export function terrainGrid(t) {
  const [x0, y0, x1, y1] = t.bbox;
  return { nx: t.gridW, ny: t.gridH, dx: (x1 - x0) / Math.max(1, t.gridW - 1), dy: (y1 - y0) / Math.max(1, t.gridH - 1), x0, yTop: y1, values: f32ToB64(Float32Array.from(t.elevations, (v, i) => (Number.isFinite(v) && !terrainNodeIsFill(t, i) ? v : NaN))) };
}
// TASKS.csv #4648 — the stations the engine names (indices into `rows`), as a short list: a reading's station, its label, its fid, else
// its number in the survey (`numberOf`)
export function stationList(rows, indices, numberOf = (r, i) => i + 1, max = 6) {
  const name = (i) => { const r = rows[i] || {}; return String(r.station || (r.label && !/^(line|tie)\s/i.test(r.label) ? r.label : "") || (r.fid != null ? `fid ${r.fid}` : `#${numberOf(r, i)}`)); };
  return indices.slice(0, max).map(name).join(", ") + (indices.length > max ? ` +${indices.length - max}` : "");
}

// TASKS.csv #2841 (GSC review B8, Blake River) — the reductions ran on a survey labelled 'Gravity (Bouguer)' with the proposed 'a free-air
// anomaly' and 'Bouguer plate' and took the plate off a second time (station 20713: -65.53 -> -100.84 mGal), without a word. True when the
// survey's method says the readings are already a Bouguer anomaly and their values are not absolute gravity (an observed-gravity column
// mislabelled 'Bouguer' is still reduced).
export const alreadyBouguer = (method, median) => method === "grav" && !looksAbsoluteGravity(median);

// TASKS.csv #2867 (GSC review B19, Matagami) — free-air anomalies from observed gravity sat 0.77 mGal below the Geological Survey of Canada's own
// FREEAIR column on every station (sd 0.003). The tool takes WGS84 normal gravity in closed form at each station's height (Boule); the
// Canadian gravity database uses GRS67 normal gravity at the ellipsoid and the free-air gradient 0.3086 mGal/m: with that convention the
// 2,165 Matagami stations come back within 0.004 mGal of the file (sd 0.003). An atmospheric correction alone would leave 0.035.
export function grs67Normal(latDeg) {
  const s = Math.sin((latDeg * Math.PI) / 180) ** 2;
  return 978031.846 * (1 + 0.005278895 * s + 0.000023462 * s * s);
}
export const grs67FreeAir = (g, latDeg, h) => g - grs67Normal(latDeg) + 0.3086 * h;
