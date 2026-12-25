// TASKS.csv #5549 — a block model file that lists a block twice counted it twice in volume, tonnes and metal, without a word. Pure.
//
// A repeat: the same centre and the same size, to the millimetre. Rows that say the same are one block (counted once, and said); rows that differ are for
// the user to settle: no value is picked by the order of the rows. A small block inside a larger one is an overlap, not a repeat, and is not looked at.
// One pass over an open-addressed table of indices: a million blocks in about a third of a second.
//
// -> null when no block repeats, else { cells (repeats that say the same left out), same (rows left out), differ (blocks with rows that differ), at (the first of those, or null) }
const q = (v) => Math.round((v || 0) * 1000);
const alike = (a, b) => a === b || (a == null && b == null) || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

export function repeatedBlocks(cells) {
  const n = cells?.length || 0;
  if (n < 2) return null;
  let size = 16;
  while (size < 2 * n) size *= 2;
  const table = new Int32Array(size).fill(-1), mask = size - 1;
  let drop = null, same = 0, bad = null;
  for (let i = 0; i < n; i++) {
    const c = cells[i], x = q(c.x), y = q(c.y), z = q(c.z), dx = q(c.dx), dy = q(c.dy), dz = q(c.dz);
    let h = Math.imul(x | 0, 0x9e3779b1) ^ Math.imul(y | 0, 0x85ebca6b) ^ Math.imul(z | 0, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
    for (let k = h & mask; ; k = (k + 1) & mask) {
      const j = table[k];
      if (j < 0) { table[k] = i; break; }
      const b = cells[j];
      if (q(b.x) !== x || q(b.y) !== y || q(b.z) !== z || q(b.dx) !== dx || q(b.dy) !== dy || q(b.dz) !== dz) continue;
      if (alike(b.value, c.value) && alike(b.density, c.density) && alike(b.coverage, c.coverage)) { (drop ||= new Uint8Array(n))[i] = 1; same++; }
      else (bad ||= new Set()).add(j);
      break;
    }
  }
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
