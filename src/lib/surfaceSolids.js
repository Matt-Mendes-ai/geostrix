// TASKS.csv #802 — solid blocks from modelled surfaces. Matt: "GeoStrix can model surfaces. It would be nice if it could
// create solid blocks out of these surfaces". The implicit (GemPy) stack already returns a lithology block that the
// 3D Modelling pane turns into a block model and closed unit volumes (#356 / #517); this builds the same kind of block
// from ANY surfaces in the list - contacts drawn from points or sections, imported solids, grade shells, unit volumes -
// so those two actions (and the modelled-unit layer) work on them unchanged.
//
// Every cell centre of a regular grid gets a unit from vertical rays:
//  * TOP surfaces (open sheets: contacts, horizons) - GeoStrix surfaces are unit TOPS (#356), so a cell belongs to
//    the LOWEST surface in the stack order (top -> bottom) that lies above it; above every top it is "not modelled"
//    (null label, left out like GemPy's "above tops"). Where a surface has no triangle over a column (beyond its
//    footprint) it is absent there, and the unit above continues down. If surfaces cross, the later one in the list
//    wins below both (it truncates the earlier one). Each column takes a surface's HIGHEST crossing, except where a top
//    folds back (TASKS.csv #5242, below).
//  * SOLID surfaces (closed shells) - a cell is inside when a vertical ray from it crosses the shell an odd number of
//    times above it. Solids are applied after the stack, later ones over earlier ones (a vein shell inside a host).
//  * ground(x, y) (optional, the terrain): cells above it are outside the model (id 0).
//  * TASKS.csv #830 / #832 — a top may say which unit it bounds (`unit`, default its own name: several surfaces can bound
//    one unit, e.g. "Basalt A") and whether it is that unit's UPPER contact (role "top", the default) or its LOWER one
//    (role "base"). Under a base the unit is NOT the one above it: the cell takes the unit whose base lies nearest below
//    it (a unit known only by its base runs up to the next contact above, or to the ground), and when the nearest
//    contact below is another unit's top, the cell is in a gap nobody modelled (null label). A top of another unit
//    lying at or below that base (picked on the same contact) still wins: the cell is in that unit. With tops only this
//    is exactly the rule above.
// Pure: no three.js. Coordinates: any frame shared by the meshes and the extent (east, north, up).
//
//  * TASKS.csv #1138 — extend (default true): Matt, "we are getting the block cut off at a perpendicular angle to the
//    surface instead of at the intersection of the surface". A top that stopped at its own edge left its unit ending in
//    a vertical, stair-stepped wall there (the columns beyond the edge took the unit above). Each top is now continued
//    past its edge to the box, along the plane of its own edge (fitted to the covered columns near the nearest edge
//    column), so a unit ends where its surfaces MEET - the stack rule above truncates the continuation - as an implicit
//    modeller extends contacts to the model boundary. extend: false keeps each surface to its own footprint.
//
// surfacesToBlock({ tops, solids, extent: [xmin, xmax, ymin, ymax, zmin, zmax], cell, ground, maxCells, extend })
//   tops / solids: [{ name, positions (flat E, N, Z), indices }]; a top may also carry { unit, role: "top" | "base" } (#830)
//   -> { block: { extent, resolution: [nx, ny, nz], ids (x-major, z fastest - modelCheck.js), labels }, counts, coverage }
//   labels = [null, ...top units (each once, in stack order), ...solid names]; id k -> labels[k - 1]; id 0 = outside.

// Column centres are nudged by an irrational fraction of a cell so a ray never runs exactly along a mesh edge or
// through a vertex (meshes built on a lattice put vertices on round coordinates, the same ones cell centres use).
import { t as tr } from "./i18n.js"; // TASKS.csv #898
import { orientMesh } from "./meshValidate.js"; // TASKS.csv #5242
import { layerLabel, unitOf, contactOf } from "./explicitUnits.js"; // TASKS.csv #5498
const JX = 1.3e-6 * Math.SQRT2, JY = 1.7e-6 * Math.PI;

// For each column (i, j): every z where the vertical line at its centre crosses the mesh. Returns a visitor
// forEachColumnHit(cb(col, z)). Triangles are rasterised onto the columns whose centres fall in their xy footprint.
function columnHits(mesh, x0, y0, dx, dy, nx, ny, cb) {
  const p = mesh.positions, ix = mesh.indices, nt = Math.floor(ix.length / 3);
  for (let t = 0; t < nt; t++) {
    const a = ix[3 * t] * 3, b = ix[3 * t + 1] * 3, c = ix[3 * t + 2] * 3;
    const ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2];
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (!det) continue; // vertical or degenerate in plan: a vertical ray never crosses its interior
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / dx - 0.5 - JX)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / dx - 0.5 - JX));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / dy - 0.5 - JY)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / dy - 0.5 - JY));
    for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5 + JX) * dx;
      for (let j = j0; j <= j1; j++) {
        const y = y0 + (j + 0.5 + JY) * dy;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        cb(i * ny + j, u * az + v * bz + w * cz, det > 0 ? 1 : -1); // #5242: the sign of the triangle's upward normal
      }
    }
  }
}

// TASKS.csv #1138 — a top's column heights continued past its footprint. Every empty column takes the nearest covered
// column (multi-source flood with Euclidean distance to the source) and is set on that source's edge plane: the least-
// squares plane z = a + b·i + c·j through the covered columns within `r` columns of it (its own height if they are
// fewer than three or in a line). -> a new array; the covered columns are unchanged.
// TASKS.csv #1194 — maxCols: past this many columns from its edge a contact stops (Infinity = the box, as before).
export const EXTEND_MIN_COVER = 0.05;
export function extendColumns(z, nx, ny, r = 5, maxCols = Infinity) {
  const n = nx * ny, src = new Int32Array(n).fill(-1), d2 = new Float64Array(n).fill(Infinity);
  let queue = [];
  for (let c = 0; c < n; c++) if (z[c] === z[c]) { src[c] = c; d2[c] = 0; queue.push(c); }
  if (!queue.length || queue.length === n) return z;
  while (queue.length) {
    const next = [];
    for (const c of queue) {
      const ci = Math.floor(c / ny), cj = c % ny, s = src[c], si = Math.floor(s / ny), sj = s % ny;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const i = ci + di, j = cj + dj;
        if ((!di && !dj) || i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const q = i * ny + j, dd = (i - si) ** 2 + (j - sj) ** 2;
        if (dd < d2[q]) { d2[q] = dd; src[q] = s; next.push(q); }
      }
    }
    queue = next;
  }
  const planes = new Map(), out = Float64Array.from(z);
  const planeOf = (s) => {
    let p = planes.get(s);
    if (p) return p;
    const si = Math.floor(s / ny), sj = s % ny;
    let m = 0, Si = 0, Sj = 0, Sz = 0, Sii = 0, Sjj = 0, Sij = 0, Siz = 0, Sjz = 0;
    for (let i = Math.max(0, si - r); i <= Math.min(nx - 1, si + r); i++) for (let j = Math.max(0, sj - r); j <= Math.min(ny - 1, sj + r); j++) {
      const h = z[i * ny + j];
      if (h !== h || (i - si) ** 2 + (j - sj) ** 2 > r * r) continue;
      const a = i - si, b = j - sj;
      m++; Si += a; Sj += b; Sz += h; Sii += a * a; Sjj += b * b; Sij += a * b; Siz += a * h; Sjz += b * h;
    }
    // normal equations for z = c0 + c1·a + c2·b (a, b relative to the source column)
    const M = [[m, Si, Sj], [Si, Sii, Sij], [Sj, Sij, Sjj]], v = [Sz, Siz, Sjz];
    const det = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
    const D = det(M);
    if (m < 3 || !(Math.abs(D) > 1e-9 * Math.max(1, m ** 3))) p = [z[s], 0, 0];
    else p = [0, 1, 2].map((k) => det(M.map((row, ri) => row.map((x, ci) => (ci === k ? v[ri] : x)))) / D);
    planes.set(s, p);
    return p;
  };
  for (let c = 0; c < n; c++) {
    if (z[c] === z[c] || d2[c] > maxCols * maxCols) continue;
    const s = src[c], p = planeOf(s);
    out[c] = p[0] + p[1] * (Math.floor(c / ny) - Math.floor(s / ny)) + p[2] * ((c % ny) - (s % ny));
  }
  return out;
}

// cellZ: TASKS.csv #2966 — an optional block height (flat blocks for a flat body); blank, cubes of `cell` as before
// topUnit: TASKS.csv #4123 — the unit above the highest top (a stack's youngest unit, which needs no top of its own): with a ground, the cells
// between the highest top and the ground are that unit; without one (or where the ground is unknown) they stay unmodelled, as before
// coverUnit: TASKS.csv #5498 — ground cover, known by its base (a top with role "base"): with a ground, the cells above every contact of a column
// that base crosses are the cover, up to the ground, also where another unit's own top lies above that base (two surfaces fitted apart)
export function surfacesToBlock({ tops = [], solids = [], extent, cell, cellZ = null, ground = null, maxCells = 2_000_000, extend = true, topUnit = null, coverUnit = null }) {
  // #5498 — the cover is the youngest: its base comes first, also where the next unit's top was fitted above it (ranked by height, that unit lost its rock)
  const isCover = (m) => m.role === "base" && (m.unit || m.name) === coverUnit;
  if (coverUnit && ground) tops = [...tops.filter(isCover), ...tops.filter((m) => !isCover(m))];
  const [xmin, xmax, ymin, ymax, zmin, zmax] = extent;
  if (!(cell > 0) || !(xmax > xmin && ymax > ymin && zmax > zmin)) throw new Error(tr("The model box is empty or the block size is zero.")); // tr: TASKS.csv #898
  const cz = cellZ > 0 ? cellZ : cell;
  const nx = Math.max(1, Math.round((xmax - xmin) / cell)), ny = Math.max(1, Math.round((ymax - ymin) / cell)), nz = Math.max(1, Math.round((zmax - zmin) / cz));
  if (nx * ny * nz > maxCells) throw new Error(tr("{nx} x {ny} x {nz} blocks is over the {max} limit: use a larger block size.", { nx, ny, nz, max: maxCells.toLocaleString() }));
  const dx = (xmax - xmin) / nx, dy = (ymax - ymin) / ny, dz = (zmax - zmin) / nz;
  const ncol = nx * ny;
  // each top's highest crossing per column (NaN = no triangle over that column)
  const topZ = tops.map((m) => {
    const z = new Float64Array(ncol).fill(NaN);
    columnHits(m, xmin, ymin, dx, dy, nx, ny, (col, h) => { if (!(h <= z[col])) z[col] = h; });
    return z;
  });
  const coverage = {};
  tops.forEach((m, s) => { let n = 0; for (let c = 0; c < ncol; c++) if (topZ[s][c] === topZ[s][c]) n++; coverage[m.name] = n / ncol; });
  // #1138 — the surfaces as drawn (for the contradiction counts below) and continued to the box (for the coding)
  const drawnZ = topZ.slice(); // the per-surface arrays themselves are replaced, not changed
  // TASKS.csv #1194 — extending a contact is a guess that grows with the gap: the flat top of a 100 m cube was carried 1-2 km across a box and made 454 Mm3 of a
  // 0.53 Mm3 unit. A contact under 5 % of the box stays as drawn; others reach at most three times their own radius.
  const notExtended = [];
  if (extend) for (let s = 0; s < topZ.length; s++) {
    const f = coverage[tops[s].name];
    if (f < EXTEND_MIN_COVER) { notExtended.push(tops[s].name); continue; }
    topZ[s] = extendColumns(topZ[s], nx, ny, 5, 3 * Math.sqrt((f * ncol) / Math.PI));
  }
  // TASKS.csv #5242 — a top that folds back (an overturned limb) crosses a column three times. Read by its highest crossing, every
  // block under it took the older unit, also between the overturned and the lower limb, where the rock is the younger unit again
  // (folded synthetic stack: 16.6 % of the blocks unlike the truth). With the top's triangles turned to face one way (orientMesh), each
  // crossing knows which side is the younger one: the side most columns that cross it once have above it. A cell is under the
  // top when the nearest crossing above it has the younger side up, or, with none above (an upper limb eroded or cut at the
  // ground), when the nearest one below has it down. A top that never folds back or turns over, or that cannot be turned to face
  // one way, keeps the rule above (null here).
  const folds = tops.map((m) => {
    if (m.role === "base") return null;
    const o = orientMesh(m.positions, m.indices);
    if (o.conflicts) return null;
    const lists = new Map();
    columnHits({ positions: m.positions, indices: o.indices }, xmin, ymin, dx, dy, nx, ny, (col, h, s) => { let l = lists.get(col); if (!l) lists.set(col, (l = [])); l.push([h, s]); });
    let vote = 0;
    for (const l of lists.values()) if (l.length === 1) vote += l[0][1];
    if (!vote) return null;
    const up = vote > 0 ? 1 : -1, byCol = new Map(), irregular = new Set();
    for (const [col, l] of lists) {
      l.sort((a, b) => a[0] - b[0]);
      if (l.length > 1 || l[0][1] !== up) irregular.add(col);
      byCol.set(col, { h: l.map((e) => e[0]), youngUp: l.map((e) => e[1] === up) });
    }
    return irregular.size ? { byCol, irregular } : null;
  });
  const under = (s, col, z) => { // the cell is under top s: in its unit or an older one
    const c = folds[s] && folds[s].byCol.get(col);
    if (!c) { const h = topZ[s][col]; return h === h && h > z; }
    let k = 0;
    while (k < c.h.length && c.h[k] <= z) k++;
    return k < c.h.length ? c.youngUp[k] : !c.youngUp[k - 1];
  };
  // every crossing per column of each solid, sorted
  const solidHits = solids.map((m) => {
    const lists = new Map();
    columnHits(m, xmin, ymin, dx, dy, nx, ny, (col, h) => { let l = lists.get(col); if (!l) lists.set(col, (l = [])); l.push(h); });
    for (const l of lists.values()) l.sort((a, b) => a - b);
    return lists;
  });
  // #830 — units, each once in stack order; a top's unit is its own name unless it says otherwise
  const unitOf = tops.map((m) => m.unit || m.name), isBase = tops.map((m) => m.role === "base");
  const units = [...new Set(unitOf)], uid = unitOf.map((u) => 2 + units.indexOf(u));
  const anyBase = isBase.some(Boolean), tol = dz / 2;
  const aboveTops = topUnit && ground && !anyBase && !units.includes(topUnit) ? topUnit : null; // #4123 (with lower contacts, cell 1 is not only "above every top")
  const coverS = coverUnit && ground ? tops.findIndex((m, s) => isBase[s] && unitOf[s] === coverUnit) : -1; // #5498
  // TASKS.csv #4695 — a solid's id is its slot in `labels` (id = slot + 1): it was 2 + tops.length + s, and a unit with a top and a base
  // (two contacts, one label) moved every solid one slot (a closed cube's cells under no label, or under the next solid's name).
  // TASKS.csv #4696 — a name is one unit: a solid named like a unit (or like an earlier solid) takes that label's id, so the counts (by
  // label) and unitShell (by id) agree; two labels of one name merged in the counts (64) while the shell took one id (56)
  const labels = [aboveTops, ...units];
  const solidId = solids.map((m) => { let k = labels.indexOf(m.name); if (k < 0) { labels.push(m.name); k = labels.length - 1; } return k + 1; });
  const ids = new (labels.length < 255 ? Uint8Array : Uint16Array)(nx * ny * nz);
  for (let i = 0; i < nx; i++) {
    const x = xmin + (i + 0.5) * dx;
    for (let j = 0; j < ny; j++) {
      const y = ymin + (j + 0.5) * dy, col = i * ny + j;
      const g = ground ? ground(x, y) : NaN;
      // #4123 — the unit above the tops only where a top crosses this column (elsewhere nothing says where it ends) and the ground is known
      const noTopUnit = !aboveTops || g !== g || !topZ.some((zs) => zs[col] === zs[col]);
      for (let k = 0; k < nz; k++) {
        const z = zmin + (k + 0.5) * dz, at = i * ny * nz + j * nz + k;
        if (g === g && z > g) { ids[at] = 0; continue; } // above the terrain: outside the model
        let id = 1; // above every top (not modelled)
        let sa = -1, noCover = false;
        for (let s = tops.length - 1; s >= 0; s--) if (under(s, col, z)) { sa = s; break; } // #5242
        if (sa >= 0 && !isBase[sa]) id = uid[sa];
        else if (anyBase) {
          // #830 — under a lower contact (or under nothing): another unit's top at or below that base, else the unit whose
          // base is the nearest contact below
          let s2 = -1;
          if (sa >= 0) { const hb = topZ[sa][col]; for (let s = tops.length - 1; s >= 0; s--) { const h = topZ[s][col]; if (!isBase[s] && unitOf[s] !== unitOf[sa] && h === h && h > z && h <= hb + tol) { s2 = s; break; } } }
          if (s2 >= 0) id = uid[s2];
          else {
            let hb = -Infinity, sb = -1;
            for (let s = 0; s < tops.length; s++) { const h = topZ[s][col]; if (h === h && h <= z && (h > hb + tol || (isBase[s] && h >= hb - tol))) { hb = Math.max(h, hb); sb = s; } } // a base and a top on one contact: the base (the unit above it sits on it)
            // TASKS.csv #858 — but not when that unit's OWN top also lies below the cell (a unit thinner than half a cell
            // has its base and top within the coincidence tolerance): the cell is above the unit, not in it
            const ownTopBelow = sb >= 0 && isBase[sb] && tops.some((_, s) => { const h = topZ[s][col]; return !isBase[s] && unitOf[s] === unitOf[sb] && h === h && h <= z && h >= topZ[sb][col] - tol; });
            if (sb >= 0 && isBase[sb] && !ownTopBelow) id = uid[sb];
          }
          if (coverS >= 0 && sa < 0 && topZ[coverS][col] === topZ[coverS][col]) { if (g === g) id = uid[coverS]; else { id = 1; noCover = true; } } // #5498: the ground unknown: nothing said, as #4123
        }
        let inSolid = false; // #4696 — a solid named like the unit above the tops (id 1) is kept where that unit is not
        for (let s = 0; s < solids.length; s++) {
          const l = solidHits[s].get(col);
          if (!l) continue;
          let above = 0;
          for (let q = l.length - 1; q >= 0 && l[q] > z; q--) above++;
          if (above % 2 === 1) { id = solidId[s]; inSolid = true; }
        }
        ids[at] = id === 1 && ((aboveTops && noTopUnit) || noCover) && !inSolid ? 0 : id; // #4123: not the unit above here, and not 'unmodelled' under its label
      }
    }
  }
  // TASKS.csv #860 — contacts that contradict their order, per column: a unit's base above its own top (negative
  // thickness), or a top lower in the stack lying above one higher in it (crossing tops). Coded as the rules say, but
  // counted so the notice can say where the result cannot be trusted.
  const inverted = { baseAboveTop: 0, crossingTops: 0, columns: ncol };
  for (let col = 0; col < ncol; col++) {
    let bad = false, cross = false;
    for (let s = 0; s < tops.length && !bad; s++) {
      if (!isBase[s]) continue;
      const hb = drawnZ[s][col];
      if (hb !== hb) continue;
      for (let t = 0; t < tops.length; t++) { const ht = drawnZ[t][col]; if (t !== s && !isBase[t] && unitOf[t] === unitOf[s] && ht === ht && hb > ht + tol) { bad = true; break; } }
    }
    let higher = Infinity;
    // #5242 — where a top folds back its highest crossing is not where it lies: there the tops cross when a cell is under an older
    // top and not under a younger one (counted from each block's centre). Elsewhere, as before.
    if (folds.some((f) => f && f.irregular.has(col))) {
      const drawn = tops.map((_, s) => !isBase[s] && drawnZ[s][col] === drawnZ[s][col]);
      for (let k = 0; k < nz && !cross; k++) {
        const z = zmin + (k + 0.5) * dz;
        let younger = false; // a younger top this cell is not under
        for (let s = 0; s < tops.length && !cross; s++) {
          if (!drawn[s]) continue;
          if (!under(s, col, z)) younger = true;
          else if (younger) cross = true;
        }
      }
    } else for (let s = 0; s < tops.length && !cross; s++) {
      if (isBase[s]) continue;
      const h = drawnZ[s][col];
      if (h !== h) continue;
      if (h > higher + tol) cross = true;
      higher = Math.min(higher, h);
    }
    if (bad) inverted.baseAboveTop++;
    if (cross) inverted.crossingTops++;
  }
  const counts = {};
  for (let at = 0; at < ids.length; at++) { const l = ids[at] ? labels[ids[at] - 1] : undefined; if (l) counts[l] = (counts[l] || 0) + 1; }
  return { block: { extent: [xmin, xmax, ymin, ymax, zmin, zmax], resolution: [nx, ny, nz], ids, labels }, counts, notExtended, coverage, cellVolume: dx * dy * dz, inverted };
}

// TASKS.csv #5242 — the floor (z) of the model box one stack run solved in, when every surface given comes from that run; else null.
// Its tops reach down to that floor, so a block box that stops higher (the lowest top less a quarter of the stack's height: -92 m
// against the run's -229 m on the folded synthetic stack) leaves out what the run modelled under it.
export function runBoxFloor(surfaces) {
  const runs = new Set(), floors = new Set();
  for (const s of surfaces || []) {
    const p = s?.params, e = p?.extent, o = p?.extentOrigin;
    if (!p?.runId || !Array.isArray(e) || !Array.isArray(o) || !Number.isFinite(e[4]) || !Number.isFinite(o[2])) return null;
    runs.add(p.runId); floors.add(e[4] + o[2]);
  }
  return runs.size === 1 && floors.size === 1 ? [...floors][0] : null;
}

// A cell size giving about `target` cells in the box, rounded to 1 / 2 / 2.5 / 5 x 10^n metres
// TASKS.csv #2762 (split from #2429) — a closed solid's mean thickness, 2 × volume / surface area (exact for a thin flat sheet, whose
// area is twice its face): a 15.6 Mm³ sheet opened at 20 m blocks, three layers across it. -> metres, or null for an open / empty mesh
export function solidThickness(positions, indices) {
  let v6 = 0, area2 = 0;
  for (let t = 0; t < (indices?.length || 0); t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3, P = positions;
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b] - ax, by = P[b + 1] - ay, bz = P[b + 2] - az, cx = P[c] - ax, cy = P[c + 1] - ay, cz = P[c + 2] - az;
    const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
    area2 += Math.hypot(nx, ny, nz);
    v6 += ax * nx + ay * ny + az * nz;
  }
  const area = area2 / 2, vol = Math.abs(v6) / 6;
  return area > 0 && vol > 0 ? (2 * vol) / area : null;
}
// the round block size (the suggestCellSize steps) at or under a third of a thickness: three blocks across the solid
export function cellAcross(thickness, across = 3) {
  const raw = thickness / across;
  if (!(raw > 0)) return null;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [...[1, 2, 2.5, 5, 10].map((m) => m * p)].reverse().find((v) => v <= raw) || p;
}
// TASKS.csv #5527 — how thick each unit between the contacts is: the median, over a grid of columns, of the height from its top to the next contact below
// (a cover: from the ground to its base), where it is there at all. tops: in stack order, youngest first, as surfacesToBlock takes them.
// -> [{ unit, m }], thinnest first; the lowest unit has no contact below it and is left out
export function unitThickness({ tops = [], extent, ground = null, coverUnit = null, n = 60 }) {
  const [xmin, xmax, ymin, ymax] = extent, dx = (xmax - xmin) / n, dy = (ymax - ymin) / n, by = new Map();
  if (!(dx > 0) || !(dy > 0)) return [];
  const zs = tops.map((m) => { const z = new Float64Array(n * n).fill(NaN); columnHits(m, xmin, ymin, dx, dy, n, n, (col, h) => { if (!(h <= z[col])) z[col] = h; }); return z; });
  const add = (unit, t) => { if (t > 0.01) { const l = by.get(unit); if (l) l.push(t); else by.set(unit, [t]); } };
  for (let c = 0; c < n * n; c++) tops.forEach((m, s) => {
    const z = zs[s][c]; if (z !== z) return;
    if (m.role === "base") { if ((m.unit || m.name) === coverUnit && ground) { const g = ground(xmin + (Math.floor(c / n) + 0.5) * dx, ymin + ((c % n) + 0.5) * dy); if (g === g) add(coverUnit, g - z); } return; }
    let b = -Infinity; for (let u = s + 1; u < tops.length; u++) if (zs[u][c] <= z && zs[u][c] > b) b = zs[u][c]; // the next contact below it, whichever it is
    if (b > -Infinity) add(m.unit || m.name, z - b);
  });
  return [...by].map(([unit, l]) => { l.sort((a, b) => a - b); return { unit, m: l[l.length >> 1] }; }).sort((a, b) => a.m - b.m);
}
// TASKS.csv #5527 — the block height a build starts with: 20 m cubes made 0.7-2.6 m coal seams a few scattered patches 20 m thick. A third of the thinnest
// unit (cellAcross), as far as `most` blocks go; the block size (cubes, as before) where no unit is that thin. A block no higher than a unit is thick
// leaves no gap in it; the panel names the units still thinner than the blocks. -> metres, or null for cubes
export const LIGHT_BLOCKS = 300_000; // past it a block model is slow to add (#891)
export function suggestCellHeight(extent, cell, thickness, most = LIGHT_BLOCKS) {
  const thin = thickness[0]?.m, want = thin > 0 ? cellAcross(thin) : null, H = extent[5] - extent[4];
  if (!want || !(want < cell) || !(H > 0)) return null;
  const cols = Math.round((extent[1] - extent[0]) / cell) * Math.round((extent[3] - extent[2]) / cell);
  let z = want; while (z < cell && cols * Math.round(H / z) > most) { const p = 10 ** Math.floor(Math.log10(z * 1.0001)); z = [1, 2, 2.5, 5, 10].map((m) => +(m * p).toPrecision(3)).find((v) => v > z * 1.0001); }
  return z < cell ? z : null;
}
export function suggestCellSize(extent, target = 250_000) {
  const [xmin, xmax, ymin, ymax, zmin, zmax] = extent;
  const raw = Math.cbrt(((xmax - xmin) * (ymax - ymin) * (zmax - zmin)) / target);
  if (!(raw > 0)) return 10;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= raw) || 10 * p;
}

// TASKS.csv #5259 (study #5256) — the role a surface starts with in 'Build the blocks'. A hidden surface starts as 'Not used': the hidden
// reference meshes and the earlier stack runs (hidden by #5253) went into the block as unit tops, so the build now starts from what the
// last model shows. contact: 'lower' | 'upper' for an explicit surface's contact, else null. Pure.
// TASKS.csv #5498 — the base of a cover (overburden_base, Cover and weathering's surface) starts as a unit's base: as a top, the rock under a
// laterite became the unit 'Base of LAT' (about 40 Mm3 for a true 5.4) and the laterite itself was left out.
export function defaultSolidRole({ type, closed = false, contact = null, notATop = false, hidden = false }) {
  if (type === "unit_volume" || hidden) return "none"; // unit volumes are this tool's own output
  if (closed) return "solid";
  if (contact) return contact === "lower" ? "base" : "top";
  if (type === "overburden_base") return "base";
  return notATop ? "none" : "top";
}
// TASKS.csv #5498 — what an OPEN surface of these types is never the top of: a wall or a body with no inside (#804, #1544), an excavation or
// design, the ground itself, and a frozen version of an explicit surface (its live one is the contact). notATop, with SOLID_SURFACE_TYPES.
// Designs (DESIGN_TYPES) also start as Not used when CLOSED: an excavation, a dump or an opening is not rock, and as a solid it took the place of
// the units inside it. A role set by hand still makes any of them a solid.
const DESIGN_TYPES = new Set(["pit_shell", "pit_design", "design_solid", "stope", "dump", "development"]);
const NOT_A_CONTACT = new Set([...DESIGN_TYPES, "fault", "vein_hangingwall", "vein_footwall", "dyke", "breccia_body", "alteration_envelope", "mineralization_envelope",
  "clipped_solid", "boolean_solid", "merged_ground", "explicit_surface_kept"]);
const bareUnit = (name) => String(name || "").replace(/^(top|base) of\s+/i, "");
// surface: a Generated-surfaces entry; surfaces: the whole list (a trimmed copy is what it was trimmed from); defs: the explicit surfaces;
// closed: its mesh closes; solidTypes: SOLID_SURFACE_TYPES -> { role, unit (the unit it bounds), baseUnit, cover (the base of ground cover: its
// unit reaches the ground), def }. An imported open surface has no role by default (#804) but, set by hand, bounds the X of 'Base of X'.
export function surfaceStart(surface, { surfaces = [], defs = [], closed = false, solidTypes = new Set() } = {}) {
  let s = surface;
  for (let k = 0; k < 20 && s.type === "trimmed_surface"; k++) { // its source deleted: what the copy's own record says
    const q = s.params || {}, from = surfaces.find((o) => o.id === q.sourceId) || (q.source ? { type: q.sourceType || "other", name: q.source } : null);
    if (!from || from === s) break;
    s = from;
  }
  const def = defs.find((x) => x.surfaceId === s.id) || null; // #830 — an explicit surface knows its unit and contact
  const unit = def ? layerLabel(def) : bareUnit(s.name), lower = def ? contactOf(def) === "lower" : s.type === "overburden_base" || /^base of\s/i.test(s.name || "");
  // TASKS.csv #1544 (review #1497, Lawyers) — a structural surface ('Structure: Vn1a') is not a unit top either
  const notATop = NOT_A_CONTACT.has(s.type) || solidTypes.has(s.type) || /^structure:/i.test(s.name || "");
  if (DESIGN_TYPES.has(s.type)) return { role: "none", unit, baseUnit: unit, cover: false, def: null };
  const role = defaultSolidRole({ type: closed ? surface.type : s.type, closed, contact: def || (lower && !notATop) ? (lower ? "lower" : "upper") : null, hidden: surface.visible === false /* #5259 */, notATop });
  return { role, unit, baseUnit: def ? unitOf(def) : unit, cover: s.type === "overburden_base" || (!!def && lower && def.shape === "ground"), def };
}

// TASKS.csv #5231 — the Result panel's block settings apply when its 'Build the blocks' runs; 'Add unit volumes' and 'Add as block model' use the
// last model as it is. A block height typed and never built looked applied (the same 64,220 blocks). Pending: something was typed and the panel
// has not built with these settings. now / built: { cell, cellZ, base, extend, cutGround }; built null before this panel's first build.
export function blockSettingsPending(now, built, typed) {
  if (!typed) return false;
  if (!built) return true;
  return ["cell", "cellZ", "base", "extend", "cutGround"].some((k) => (now[k] ?? null) !== (built[k] ?? null));
}
