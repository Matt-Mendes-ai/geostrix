// TASKS.csv #2726 (split from #2692) — a GOCAD SGrid (.sg) as a block model. Written from the format as it is publicly documented (clean
// room), as lib/gocadVoxet.js was. An SGrid is a curvilinear (stratigraphic) grid: an ASCII header naming binary side files,
//   GOCAD SGrid 1 / HEADER { name:… } / ZPOSITIVE Depth (in GOCAD_ORIGINAL_COORDINATE_SYSTEM) / AXIS_N nu nv nw
//   PROP_ALIGNMENT POINTS | CELLS      the properties sit on the nodes (default) or on the cells ((nu-1)(nv-1)(nw-1) values)
//   POINTS_FILE model__points@@ / POINTS_OFFSET 0     every node's x y z, big-endian 4-byte floats, u fastest, then v, then w
//   FLAGS_FILE … (cell flags: not read)
//   PROPERTY 1 Density / PROP_FILE 1 model__Density@@ / PROP_ESIZE / PROP_ETYPE / PROP_NO_DATA_VALUE / PROP_UNIT / PROP_OFFSET (as a Voxet)
// A block model here is east / north / up blocks, so the SGrid's samples (its nodes, or its cell centres) are RESAMPLED onto such a
// lattice: each block takes the value of the SGrid cell (or the node's own cell) its centre lies in, a block outside every cell is left empty (#5995). A
// header with an ASCII_DATA_FILE (points and values in one text file) is refused with the reason (not read yet). Pure: no DOM.
import { readVoxetValues, voxetToUbc } from "./gocadVoxet.js";
import { coarsenUBCModel, planCoarsenFactors, ubcMeshToCells } from "./voxel.js";
import { NODATA_MAX } from "./voxelAir.js";
import { axisUnits, heightFactor } from "./gocadUnits.js"; // TASKS.csv #5684
import { median } from "./arrayStats.js"; // TASKS.csv #1114 — the one median

const nums = (s) => String(s).trim().split(/\s+/).map(Number);

// header text -> { name, n: [nu, nv, nw], zSign, align: "POINTS" | "CELLS", pointsFile, pointsOffset, asciiFile, props: [...] }
export function parseSgridHeader(text) {
  const h = { name: "", n: null, zSign: 1, align: "POINTS", pointsFile: "", pointsOffset: 0, asciiFile: "", props: [] };
  const prop = (id) => { let p = h.props.find((q) => q.id === id); if (!p) h.props.push((p = { id, name: `property ${id}`, file: "", esize: 4, etype: "IEEE", noData: null, unit: "", offset: 0, signed: true, format: "RAW" })); return p; };
  let inHeader = false, saw = false, inCrs = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === "#") continue;
    if (/^GOCAD\s+SGrid/i.test(line)) { saw = true; continue; }
    if (/^HEADER\s*\{/i.test(line)) { inHeader = !/\}\s*$/.test(line); const m = /name\s*:\s*([^}]+)/i.exec(line); if (m) h.name = m[1].trim(); continue; }
    if (inHeader) { if (line.startsWith("}")) inHeader = false; else { const m = /^\*?name\s*:\s*(.+)$/i.exec(line); if (m && !h.name) h.name = m[1].trim(); } continue; }
    const sp = line.indexOf(" "), kw = (sp < 0 ? line : line.slice(0, sp)).toUpperCase(), rest = sp < 0 ? "" : line.slice(sp + 1).trim();
    if (kw === "GOCAD_ORIGINAL_COORDINATE_SYSTEM" || kw === "END_ORIGINAL_COORDINATE_SYSTEM") { inCrs = kw[0] === "G"; continue; }
    if (inCrs && kw === "AXIS_UNIT") { h.axisUnits = axisUnits(rest); continue; } // #5684
    if (kw === "ZPOSITIVE") { h.zSign = /depth/i.test(rest) ? -1 : 1; continue; }
    if (kw === "AXIS_N") { h.n = nums(rest).map((v) => Math.round(v)); continue; }
    if (kw === "PROP_ALIGNMENT") { h.align = /cell/i.test(rest) ? "CELLS" : "POINTS"; continue; }
    if (kw === "POINTS_FILE") { h.pointsFile = rest; continue; }
    if (kw === "POINTS_OFFSET") { h.pointsOffset = Number(rest) || 0; continue; }
    if (kw === "ASCII_DATA_FILE") { h.asciiFile = rest; continue; }
    const m = /^(\d+)\s+(.*)$/.exec(rest);
    if (!m) continue;
    const id = Number(m[1]), val = m[2].trim();
    if (kw === "PROPERTY") prop(id).name = val;
    else if (kw === "PROP_FILE") prop(id).file = val;
    else if (kw === "PROP_ESIZE") prop(id).esize = Number(val);
    else if (kw === "PROP_ETYPE") prop(id).etype = val.toUpperCase();
    else if (kw === "PROP_NO_DATA_VALUE") prop(id).noData = Number(val);
    else if (kw === "PROP_UNIT") prop(id).unit = val;
    else if (kw === "PROP_OFFSET") prop(id).offset = Number(val) || 0;
    else if (kw === "PROP_SIGNED") prop(id).signed = val !== "0";
    else if (kw === "PROP_FORMAT") prop(id).format = val.toUpperCase();
  }
  if (!saw) throw new Error("not a GOCAD SGrid (no 'GOCAD SGrid' line)");
  if (!h.n || h.n.length < 3 || h.n.some((k) => !(k >= 2))) throw new Error("the SGrid header lacks AXIS_N (at least 2 nodes along each axis)");
  if (!h.pointsFile && h.asciiFile) throw new Error(`its points and values are in an ASCII data file (${h.asciiFile}), which GeoStrix does not read yet: export the SGrid with binary files (POINTS_FILE, PROP_FILE)`);
  if (!h.pointsFile) throw new Error("the SGrid header names no POINTS_FILE");
  return h;
}

// the node positions, world x y z (z up): Float64Array of 3 * nu * nv * nw
export function readSgridPoints(bytes, h) {
  const n = h.n[0] * h.n[1] * h.n[2], u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const off = h.pointsOffset || 0;
  if (u8.byteLength < off + n * 12) throw new Error(`its points file holds ${u8.byteLength.toLocaleString()} bytes, ${(off + n * 12).toLocaleString()} expected (${n.toLocaleString()} nodes of three 4-byte numbers)`);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = new Float64Array(n * 3);
  for (let i = 0; i < n * 3; i++) out[i] = dv.getFloat32(off + i * 4, false);
  const k = (h.zSign < 0 ? -1 : 1) * heightFactor(h.axisUnits); // #5684
  if (k !== 1) for (let i = 2; i < out.length; i += 3) out[i] *= k;
  return out;
}

// the samples the properties sit on: nodes (POINTS) or cell centres (CELLS, the mean of each cell's 8 corner nodes). -> { xyz, count, dims }
export function sgridSamples(h, points) {
  const [nu, nv, nw] = h.n;
  if (h.align !== "CELLS") return { xyz: points, count: nu * nv * nw, dims: [nu, nv, nw] };
  const cu = nu - 1, cv = nv - 1, cw = nw - 1, xyz = new Float64Array(cu * cv * cw * 3);
  let o = 0;
  for (let k = 0; k < cw; k++) for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) {
    let x = 0, y = 0, z = 0;
    for (const dk of [0, 1]) for (const dj of [0, 1]) for (const di of [0, 1]) { const p = 3 * (i + di + (j + dj) * nu + (k + dk) * nu * nv); x += points[p]; y += points[p + 1]; z += points[p + 2]; }
    xyz[o++] = x / 8; xyz[o++] = y / 8; xyz[o++] = z / 8;
  }
  return { xyz, count: cu * cv * cw, dims: [cu, cv, cw], nodes: points };
}

// TASKS.csv #5995 — the corners of the samples' own cells, a layer at a time: corners(k), k = 0 … dims[2], is the lower face of sample layer k (and the upper face of k - 1), as
// (dims[0] + 1) x (dims[1] + 1) points. Values on the cells: the SGrid's nodes. Values on the nodes: a node's cell reaches half way to each neighbour, and as far past the grid's
// last node as before it (as a Voxet's node is the centre of its block), so a corner is the mean of the 8 nodes around it.
function cellCorners({ xyz, dims: [a, b, c], nodes }) {
  const w = a + 1, h = b + 1;
  if (nodes) return (k) => nodes.subarray(3 * k * w * h, 3 * (k + 1) * w * h);
  const gw = a + 2, gh = b + 2, past = (to, edge, inner, g) => { for (let q = 0; q < 3; q++) g[to + q] = 2 * g[edge + q] - g[inner + q]; }; // one node past the edge, straight on
  const layer = (k) => {
    const g = new Float64Array(gw * gh * 3), at = (i, j) => 3 * (i + j * gw);
    if (k < 0 || k >= c) { const e = grown(k < 0 ? 0 : c - 1), n = grown(k < 0 ? Math.min(1, c - 1) : Math.max(0, c - 2)); for (let q = 0; q < g.length; q++) g[q] = 2 * e[q] - n[q]; return g; }
    for (let j = 0; j < b; j++) { g.set(xyz.subarray(3 * (j * a + k * a * b), 3 * ((j + 1) * a + k * a * b)), at(1, j + 1)); past(at(0, j + 1), at(1, j + 1), at(Math.min(2, a), j + 1), g); past(at(a + 1, j + 1), at(a, j + 1), at(Math.max(1, a - 1), j + 1), g); }
    for (let i = 0; i < gw; i++) { past(at(i, 0), at(i, 1), at(i, Math.min(2, b)), g); past(at(i, b + 1), at(i, b), at(i, Math.max(1, b - 1)), g); }
    return g;
  };
  const kept = new Map(), grown = (k) => { let g = kept.get(k); if (!g) { g = layer(k); kept.set(k, g); if (kept.size > 4) kept.delete(kept.keys().next().value); } return g; };
  return (k) => {
    const two = [grown(k - 1), grown(k)], out = new Float64Array(w * h * 3);
    for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 3) {
      let n = 0; for (const g of two) for (let e = 0; e < 4; e++) { const p = 3 * (i + (e & 1) + (j + (e >> 1)) * gw); if (Number.isFinite(g[p] + g[p + 1] + g[p + 2])) { n++; for (let q = 0; q < 3; q++) out[o + q] += g[p + q]; } } // a node without a place leaves its neighbours theirs
      for (let q = 0; q < 3; q++) out[o + q] = n ? out[o + q] / n : NaN;
    }
    return out;
  };
}

// a cell as six tetrahedra about its diagonal: the same cut in every cell, so two cells share their face's cut and no gap opens between them, however bent
const TETS = [[1, 3], [1, 5], [2, 3], [2, 6], [4, 5], [4, 6]];

// the samples -> an east / north / up lattice: { header (an aligned Voxet header: lib/gocadVoxet.js voxetToUbc reads it), map (each lattice node -> the sample whose cell holds it,
// -1 none), step: [dx, dy, dz], coarsened }. Each world axis takes the median sample spacing of the SGrid axis running mostly along it (the finest when several do), in plan for
// east and north. TASKS.csv #5995 — it was the nearest sample within the longest spacing, the same in height: thin layers grew by up to a cell's length, above and below.
export function sgridLattice(samples, { maxNodes = 2e6 } = {}) {
  const { xyz, count, dims } = samples, [a, b, c] = dims, idx = (i, j, k) => i + j * a + k * a * b;
  const steps = [[], [], []]; // per SGrid axis: step vectors between neighbouring samples (a sample of them, to stay quick)
  const every = Math.max(1, Math.floor(count / 20000));
  for (let s = 0; s < count; s += every) {
    const i = s % a, j = Math.floor(s / a) % b, k = Math.floor(s / (a * b));
    const nb = [i + 1 < a ? idx(i + 1, j, k) : -1, j + 1 < b ? idx(i, j + 1, k) : -1, k + 1 < c ? idx(i, j, k + 1) : -1];
    nb.forEach((t, ax) => { if (t >= 0) { const v = [xyz[3 * t] - xyz[3 * s], xyz[3 * t + 1] - xyz[3 * s + 1], xyz[3 * t + 2] - xyz[3 * s + 2]]; if (v.every(Number.isFinite)) steps[ax].push(v); } });
  }
  const len = steps.map((list) => median(list.map((v) => Math.hypot(...v)))), plan = steps.map((list) => median(list.map((v) => Math.hypot(v[0], v[1]))));
  const dir = steps.map((list) => [0, 1, 2].map((cc) => median(list.map((v) => Math.abs(v[cc])))));
  const known = len.filter((l) => l > 0);
  if (!known.length) throw new Error("its nodes do not move from one to the next (the points file holds no grid)");
  const step = [0, 1, 2].map((cc) => { const along = [0, 1, 2].filter((ax) => len[ax] > 0 && dir[ax][cc] >= 0.5 * len[ax]).map((ax) => (cc < 2 ? plan : len)[ax]); return along.length ? Math.min(...along) : Math.min(...known); });
  const corners = cellCorners(samples), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k <= c; k++) { const p = corners(k); for (let q = 0; q < p.length; q++) { const v = p[q], cc = q % 3; if (v < lo[cc]) lo[cc] = v; if (v > hi[cc] && v < Infinity) hi[cc] = v; } }
  const n0 = step.map((d, cc) => Math.max(1, Math.round((hi[cc] - lo[cc]) / d)));
  const total = n0[0] * n0[1] * n0[2];
  let n = n0;
  for (let f = Math.cbrt(total / maxNodes); n[0] * n[1] * n[2] > maxNodes; f *= 1.05) n = n0.map((k) => Math.max(1, Math.floor(k / f)));
  const d = n.map((k, cc) => (hi[cc] - lo[cc]) / k), map = new Int32Array(n[0] * n[1] * n[2]).fill(-1);
  // every cell marks the lattice nodes inside it. Counted from the first lattice node in steps of the lattice, and a hair off it: a node exactly on a face is in one of the two cells
  const from = lo.map((v, cc) => v + d[cc] * (0.5 + [1.1e-5, 1.3e-5, 1.7e-5][cc])), q = new Float64Array(24), w = a + 1, up = 3 * w;
  const first = [0, 0, 0], last = [0, 0, 0], range = (l, h) => { for (let cc = 0; cc < 3; cc++) { first[cc] = Math.max(0, Math.ceil(l[cc] - 1e-9)); last[cc] = Math.min(n[cc] - 1, Math.floor(h[cc] + 1e-9)); if (first[cc] > last[cc]) return false; } return true; };
  const l = [0, 0, 0], h = [0, 0, 0], away = (s, i, j, k) => (xyz[3 * s] - lo[0] - (i + 0.5) * d[0]) ** 2 + (xyz[3 * s + 1] - lo[1] - (j + 0.5) * d[1]) ** 2 + (xyz[3 * s + 2] - lo[2] - (k + 0.5) * d[2]) ** 2;
  for (let ck = 0, s = 0, lower = null, upper = corners(0); ck < c; ck++) {
    lower = upper; upper = corners(ck + 1);
    for (let cj = 0; cj < b; cj++) for (let ci = 0; ci < a; ci++, s++) {
      const p = 3 * (ci + cj * w); let ok = Number.isFinite(xyz[3 * s] + xyz[3 * s + 1] + xyz[3 * s + 2]);
      for (let e = 0; e < 8; e++) { const g = e & 4 ? upper : lower, r = p + 3 * (e & 1) + (e & 2 ? up : 0); for (let cc = 0; cc < 3; cc++) { const v = (g[r + cc] - from[cc]) / d[cc]; q[3 * e + cc] = v; if (e === 0) l[cc] = h[cc] = v; else if (v < l[cc]) l[cc] = v; else if (v > h[cc]) h[cc] = v; if (!Number.isFinite(v)) ok = false; } }
      if (!ok || !range(l, h)) continue;
      const x0 = q[0], y0 = q[1], z0 = q[2], cx = q[21] - x0, cy = q[22] - y0, cz = q[23] - z0;
      for (const [e, g] of TETS) {
        const ax = q[3 * e] - x0, ay = q[3 * e + 1] - y0, az = q[3 * e + 2] - z0, bx = q[3 * g] - x0, by = q[3 * g + 1] - y0, bz = q[3 * g + 2] - z0;
        const ux = by * cz - bz * cy, uy = bz * cx - bx * cz, uz = bx * cy - by * cx, det = ax * ux + ay * uy + az * uz;
        if (Math.abs(det) < 1e-12) continue; // pinched out
        l[0] = x0 + Math.min(0, ax, bx, cx); l[1] = y0 + Math.min(0, ay, by, cy); l[2] = z0 + Math.min(0, az, bz, cz); h[0] = x0 + Math.max(0, ax, bx, cx); h[1] = y0 + Math.max(0, ay, by, cy); h[2] = z0 + Math.max(0, az, bz, cz);
        if (!range(l, h)) continue;
        const vx = cy * az - cz * ay, vy = cz * ax - cx * az, vz = cx * ay - cy * ax, wx = ay * bz - az * by, wy = az * bx - ax * bz, wz = ax * by - ay * bx;
        for (let k = first[2]; k <= last[2]; k++) for (let j = first[1]; j <= last[1]; j++) for (let i = first[0]; i <= last[0]; i++) {
          const x = i - x0, y = j - y0, z = k - z0, t = (x * ux + y * uy + z * uz) / det, v = (x * vx + y * vy + z * vz) / det, r = (x * wx + y * wy + z * wz) / det;
          if (t < -1e-9 || v < -1e-9 || r < -1e-9 || t + v + r > 1 + 1e-9) continue;
          const o = i + n[0] * (j + n[1] * k); if (map[o] < 0 || (map[o] !== s && away(s, i, j, k) < away(map[o], i, j, k))) map[o] = s; // folded over itself: the nearer of the two
        }
      }
    }
  }
  const header = { name: "", origin: [lo[0] + d[0] / 2, lo[1] + d[1] / 2, lo[2] + d[2] / 2], axes: { u: [d[0] * Math.max(1, n[0] - 1), 0, 0], v: [0, d[1] * Math.max(1, n[1] - 1), 0], w: [0, 0, d[2] * Math.max(1, n[2] - 1)] },
    min: [0, 0, 0], max: [1, 1, 1], n, zSign: 1, props: [] };
  return { header, map, step: d, coarsened: total > maxNodes };
}

// one property's values (sample order) -> the lattice's values (NaN where no cell of the SGrid is)
export function resampleSgrid(lattice, values) {
  const out = new Float64Array(lattice.map.length);
  for (let i = 0; i < out.length; i++) { const s = lattice.map[i]; out[i] = s >= 0 ? values[s] : NaN; }
  return out;
}

// the property values of one PROP_FILE: count = the samples' count (nodes, or cells for PROP_ALIGNMENT CELLS)
export const readSgridValues = (bytes, prop, count) => readVoxetValues(bytes, prop, count);

// one property's values -> { cells, by: [fx, fy, fz] or null }: the lattice's blocks, averaged to the budget when there are more. A merged block is only partly in the SGrid along its top,
// its base and its sides, so it keeps the share of it that is (`coverage`, read by blockVolume): counted whole, a sloping grid's volume grew again by 5 to 40 %
export function sgridCells(lattice, values, maxCells, logMean = () => false) {
  let { mesh, values: v } = voxetToUbc(lattice.header, resampleSgrid(lattice, values));
  const { fx, fy, fz } = planCoarsenFactors(mesh.nx, mesh.ny, mesh.nz, maxCells);
  if (fx * fy * fz === 1) return { cells: ubcMeshToCells(mesh, v), by: null };
  const held = coarsenUBCModel(mesh, Float64Array.from(v, (q) => (Number.isFinite(q) ? 1 : 0)), fx, fy, fz).values;
  ({ mesh, values: v } = coarsenUBCModel(mesh, v, fx, fy, fz, { log: logMean(v) }));
  const share = Array.from(held).filter((_, i) => Number.isFinite(v[i]) && v[i] > NODATA_MAX);
  return { cells: ubcMeshToCells(mesh, v).map((c, i) => (share[i] < 1 - 1e-9 ? { ...c, coverage: share[i] } : c)), by: [fx, fy, fz] };
}
