// TASKS.csv #5549 — a block model file that lists a block twice counted it twice in volume, tonnes and metal, without a word. Pure.
//
// A repeat: the same centre and the same size, to the millimetre. Rows that say the same are one block (counted once, and said); rows that differ are for
// the user to settle: no value is picked by the order of the rows. A small block inside a larger one is an overlap, not a repeat, and is not looked at.
// One pass over an open-addressed table of indices: a million blocks in about a third of a second.
//
// -> null when no block repeats, else { cells (repeats that say the same left out), same (rows left out), differ (blocks with rows that differ), at (the first of those, or null) }
const q = (v) => Math.round((v || 0) * 1000);
const alike = (a, b) => a === b || (a == null && b == null) || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

// TASKS.csv #5766 — centres listed in the order of a grid (any axis slowest, up or down) cannot repeat: each comes after the one before it. Asked first, as every
// model of a project is looked at when it opens: then no table is built. X, Y, Z: the centres in millimetres
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
function inGridOrder(X, Y, Z) {
  let left = ORDERS.map((axes) => ({ axes, way: [0, 0, 0] }));
  const step = [0, 0, 0];
  for (let i = 1; i < X.length; i++) {
    step[0] = X[i] - X[i - 1]; step[1] = Y[i] - Y[i - 1]; step[2] = Z[i] - Z[i - 1];
    let lost = false;
    for (const o of left) {
      const a = o.axes, k = step[a[0]] ? a[0] : step[a[1]] ? a[1] : a[2], s = Math.sign(step[k]);
      if (s && (!o.way[k] || o.way[k] === s)) o.way[k] = s; else o.out = lost = true;
    }
    if (lost && !(left = left.filter((o) => !o.out)).length) return false;
  }
  return true;
}
// every centre met before is handed to again(i, j), j the earlier one: true when i needs no place of its own
function eachAgain(X, Y, Z, again) {
  let size = 16;
  while (size < 2 * X.length) size *= 2;
  const table = new Int32Array(size).fill(-1), mask = size - 1;
  for (let i = 0; i < X.length; i++) {
    let h = Math.imul(X[i] | 0, 0x9e3779b1) ^ Math.imul(Y[i] | 0, 0x85ebca6b) ^ Math.imul(Z[i] | 0, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
    for (let k = h & mask; ; k = (k + 1) & mask) {
      const j = table[k];
      if (j < 0) { table[k] = i; break; }
      if (X[i] === X[j] && Y[i] === Y[j] && Z[i] === Z[j] && again(i, j)) break;
    }
  }
}

export function repeatedBlocks(cells) {
  const n = cells?.length || 0;
  if (n < 2) return null;
  const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  for (let i = 0; i < n; i++) { const c = cells[i]; X[i] = q(c.x); Y[i] = q(c.y); Z[i] = q(c.z); }
  if (inGridOrder(X, Y, Z)) return null;
  let drop = null, same = 0, bad = null;
  eachAgain(X, Y, Z, (i, j) => {
    const b = cells[j], c = cells[i];
    if (q(b.dx) !== q(c.dx) || q(b.dy) !== q(c.dy) || q(b.dz) !== q(c.dz)) return false;
    if (alike(b.value, c.value) && alike(b.density, c.density) && alike(b.coverage, c.coverage)) { (drop ||= new Uint8Array(n))[i] = 1; same++; }
    else (bad ||= new Set()).add(j);
    return true;
  });
  if (!same && !bad) return null;
  const first = bad ? cells[bad.values().next().value] : null;
  return { cells: drop ? cells.filter((_, i) => !drop[i]) : cells, same, differ: bad ? bad.size : 0, at: first ? { x: first.x, y: first.y, z: first.z } : null };
}

// TASKS.csv #5761 — the same for a model read again and again (a range shell's card, its volume and tonnes): looked for once per list of cells, which is never
// changed in place -> { cells, same, differ, at }; with nothing repeated, the cells as they are
const seen = new WeakMap();
export function blocksOnce(cells) {
  if (!cells) return { cells: [], same: 0, differ: 0, at: null };
  let r = seen.get(cells);
  if (!r) { r = repeatedBlocks(cells) || { cells: null, same: 0, differ: 0, at: null }; seen.set(cells, r); }
  return r.cells ? r : { ...r, cells };
}

// the place of a block for a message
export const blockAt = (p) => [p.x, p.y, p.z].map((v) => String(+v.toFixed(2))).join(", ");

// TASKS.csv #5766 — a project's models on opening: one saved before v0.2.40 can still list a block twice, and every tool that adds up blocks counted it twice.
// Rows that say the same are left as one; rows that differ stay for the person to settle. told([{ name, n }]) when any went
export function modelsOnce(models, told) {
  const said = [];
  const out = models.map((m) => {
    if (!Array.isArray(m?.cells)) return m;
    const r = blocksOnce(m.cells);
    if (!r.same) return m;
    said.push({ name: m.name, n: r.same });
    return { ...m, cells: r.cells };
  });
  if (!said.length) return models;
  told(said);
  return out;
}
