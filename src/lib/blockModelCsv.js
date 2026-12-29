// TASKS.csv #410 — block-model CSV import that works on real exports. parseBlockModelCSV (voxel.js) used a
// short fixed synonym list, so a Micromine model (EAST / NORTH / RL) or a Datamine one (XC / YC / ZC,
// AU_PPM) imported 0 cells, a file with CU and AU silently took AU, Vulcan's dim_x was ignored, only one
// attribute was ever read, and anything over the cell budget was refused outright. Now: a guessed column
// mapping the user confirms (BlockModelMappingModal), any numeric column as an attribute, and a
// volume-weighted block average down to the budget instead of a refusal. Rotated models are still out of
// scope (their centroids are in a local frame; say so rather than draw them in the wrong place). Pure.

import { maskAirCells, wantsLogMean } from "./voxel.js"; // TASKS.csv #1662; wantsLogMean: #1671
import { guessVoxelProperty } from "./voxelProperty.js"; // TASKS.csv #1671
const norm = (h) => String(h ?? "").trim().toLowerCase().replace(/[\s\-.]+/g, "_").replace(/^_+|_+$/g, "");
// TASKS.csv #659 — Micromine writes the block SIZES as _EAST / _NORTH / _RL beside the centroids EAST / NORTH / RL.
// norm() strips that underscore, so the size columns collided with the centroids and were offered as attributes
// (sizes then inferred from the smallest centroid gap: a 10 x 10 x 5 m parent drawn 2.5 x 2.5 x 1.25 m). The key
// used for matching keeps a literal leading underscore.
const key = (h) => (/^\s*_/.test(String(h ?? "")) ? "_" : "") + norm(h);

// Priority order within each list matters: the first header that matches wins.
const SYN = {
  x: ["x", "xc", "x_c", "xcentre", "x_centre", "xcenter", "x_center", "centroid_x", "xcentroid", "x_centroid", "mid_x", "xmid", "x_mid", "east", "easting", "x_coord", "xcoord", "e"],
  y: ["y", "yc", "y_c", "ycentre", "y_centre", "ycenter", "y_center", "centroid_y", "ycentroid", "y_centroid", "mid_y", "ymid", "y_mid", "north", "northing", "y_coord", "ycoord", "n"],
  z: ["z", "zc", "z_c", "zcentre", "z_centre", "zcenter", "z_center", "centroid_z", "zcentroid", "z_centroid", "mid_z", "zmid", "z_mid", "rl", "elev", "elevation", "z_coord", "zcoord", "level"],
  dx: ["_east", "_x", "dx", "xinc", "x_inc", "xsize", "x_size", "size_x", "xdim", "x_dim", "dim_x", "dimx", "xlength", "x_length", "xlen", "block_x", "xblock", "size"],
  dy: ["_north", "_y", "dy", "yinc", "y_inc", "ysize", "y_size", "size_y", "ydim", "y_dim", "dim_y", "dimy", "ylength", "y_length", "ylen", "block_y", "yblock", "size"],
  dz: ["_rl", "_z", "_elev", "dz", "zinc", "z_inc", "zsize", "z_size", "size_z", "zdim", "z_dim", "dim_z", "dimz", "zlength", "z_length", "zlen", "block_z", "zblock", "size"],
};
// Numeric columns that are never an attribute to colour by.
const NOT_ATTR = new Set(["ijk", "i", "j", "k", "ix", "iy", "iz", "index", "idx", "id", "block_id", "blockid", "nx", "ny", "nz", "xmorig", "ymorig", "zmorig", "parent", "sub_block", "subblock"]);
const GRADE_HINT = /^(au|ag|cu|zn|pb|mo|ni|co|u3o8|fe|grade|value|val|density|sg|resistivity|susceptibility|chargeability)(_|$)/;

import { num } from "./layersImport.js"; // TASKS.csv #3590
import { repeatedBlocks } from "./repeatedBlocks.js"; // TASKS.csv #5549
import { ownColumns, fieldReader, saysMore, mergeFields, isBlockField } from "./blockFields.js"; // TASKS.csv #5643
import { scanColumn, isUnitColumn, keepUnits, mostVolume, namesRock, onlyUnits } from "./rockUnits.js"; // TASKS.csv #5516
export { isStamped, SUPPORT_CLASSES } from "./blockFields.js";
import { arrMin, arrMax } from "./arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array

export function numericColumns(headers, rows, sample = 200) {
  const out = [];
  const n = Math.min(rows.length, sample);
  for (const h of headers) {
    let num = 0, seen = 0;
    for (let i = 0; i < n; i++) { const v = rows[i]?.[h]; if (v === null || v === undefined || v === "") continue; seen++; if (typeof v === "number" && Number.isFinite(v)) num++; }
    if (seen && num / seen >= 0.9) out.push(h);
  }
  return out;
}

// TASKS.csv #5643 — own: the names of GeoStrix's own per-block columns (absent for another program's file: they are not read); volume: the column that says how
// much of each block the model fills, set for our own file only (none = whole blocks). stamped: the file carries GeoStrix's stamp (isStamped).
export function guessBlockModelMapping(headers, rows, { stamped = false } = {}) {
  const numeric = numericColumns(headers, rows);
  const byNorm = new Map();
  numeric.forEach((h) => { if (!byNorm.has(key(h))) byNorm.set(key(h), h); }); // first header wins; _EAST is its own key (#659)
  const used = new Set();
  const pick = (role) => { for (const s of SYN[role]) { const h = byNorm.get(s); if (h && (!used.has(h) || s === "size")) { used.add(h); return h; } } return ""; };
  const mapping = { x: pick("x"), y: pick("y"), z: pick("z"), dx: pick("dx"), dy: pick("dy"), dz: pick("dz") };
  const own = ownColumns(headers, stamped);
  if (own) { mapping.own = [...own]; mapping.volume = ["VOLUME_M3", "COVERAGE"].find((n) => own.has(n)) || ""; }
  const attributes = numeric.filter((h) => !used.has(h) && !NOT_ATTR.has(norm(h)) && !NOT_ATTR.has(key(h)));
  if (namesRock(attributes)) { // TASKS.csv #5516 — nothing measured: the file's columns of rock units, if it has any (units: true, on the mapping too, for the import)
    const units = onlyUnits(unitHeaders(headers, mapping).map((h) => scanColumn(h, rows.length, (i) => rows[i][h])), attributes).map((c) => c.name);
    if (units.length) return { mapping: { ...mapping, units: true }, attributes: units, defaultAttributes: [units[0]] };
  }
  const preferred = attributes.find((h) => GRADE_HINT.test(norm(h))) || attributes[0] || "";
  return { mapping, attributes, defaultAttributes: preferred ? [preferred] : [] };
}

// the columns that may hold a block's rock unit: not its place, its size, an index or GeoStrix's own fields
function unitHeaders(headers, mapping) {
  const roles = new Set(["x", "y", "z", "dx", "dy", "dz", "volume"].map((k) => mapping[k]).filter(Boolean)), own = mapping.own?.length ? new Set(mapping.own) : null;
  return headers.filter((h) => !roles.has(h) && !NOT_ATTR.has(norm(h)) && !NOT_ATTR.has(key(h)) && !(own?.has(h) && isBlockField(h) && h !== "DOMAIN"));
}
const isShare = (column) => norm(column) === "coverage"; // a share 0-1; any other column picked is a volume, m3
// the share of a block of `box` m3 a column's cell gives: NaN when blank, -1 when it cannot be one (negative, larger than the block)
const slack = (box) => 1e-3 + 1e-3 / box; // both columns are rounded in the file
function shareIn(row, column, box) {
  const v = num(row[column]);
  if (!Number.isFinite(v)) return NaN;
  const s = isShare(column) ? v : v / box;
  return s >= 0 && s <= 1 + slack(box) ? Math.min(1, s) : -1;
}
// TASKS.csv #5643 — the columns that may say how much of each block is filled: a volume smaller than the block in some rows and larger in none (or a COVERAGE
// from 0 to 1). -> [{ name, smaller: rows }], offered by the dialog. Sizes left to infer: the volumes cannot be held against them, so smaller is null.
export function partialColumns(headers, rows, mapping) {
  const sized = mapping.dx && mapping.dy && mapping.dz, out = [];
  for (const h of headers || []) {
    if (!isShare(h) && (!/(^|_)vol(ume)?(_|$)/.test(norm(h)) || /%|pct|perc|frac|prop/i.test(h))) continue; // a percentage is not m3
    if (mapping.own?.includes(h)) { out.push({ name: h, smaller: null }); continue; }
    let smaller = 0, any = false, bad = false;
    for (const r of rows) {
      const box = sized ? num(r[mapping.dx]) * num(r[mapping.dy]) * num(r[mapping.dz]) : 1;
      if (!(box > 0)) continue;
      const s = sized || isShare(h) ? shareIn(r, h, box) : num(r[h]) >= 0 ? 0 : NaN;
      if (s === -1) { bad = true; break; }
      if (s >= 0) { any = true; if (s < 1 - slack(box)) smaller++; }
    }
    if (!bad && any && smaller) out.push({ name: h, smaller: sized || isShare(h) ? smaller : null });
  }
  return out;
}

// Rows -> cells for ONE attribute. Missing / non-positive sizes are inferred per axis from the smallest
// gap between distinct centroids (a regular lattice's spacing), as before.
// TASKS.csv #1662 (review #1646, Kodiak) — the widths of a VARIABLE mesh from its centroids alone. Adjacent centroids are a gap of
// (w_i + w_{i+1}) / 2 apart, so from one cell of known width the rest follow: the core cells share the most common gap (their
// width), and the recurrence w_{i+1} = 2 gap_i - w_i walks outward into the padding (30, 30, 40, 60 m ... as the inversion mesh
// has them). One modal width for every cell drew Kodiak's 30 / 40 m padding as 30 m blocks with gaps, and a 96-level lattice over a
// 78-level mesh. sorted: the distinct centroids along one axis -> Map(centroid -> width). A lone centroid gets `fallback`.
export function inferAxisWidths(sorted, fallback = 1) {
  const n = sorted.length, out = new Map();
  if (!n) return out;
  if (n === 1) { out.set(sorted[0], fallback); return out; }
  const gaps = []; for (let i = 1; i < n; i++) gaps.push(sorted[i] - sorted[i - 1]);
  const count = new Map(); for (const g of gaps) { const k = Math.round(g * 1000); count.set(k, (count.get(k) || 0) + 1); }
  const modeKey = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0], mode = modeKey / 1000;
  // start at a cell whose gaps on both sides are the modal one (an interior core cell), else the first modal gap's lower cell
  let i0 = gaps.findIndex((g, i) => i + 1 < gaps.length && Math.round(g * 1000) === modeKey && Math.round(gaps[i + 1] * 1000) === modeKey) + 1;
  if (i0 < 1) i0 = Math.max(0, gaps.findIndex((g) => Math.round(g * 1000) === modeKey));
  const w = new Array(n).fill(NaN); w[i0] = mode;
  const lo = 0.25 * arrMin(gaps), hi = 4 * arrMax(gaps);
  const clamp = (v, g) => (Number.isFinite(v) && v > lo && v < hi ? v : g); // a drifting recurrence falls back to the local gap
  for (let i = i0; i + 1 < n; i++) w[i + 1] = clamp(2 * gaps[i] - w[i], gaps[i]);
  for (let i = i0; i > 0; i--) w[i - 1] = clamp(2 * gaps[i - 1] - w[i], gaps[i - 1]);
  sorted.forEach((c, i) => out.set(c, w[i]));
  return out;
}

// TASKS.csv #1784 — parsed straight into typed columns and the good rows kept as indices: the cell objects are made once, at the
// end (it built an object per row, filtered it twice into new arrays and mapped it again: three 380k-object passes)
export function blockModelCellsFromRows(rows, mapping, attr) {
  // TASKS.csv #508 — layers.num: a blank / "NA" cell is NaN, not 0 (an unestimated block was a real 0-grade block)
  const n = rows.length, col = (k) => mapping[k] || null;
  const kx = col("x"), ky = col("y"), kz = col("z"), kdx = col("dx"), kdy = col("dy"), kdz = col("dz");
  const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), DX = new Float64Array(n), DY = new Float64Array(n), DZ = new Float64Array(n), V = new Float64Array(n);
  const keep = new Int32Array(n);
  let m = 0;
  for (let t = 0; t < n; t++) {
    const r = rows[t];
    const x = kx ? num(r[kx]) : NaN, y = ky ? num(r[ky]) : NaN, z = kz ? num(r[kz]) : NaN, v = attr ? num(r[attr]) : NaN;
    if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && Number.isFinite(v))) continue;
    X[m] = x; Y[m] = y; Z[m] = z; V[m] = v;
    DX[m] = kdx ? num(r[kdx]) : NaN; DY[m] = kdy ? num(r[kdy]) : NaN; DZ[m] = kdz ? num(r[kdz]) : NaN;
    keep[m] = t; m++;
  }
  // TASKS.csv #1662 — the same air rule as a UBC / OMF model (#481, #1659): a tiny or flagged value filling at least 5 % of the
  // blocks is air above the ground, not rock, and is left out instead of drawn as a slab on a linear ramp
  const vals = V.slice(0, m), air = maskAirCells(vals); // marks the air in vals (a copy): V keeps the values
  const ok = air.count ? (i) => vals[i] === V[i] : () => true;
  // sizes the file does not give: per-axis widths from the centroids (variable where the mesh is), #1662
  const widths = (S, P) => {
    let missing = false, set = null;
    for (let i = 0; i < m; i++) if (ok(i) && !(S[i] > 0)) { missing = true; break; }
    if (!missing) return null;
    set = new Set(); for (let i = 0; i < m; i++) if (ok(i)) set.add(P[i]);
    return inferAxisWidths(Float64Array.from(set).sort(), 1);
  };
  const wx = widths(DX, X), wy = widths(DY, Y), wz = widths(DZ, Z);
  const cells = [];
  // TASKS.csv #5643 — the share of each block (a partial block came back whole), and what our own file says of it
  const own = mapping.own?.length ? new Set(mapping.own) : null, vol = mapping.volume || "", other = own && vol ? ["VOLUME_M3", "COVERAGE"].find((c) => c !== vol && own.has(c)) : null;
  const fields = own ? fieldReader(own, num) : null;
  const part = vol ? { column: vol, partial: 0, clash: 0, bad: 0 } : null;
  for (let i = 0; i < m; i++) {
    if (!ok(i)) continue;
    const c = { x: X[i], y: Y[i], z: Z[i], dx: DX[i] > 0 ? DX[i] : wx.get(X[i]), dy: DY[i] > 0 ? DY[i] : wy.get(Y[i]), dz: DZ[i] > 0 ? DZ[i] : wz.get(Z[i]), value: V[i] }, row = rows[keep[i]];
    if (part) {
      const box = c.dx * c.dy * c.dz, a = shareIn(row, vol, box), b = other ? shareIn(row, other, box) : NaN;
      if ((a === -1 || b === -1 || Math.abs(a - b) > slack(box)) && !Number.isNaN(a) && !Number.isNaN(b)) part.clash++;
      const s = a >= 0 ? a : b;
      if (s >= 0) { c.coverage = s; if (s < 1 - slack(box)) part.partial++; }
      else if (s === -1 || !own) part.bad++; // blank in our own file: a whole block, as it was written
    }
    if (fields) fields(c, (name) => row[name]);
    cells.push(c);
  }
  const range = (mp) => { if (!mp) return null; let lo = Infinity, hi = -Infinity; for (const v of mp.values()) { if (v < lo) lo = v; if (v > hi) hi = v; } return { min: lo, max: hi, variable: hi - lo > 1e-6 }; };
  const inferred = wx || wy || wz ? { dx: range(wx), dy: range(wy), dz: range(wz) } : null;
  const again = repeatedBlocks(cells); // TASKS.csv #5549 — a block listed twice: once when the rows agree; when they do not, the caller refuses the column
  return { cells: again ? again.cells : cells, repeats: again && { same: again.same, differ: again.differ, at: again.at }, badRows: n - m, part, inferred, air: air.count ? { count: air.count, value: air.value } : null };
}

// Cells -> at most maxCells cells: merge fx x fy x fz lattice blocks (lattice = the smallest cell size per
// axis), value = VOLUME-weighted mean of what falls in each coarse cell. Only OCCUPIED coarse cells count (a
// model listing only its real blocks is sparse). Factors grow on the axis with the most coarse cells first, like
// planCoarsenFactors. A mean is right for grades and densities; for a coded attribute (rock type as a number)
// it is meaningless — the caller warns. TASKS.csv #659 — a block larger than the lattice (a parent block of a
// sub-blocked model) spreads its volume over every coarse cell it overlaps; it used to count, whole, in the one
// cell holding its corner, so a sub-blocked model kept 30 % of its volume with a biased mean (0.489 vs 0.287).
// TASKS.csv #943 — that holds for a model that fills its lattice. A merged cell is a FULL coarse cell whatever share of
// it the source blocks covered, so a sparse model (sub-blocks only along the domain edge, the normal Micromine case)
// came out larger (+22 % in the review's file). Each merged cell now carries `coverage` (covered volume / cell volume,
// 0-1) and the result the source and merged volumes, so the import can say so and the CSV export can write the real
// volume per block.
// TASKS.csv #5643 — a block that is itself partial (coverage) weighs by the volume it holds; with a density on every part the mean is by tonnes, so the metal
// is kept; the counts, support and domain are the weakest of the parts (blockFields.js mergeFields).
// log (TASKS.csv #1785): volume-weighted mean of log10, back-transformed, for a log-normal property (voxel.js wantsLogMean)
// onPart (TASKS.csv #5516): told every piece of a block that goes into a merged one: (block, merged block's key, volume); the merged blocks' keys come back as `keys`
export function coarsenBlockCells(cells, maxCells, { log = false, onPart = null } = {}) {
  if (cells.length <= maxCells) return { cells, factors: null };
  const n = cells.length;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, ux = Infinity, uy = Infinity, uz = Infinity;
  for (const c of cells) {
    x0 = Math.min(x0, c.x - c.dx / 2); y0 = Math.min(y0, c.y - c.dy / 2); z0 = Math.min(z0, c.z - c.dz / 2);
    ux = Math.min(ux, c.dx); uy = Math.min(uy, c.dy); uz = Math.min(uz, c.dz);
  }
  const u = [ux, uy, uz];
  // TASKS.csv #1784 (review #1646, Kodiak) — per block, per axis: first lattice index and lattice cells covered, as typed arrays (an
  // array of arrays per block, string bin keys and a full volume-weighted accumulation for EVERY candidate factor took about a second
  // for 380,250 blocks). The factor search now only counts occupied bins; the weighted sums are accumulated once, at the end.
  const A0 = [new Int32Array(n), new Int32Array(n), new Int32Array(n)], AN = [new Int32Array(n), new Int32Array(n), new Int32Array(n)];
  const ext = [0, 0, 0];
  for (let t = 0; t < n; t++) {
    const c = cells[t];
    const lo = [c.x - c.dx / 2 - x0, c.y - c.dy / 2 - y0, c.z - c.dz / 2 - z0], w = [c.dx, c.dy, c.dz];
    for (let i = 0; i < 3; i++) {
      const a = Math.floor(lo[i] / u[i] + 1e-6), m = Math.max(1, Math.round(w[i] / u[i]));
      A0[i][t] = a; AN[i][t] = m;
      if (a + m > ext[i]) ext[i] = a + m;
    }
  }
  const f = [1, 1, 1];
  // the coarse cells along one axis a block overlaps, as [k, lattice cells in k] pairs, flat
  const pieces = (a0, m, fi, out) => {
    out.length = 0;
    for (let k = Math.floor(a0 / fi); k * fi < a0 + m; k++) out.push(k, Math.min(a0 + m, (k + 1) * fi) - Math.max(a0, k * fi));
    return out;
  };
  const px = [], py = [], pz = [];
  const dims = () => ext.map((e, i) => Math.ceil(e / f[i]));
  // every occupied coarse bin of the current factors, in first-touch order (the order the merged cells come out in); keys are
  // (kz * cy + ky) * cx + kx — numbers, not strings. A dense flag array when the coarse box is small, a Set otherwise.
  const bins = (visit) => {
    const [cx, cy, cz] = dims(), total = cx * cy * cz;
    const dense = total <= 4e6, occ = dense ? new Uint8Array(total) : null, seen = dense ? null : new Set();
    const keys = [];
    for (let t = 0; t < n; t++) {
      pieces(A0[0][t], AN[0][t], f[0], px); pieces(A0[1][t], AN[1][t], f[1], py); pieces(A0[2][t], AN[2][t], f[2], pz);
      for (let a = 0; a < px.length; a += 2) for (let b = 0; b < py.length; b += 2) for (let d = 0; d < pz.length; d += 2) {
        const k = (pz[d] * cy + py[b]) * cx + px[a];
        if (dense ? !occ[k] : !seen.has(k)) { if (dense) occ[k] = 1; else seen.add(k); keys.push(k); }
        if (visit) visit(t, k, px[a + 1] * py[b + 1] * pz[d + 1]);
      }
    }
    return { keys, cx, cy };
  };
  let size = bins(null).keys.length, guard = 0;
  while (size > maxCells && guard++ < 10000) {
    const coarse = dims();
    const axis = coarse[0] >= coarse[1] && coarse[0] >= coarse[2] ? 0 : coarse[1] >= coarse[2] ? 1 : 2;
    f[axis]++;
    size = bins(null).keys.length;
  }
  // one accumulation pass: volume (w) and weighted value (s) per bin — flat typed arrays over a small coarse box, Maps otherwise
  const [bx, by, bz] = dims(), totalBins = bx * by * bz, denseAcc = totalBins <= 4e6;
  const Wd = denseAcc ? new Float64Array(totalBins) : null, Sd = denseAcc ? new Float64Array(totalBins) : null;
  const W = denseAcc ? null : new Map(), S = denseAcc ? null : new Map();
  const more = cells.some(saysMore) ? new Map() : null, rho = cells.some((c) => c.density > 0) ? new Map() : null; // #5643 — bin -> fields; bin -> [mass, mass x value, volume without a density]
  const { keys, cx, cy } = bins((t, k, latticeCells) => {
    const c = cells[t];
    const per = (c.dx * c.dy * c.dz) / (AN[0][t] * AN[1][t] * AN[2][t]); // volume of one covered lattice cell
    const w = per * latticeCells * (Number.isFinite(c.coverage) ? c.coverage : 1), v = log ? Math.log10(c.value) : c.value;
    if (!(w > 0)) return; // nothing of this block is filled
    if (onPart) onPart(t, k, w);
    if (more) more.set(k, mergeFields(more.get(k) || null, c));
    if (rho) { let a = rho.get(k); if (!a) rho.set(k, (a = [0, 0, 0])); if (c.density > 0) { a[0] += w * c.density; a[1] += w * c.density * v; } else a[2] += w; }
    if (denseAcc) { Wd[k] += w; Sd[k] += w * v; } else { W.set(k, (W.get(k) || 0) + w); S.set(k, (S.get(k) || 0) + w * v); }
  });
  const [sx, sy, sz] = [ux * f[0], uy * f[1], uz * f[2]];
  const out = [];
  const full = sx * sy * sz;
  let sourceM3 = 0;
  const kept = onPart && [];
  for (const k of keys) {
    const w = denseAcc ? Wd[k] : W.get(k), s = denseAcc ? Sd[k] : S.get(k);
    if (!(w > 0)) continue; // #5643
    const kx = k % cx, ky = Math.floor(k / cx) % cy, kz = Math.floor(k / (cx * cy));
    sourceM3 += w;
    if (kept) kept.push(k);
    out.push({ x: x0 + (kx + 0.5) * sx, y: y0 + (ky + 0.5) * sy, z: z0 + (kz + 0.5) * sz, dx: sx, dy: sy, dz: sz, value: log ? 10 ** (s / w) : s / w, coverage: Math.min(1, w / full), ...(more ? more.get(k) : {}) });
    const a = rho?.get(k);
    if (a && a[2] === 0) { const o = out[out.length - 1]; o.density = a[0] / w; if (!log) o.value = a[1] / a[0]; } // #5643
  }
  return { cells: out, factors: { fx: f[0], fy: f[1], fz: f[2] }, sourceM3, mergedM3: out.length * full, ...(kept ? { keys: kept } : {}) };
}

// TASKS.csv #5516 — the blocks of the units, over the budget: merged as the model's own are, each merged block the unit with most of its volume
export function mergeUnits(blocks, columns, maxCells) {
  if (blocks.length <= maxCells) return { blocks, columns, factors: null };
  const parts = [], r = coarsenBlockCells(blocks, maxCells, { onPart: (t, k, w) => parts.push(t, k, w) }), no = new Map(r.keys.map((k, i) => [k, i]));
  const votes = (ids) => (add) => { for (let p = 0; p < parts.length; p += 3) add(no.get(parts[p + 1]), ids[parts[p]], parts[p + 2]); };
  return { blocks: r.cells, factors: r.factors, columns: columns.map((c) => (isUnitColumn(c) ? { ...c, ids: mostVolume(r.cells.length, c.units.length, votes(c.ids)) } : c)) };
}
// TASKS.csv #5516 — every block the file lists, whatever its grade, with the columns that hold rock units: (cells) -> what the model keeps of them, or null with
// no such column. The air rule is not asked: a flagged grade does not make the block's unit unknown. twice: unit columns left out, a block being listed twice with two units
export function rockUnitsFromRows(rows, mapping, maxCells) {
  const headers = unitHeaders([...new Set(rows.slice(0, 200).flatMap((r) => Object.keys(r)))], mapping);
  const place = ["x", "y", "z"].map((k) => mapping[k]), size = ["dx", "dy", "dz"].map((k) => mapping[k]);
  let at = [], blocks = [];
  rows.forEach((r, i) => {
    const [x, y, z] = place.map((h) => (h ? num(r[h]) : NaN));
    if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) return;
    const [dx, dy, dz] = size.map((h) => (h ? num(r[h]) : NaN));
    at.push(i); blocks.push({ x, y, z, dx, dy, dz });
  });
  let columns = headers.map((h) => scanColumn(h, at.length, (i) => rows[at[i]][h])).filter(Boolean);
  if (!columns.some(isUnitColumn)) return null;
  let inferred = null;
  for (const [p, d] of [["x", "dx"], ["y", "dy"], ["z", "dz"]]) {
    if (blocks.every((b) => b[d] > 0)) continue;
    const w = inferAxisWidths(Float64Array.from(new Set(blocks.map((b) => b[p]))).sort(), 1);
    for (const b of blocks) if (!(b[d] > 0)) b[d] = w.get(b[p]);
    const all = Float64Array.from(w.values()), min = arrMin(all), max = arrMax(all);
    (inferred ||= { dx: null, dy: null, dz: null })[d] = { min, max, variable: max - min > 1e-6 };
  }
  if (mapping.volume) blocks.forEach((b, i) => { const s = shareIn(rows[at[i]], mapping.volume, b.dx * b.dy * b.dz); if (s >= 0) b.coverage = s; });
  // a block listed twice: once; with two units, that column is not kept (#5549's rule)
  const twice = [];
  blocks.forEach((b, i) => { b.i = i; b.value = 0; });
  if (repeatedBlocks(blocks)) {
    columns = columns.filter((c) => {
      if (!isUnitColumn(c)) return true;
      const r = repeatedBlocks(blocks.map((b) => ({ ...b, coverage: undefined, value: c.ids[b.i] })));
      if (r?.differ) twice.push({ name: c.name, n: r.differ, at: r.at });
      return !r?.differ;
    });
    blocks = repeatedBlocks(blocks.map((b) => ({ ...b, coverage: undefined }))).cells.map((b) => ({ ...b, coverage: blocks[b.i].coverage }));
    columns = columns.map((c) => (isUnitColumn(c) ? { ...c, ids: Uint8Array.from(blocks, (b) => c.ids[b.i]) } : c));
  }
  const raw = blocks.length, badRows = rows.length - at.length;
  let factors; ({ blocks, columns, factors } = mergeUnits(blocks, columns, maxCells));
  return { twice, blocks, columns, factors, raw, badRows, inferred, on: (cells) => keepUnits(blocks, columns, cells) };
}
// TASKS.csv #5516 — one column of a file that holds only rock units: a cell for each block that has one, its value the unit's number
function unitAttr(rock, attr) {
  const c = rock?.columns.find((q) => q.name === attr), again = rock?.twice.find((t) => t.name === attr);
  if (again) return { attr, repeats: { differ: again.n, at: again.at } };
  const cells = isUnitColumn(c) ? rock.blocks.flatMap((b, i) => (c.ids[i] ? [{ x: b.x, y: b.y, z: b.z, dx: b.dx, dy: b.dy, dz: b.dz, value: c.ids[i], ...(b.coverage < 1 ? { coverage: b.coverage } : {}) }] : [])) : [];
  if (!cells.length) return { attr, empty: true };
  return { attr, units: c.units, raw: rock.raw, badRows: rock.badRows, inferred: rock.inferred, cells, factors: rock.factors, rockUnits: { ...rock.on(cells), shown: attr } };
}

// TASKS.csv #1671 — the Import of a mapped block-model CSV, per attribute: its cells, merged to maxCells (on the logs for a log-normal
// property), as GeophysicsModule's importMappedBlockModel did on the UI thread. Runs in lib/blockModelCsv.worker.js.
export function importBlockModelAttrs(rows, base, mapping, attrs, maxCells) {
  const rock = rockUnitsFromRows(rows, mapping, maxCells); // #5516
  if (mapping.units) return attrs.map((attr) => unitAttr(rock, attr));
  return attrs.map((attr) => {
    const { cells: raw, badRows, part, inferred, air, repeats } = blockModelCellsFromRows(rows, mapping, attr);
    if (!raw.length) return { attr, empty: true };
    if (repeats?.differ) return { attr, repeats }; // #5549 — not loaded
    const guessed = guessVoxelProperty(base, attr); // #1786
    const logMean = wantsLogMean(raw.map((c) => c.value), guessed); // #1785
    const made = coarsenBlockCells(raw, maxCells, { log: logMean }), rockUnits = rock?.on(made.cells);
    return { attr, raw: raw.length, repeats, badRows, part, inferred, air, guessed, logMean, ...made, ...(rockUnits ? { rockUnits } : {}), ...(rock?.twice.length ? { unitsTwice: rock.twice } : {}) };
  });
}
