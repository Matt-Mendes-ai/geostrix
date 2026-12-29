// TASKS.csv #2651 (follow-up of #2449) — planned holes from a CSV: the rig sheet's own columns (name, E, N, Elev, azimuth, dip, length) and
// GeoStrix's own rig-sheet export (lib/rigExport.js: azimuth_grid, target_x/y/z, lift / drift, hole_type, notes) read back. Pure.
import { decimal } from "./decimal.js";

const ALIASES = {
  name: ["name", "hole", "hole_id", "holeid", "hole id", "id", "planned_hole"],
  x: ["x", "e", "east", "easting", "x_grid"],
  y: ["y", "n", "north", "northing", "y_grid"],
  z: ["z", "elev", "elevation", "rl", "collar_rl", "collar_z"],
  azimuth: ["azimuth_grid", "azimuth", "az", "azi", "bearing"],
  dip: ["dip", "inclination", "incl"],
  length: ["length", "depth", "eoh", "max_depth", "total_depth", "planned_depth", "length_m"],
  type: ["hole_type", "type", "rig"],
  notes: ["notes", "note", "comment", "comments"],
  reason: ["reason"], // TASKS.csv #6001
  tx: ["target_x"], ty: ["target_y"], tz: ["target_z"],
  zsource: ["z_source"], // TASKS.csv #3612 (6) — where the elevation came from, as GeoStrix's own rig sheet writes it: kept on a round trip
  lift: ["lift_deg_per_100m", "lift"], drift: ["drift_deg_per_100m", "drift"],
};
// TASKS.csv #3348 (1) — a unit suffix written with an underscore ('Depth_m', 'eoh_m', 'dip_deg') is the same column as '(m)' / '(deg)'
const norm = (h) => String(h || "").trim().toLowerCase().replace(/\s*\((m|°|deg)\)\s*$/, "").replace(/[\s-]+/g, "_").replace(/_(m|deg)$/, "");
// headers -> { field: header } (the first alias found)
export function plannedColumns(headers) {
  const byNorm = new Map((headers || []).map((h) => [norm(h), h]));
  const out = {};
  for (const [k, list] of Object.entries(ALIASES)) for (const a of list) { const h = byNorm.get(norm(a)); if (h != null) { out[k] = h; break; } }
  return out;
}
const num = (v) => { if (v == null || String(v).trim() === "") return NaN; const n = typeof v === "number" ? v : Number(String(v).trim().replace(/,(\d+)$/, ".$1")); return Number.isFinite(n) ? n : NaN; };

// rows (objects by header), headers -> { holes: [{ name?, x, y, z, azimuth, dip, length, ... }], skipped: [{ row, why }], cols, missing: [fields],
// allDipsPositive, onlyNonGridAzimuth: header | null, verticalBlankAz: rows read as azimuth 0, usedFallback, noOrientation }
// TASKS.csv #2963 (review #2876, WA iron) — a plan for a field of vertical holes is a list of E, N and depth, and the app's own rig sheet leaves
// a vertical hole's azimuth blank (#2454): a dip of -90 / 90 with a blank azimuth was skipped ('lines 2 (azimuth)'), and a sheet with no
// azimuth or dip column added nothing. Now a vertical row's blank azimuth reads 0 (verticalBlankAz counts them); a dip column with no
// azimuth column imports when every hole is vertical; with neither column, `fallback` ({ azimuth, dip }: the form's, asked first by the
// pane, never assumed) is used for every row (usedFallback). A blank elevation (or no elevation column) takes groundAt(x, y) when the pane
// gives one (the terrain, else the ground between the trusted collars: #3004 / #2962), as 'Line / grid of holes' does; without one it is
// skipped as before. zFromGround counts the rows that took it; each such hole carries zFromGround: true.
const isVertical = (d) => Math.abs(Math.abs(d) - 90) < 1e-9;
// TASKS.csv #4909 (Codex audit 27, GS-261) — a box left blank is not 0. typed(v) is NaN for it; typedAngles is the form's Az / Dip as typed,
// where only a vertical hole may go without an azimuth (#2963: it then reads 0)
export const typed = (v) => decimal(v); // #5389
export function typedAngles(azimuth, dip) {
  const d = typed(dip), a = typed(azimuth), azBlank = String(azimuth ?? "").trim() === ""; // #5389 — text that is no number is not a blank
  return { azimuth: azBlank && isVertical(d) ? 0 : a, dip: d, azBlank };
}
export function plannedHolesFromRows(rows, headers, { fallback = null, groundAt = null } = {}) {
  const cols = plannedColumns(headers);
  const fb = fallback && Number.isFinite(Number(fallback.azimuth)) && Number.isFinite(Number(fallback.dip)) && Math.abs(Number(fallback.dip)) <= 90 ? { azimuth: Number(fallback.azimuth), dip: Number(fallback.dip) } : null;
  const noOrientation = !cols.azimuth && !cols.dip;
  // a dip column and no azimuth column: fine when every row with a dip is vertical
  const dips = cols.dip && !cols.azimuth ? (rows || []).map((r) => num(r[cols.dip])).filter(Number.isFinite) : [];
  const allVertical = dips.length > 0 && dips.every(isVertical);
  const missing = ["x", "y", "z", "azimuth", "dip", "length"].filter((k) => !cols[k] && !(noOrientation && fb && (k === "azimuth" || k === "dip")) && !(k === "azimuth" && allVertical) && !(k === "z" && groundAt));
  // the rig sheet's true or magnetic azimuth alone is not the grid bearing a planned hole keeps
  const onlyNonGridAzimuth = !cols.azimuth ? (headers || []).find((h) => /^azimuth_(true|magnetic)$/i.test(norm(h))) || null : null;
  if (missing.length) return { holes: [], skipped: [], cols, missing, allDipsPositive: false, onlyNonGridAzimuth, verticalBlankAz: 0, usedFallback: false, noOrientation };
  const usedFallback = noOrientation && !!fb;
  const holes = [], skipped = [];
  let verticalBlankAz = 0, zFromGround = 0;
  (rows || []).forEach((r, i) => {
    const h = { x: num(r[cols.x]), y: num(r[cols.y]), z: num(r[cols.z]), azimuth: usedFallback ? fb.azimuth : cols.azimuth ? num(r[cols.azimuth]) : NaN, dip: usedFallback ? fb.dip : num(r[cols.dip]), length: num(r[cols.length]) };
    let fromGround = false, farBlank = false; // farBlank (#4265): a blank Elev where the ground offered nothing (too far from a collar)
    if (!usedFallback && !Number.isFinite(h.azimuth) && Number.isFinite(h.dip) && isVertical(h.dip)) { h.azimuth = 0; verticalBlankAz++; } // #2963
    if (!Number.isFinite(h.z) && groundAt && Number.isFinite(h.x) && Number.isFinite(h.y)) { const g = Number(groundAt(h.x, h.y)); if (Number.isFinite(g)) { h.z = Math.round(g * 10) / 10; fromGround = true; } else farBlank = true; } // #2963 blank Elev
    // #3348 (2) — an azimuth outside 0-360 (400) was wrapped (40) without a word: a typo is not a bearing, so the row is left out and said
    const bad = Object.entries(h).filter(([k, v]) => !Number.isFinite(v) || (k === "length" && !(v > 0)) || (k === "dip" && Math.abs(v) > 90) || (k === "azimuth" && (v < 0 || v > 360))).map(([k]) => k);
    if (bad.length) { skipped.push({ row: i + 2, why: bad.join(", "), ...(farBlank && bad.length === 1 && bad[0] === "z" ? { tooFar: true } : {}) }); return; } // +2: the header is line 1
    if (fromGround) { h.zFromGround = true; zFromGround++; } // after the check: the flag is not a value
    h.azimuth = ((h.azimuth % 360) + 360) % 360;
    const name = cols.name ? String(r[cols.name] ?? "").trim() : "";
    if (name) h.name = name;
    if (cols.type && String(r[cols.type] ?? "").trim()) h.type = String(r[cols.type]).trim();
    if (!fromGround && cols.zsource && String(r[cols.zsource] ?? "").trim()) h.zSourceFile = String(r[cols.zsource]).trim(); // #3612 (6)
    if (cols.notes && String(r[cols.notes] ?? "").trim()) h.notes = String(r[cols.notes]).trim();
    if (cols.reason && String(r[cols.reason] ?? "").trim()) h.reason = String(r[cols.reason]).trim(); // #6001
    const t = cols.tx && cols.ty && cols.tz ? { x: num(r[cols.tx]), y: num(r[cols.ty]), z: num(r[cols.tz]) } : null;
    if (t && [t.x, t.y, t.z].every(Number.isFinite)) h.target = t;
    for (const k of ["lift", "drift"]) if (cols[k] && Number.isFinite(num(r[cols[k]])) && num(r[cols[k]]) !== 0) h[k] = num(r[cols[k]]);
    h.line = i + 2; // #3348 — for the lone-positive list; dropped before the holes go out
    holes.push(h);
  });
  // #3348 (3) — a +60 among negative dips was imported as an uphole from a surface collar without a word (only a file of all-positive dips was
  // asked about): the names / lines of such holes, for the pane to say
  const lonePositive = holes.some((h) => h.dip < 0) ? holes.filter((h) => h.dip > 0).map((h) => h.name || `line ${h.line}`) : [];
  holes.forEach((h) => { delete h.line; });
  return { holes, skipped, cols, missing, allDipsPositive: holes.length > 0 && holes.every((h) => h.dip > 0), onlyNonGridAzimuth, verticalBlankAz, usedFallback, noOrientation, zFromGround, lonePositive };
}

// TASKS.csv #4903 (Codex audit 27, GS-255) — bearings measured from `ref` (the file's, or the form's) to grid, once, at each hole's own collar, kept
// beside them as entered. offsetAt(x, y) -> { offset } or null (it may throw). #4904 (GS-256): a bearing with no conversion is not a grid bearing, so
// its hole is left out (`failed`) instead of going in unchanged; a straight vertical hole uses no bearing and goes in as it is
export function holesToGrid(holes, ref, date, offsetAt) {
  const out = [], failed = [];
  for (const h of holes) {
    let o = null;
    try { o = offsetAt(Number(h.x), Number(h.y)); } catch { o = null; }
    if (Number.isFinite(o?.offset)) out.push({ ...h, azimuthEntered: { value: h.azimuth, ref, date }, azimuth: Math.round(((((h.azimuth + o.offset) % 360) + 360) % 360) * 100) / 100 });
    else if (isVertical(h.dip) && !h.lift && !h.drift) out.push(h);
    else failed.push(h);
  }
  return { holes: out, failed };
}
