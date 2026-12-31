// TASKS.csv #1139 — "zones of area not covered by drilling in a modelled 3D unit", with the coverage as a threshold
// (Matt: "some drill holes are covering well an area, while we have gaps in other areas").
//
// The unit (a closed solid, world E, N, Z) is cut into blocks with the same vertical-ray coding the surface solids
// use (surfaceSolids.js surfacesToBlock). A block is COVERED when a drillhole trace passes within `coverM` of its
// centre: the true 3D distance to the trace's segments, not to sample points. TASKS.csv #5727 — the volumes count, of a block that the covered distance cuts
// through, only the part beyond it (blocks counted whole made the share swing from 64 to 84 % with the place of the grid). What is left is the undrilled part of the
// unit, split into face-connected zones, each with its volume (cells x cell volume, the number the blocky shell from
// unitVolumes.js unitShell encloses exactly) and centre.
//
// Segments are bucketed on a grid of `coverM` cubes, so a block only tests the segments in the 27 buckets around it:
// every segment within coverM of the centre is in one of them. Pure: no three.js, no React.
import { surfacesToBlock, suggestCellSize } from "./surfaceSolids.js";
import { t as tr } from "./i18n.js";
import { shellAsMade, shellCells, shellFigure, shellModel } from "./shellVolume.js"; // TASKS.csv #5725
import { blocksOnce } from "./repeatedBlocks.js";
import { wholeCells } from "./cutCells.js"; // TASKS.csv #6083

// squared distance from (px, py, pz) to segment s (6 numbers from `o` in `seg`); `to`, when given, gets the way from the hole to the point
function segDist2(seg, o, px, py, pz, to = null) {
  const ax = seg[o], ay = seg[o + 1], az = seg[o + 2];
  const ux = seg[o + 3] - ax, uy = seg[o + 4] - ay, uz = seg[o + 5] - az;
  const wx = px - ax, wy = py - ay, wz = pz - az;
  const L = ux * ux + uy * uy + uz * uz;
  let t = L > 0 ? (wx * ux + wy * uy + wz * uz) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = wx - t * ux, dy = wy - t * uy, dz = wz - t * uz;
  if (to) { to[0] = dx; to[1] = dy; to[2] = dz; }
  return dx * dx + dy * dy + dz * dz;
}

// TASKS.csv #5727 — the part of a block (sides dx, dy, dz) beyond `coverM` of every hole near it. Over one block the edge of a hole's reach is close to a
// plane, `s` past the centre: the part beyond it goes from 0 to 1 over the block's own width that way. Two holes: beyond both. The planes of one way share the
// nearer; square to each other, the parts multiply; face to face, what is left between them. cuts: [s, ux, uy, uz, ...] (the way from the hole, length 1)
function partBeyond(cuts, n, dx, dy, dz) {
  const width = (q) => Math.sqrt((cuts[q + 1] * dx) ** 2 + (cuts[q + 2] * dy) ** 2 + (cuts[q + 3] * dz) ** 2) || 1e-9;
  let kept = 0; // the planes kept, moved to the front of `cuts`
  for (let q = 0; q < 4 * n; q += 4) {
    let k = 0; while (k < kept && cuts[k + 1] * cuts[q + 1] + cuts[k + 2] * cuts[q + 2] + cuts[k + 3] * cuts[q + 3] <= 0.8) k += 4;
    if (k === kept) kept += 4; else if (cuts[q] >= cuts[k]) continue;
    if (k !== q) for (let t = 0; t < 4; t++) cuts[k + t] = cuts[q + t];
  }
  let part = 1;
  for (let k = 0; k < kept; k += 4) {
    const o = Math.min(1, Math.max(0, 0.5 + cuts[k] / width(k)));
    if (!k) { part = o; continue; }
    const c = cuts[1] * cuts[k + 1] + cuts[2] * cuts[k + 2] + cuts[3] * cuts[k + 3], both = part * o;
    part = c > 0 ? both + c * (Math.min(part, o) - both) : both - c * (Math.max(0, part + o - 1) - both);
  }
  return part;
}

// The box of a mesh, grown by `pad` on every side
export function meshBox(positions, pad = 0) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return [x0 - pad, x1 + pad, y0 - pad, y1 + pad, z0 - pad, z1 + pad];
}

// A block size for the unit: about `target` blocks in its box, and no coarser than half the coverage distance when
// that stays under `maxCells` (a block bigger than the distance makes the gaps' edges coarse)
// TASKS.csv #1568 (review #1497, Lawyers) — when half the distance did not fit (a 5.3 x 6.2 x 0.9 km box at 12.5 m is 15 M blocks) the size
// fell straight back to the box's own (50 m for a 25 m distance: every block 125,000 m3, and 'covered' decided by where the grid fell).
// Now the finest size that fits the budget, from half the distance up: 25 m there (1.9 M blocks).
// TASKS.csv #2452 — the starting cover distance: half the median drill-site spacing (lib/evidenceSources.js medianSiteSpacing), to the
// nearest 5 m and at least 5 m; 25 m with no spacing (fewer than two sites)
export const defaultCoverM = (siteSpacingM) => (siteSpacingM > 0 ? Math.max(5, Math.round(siteSpacingM / 2 / 5) * 5) : 25);

// TASKS.csv #2258 — the blocks a run at this size makes (the unit's box snapped to whole blocks plus one on each side, as undrilledZones
// grids it), said beside the Block size field before Run
export function undrilledBlockCount(positions, cell, cellZ = null, origin = null) {
  if (!(cell > 0) || !positions?.length) return 0;
  return gridCount(meshBox(positions), cell, cellZ, origin);
}
function gridCount(box, cell, cellZ, origin) {
  const e = gridExtent(box, cell, cellZ > 0 ? cellZ : cell, origin);
  let n = 1;
  for (let a = 0; a < 3; a++) n *= Math.round((e[2 * a + 1] - e[2 * a]) / (a === 2 && cellZ > 0 ? cellZ : cell)); // cellZ: #2966
  return n;
}
// the box snapped to whole blocks plus one, so a solid's flat faces fall on block faces, not through block centres. TASKS.csv #5727 — from `origin` (a corner
// of the unit's own block lattice) when it has one: on round coordinates, a model centred on them (0, 10, 20 m) was tested half a block beside its blocks
function gridExtent(box, cell, cz, origin) {
  return box.map((v, i) => { const c = i >= 4 ? cz : cell, o = origin ? origin[i >> 1] : 0, u = (v - o) / c; return o + (i % 2 ? Math.ceil(u - 1e-6) + 1 : Math.floor(u + 1e-6) - 1) * c; });
}

// TASKS.csv #2966 (review #2876, WA iron) — the blocks a shell of a block model's range is tested on: its own lattice (the model's cells, or
// the coarser lattice the shell was drawn on), so a body of 10 x 10 x 4 m cells is not re-blocked as 7.5 m cubes. -> { cellM, cellZM } or
// null (not such a shell, or over the block budget at that size)
export function shellOwnCells(unit, maxCells = 2_000_000) {
  const sp = unit?.params?.latticeSpacingM;
  if (!Array.isArray(sp) || !(sp[0] > 0 && sp[1] > 0 && sp[2] > 0)) return null;
  const cellM = Math.max(sp[0], sp[1]), cellZM = sp[2];
  return undrilledBlockCount(unit.positions, cellM, cellZM) <= maxCells ? { cellM, cellZM } : null;
}
// TASKS.csv #5727 — where that lattice starts: a corner of one of its blocks [E, N, Z]. A shell made before it was recorded takes it from its block model (`models`:
// the project's), while that is still there. -> null when unknown, or when its blocks are not square in plan (the run's are)
export function shellOrigin(unit, models = []) {
  const p = unit?.params, sp = p?.latticeSpacingM, o = p?.latticeOriginM;
  if (!Array.isArray(sp) || Math.abs(sp[0] - sp[1]) > 0.005) return null;
  if (Array.isArray(o) && o.length === 3 && o.every(Number.isFinite)) return o;
  // #5757: the block nearest the shell's middle: after a move to a turned grid the model's blocks no longer line up from one side to the other
  const [x0, x1, y0, y1] = meshBox(unit.positions || []), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let c = null, near = Infinity;
  if (!p.coarsened) for (const x of models.find((m) => m.name === p.model)?.cells || []) {
    if (!(Math.abs(x.dx - sp[0]) < 0.01 && Math.abs(x.dy - sp[1]) < 0.01 && Math.abs(x.dz - sp[2]) < 0.01)) continue;
    const d = (x.x - mx) ** 2 + (x.y - my) ** 2;
    if (!c || d < near) { c = x; near = d; }
  }
  return c ? [c.x - c.dx / 2, c.y - c.dy / 2, c.z - c.dz / 2] : null;
}
// TASKS.csv #5758 — the partly filled blocks of the shell's range, for a run on its own blocks -> Float64Array [E, N, Z of the centre, filled share, ...] | null: none, or not
// known (the model gone or changed since, or a lattice coarser than its blocks: whole blocks then)
export function shellFills(unit, models = []) {
  const p = unit?.params;
  if (!(p?.cellsInRange > 0) || p.coarsened || !shellAsMade(unit, models)) return null;
  const lo = p.rangeLow ?? -Infinity, hi = p.rangeHigh ?? Infinity, out = [];
  const m = shellModel(p, models), cut = m.cutCells > 0 ? { ...m, cells: blocksOnce(shellCells(p, m)).cells } : null, own = cut ? cut.cells : blocksOnce(shellCells(p, m)).cells; // #5761
  if (cut) wholeCells(cut).forEach((c, i) => { if (c !== own[i] && Number.isFinite(c.value) && c.value >= lo && c.value <= hi) out.push(c.x, c.y, c.z, own[i].dz / c.dz); }); // #6083 — a block cut at the ground is partly filled
  for (const c of own) if (c.coverage < 1 && c.coverage >= 0 && Number.isFinite(c.value) && c.value >= lo && c.value <= hi) out.push(c.x, c.y, c.z, c.coverage);
  return out.length ? Float64Array.from(out) : null;
}
// the shell's cells in the range and their volume (lib/shellVolume.js), or null; with 'largest body only' the kept body's own (#5725: a share of all was a guess)
export function shellCellsVolume(unit) {
  const p = unit?.params, m3 = shellFigure(unit)?.m3;
  return m3 > 0 ? { cells: p.cellsKept ?? p.cellsInRange, volumeM3: m3, model: p.model || null } : null;
}

// TASKS.csv #5859 — counted as the run grids it, with its edge of one block on each side (and from `origin`, #5727): 5.18 m gave 103 x 331 x 61 = 2,079,673
// blocks, over the limit, so the tool failed on its own size; and a thin unit's edge alone could pass the limit at the box's own size
export function defaultCellSize(positions, coverM, target = 300_000, maxCells = 2_000_000, origin = null) {
  const e = meshBox(positions), over = (s) => gridCount(e, s, null, origin) > maxCells;
  const grown = (s, tries) => { for (let k = 0; k < tries && over(s); k++) s = +(s * 1.02).toPrecision(3); return s; };
  let c = suggestCellSize(e, target);
  const half = coverM > 0 ? coverM / 2 : c;
  if (c > half) {
    let s = Math.max(half, Math.cbrt(((e[1] - e[0]) * (e[3] - e[2]) * (e[5] - e[4])) / maxCells));
    s = grown(+s.toPrecision(3), 60);
    if (s < c && !over(s)) c = s;
  }
  return grown(c, 400);
}

// solid: { positions (world E, N, Z), indices } — closed. traces: [[{x, y, z}, ...], ...] world polylines (desurveyed
// holes). coverM: covered within this distance of a trace. cellM: block size. insideOnly: count only the parts of the
// traces inside the unit. minZoneM3: gaps smaller than this are left out of the zones (counted in `ignored`).
// origin: a corner of the unit's own block lattice [E, N, Z] (#5727). The counts below are blocks' worth: a block the covered distance cuts through counts for
// its part beyond it, so uncoveredCells has decimals; a zone's `cells` are the whole blocks drawn, its volumeM3 its true part.
// fills (#5758): shellFills' blocks that are filled in part: each counts for that share of itself, in every figure below.
// Returns { block: { extent, resolution, ids (1 = not covered; x-major, z fastest), labels: ["not covered"] },
// cellVolume, unitCells, coveredCells, uncoveredCells, zones: [{ cells, volumeM3, centre: {x, y, z}, box }],
// ignored: { zones, cells }, segments, cellM, aboveGroundCells, noGroundCells (with groundAt: the unit's blocks where it gives no elevation, #6111) }.
// TASKS.csv #1557 (review #1497, Lawyers) — groundAt(x, y) -> elevation | NaN: blocks above the ground are not the unit. A grade
// shell closed artificially is capped above the collars, and those blocks of air, far from every hole, made the largest
// "undrilled zone" (centred 26 m above an AGB collar), and "Plan a hole to here" then aimed a hole upward.
// TASKS.csv #2256 (review #2174, WA lode gold) — minZoneM3 null: gaps under minZoneBlocks blocks are left out (a 16 m³ gap of one 2.5 m block
// was offered as a drill target); the volume used is returned as minZoneM3.
export function undrilledZones({ solid, traces, coverM, cellM, cellZM = 0, origin = null, insideOnly = false, minZoneM3 = 0, minZoneBlocks = 0, maxCells = 2_000_000, groundAt = null, fills = null }) {
  if (!(coverM > 0)) throw new Error(tr("Enter a coverage distance above zero."));
  const cell = cellM > 0 ? cellM : defaultCellSize(solid.positions, coverM, 300_000, maxCells, origin);
  const cz = cellZM > 0 ? cellZM : cell; // #2966 — a block height of its own (flat blocks), else cubes
  const extent = gridExtent(meshBox(solid.positions), cell, cz, origin);
  const coded = surfacesToBlock({ solids: [{ name: "unit", positions: solid.positions, indices: solid.indices }], extent, cell, cellZ: cz, maxCells, extend: false });
  const { ids, labels, resolution: [nx, ny, nz] } = coded.block;
  const [xmin, xmax, ymin, ymax, zmin, zmax] = coded.block.extent;
  const dx = (xmax - xmin) / nx, dy = (ymax - ymin) / ny, dz = (zmax - zmin) / nz;
  const unitId = labels.indexOf("unit") + 1; // ids are label index + 1 (0 = outside the box)
  const isUnit = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && ids[i * ny * nz + j * nz + k] === unitId;
  const cellOf = (x, y, z) => [Math.floor((x - xmin) / dx), Math.floor((y - ymin) / dy), Math.floor((z - zmin) / dz)];
  const fill = fills?.length ? new Float32Array(ids.length).fill(1) : null; // #5758
  for (let q = 0; fill && q < fills.length; q += 4) { const [i, j, k] = cellOf(fills[q], fills[q + 1], fills[q + 2]); if (isUnit(i, j, k)) fill[i * ny * nz + j * nz + k] = fills[q + 3]; }
  const held = (at) => (fill ? fill[at] : 1);

  // trace segments; with insideOnly, pieces no longer than half a block, kept when their midpoint's block is the unit
  const segs = [];
  const step = Math.min(dx, dy, dz) / 2;
  for (const tr0 of traces || []) {
    for (let i = 1; i < (tr0?.length || 0); i++) {
      const a = tr0[i - 1], b = tr0[i];
      if (![a.x, a.y, a.z, b.x, b.y, b.z].every(Number.isFinite)) continue;
      if (!insideOnly) { segs.push(a.x, a.y, a.z, b.x, b.y, b.z); continue; }
      const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(1, Math.ceil(len / step));
      for (let s = 0; s < n; s++) {
        const f0 = s / n, f1 = (s + 1) / n, fm = (f0 + f1) / 2;
        if (!isUnit(...cellOf(a.x + (b.x - a.x) * fm, a.y + (b.y - a.y) * fm, a.z + (b.z - a.z) * fm))) continue;
        segs.push(a.x + (b.x - a.x) * f0, a.y + (b.y - a.y) * f0, a.z + (b.z - a.z) * f0, a.x + (b.x - a.x) * f1, a.y + (b.y - a.y) * f1, a.z + (b.z - a.z) * f1);
      }
    }
  }
  const seg = Float64Array.from(segs), nSeg = seg.length / 6;

  // buckets of `B` cubes over the unit's box (grown by B): each segment goes in every bucket its box touches. #5727 — B: the farthest a hole can be and still
  // reach a part of a tile, a few blocks that share the list of the segments near them
  const half = Math.hypot(dx, dy, dz) / 2, T = Math.max(3, Math.min(6, Math.round((0.6 * coverM) / half))), tileR = half * T, reach = coverM + half, B = reach + tileR;
  const bx0 = xmin - B, by0 = ymin - B, bz0 = zmin - B;
  const bnx = Math.ceil((xmax - xmin + 2 * B) / B), bny = Math.ceil((ymax - ymin + 2 * B) / B), bnz = Math.ceil((zmax - zmin + 2 * B) / B);
  const buckets = new Map();
  const clampB = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let s = 0; s < nSeg; s++) {
    const o = s * 6;
    const lo = [Math.min(seg[o], seg[o + 3]), Math.min(seg[o + 1], seg[o + 4]), Math.min(seg[o + 2], seg[o + 5])];
    const hi = [Math.max(seg[o], seg[o + 3]), Math.max(seg[o + 1], seg[o + 4]), Math.max(seg[o + 2], seg[o + 5])];
    // a segment wholly outside the grown box can cover nothing
    if (hi[0] < bx0 || lo[0] > bx0 + bnx * B || hi[1] < by0 || lo[1] > by0 + bny * B || hi[2] < bz0 || lo[2] > bz0 + bnz * B) continue;
    const i0 = clampB(Math.floor((lo[0] - bx0) / B), bnx), i1 = clampB(Math.floor((hi[0] - bx0) / B), bnx);
    const j0 = clampB(Math.floor((lo[1] - by0) / B), bny), j1 = clampB(Math.floor((hi[1] - by0) / B), bny);
    const k0 = clampB(Math.floor((lo[2] - bz0) / B), bnz), k1 = clampB(Math.floor((hi[2] - bz0) / B), bnz);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const key = (i * bny + j) * bnz + k;
      let l = buckets.get(key); if (!l) buckets.set(key, (l = [])); l.push(o);
    }
  }

  // the segments that can be the nearest to a point of tile (ti, tj, tk), each once; COVERED or BEYOND when the whole tile is
  const COVERED = [], BEYOND = [], tiles = new Map(), stamp = new Int32Array(nSeg).fill(-1), tny = Math.ceil(ny / T), tnz = Math.ceil(nz / T);
  let last = -1; // the segment that covered the tile before: looked at first
  const nearOf = (ti, tj, tk) => {
    const key = (ti * tny + tj) * tnz + tk; let l = tiles.get(key); if (l) return l;
    const x = xmin + (ti + 0.5) * T * dx, y = ymin + (tj + 0.5) * T * dy, z = zmin + (tk + 0.5) * T * dz, whole = coverM - half - tileR, whole2 = whole > 0 ? whole * whole : -1;
    if (last >= 0 && segDist2(seg, last, x, y, z) <= whole2) { tiles.set(key, COVERED); return COVERED; }
    const bi = Math.floor((x - bx0) / B), bj = Math.floor((y - by0) / B), bk = Math.floor((z - bz0) / B), d = [], B2 = B * B; let m2 = Infinity;
    l = [];
    for (let a = Math.max(0, bi - 1); a <= Math.min(bnx - 1, bi + 1); a++) for (let b = Math.max(0, bj - 1); b <= Math.min(bny - 1, bj + 1); b++) for (let c = Math.max(0, bk - 1); c <= Math.min(bnz - 1, bk + 1); c++) {
      const g = buckets.get((a * bny + b) * bnz + c); if (!g) continue;
      for (let q = 0; q < g.length; q++) {
        const o = g[q]; if (stamp[o / 6] === key) continue;
        stamp[o / 6] = key; const v = segDist2(seg, o, x, y, z);
        if (v <= whole2) { last = o; tiles.set(key, COVERED); return COVERED; }
        if (v > B2) continue; if (v < m2) m2 = v; l.push(o); d.push(v);
      }
    }
    const m = Math.sqrt(m2), far = (m + 2 * tileR + 1e-6) ** 2;
    l = m >= B ? BEYOND : l.filter((_, q) => d[q] <= far);
    tiles.set(key, l); return l;
  };
  const open = new Float32Array(ids.length), to = new Float64Array(3), cuts = new Float64Array(4 * nSeg + 4); // open: the part of each unit block beyond coverM
  const bend = (dx * dx + dy * dy + dz * dz) / (72 * coverM), c2 = coverM * coverM, reach2 = reach * reach, edge2 = coverM > half ? (coverM - half) ** 2 : -1; // bend: how much farther a block lies on average than its centre, for the curve of the reach
  const out = new Uint8Array(ids.length);
  let unitCells = 0, uncovered = 0, aboveGround = 0, noGround = 0, colKey = -1, colG = NaN;
  const covered = new Uint8Array(ids.length); // #1724 — unit blocks within reach of a hole
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    const at = i * ny * nz + j * nz + k;
    if (ids[at] !== unitId) continue;
    const px = xmin + (i + 0.5) * dx, py = ymin + (j + 0.5) * dy, pz = zmin + (k + 0.5) * dz;
    if (groundAt) {
      if (colKey !== i * ny + j) { colKey = i * ny + j; colG = groundAt(px, py); } // one lookup per column
      if (Number.isFinite(colG) && pz > colG) { aboveGround += held(at); continue; } // #1557 — air, not the unit
      if (!Number.isFinite(colG)) noGround += held(at); // #6111
    }
    unitCells += held(at);
    const l = nearOf(Math.floor(i / T), Math.floor(j / T), Math.floor(k / T));
    let m2 = Infinity, whole = l === COVERED, n = 0;
    for (let q = 0; q < l.length; q++) {
      const d2 = segDist2(seg, l[q], px, py, pz, to);
      if (d2 <= edge2) { whole = true; if (q) { const o = l[q]; l[q] = l[0]; l[0] = o; } break; } // the next block's is likely the same: looked at first
      if (d2 < m2) m2 = d2;
      if (d2 >= reach2) continue;
      const d = Math.sqrt(d2), f = d > 0 ? 1 / d : 0;
      cuts[n] = d - coverM + bend; cuts[n + 1] = to[0] * f; cuts[n + 2] = to[1] * f; cuts[n + 3] = to[2] * f; n += 4;
    }
    const hit = whole || m2 <= c2, part = whole ? 0 : n ? partBeyond(cuts, n / 4, dx, dy, dz) : 1;
    if (part > 0) { open[at] = part; uncovered += open[at] * held(at); // as stored: the zones add up to it
      }
    if (!hit) out[at] = 1; else covered[at] = 1; // covered: #1724
  }

  // TASKS.csv #1724 (review #1645, Copley) — a zone that wraps a hole (a ring of blocks around COP-23-0001) had its centroid ON the hole, and
  // "Plan a hole to here" aimed 2.6 m from it. Each zone also gets a target: its block farthest (in block steps) from the covered blocks,
  // found by stepping out from the zone's blocks that touch covered ground; a zone touching no covered block keeps its centroid block.
  const sx1 = ny * nz, steps = new Int32Array(ids.length); // steps: 0 outside the zones looked at, -1 not reached yet, else 1 + the steps from covered ground
  const around = (at, look) => { // the up to six blocks that share a face with block `at`
    const k = at % nz, j = ((at - k) / nz) % ny;
    if (at >= sx1) look(at - sx1); if (at + sx1 < ids.length) look(at + sx1);
    if (j > 0) look(at - nz); if (j < ny - 1) look(at + nz);
    if (k > 0) look(at - 1); if (k < nz - 1) look(at + 1);
  };
  const zoneTarget = (members) => {
    const queue = []; let touches = false, from = 0;
    const touch = (q) => { if (covered[q]) touches = true; }, step = (q) => { if (steps[q] === -1) { steps[q] = from + 1; queue.push(q); } };
    for (const at of members) steps[at] = -1;
    for (const at of members) { touches = false; around(at, touch); if (touches) { steps[at] = 1; queue.push(at); } }
    if (!queue.length) return null;
    for (let h = 0; h < queue.length; h++) { from = steps[queue[h]]; around(queue[h], step); }
    let best = 0; for (let n = 1; n < members.length; n++) if (steps[members[n]] > steps[members[best]]) best = n;
    const at = members[best], i = Math.floor(at / (ny * nz)), j = Math.floor(at / nz) % ny, k = at % nz;
    return { x: xmin + (i + 0.5) * dx, y: ymin + (j + 0.5) * dy, z: zmin + (k + 0.5) * dz, steps: steps[at] - 1 };
  };
  // face-connected zones of uncovered blocks, largest first; those under minZoneM3 are dropped from the block. #5727 — a zone's volume takes in the open part of
  // the cut blocks beside it (their centre is covered), and it is drawn by its most open blocks, as many as fill that volume; a gap so narrow that no block's centre is in
  // it is a zone too when it is large enough
  const cellVolume = dx * dy * dz;
  const minV = minZoneM3 != null && Number.isFinite(minZoneM3) ? minZoneM3 : (minZoneBlocks > 0 ? minZoneBlocks : 0) * cellVolume; // #2256
  const seen = new Uint8Array(ids.length);
  const zones = [], ignored = { zones: 0, cells: 0 };
  const stack = [];
  const flood = (start, narrowOnly) => { // -> { members, beside: the cut blocks round them, part: the open part of both, in blocks; room: the same as if each were full }
    const members = [], beside = []; let part = 0, room = 0;
    const look = (n) => {
      if (seen[n]) return;
      if (out[n] || (narrowOnly && open[n] > 0)) { seen[n] = 1; stack.push(n); } else if (open[n] > 0) { seen[n] = 1; beside.push(n); part += open[n] * held(n); room += open[n]; }
    };
    seen[start] = 1; stack.push(start);
    while (stack.length) {
      const at = stack.pop(); members.push(at); part += open[at] * held(at); room += open[at]; around(at, look);
    }
    return { members, beside, part, room };
  };
  // the most open blocks of a zone, as many as its volume fills
  const drawn = ({ members, beside, room }) => {
    const level = (at) => Math.round(open[at] * 1000), count = new Uint32Array(1001), want = Math.max(1, Math.round(room));
    for (const at of members) count[level(at)]++; for (const at of beside) count[level(at)]++;
    let v = 1000, n = count[v]; while (v > 0 && n < want) n += count[--v];
    let last = want - (n - count[v]); // of the least open level, only as many as are still wanted
    const kept = [];
    for (const l of [members, beside]) for (const at of l) { const o = level(at); if (o > v || (o === v && last-- > 0)) kept.push(at); }
    return kept;
  };
  const found = [];
  for (let at = 0; at < out.length; at++) if (out[at] && !seen[at]) found.push(flood(at, false));
  for (let at = 0; at < out.length; at++) if (open[at] > 0 && !seen[at]) {
    const g = flood(at, true); if (g.part * cellVolume < Math.max(minV, cellVolume)) { ignored.zones++; ignored.cells += g.part; continue; }
    g.beside = []; g.members = drawn(g); for (const at of g.members) covered[at] = 0; found.push(g);
  }
  for (const g of found) {
    const { members, part } = g, volumeM3 = part * cellVolume;
    for (const at of members) out[at] = 0;
    if (volumeM3 < minV) { ignored.zones++; ignored.cells += part; continue; }
    const solid = drawn(g); for (const at of solid) out[at] = 1;
    let sx = 0, sy = 0, sz = 0;
    const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const at of solid) {
      const i = Math.floor(at / (ny * nz)), j = Math.floor(at / nz) % ny, k = at % nz;
      const x = xmin + (i + 0.5) * dx, y = ymin + (j + 0.5) * dy, z = zmin + (k + 0.5) * dz;
      sx += x; sy += y; sz += z;
      box[0] = Math.min(box[0], x - dx / 2); box[1] = Math.max(box[1], x + dx / 2); box[2] = Math.min(box[2], y - dy / 2);
      box[3] = Math.max(box[3], y + dy / 2); box[4] = Math.min(box[4], z - dz / 2); box[5] = Math.max(box[5], z + dz / 2);
    }
    const m = solid.length;
    const centre = { x: sx / m, y: sy / m, z: sz / m };
    zones.push({ cells: m, volumeM3, centre, target: zoneTarget(members) || centre, box });
  }
  zones.sort((a, b) => b.volumeM3 - a.volumeM3);
  return {
    block: { extent: coded.block.extent, resolution: [nx, ny, nz], ids: out, labels: ["not covered"] },
    cellVolume, unitCells, coveredCells: unitCells - uncovered, uncoveredCells: uncovered, zones, ignored, segments: nSeg, cellM: cell, cellZM: cz /* #2966 */, aboveGroundCells: aboveGround, noGroundCells: noGround /* #6111 */, minZoneM3: minV,
  };
}
