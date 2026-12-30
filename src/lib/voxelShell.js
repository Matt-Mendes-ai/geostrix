// TASKS.csv #1780 (review #1646, Kodiak) — a shell (closed solid) of a block model at a value range: the chargeability high, the
// resistivity low, a band. The model's cells are read onto a node lattice, the field is turned into "inside = positive" for the
// chosen range, and marching cubes (lib/marchingCubes.js, the grade shell's) draws the zero surface. A shell that reaches the
// model's own edge is closed there, and says so (closingVertices, as the grade shell's artificial closure). Pure: no three.js.
// TASKS.csv #5676 (Matt's yes) — the nodes are at the blocks' CENTRES, and halfway between two nodes is the face between their blocks (of whatever
// sizes): the shell ends on the faces of the model and of a gap. They were at the blocks' corners, each with the value of the block above and north-east
// of it: every shell was half a block too far west, south and down, and half a block outside the model at its edge.
import { rectilinearGrid } from "./voxelFaces.js";
import { marchingCubes } from "./marchingCubes.js";
import { median } from "./arrayStats.js"; // TASKS.csv #1114
import { blockVolume } from "./blockVolume.js";
import { blocksOnce } from "./repeatedBlocks.js"; // TASKS.csv #5761
import { oneHoleBlock } from "./modelSupport.js"; // TASKS.csv #4297 (10) — one hole by the rule the planned-hole check uses
import { wholeCells } from "./cutCells.js"; // TASKS.csv #6083

// #5676 — one axis of the lattice: each interval of `edges` (sorted boundaries) in as many equal parts as the typical size d goes into it, at least one
// (a tensor mesh's padding is several nodes, a thin layer keeps its own). -> { edges: the parts' boundaries, own: each part's interval }
function axisParts(edges, d) {
  const e = [edges[0]], own = [];
  for (let i = 0; i + 1 < edges.length; i++) { const w = edges[i + 1] - edges[i], n = Math.max(1, Math.round(w / d)); for (let q = 1; q <= n; q++) { e.push(q === n ? edges[i + 1] : edges[i] + (w * q) / n); own.push(i); } }
  return { edges: e, own };
}
// #5676 — over the node limit: `n` equal coarse parts, and for each interval the coarse parts it reaches with the share of each it fills
function coarseParts(edges, n) {
  const lo = edges[0], w = (edges[edges.length - 1] - lo) / n, share = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = (edges[i] - lo) / w, b = (edges[i + 1] - lo) / w, l = [];
    for (let q = Math.max(0, Math.floor(a)); q < Math.min(n, Math.ceil(b)); q++) { const f = Math.min(b, q + 1) - Math.max(a, q); if (f > 1e-9) l.push([q, f]); }
    share.push(l);
  }
  return { edges: Array.from({ length: n + 1 }, (_, q) => lo + w * q), share };
}

// the largest of each node and its 26 neighbours, an axis at a time
function localMax(v, nx, ny, nz) {
  let a = v;
  for (const [n, step] of [[nx, 1], [ny, nx], [nz, nx * ny]]) {
    const b = new Float64Array(a.length);
    for (let p = 0; p < a.length; p++) { const i = Math.floor(p / step) % n; b[p] = Math.max(a[p], i > 0 ? a[p - step] : 0, i < n - 1 ? a[p + step] : 0); }
    a = b;
  }
  return a;
}

// TASKS.csv #1840 — the separate bodies of the range on the lattice: nodes inside (field >= 0) joined across faces, edges and
// corners (26 neighbours: marching cubes can join two nodes that share only a corner of a cube). -> { label (Int32Array, -1 =
// outside), sizes (node count per body), largest (its label) }
export function latticeBodies(field, nx, ny, nz) {
  const n = nx * ny * nz, label = new Int32Array(n).fill(-1), sizes = [];
  const stack = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (label[s] !== -1 || !(field[s] >= 0)) continue;
    const id = sizes.length;
    let top = 0, size = 0;
    stack[top++] = s; label[s] = id;
    while (top) {
      const p = stack[--top]; size++;
      const i = p % nx, j = ((p - i) / nx) % ny, k = Math.floor(p / (nx * ny));
      for (let dk = -1; dk <= 1; dk++) { const kk = k + dk; if (kk < 0 || kk >= nz) continue;
        for (let dj = -1; dj <= 1; dj++) { const jj = j + dj; if (jj < 0 || jj >= ny) continue;
          for (let di = -1; di <= 1; di++) { const ii = i + di; if (ii < 0 || ii >= nx) continue;
            const q = ii + nx * (jj + ny * kk);
            if (label[q] === -1 && field[q] >= 0) { label[q] = id; stack[top++] = q; }
          } } }
    }
    sizes.push(size);
  }
  let largest = -1;
  sizes.forEach((v, i) => { if (largest < 0 || v > sizes[largest]) largest = i; });
  return { label, sizes, largest };
}

// TASKS.csv #5725 — which blocks in the range (their places in `cells`) are of the largest body: those with its nodes. On a coarse lattice, those with more of
// its nodes than of another body's; a block at the edge, in no node drawn, goes with the block beside it (none beside it: too small to be drawn, of no body)
function keptBlocks(cells, G, parts, from, [nx, ny], coarsened, B, inside) {
  const nodes = parts.map((p) => { if (coarsened) return p.share; const l = []; p.own.forEach((i, q) => { l[i] ||= [[q, 1]]; }); return l; });
  const nI = G.ex.length, nJ = G.ey.length, key = (i, j, k) => i + nI * (j + nJ * k), of = new Map(), queue = [], at = [];
  cells.forEach((c, t) => {
    if (!inside(c.value)) return;
    const by = new Map(), [X, Y, Z] = [G.I, G.J, G.K].map((g, a) => nodes[a][g[t] - from[a]] || []);
    for (const [k, wk] of Z) for (const [j, wj] of Y) for (const [i, wi] of X) { const l = B.label[i + nx * (j + ny * k)]; if (l >= 0) by.set(l, (by.get(l) || 0) + wi * wj * wk); }
    let body = -1; for (const [l, w] of by) if (body < 0 || w > by.get(body)) body = l;
    const at3 = key(G.I[t], G.J[t], G.K[t]);
    of.set(at3, body); at.push([t, at3]); if (body >= 0) queue.push([G.I[t], G.J[t], G.K[t], body]);
  });
  if (queue.length < at.length) for (let q = 0; q < queue.length; q++) {
    const [i, j, k, body] = queue[q];
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = key(i + a, j + b, k + c); if (of.get(x) === -1 && i + a >= 0 && j + b >= 0) { of.set(x, body); queue.push([i + a, j + b, k + c, body]); } }
  }
  return at.filter(([, x]) => of.get(x) === B.largest).map(([t]) => t);
}

// lo / hi: the range (either may be -Infinity / Infinity / NaN for open); largestOnly (#1840): keep only the biggest body of the
// range (by lattice nodes), the others turned outside before marching cubes. -> { positions (Float64Array, world E N Z: a northing as a 32-bit number is only good to 0.5 m),
// indices (Uint32Array), volumeM3, cellsInside, cellVolumeM3, closingVertices, nodes: [nx, ny, nz] (the lattice round the range), spacing: [dx, dy, dz],
// origin: the lattice's lower corner (a block face on each axis; #5727), coarsened, bodies (how many separate bodies the range has), keptShare (the kept body's share of the inside nodes), keptCells and
// keptVolumeM3 (that body's own blocks and their volume, #5725), support
// ({ cellsEstimated, singleHoleCells?, supportCounts? } of the cells in the range when the model's cells record them, else null; #2096) } | null
// (not a rectilinear model, a block listed twice with different values (#5761), or nothing in the range). blocksOnly (#5756): only the blocks it holds, no surface drawn
export function voxelShell(model, { lo = -Infinity, hi = Infinity, largestOnly = false } = {}, { maxNodes = 1.5e6, blocksOnly = false } = {}) {
  const { cells, differ } = blocksOnce(model?.cells); // #5761: a repeated block is one block, as in Grade-tonnage
  const G = differ ? null : rectilinearGrid(cells, { whole: wholeCells({ ...model, cells }) /* #6083: the shell's lattice is of whole cells; their volumes stay as cut */ });
  if (!G) return null;
  const L = Number.isFinite(lo) ? lo : -Infinity, H = Number.isFinite(hi) ? hi : Infinity;
  const inside = (v) => Number.isFinite(v) && v >= L && v <= H;
  let cellsInside = 0, cellVolumeM3 = 0;
  const first = [Infinity, Infinity, Infinity], last = [-1, -1, -1], at3 = [G.I, G.J, G.K]; // #5676: the intervals the range takes, per axis
  // TASKS.csv #2096 (review #2013, Woodjam) — the data support of the cells in the range, when the model is an estimate whose
  // cells record it (estimation.js: nHoles per cell; support class when classified). Undrilled zones measured a Cu shell cut
  // from a 97 %-one-hole IDW model and said nothing, because the shell's params carried no support for unitSupport() to read.
  let singleHoleCells = 0, withHoles = 0, withSupport = 0;
  const supportCounts = { interpolated: 0, extrapolated: 0, unsupported: 0 };
  for (let q = 0; q < cells.length; q++) { const c = cells[q]; if (!inside(c.value)) continue;
    for (let t = 0; t < 3; t++) { const i = at3[t][q]; if (i < first[t]) first[t] = i; if (i > last[t]) last[t] = i; }
    cellsInside++; cellVolumeM3 += blockVolume(c); // #5667: a partial block counts its filled share
    if (Number.isFinite(c.nHoles) || Number.isFinite(c.holeShare)) { withHoles++; if (oneHoleBlock(c)) singleHoleCells++; } // #4297 (10): a block one hole carries 95 % of counts, as in the planned-hole check (it counted nHoles = 1 only: 0 % beside 3 %)
    if (c.support in supportCounts) { withSupport++; supportCounts[c.support]++; }
  }
  if (!cellsInside) return null;
  const support = withHoles || withSupport ? { cellsEstimated: cellsInside, ...(withHoles ? { singleHoleCells } : {}), ...(withSupport ? { supportCounts } : {}) } : null;
  // the lattice: the typical cell size per axis, round the blocks in the range and a node of others (one with no block past it would read as the model's
  // edge), coarsened together until the node count fits
  const all = [G.ex, G.ey, G.ez], d = all.map((e) => median(Array.from({ length: e.length - 1 }, (_, i) => e[i + 1] - e[i])));
  const from = [0, 0, 0], round = (t) => { const e = all[t]; let i = first[t], j = last[t] + 1; while (i > 0 && e[first[t]] - e[i] < d[t]) i--; while (j < e.length - 1 && e[j] - e[last[t] + 1] < d[t]) j++; from[t] = i; return e.slice(i, j + 1); };
  let E = all.map((e, t) => round(t));
  let parts = E.map((e, t) => axisParts(e, d[t])), n = parts.map((p) => p.own.length);
  const coarsened = n[0] * n[1] * n[2] > maxNodes;
  if (coarsened) {
    const span = (e) => e[e.length - 1] - e[0];
    do { for (let t = 0; t < 3; t++) d[t] *= 1.25; E = all.map((e, t) => round(t)); n = E.map((e, t) => Math.ceil(span(e) / d[t] - 1e-9)); } while (n[0] * n[1] * n[2] > maxNodes);
    parts = E.map((e, t) => coarseParts(e, n[t])); E.forEach((e, t) => { d[t] = span(e) / n[t]; });
  }
  const [nx, ny, nz] = n, [dx, dy, dz] = d;
  // "inside = positive" field: the signed distance in value to the nearer bound (a band), or past the one bound
  const field = new Float32Array(nx * ny * nz).fill(NaN);
  if (coarsened) {
    // a coarse node holds the share of its volume in the range: one block's value for all of it moved a sharp edge by up to a node (a body's volume read
    // 0.79 to 1.31 of its blocks'). The surface is where the share is m - m * m / 2, m the largest share there and beside it: 0.5 at the edge of a thick
    // body, and for a sheet thinner than a node, which never fills one, the level that gives it its own thickness. No block at all: no data
    const filled = new Float32Array(field.length), inRange = new Float64Array(field.length);
    cells.forEach((c, t) => {
      const X = parts[0].share[G.I[t] - from[0]], Y = parts[1].share[G.J[t] - from[1]], Z = parts[2].share[G.K[t] - from[2]];
      if (!X || !Y || !Z || !Number.isFinite(c.value)) return;
      const is = inside(c.value);
      for (const [k, wk] of Z) for (const [j, wj] of Y) for (const [i, wi] of X) { const p = i + nx * (j + ny * k), w = wi * wj * wk; filled[p] += w; if (is) inRange[p] += w; }
    });
    const most = localMax(inRange, nx, ny, nz);
    for (let p = 0; p < field.length; p++) if (filled[p] > 0) { const m = Math.min(1, most[p]), v = inRange[p] - (m > 1e-9 ? m - (m * m) / 2 : 0.5); field[p] = Math.abs(v) < 1e-9 ? 0 : v; }
  } else {
    // a bound past the model's own values is none (the pane's Max stands at the highest block, and cut the shell through that block's centre); with no bound
    // left, or one value alone (a unit's code), the shell is on the blocks' faces
    let vmin = Infinity, vmax = -Infinity; for (const c of cells) if (Number.isFinite(c.value)) { if (c.value < vmin) vmin = c.value; if (c.value > vmax) vmax = c.value; }
    const loB = L > vmin, hiB = H < vmax, bounded = (loB || hiB) && L !== H;
    const nI = G.ex.length - 1, nJ = G.ey.length - 1, at = new Map(); // the cell at each (I, J, K) of the model's own intervals
    cells.forEach((c, t) => at.set(G.I[t] + nI * (G.J[t] + nJ * G.K[t]), c.value));
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = at.get(from[0] + parts[0].own[i] + nI * (from[1] + parts[1].own[j] + nJ * (from[2] + parts[2].own[k])));
      if (Number.isFinite(v)) field[i + nx * (j + ny * k)] = bounded ? Math.min(loB ? v - L : Infinity, hiB ? H - v : Infinity) : inside(v) ? 1 : -1;
    }
  }
  const B = latticeBodies(field, nx, ny, nz);
  const insideNodes = B.sizes.reduce((a, v) => a + v, 0);
  let own = null, keptShare = 1, keptCells = cellsInside, keptVolumeM3 = cellVolumeM3;
  if (largestOnly && B.sizes.length > 1) {
    for (let p = 0; p < field.length; p++) if (B.label[p] >= 0 && B.label[p] !== B.largest) field[p] = -Math.max(Math.abs(field[p]), 1e-9);
    keptShare = B.sizes[B.largest] / insideNodes;
    // TASKS.csv #5725 — its own blocks, not that share of them all
    const mine = keptBlocks(cells, G, parts, from, n, coarsened, B, inside);
    own = mine; keptCells = mine.length; keptVolumeM3 = mine.reduce((v, t) => v + blockVolume(cells[t]), 0);
  }
  if (blocksOnly) return own ? own.map((t) => cells[t]) : cells.filter((c) => inside(c.value));
  const mc = marchingCubes(field, nx, ny, nz, 0, { noData: "outside" }); // in nodes: placed below
  if (!mc.faces.length) return null;
  // node i is the middle of part i, i + 0.5 its upper face
  const place = (u, e) => { const v = u + 0.5, i = Math.min(e.length - 2, Math.max(0, Math.floor(v))); return e[i] + (v - i) * (e[i + 1] - e[i]); };
  const positions = new Float64Array(mc.vertices.length * 3);
  mc.vertices.forEach((v, i) => { for (let t = 0; t < 3; t++) positions[i * 3 + t] = place(v[t], parts[t].edges); });
  const indices = Uint32Array.from(mc.faces.flat());
  // the enclosed volume by the divergence theorem (the faces are wound consistently by marching cubes)
  let vol6 = 0;
  const [X, Y, Z] = positions; // from the first vertex: map coordinates would cost the sum its digits
  for (let f = 0; f < indices.length; f += 3) {
    const a = indices[f] * 3, b = indices[f + 1] * 3, c = indices[f + 2] * 3;
    const ax = positions[a] - X, ay = positions[a + 1] - Y, az = positions[a + 2] - Z, bx = positions[b] - X, by = positions[b + 1] - Y, bz = positions[b + 2] - Z, cx = positions[c] - X, cy = positions[c + 1] - Y, cz = positions[c + 2] - Z;
    vol6 += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return { positions, indices, volumeM3: Math.abs(vol6) / 6, cellsInside, cellVolumeM3, closingVertices: mc.closingVertices || 0, nodes: [nx, ny, nz], spacing: [dx, dy, dz], origin: parts.map((p) => p.edges[0]) /* #5727 */, coarsened, bodies: B.sizes.length, keptShare, keptCells, keptVolumeM3, support }; // support: #2096
}

// what a new shell records (its volume: lib/shellVolume.js, #5725). r: voxelShell()'s result; kept: only its largest body was
export function shellRecord(model, { lo, hi }, r, kept) {
  const volumeM3 = kept ? r.keptVolumeM3 : r.cellVolumeM3;
  return { volumeM3, params: {
    tool: "shell of a block model at a value range (marching cubes)", model: model.name, modelId: model.id, property: model.property || null, rangeLow: Number.isFinite(lo) ? lo : null, rangeHigh: Number.isFinite(hi) ? hi : null,
    cellsInRange: r.cellsInside, cellVolumeM3: Math.round(r.cellVolumeM3), ...(kept ? { cellsKept: r.keptCells } : {}), blockVolumeM3: volumeM3, surfaceVolumeM3: Math.round(r.volumeM3),
    latticeNodes: r.nodes, latticeSpacingM: r.spacing.map((v) => +v.toFixed(4)), latticeOriginM: r.origin.map((v) => +v.toFixed(3)) /* #5727 */, coarsened: r.coarsened, closedAtModelEdge: r.closingVertices,
    bodiesInRange: r.bodies, largestBodyOnly: kept, keptShareOfRange: kept ? +r.keptShare.toFixed(3) : 1,
    ...(r.support ? { ...r.support, supportOf: "the cells in the range" } : {}), generatedAt: new Date().toISOString() } }; // support (cellsEstimated / singleHoleCells / supportCounts of the in-range cells): #2096, read by unitSupport()
}
