// TASKS.csv #5305 — Maps > A file's 'To': a file in a CRS written as a copy in the mine grid's coordinates (a CRS project's mine grid #2586, or a
// tied local grid #2288; gridToCrsChoice, lib/mineGrid.js). The other direction of #2812 / #3503. Positions go through the tie's inverse (reprojected
// to the tie's CRS first); a bearing is turned to the grid's north (convergence when the file's CRS is not the tie's, then the rotation, as
// fileBearingToLocal); a height gains the grid's RL datum offset (#2691, local grids only) once. Pure: no UI.
import { projectToMine } from "./mineGrid.js";
import { fileBearingToLocal } from "./localGridTie.js";
import { pointTransform } from "./reproject.js";
import { reprojectTableRows } from "./fileReproject.js";

// ---- which columns are bearings ----
const words = (h) => String(h ?? "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const BEARING_WORD = /^(azimuth\w*|azim|azi|azm|az|dipdir\w*|strike|trend|bearing|heading)$/;
const NOT_BEARING = ["length", "len", "distance", "extent", "type", "ref", "reference", "error", "err", "sd", "class", "name", "note", "notes", "comment", "quality", "source", "method", "code", "count", "offset"];
function bearingKind(h) {
  const w = words(h);
  const pair = (a, ...b) => w.some((x, i) => x === a && b.includes(w[i + 1]));
  if (!(w.some((x) => BEARING_WORD.test(x)) || pair("dip", "dir", "direction") || pair("plunge", "dir", "direction", "azimuth"))) return null;
  if (w.some((x) => NOT_BEARING.includes(x))) return null;
  if (w.some((x) => /^(mag|magnetic|mn)$/.test(x))) return "magnetic";
  return w.includes("true") || w.includes("tn") ? "true" : "grid";
}
const num = (v) => (v === "" || v == null ? NaN : Number(v));
// every number in the column is a bearing (-360..360) and there is at least one
function allBearings(rows, col) {
  let n = 0;
  for (const r of rows || []) {
    const v = num(r[col]);
    if (!Number.isFinite(v)) continue;
    if (v < -360 || v > 360) return false;
    n++;
  }
  return n > 0;
}
// -> { grid: [cols], true: [cols], magnetic: [cols] } (grid / true hold numbers; magnetic is named whatever it holds)
export function bearingColumns(headers, rows) {
  const out = { grid: [], true: [], magnetic: [] };
  for (const h of headers || []) {
    const k = bearingKind(h);
    if (k === "magnetic") out.magnetic.push(h);
    else if (k && allBearings(rows, h)) out[k].push(h);
  }
  return out;
}

// a table (x / y in `from`) on the mine grid: the rows keep every column and gain <x>_mine / <y>_mine, <z>_mine (only with an RL datum) and
// <bearing>_mine. A bearing named 'true' is read from true north; any other from `from`'s grid north (true north when `from` is geographic).
// -> { rows, columns (the new ones), bad, turned: [cols read from grid north], turnedTrue: [cols read from true north], magnetic: [cols], rl: <z column> | null }
export function tableToMine(rows, { headers, xCol, yCol, zCol = null, from, mg, rlOffset = null, fromGeographic = false, fromUtm = false }) {
  const toMineXY = projectToMine(mg, from);
  const xName = `${xCol}_mine`, yName = `${yCol}_mine`;
  const safe = (x, y) => { const p = toMineXY(x, y); return p.every(Number.isFinite) ? p : null; };
  let failed = 0;
  const moved = reprojectTableRows(rows, { xCol, yCol, xName, yName, T: (x, y) => safe(x, y) || [NaN, NaN], geographic: false, fromGeographic, fromUtm });
  const cols = bearingColumns((headers || []).filter((h) => h !== xCol && h !== yCol), rows);
  const toLonLat = cols.true.length ? pointTransform(from, 4326) : null;
  const rl = zCol && Number.isFinite(rlOffset) && rlOffset !== 0 ? zCol : null;
  const added = [xName, yName, ...(rl ? [`${rl}_mine`] : []), ...[...cols.grid, ...cols.true].map((c) => `${c}_mine`)];
  const out = moved.rows.map((r, i) => {
    const src = rows[i], x = num(src[xCol]), y = num(src[yCol]);
    let row = r;
    const placed = Number.isFinite(row[xName]) && Number.isFinite(row[yName]);
    if (!placed && row[xName] !== "") { failed++; row = { ...row, [xName]: "", [yName]: "" }; } // a point the tie cannot place
    const extra = {};
    if (rl) { const z = num(src[rl]); extra[`${rl}_mine`] = Number.isFinite(z) ? +(z + rlOffset).toFixed(3) : ""; }
    for (const c of [...cols.grid, ...cols.true]) {
      const b = num(src[c]);
      let out_ = "";
      if (Number.isFinite(b) && Number.isFinite(x) && Number.isFinite(y) && placed) {
        const isTrue = cols.true.includes(c), ll = isTrue && toLonLat ? toLonLat(x, y) : null;
        const t = isTrue ? fileBearingToLocal(mg.tie, ll[0], ll[1], 4326, b) : fileBearingToLocal(mg.tie, x, y, from, b);
        out_ = +(((t % 360) + 360) % 360).toFixed(2);
      }
      extra[`${c}_mine`] = out_;
    }
    return { ...row, ...extra };
  });
  return { rows: out, columns: added, bad: moved.bad + failed, turned: fromGeographic ? [] : cols.grid, turnedTrue: fromGeographic ? [...cols.grid, ...cols.true] : cols.true, magnetic: cols.magnetic, rl };
}

// the names of bearing columns among a shapefile's attributes (they are kept as they were: #3187, a number a user wrote is not changed)
export function layerBearingColumns(layers) {
  const names = new Set();
  for (const l of layers || []) {
    const rows = (l.features || []).map((f) => f.attributes || f.props || {});
    const b = bearingColumns([...new Set(rows.flatMap((r) => Object.keys(r)))], rows);
    for (const c of [...b.grid, ...b.true, ...b.magnetic]) names.add(c);
  }
  return [...names];
}
