// TASKS.csv #1879 — STOPE OUTLINES BY LEVEL: the underground counterpart of the pit shell for a high-grade body. For each level
// slab the block model is seen in plan: every column's grade over the slab (block overlaps weighted); columns at or above the
// cut-off are the candidate ore; a morphological OPENING (erode then dilate by a k x k square, k the minimum width in columns) drops
// anything thinner than a machine can mine; a dilution skin dilates what is left, the added columns carrying the model's grade
// there (or none); each connected patch longer than the minimum length is a stope: its outline is the exact boundary of its
// columns' squares (holes inside a patch are filled and counted), extruded over the slab into a closed solid.
// Outlines, not a stope optimizer: no geotechnical, access, sequencing or shape-regularity check. Pure: no three.js, no React.
import { extrudeString } from "./stringSolids.js";
import { meshVolume } from "./unitVolumes.js"; // #1953
import { oneHoleBlock } from "./pitShell.js"; // TASKS.csv #3794 — the support of the ore, as Pit shell reads it
import { arrMin, arrMax } from "./arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array

const fin = Number.isFinite;

// TASKS.csv #4888 — the columns of the level plans: the median block size, from the lowest block edge. x0 / y0: the first column's centre
export function columnGrid(cells) {
  const ok = (cells || []).filter((c) => fin(c.x) && fin(c.y) && c.dx > 0 && c.dy > 0);
  const med = (k) => ok.map((c) => c[k]).sort((a, b) => a - b)[ok.length >> 1];
  const dx = med("dx"), dy = med("dy");
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  for (const c of ok) { if (c.x - c.dx / 2 < X0) X0 = c.x - c.dx / 2; if (c.x + c.dx / 2 > X1) X1 = c.x + c.dx / 2; if (c.y - c.dy / 2 < Y0) Y0 = c.y - c.dy / 2; if (c.y + c.dy / 2 > Y1) Y1 = c.y + c.dy / 2; }
  return { dx, dy, x0: X0 + dx / 2, y0: Y0 + dy / 2, nx: Math.max(1, Math.ceil((X1 - X0) / dx - 1e-6)), ny: Math.max(1, Math.ceil((Y1 - Y0) / dy - 1e-6)) };
}

// model: { cells: [{ x, y, z, dx, dy, dz, value, coverage }] }; opts: cutoff, levelH, zMin / zMax (level floors run from zMin by levelH up
// to zMax), minWidth, minLength, skin, density (t / m3). -> { levels: [{ rl, stopes: [{ outline: [[x, y, z]], positions, indices, volume,
// tonnes, metalU, grade, oreTonnes, oreGrade, columns, holesFilled }], tonnes, oreTonnes, grade }], totals, cell: [dx, dy], grid: [nx, ny],
// widthCols / skinCols (the whole columns the width and skin rounded to, #1885; widthM / skinM: those in metres, [east-west, north-south]), blockH (the median block height), oreColumns (columns at
// or above the cut-off over all levels), unbuilt (outlines whose solid could not be made, #1884) }; { failed: "range" } when zMin >= zMax
// TASKS.csv #1953 (Vulcan review) — dipDeg / dipDirDeg: the stope framework follows a DIPPING vein. The blocks are sheared so the
// vein stands vertical (a block at height z above the base moves (z - base) / tan(dip) towards the dip direction), the columns
// are taken in that frame, and each outline and solid is sheared back: the bottom ring at its level, the top ring at the level's
// top, so a stope is a prism leaning with the dip. The width and skin typed are measured ACROSS the vein: on the ground they are
// that / sin(dip). Without a dip everything is as before (vertical columns).
// TASKS.csv #1964 — ceilingAt(x, y) -> z | NaN (lib/pitCeiling.js: a pit shell or design read as a height field) and pillar (m):
// stopes start below the pit, column by column. A column is open on a level only where the whole slab, plus the pillar, lies
// under the pit's surface above it (checked at the top of a vertical column, and all along a leaning one, #4892);
// NaN (the pit's mesh does not reach there) leaves the column open, and so does a surface at or above the top of the column's
// blocks: the pit mines nothing there (a shell's unmined columns sit at the ground), so no pillar is kept under the ground. Ore columns shut this way are counted (pitShut), and so are the
// skin columns the pit takes, so no stope reaches into the pit's volume.
export function stopeOutlines(model, { cutoff, levelH, zMin = null, zMax = null, minWidth = 0, minLength = 0, skin = 0, density = 1, dipDeg = null, dipDirDeg = null, ceilingAt = null, pillar = 0, groundAt = null, crown = 0, onLevel = null } = {}) { // onLevel(k, n): #2279, the worker's progress
  const cells0 = (model?.cells || []).filter((c) => fin(c.x) && fin(c.y) && fin(c.z) && c.dx > 0 && c.dy > 0 && c.dz > 0);
  if (!cells0.length || !(levelH > 0) || !fin(cutoff)) return null;
  const evidence = cells0.some((c) => c.nHoles > 0 || fin(c.holeShare) || c.support || c.beyond); // #4886 — a model with none of them has no shares to say, not 0 %
  const dipping = fin(dipDeg) && dipDeg > 0 && dipDeg < 90 && fin(dipDirDeg);
  const sinD = dipping ? Math.sin((dipDeg * Math.PI) / 180) : 1, cotD = dipping ? 1 / Math.tan((dipDeg * Math.PI) / 180) : 0;
  const ux = dipping ? Math.sin((dipDirDeg * Math.PI) / 180) : 0, uy = dipping ? Math.cos((dipDirDeg * Math.PI) / 180) : 0; // the dip direction in plan
  let zBase = Infinity; for (const c of cells0) if (c.z - c.dz / 2 < zBase) zBase = c.z - c.dz / 2;
  const shift = (z) => (z - zBase) * cotD; // how far up-dip the vein has moved at height z above the base
  const cells = dipping ? cells0.map((c) => ({ ...c, x: c.x + shift(c.z) * ux, y: c.y + shift(c.z) * uy })) : cells0;
  const unshear = ([x, y], z) => [x - shift(z) * ux, y - shift(z) * uy];
  if (dipping) { minWidth = minWidth / sinD; skin = skin / sinD; } // typed across the vein, applied on the ground
  const med = (k) => cells.map((c) => c[k]).sort((a, b) => a - b)[cells.length >> 1];
  const grid = columnGrid(cells), { dx, dy } = grid;
  let zLo = Infinity, zHi = -Infinity;
  for (const c of cells) { if (c.z - c.dz / 2 < zLo) zLo = c.z - c.dz / 2; if (c.z + c.dz / 2 > zHi) zHi = c.z + c.dz / 2; }
  const padX = Math.ceil(Math.max(0, skin) / dx) + 1, padY = Math.ceil(Math.max(0, skin) / dy) + 1;
  const gx0 = grid.x0 - padX * dx, gy0 = grid.y0 - padY * dy; // the first column centre
  const nx = grid.nx + 2 * padX, ny = grid.ny + 2 * padY, N = nx * ny;
  if (N > 4_000_000) return { failed: "too-many-columns", columns: N };
  // TASKS.csv #4888 — each block goes to the columns it lies over, by the share of the column it covers: a wide parent block and narrow
  // sub-blocks keep their own tonnes and metal (each used to weigh the median block). Block n: entries start[n] to start[n + 1]
  const start = new Int32Array(cells.length + 1), atQ = [], atF = [];
  const spans = (mid, size, g0, step, count) => { const lo = (mid - size / 2 - g0) / step + 0.5, hi = (mid + size / 2 - g0) / step + 0.5, out = []; for (let i = Math.max(0, Math.floor(lo + 1e-6)); i < Math.min(count, Math.ceil(hi - 1e-6)); i++) { const f = Math.min(hi, i + 1) - Math.max(lo, i); if (f > 1e-6) out.push(i, f > 1 - 1e-6 ? 1 : f); } return out; };
  for (let n = 0; n < cells.length; n++) {
    const c = cells[n], I = spans(c.x, c.dx, gx0, dx, nx), J = spans(c.y, c.dy, gy0, dy, ny);
    for (let b = 0; b < J.length; b += 2) for (let a = 0; a < I.length; a += 2) { atQ.push(J[b] * nx + I[a]); atF.push(I[a + 1] * J[b + 1]); }
    start[n + 1] = atQ.length;
    if (atQ.length > 20_000_000) return { failed: "too-many-columns", columns: atQ.length };
  }
  // #1919 — a blank From RL starts at the model's base, so a level interval equal to the block height puts each slab on one block
  const from = fin(zMin) ? zMin : zLo, to = fin(zMax) ? zMax : zHi;
  if (!(to > from)) return { failed: "range", from, to }; // #1893
  // the opening's element is a kx x ky block of columns, the minimum width in whole columns each way (a 20 m zone on 10 m columns is two
  // wide and survives a 15 m minimum; a one-column stringer does not); the skin grows rx columns east-west and ry north-south. Each
  // direction by its own column size: the smaller one counted both ways on 4 x 1 m columns (#4895)
  const kx = Math.max(1, Math.ceil(minWidth / dx - 1e-9)), ky = Math.max(1, Math.ceil(minWidth / dy - 1e-9));
  const rx = Math.max(0, Math.round(skin / dx)), ry = Math.max(0, Math.round(skin / dy));
  const area = dx * dy, levels = [];
  const totals = { tonnes: 0, metalU: 0, oreTonnes: 0, oreMetalU: 0, stopes: 0 };
  // TASKS.csv #3084 — other grades of the same blocks (c.also, joined by centre: lib/pitShell.js joinAlso), over each stope's tonnes that have one
  const nAlso = (model?.cells || []).find((c) => Array.isArray(c?.also))?.also.length || 0;
  const totAM = new Float64Array(nAlso), totAT = new Float64Array(nAlso);
  let oreColumns = 0, unbuilt = 0, pitShut = 0, pitSkin = 0, groundShut = 0, groundSkin = 0; // #1964; ground: #2438
  const pil = fin(pillar) && pillar > 0 ? pillar : 0;
  const colTop = new Float64Array(ceilingAt ? N : 0).fill(-Infinity); // #1964 — the top of each column's blocks
  if (ceilingAt) for (let n = 0; n < cells.length; n++) { const top_ = cells[n].z + cells[n].dz / 2; for (let e = start[n]; e < start[n + 1]; e++) if (top_ > colTop[atQ[e]]) colTop[atQ[e]] = top_; }
  for (let q = 0; q < colTop.length; q++) if (colTop[q] === -Infinity) colTop[q] = zHi; // #4890 — a skin column with no block of its own: taken as reaching the model's top, or no pit could ever shut it
  // TASKS.csv #4892 — a leaning stope is checked along its whole height, not only where its two rings stand: every half column in plan
  const sweep = (rl, top) => { if (!dipping) return [top]; const n = Math.min(400, Math.max(1, Math.ceil(((top - rl) * cotD) / (Math.min(dx, dy) / 2) - 1e-9))); return Array.from({ length: n + 1 }, (_, i) => rl + ((top - rl) * i) / n); };
  const openUnder = (q, zs, top) => { // #1964 — the slab and the pillar below the pit's surface
    const j = Math.floor(q / nx), i = q - j * nx, sx = gx0 + i * dx, sy = gy0 + j * dy;
    for (const z of zs) { const [x, y] = unshear([sx, sy], z), c = ceilingAt(x, y); if (fin(c) && c < colTop[q] - 1e-6 && c < top + pil - 1e-9) return false; }
    return true;
  };
  // TASKS.csv #2438 (review #2325, WA uranium) — groundAt(x, y) -> z | NaN (the terrain or the collar surface the pit tools use) and crown (m):
  // no stope reaches above the ground less the crown, anywhere along a leaning stope (#4892); NaN (no ground known there) leaves the column open
  const cr = fin(crown) && crown > 0 ? crown : 0;
  const openGround = (q, zs, top) => {
    const j = Math.floor(q / nx), i = q - j * nx, sx = gx0 + i * dx, sy = gy0 + j * dy;
    for (const z of zs) { const [x, y] = unshear([sx, sy], z), g = groundAt(x, y); if (fin(g) && top + cr > g + 1e-9) return false; }
    return true;
  };
  const rect = (i0, i1, j0, j1) => { const o = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) o.push([i, j]); return o; };
  const dE = rect(0, kx - 1, 0, ky - 1), dS = rect(-rx, rx, -ry, ry);
  const inside = (mask, i, j) => i >= 0 && i < nx && j >= 0 && j < ny && mask[j * nx + i];
  const erode = (mask, offsets) => { const out = new Uint8Array(N); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let keep = 1; for (const [a, b] of offsets) if (!inside(mask, i + a, j + b)) { keep = 0; break; } out[j * nx + i] = keep; } return out; };
  const dilate = (mask, offsets) => { const out = new Uint8Array(N); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!mask[j * nx + i]) continue; for (const [a, b] of offsets) { const ii = i + a, jj = j + b; if (ii >= 0 && ii < nx && jj >= 0 && jj < ny) out[jj * nx + ii] = 1; } } return out; };
  const nLevels = Math.max(1, Math.ceil((to - from - 1e-9) / levelH)); let levelNo = 0; // #2279
  for (let rl = from; rl < to - 1e-9; rl += levelH) {
    onLevel?.(++levelNo, nLevels);
    const top = Math.min(rl + levelH, to);
    const t = new Float64Array(N), m = new Float64Array(N), cover = new Float64Array(N), low = new Float64Array(N).fill(Infinity), high = new Float64Array(N).fill(-Infinity) /* #6137 — the column's lowest and highest block */; // cover: the slab height the blocks fill (#1919)
    // TASKS.csv #2107 (review #2013, Woodjam) — the tonnes and metal of the BLOCKS at or above the cut-off, per column: 'Ore above
    // cut-off' used to sum whole ore columns (a column whose mean passed brought its 2,805 ppm blocks along at a 3,000 ppm cut-off),
    // so with no skin it equalled the diluted tonnes and dilution read 0 %
    const tA = new Float64Array(N), mA = new Float64Array(N);
    const tH = new Float64Array(N), tX = new Float64Array(N), tB = new Float64Array(N); // #3794 — the ore tonnes resting on one hole / classed extrapolated / beyond the samples
    const aM = Array.from({ length: nAlso }, () => new Float64Array(N)), aT = Array.from({ length: nAlso }, () => new Float64Array(N)); // #3084
    for (let n = 0; n < cells.length; n++) {
      const c = cells[n], h = Math.min(c.z + c.dz / 2, top) - Math.max(c.z - c.dz / 2, rl);
      if (h <= 0) continue;
      for (let e = start[n]; e < start[n + 1]; e++) { // #4888
        const q = atQ[e], share = atF[e] * (fin(c.coverage) ? c.coverage : 1), tt = h * area * share * (c.density > 0 ? c.density : density) /* #5762 — the block's own, where lib/blockDensity.js left it */; // the uncovered part of a block is rock with no block: #4889
        t[q] += tt; if (fin(c.value)) m[q] += tt * c.value; cover[q] += h * share; { const v = fin(c.value) ? c.value : 0; if (v < low[q]) low[q] = v; if (v > high[q]) high[q] = v; }
        if (fin(c.value) && c.value >= cutoff) { tA[q] += tt; mA[q] += tt * c.value; if (oneHoleBlock(c)) tH[q] += tt; if (c.support === "extrapolated" || c.support === "unsupported") tX[q] += tt; if (c.beyond === "above" || c.beyond === "below") tB[q] += tt; } // #2107; #3794
        for (let k = 0; k < nAlso; k++) { const g = c.also?.[k]; if (fin(g)) { aM[k][q] += tt * g; aT[k][q] += tt; } } // #3084
      }
    }
    let mask = new Uint8Array(N);
    const slabH = top - rl;
    for (let q = 0; q < N; q++) if (t[q] > 0 && Math.min(high[q], Math.max(low[q], m[q] / t[q])) /* a mean of its blocks: #6137 */ >= cutoff && cover[q] >= 0.5 * slabH - 1e-9) { mask[q] = 1; oreColumns++; } // half the slab at least (#1919)
    let shut = null; // shut(q) -> 0 open, 1 the pit's, 2 above the ground; worked out once, for the columns asked about
    if (ceilingAt || groundAt) { // #1964; the ground (2): #2438
      const zs = sweep(rl, top), known = new Int8Array(N).fill(-1);
      shut = (q) => (known[q] >= 0 ? known[q] : (known[q] = ceilingAt && !openUnder(q, zs, top) ? 1 : groundAt && !openGround(q, zs, top) ? 2 : 0));
      for (let q = 0; q < N; q++) if (mask[q] && shut(q)) { mask[q] = 0; if (shut(q) === 1) pitShut++; else groundShut++; }
    }
    if (kx > 1 || ky > 1) mask = dilate(erode(mask, dE), dE); // opening: nothing thinner than the minimum width survives
    if (rx || ry) mask = dilate(mask, dS); // the skin
    if (shut) for (let q = 0; q < N; q++) if (mask[q] && shut(q)) { mask[q] = 0; if (shut(q) === 1) pitSkin++; else groundSkin++; } // #1964 — no skin inside the pit (or above the ground, #2438) either
    // connected patches (4-neighbours)
    const label = new Int32Array(N).fill(-1);
    const patches = [];
    for (let s = 0; s < N; s++) {
      if (!mask[s] || label[s] >= 0) continue;
      const id = patches.length, stack = [s], members = [];
      label[s] = id;
      while (stack.length) {
        const q = stack.pop(); members.push(q);
        const j = Math.floor(q / nx), i = q - j * nx;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || ii >= nx || jj < 0 || jj >= ny) continue; const p = jj * nx + ii; if (mask[p] && label[p] < 0) { label[p] = id; stack.push(p); } }
      }
      patches.push(members);
    }
    const stopes = [];
    for (const patch of fillHoles(patches, shut, nx)) {
      if (!patch) continue; // inside another patch's hole: part of that stope (#4887)
      const { members, added: filled } = patch;
      let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity, tonnes = 0, metalU = 0, oreT = 0, oreM = 0, unestT = 0, thinT = 0, extrapT = 0, beyondT = 0;
      const sAM = new Float64Array(nAlso), sAT = new Float64Array(nAlso); // #3084
      for (const q of members) {
        const j = Math.floor(q / nx), i = q - j * nx;
        if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
        // a column of the skin with no block in this slab: rock of unknown grade, counted at the density with no metal
        // TASKS.csv #2118 (review #2013, Woodjam) — and so is the part of ANY column the model has no block for (a block missing inside the
        // outline): Stope 811 m #1 was 28,000 m3 but 71,010 t (27 of 28 blocks), not 73,640 t at 2.63
        const miss = Math.max(0, (top - rl) - cover[q]) * area * density, tt = t[q] + miss;
        unestT += miss; tonnes += tt; metalU += m[q]; oreT += tA[q]; oreM += mA[q]; thinT += tH[q]; extrapT += tX[q]; beyondT += tB[q]; // #2107; #3794 — the blocks at or above the cut-off, wherever they sit in the stope
        for (let k = 0; k < nAlso; k++) { sAM[k] += aM[k][q]; sAT[k] += aT[k][q]; } // #3084
      }
      const extent = Math.max((i1 - i0 + 1) * dx, (j1 - j0 + 1) * dy);
      if (extent < minLength) continue;
      const loops = boundaryLoops(members, nx, gx0, gy0, dx, dy);
      if (!loops.length) continue;
      const outer = loops.reduce((a, b) => (Math.abs(b.area) > Math.abs(a.area) ? b : a));
      const outline = outer.points.map((p) => [...unshear(p, rl), rl]); // the bottom ring, back in the ground frame (#1953)
      // #4896 — the bounds hold both rings of a leaning stope
      const lean = shift(top) - shift(rl), xs = outline.flatMap((p) => [p[0], p[0] - lean * ux]), ys = outline.flatMap((p) => [p[1], p[1] - lean * uy]);
      const bounds = [arrMin(xs), arrMax(xs), arrMin(ys), arrMax(ys)];
      // #4887 — what is still a hole (the pit or the ground has it) stays out of the solid and is kept as an inner outline
      const inner = loops.filter((x) => x !== outer), holes = inner.map((x) => x.points.map((p) => [...unshear(p, rl), rl]));
      const before = filled ? boundaryLoops(patch.own, nx, gx0, gy0, dx, dy).length - 1 : inner.length;
      // #1884 — an outline the ear clipper refuses keeps its tonnes and outline without a solid, and the run goes on
      let solid = null;
      try {
        solid = holes.length ? columnSolid(members, nx, gx0, gy0, dx, dy, (p, top_) => unshear(p, top_ ? top : rl), rl, top) : extrudeString(outline, rl, top);
        if (solid && dipping && !holes.length) { // #1953 — the top ring leans with the dip: the extrusion lists the bottom ring first, then the top
          const n = outline.length, d = shift(top) - shift(rl), P = solid.positions;
          for (let i = 0; i < n; i++) { P[3 * (n + i)] -= d * ux; P[3 * (n + i) + 1] -= d * uy; }
          solid.volume = Math.abs(meshVolume(P, solid.indices));
        }
      } catch { solid = null; }
      if (!solid) unbuilt++;
      for (let k = 0; k < nAlso; k++) { totAM[k] += sAM[k]; totAT[k] += sAT[k]; } // #3084
      stopes.push({ thinT, extrapT, beyondT /* #3794 */, alsoGrades: Array.from(sAT, (t, k) => (t > 0 ? sAM[k] / t : null)), alsoM: Array.from(sAM), alsoT: Array.from(sAT) /* #3084 */, unestimatedTonnes: unestT /* #2118 */, outline, positions: solid?.positions || null, indices: solid?.indices || null, volume: solid?.volume ?? null, tonnes, metalU, grade: tonnes > 0 ? metalU / tonnes : null, oreTonnes: oreT, oreGrade: oreT > 0 ? oreM / oreT : null, columns: members.length, bounds, holes, holesFilled: filled ? Math.max(1, before - inner.length) : 0 });
      totals.unestimatedTonnes = (totals.unestimatedTonnes || 0) + unestT; // #2118
      totals.thinT = (totals.thinT || 0) + thinT; totals.extrapT = (totals.extrapT || 0) + extrapT; totals.beyondT = (totals.beyondT || 0) + beyondT; // #3794
      totals.tonnes += tonnes; totals.metalU += metalU; totals.oreTonnes += oreT; totals.oreMetalU += oreM; totals.stopes++;
    }
    const lt = stopes.reduce((a, s) => a + s.tonnes, 0), lm = stopes.reduce((a, s) => a + s.metalU, 0), lo = stopes.reduce((a, s) => a + s.oreTonnes, 0), lom = stopes.reduce((a, s) => a + (s.oreGrade == null ? 0 : s.oreGrade * s.oreTonnes), 0);
    levels.push({ rl, top, stopes, tonnes: lt, metalU: lm, oreMetalU: stopes.reduce((a, s) => a + (s.oreGrade == null ? 0 : s.oreGrade * s.oreTonnes), 0) /* #3795 */, grade: lt > 0 ? lm / lt : null, oreTonnes: lo, oreGrade: lo > 0 ? lom / lo : null, alsoGrades: Array.from({ length: nAlso }, (_, k) => { let am = 0, at = 0; for (const st of stopes) { am += st.alsoM[k]; at += st.alsoT[k]; } return at > 0 ? am / at : null; }) /* #3084 */ });
  }
  totals.grade = totals.tonnes > 0 ? totals.metalU / totals.tonnes : null;
  totals.alsoGrades = Array.from(totAT, (t, k) => (t > 0 ? totAM[k] / t : null)); // #3084
  totals.oreGrade = totals.oreTonnes > 0 ? totals.oreMetalU / totals.oreTonnes : null;
  totals.dilutionPct = totals.oreTonnes > 0 ? ((totals.tonnes - totals.oreTonnes) / totals.oreTonnes) * 100 : null;
  return { levels, totals, evidence, cell: [dx, dy], grid: [nx, ny], from, to, widthCols: Math.max(kx, ky), skinCols: Math.max(rx, ry), widthM: [kx * dx, ky * dy], skinM: [rx * dx, ry * dy] /* #4895: east-west, north-south */, blockH: med("dz"), oreColumns, unbuilt, pit: ceilingAt ? { shut: pitShut, skinShut: pitSkin, pillar: pil } : null /* #1964 */, ground: groundAt ? { shut: groundShut, skinShut: groundSkin, crown: cr } : null /* #2438 */,
    dip: dipping ? { dipDeg, dipDirDeg, widthOnGroundM: minWidth, skinOnGroundM: skin } : null /* #1953 */ };
}

// TASKS.csv #4887 — a hole inside a patch is part of the stope (its solid always covered it), so the hole's columns join the patch: their
// rock is in the tonnes and grade, and an ore patch inside the hole is the same stope, counted once. A column the pit or the ground has
// shut stays out, and stays a hole. -> one entry per patch: { members, own (before), added }, or null for a patch another one took in
function fillHoles(patches, shut, nx) {
  const boxes = patches.map((m) => { let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity; for (const q of m) { const j = Math.floor(q / nx), i = q - j * nx; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; } return { i0, i1, j0, j1 }; });
  const size = (b) => (b.i1 - b.i0 + 1) * (b.j1 - b.j0 + 1), out = new Array(patches.length).fill(null), taken = new Set();
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const p of patches.map((_, k) => k).sort((a, b) => size(boxes[b]) - size(boxes[a]))) { // the widest first: a hole's patch is smaller
    const own = patches[p];
    if (taken.has(own[0])) continue;
    const { i0, i1, j0, j1 } = boxes[p], w = i1 - i0 + 3, h = j1 - j0 + 3; // the patch's box with one ring of outside round it
    const seen = new Uint8Array(w * h), local = (i, j) => (j - j0 + 1) * w + (i - i0 + 1);
    for (const q of own) seen[local(q % nx, Math.floor(q / nx))] = 1;
    seen[0] = 2;
    for (const stack = [0]; stack.length;) { // outside: everything the box's ring reaches
      const a = stack.pop(), x = a % w, y = (a - x) / w;
      for (const [u, v] of steps) { const X = x + u, Y = y + v; if (X < 0 || X >= w || Y < 0 || Y >= h) continue; const b = Y * w + X; if (!seen[b]) { seen[b] = 2; stack.push(b); } }
    }
    const members = [...own];
    for (const stack = [...own]; stack.length;) {
      const q = stack.pop(), i = q % nx, j = Math.floor(q / nx);
      for (const [u, v] of steps) { const I = i + u, J = j + v; if (I < i0 || I > i1 || J < j0 || J > j1) continue; const c = local(I, J), r = J * nx + I; if (!seen[c] && !(shut && shut(r))) { seen[c] = 1; members.push(r); stack.push(r); } }
    }
    for (const q of members) taken.add(q);
    out[p] = { members, own, added: members.length - own.length };
  }
  return out;
}

// TASKS.csv #4887 — the solid of columns with a hole through them (extrudeString takes one ring): a top and a bottom face per column and a
// wall on every outer edge. corner(p, top) -> the plan position of a corner on the bottom or top face
function columnSolid(members, nx, gx0, gy0, dx, dy, corner, rl, top) {
  const set = new Set(members), ids = new Map(), pos = [], idx = [];
  const v = (i, j, up) => { const k = `${i},${j},${up}`; let n = ids.get(k); if (n === undefined) { n = pos.length / 3; const [x, y] = corner([gx0 + (i - 0.5) * dx, gy0 + (j - 0.5) * dy], up); pos.push(x, y, up ? top : rl); ids.set(k, n); } return n; };
  const wall = (a, b) => { idx.push(v(...a, 0), v(...b, 0), v(...b, 1), v(...a, 0), v(...b, 1), v(...a, 1)); }; // the column on the left of a -> b
  for (const q of members) {
    const i = q % nx, j = Math.floor(q / nx), c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const t = c.map((p) => v(...p, 1)), b = c.map((p) => v(...p, 0));
    idx.push(t[0], t[1], t[2], t[0], t[2], t[3], b[0], b[2], b[1], b[0], b[3], b[2]);
    if (j === 0 || !set.has(q - nx)) wall(c[0], c[1]);
    if (i === nx - 1 || !set.has(q + 1)) wall(c[1], c[2]);
    if (!set.has(q + nx)) wall(c[2], c[3]);
    if (i === 0 || !set.has(q - 1)) wall(c[3], c[0]);
  }
  const positions = Float64Array.from(pos), indices = Uint32Array.from(idx);
  return { positions, indices, volume: Math.abs(meshVolume(positions, indices)) };
}

// the boundary of a set of grid squares as closed loops in world coordinates (the squares are centred on the column centres)
function boundaryLoops(members, nx, gx0, gy0, dx, dy) {
  const inSet = new Set(members);
  const edges = new Map(); // from corner key -> [to corner key, ...], directed with the set on the left
  const key = (i, j) => `${i},${j}`;
  const add = (a, b) => { const k = key(...a); (edges.get(k) || edges.set(k, []).get(k)).push(b); };
  for (const q of members) {
    const j = Math.floor(q / nx), i = q - j * nx;
    const has = (ii, jj) => inSet.has(jj * nx + ii);
    // corners of the square: (i, j) is its south-west corner in corner coordinates
    if (!has(i, j - 1)) add([i, j], [i + 1, j]); // south edge, walking east
    if (!has(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); // east edge, north
    if (!has(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); // north edge, west
    if (!has(i - 1, j)) add([i, j + 1], [i, j]); // west edge, south
  }
  const loops = [];
  const parse = (k) => k.split(",").map(Number);
  while (edges.size) {
    const [startK, list] = edges.entries().next().value;
    const pts = [parse(startK)];
    let cur = startK, next = list.shift();
    if (!list.length) edges.delete(startK);
    let guard = 0;
    while (next && guard++ < 1e6) {
      const nk = key(...next);
      if (nk === startK) break;
      pts.push(next);
      const l = edges.get(nk);
      if (!l) break;
      // at a corner where two squares touch diagonally (a hole touching the outside, or two holes), take the edge that turns RIGHT
      // first: the walk closes the tighter loop there, so the outer ring and the hole stay two simple loops. Turning left first
      // chained them into one loop that visited the corner twice, which the ear clipper refused (TASKS.csv #1884, Lawyers).
      let pick = 0;
      if (l.length > 1) { const [px, py] = parse(cur), [cx, cy] = next, dirx = cx - px, diry = cy - py; pick = l.findIndex(([tx, ty]) => (tx - cx) * diry - (ty - cy) * dirx > 0); if (pick < 0) pick = 0; }
      next = l.splice(pick, 1)[0];
      if (!l.length) edges.delete(nk);
      cur = nk;
    }
    // corner (i, j) -> world: the square's south-west corner is half a cell below and left of the column centre
    const points = pts.map(([i, j]) => [gx0 + (i - 0.5) * dx, gy0 + (j - 0.5) * dy]);
    let area = 0;
    for (let k = 0; k < points.length; k++) { const a = points[k], b = points[(k + 1) % points.length]; area += a[0] * b[1] - b[0] * a[1]; }
    loops.push({ points: simplifyCollinear(points), area: area / 2 });
  }
  return loops;
}
function simplifyCollinear(pts) {
  const out = [];
  const n = pts.length;
  for (let k = 0; k < n; k++) {
    const a = pts[(k - 1 + n) % n], b = pts[k], c = pts[(k + 1) % n];
    if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-9) out.push(b);
  }
  return out;
}

// TASKS.csv #4897 — two other grades with the same element and unit would share one column: the model's name tells them apart
export function distinctLabels(labels = [], names = []) {
  const seen = new Set();
  return labels.map((l, i) => {
    const base = names[i] && labels.indexOf(l) !== labels.lastIndexOf(l) ? `${l} ${names[i]}` : l;
    let label = base;
    for (let n = 2; seen.has(label); n++) label = `${base} (${n})`;
    seen.add(label);
    return label;
  });
}

// metalOf(metalU, prefix) -> cells (pitShell.js metalCells): the contained metal beside each grade (#3795); level_top: #3799
export function stopeRows(result, unit, alsoLabels = [], metalOf = null) { // alsoLabels: #3084
  const out = [];
  const labels = distinctLabels(alsoLabels || []); // #4897
  const boundsOf = (s) => s.bounds || [arrMin(s.outline.map((p) => p[0])), arrMax(s.outline.map((p) => p[0])), arrMin(s.outline.map((p) => p[1])), arrMax(s.outline.map((p) => p[1]))];
  result.levels.forEach((l) => l.stopes.forEach((s, i) => { const b = boundsOf(s); out.push({ level_rl: l.rl, ...(Number.isFinite(l.top) ? { level_top: l.top } : {}), stope: i + 1, columns: s.columns, tonnes: Math.round(s.tonnes), [`grade_${String(unit || "").replace("%", "pct")}`]: s.grade == null ? "" : +s.grade.toPrecision(4), ...Object.fromEntries(labels.map((lab, k) => [`mean_${lab}`, s.alsoGrades?.[k] == null ? "" : +s.alsoGrades[k].toPrecision(4)])), ...(metalOf ? { ...metalOf(s.metalU, "contained"), ...metalOf(s.oreGrade == null ? 0 : s.oreGrade * s.oreTonnes, "ore_contained") } : {}) /* #3795 */, ore_tonnes: Math.round(s.oreTonnes), ore_grade: s.oreGrade == null ? "" : +s.oreGrade.toPrecision(4), volume_m3: s.volume == null ? "" : Math.round(s.volume), holes_filled: s.holesFilled, min_x: +b[0].toFixed(1) || 0, max_x: +b[1].toFixed(1) || 0, min_y: +b[2].toFixed(1) || 0, max_y: +b[3].toFixed(1) || 0 }); })); // || 0: never -0
  return out;
}
