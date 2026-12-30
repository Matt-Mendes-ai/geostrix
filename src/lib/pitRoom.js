// TASKS.csv #6067 — the room a pit's walls need beside higher ground. The grid was sized from the ground over the block model alone, so a hill next to
// it cut the pit off at the grid's edge (a 30 degree hillside: 10 % of the rock missing, the margin too high). Each side now reaches the farthest ground
// a wall can still meet: ground at distance d counts only if it stands above the wall that starts at the model's edge, at the pit's base, and climbs d
// metres out. So a far mountain asks for room only when a wall really gets to it, and flat ground asks for none.
const TOP_OF_THE_WORLD = 9000; // m; a ground with no known maximum (groundAt.max) is searched until the wall is this high, or the ground ends

// The elevation of the wall d metres out: slopeDeg from zLow, then an upper slope flatter than it from splitRL up (#4876).
export function wallLine(zLow, slopeDeg, upper = null) {
  const t = Math.tan((slopeDeg * Math.PI) / 180);
  if (!upper) return (d, z = zLow) => z + d * t;
  const u = Math.tan((upper.slopeDeg * Math.PI) / 180), split = Math.max(zLow, upper.splitRL);
  return (d, z = zLow) => { const d1 = Math.max(0, split - z) / t; return d <= d1 ? z + d * t : Math.max(z, split) + (d - d1) * u; };
}
const outside = (b, x, y) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)); // metres from the box

// box: the blocks' plan extent; base: the room every side already has; cap: the most any side may take. Rings round the box, a cell apart near it and
// 1/40 of the distance far out (a few hundred looks a ring). -> { w, e, s, n: metres of room, met: [{ x, y, g }] the ground the walls can meet out there }
export function wallRoom({ box: b, base, cell, line, groundAt, cap = Infinity }) {
  const room = { w: base, e: base, s: base, n: base }, met = [], max = Number.isFinite(groundAt?.max) ? groundAt.max : TOP_OF_THE_WORLD;
  if (!groundAt) return { ...room, met };
  for (let d = base, step; d <= cap && line(d) < max; d += step) {
    step = Math.max(cell, d / 40);
    let any = false;
    const look = (x, y) => {
      const g = groundAt(x, y);
      if (!Number.isFinite(g)) return;
      any = true;
      if (g <= line(d)) return;
      met.push({ x, y, g });
      room.w = Math.max(room.w, b.x0 - x + step); room.e = Math.max(room.e, x - b.x1 + step); room.s = Math.max(room.s, b.y0 - y + step); room.n = Math.max(room.n, y - b.y1 + step);
    };
    const across = Math.ceil((b.x1 - b.x0) / step), up = Math.ceil((b.y1 - b.y0) / step), turn = Math.ceil((Math.PI / 2) * d / step);
    for (let i = 0; i <= across; i++) { const x = b.x0 + ((b.x1 - b.x0) * i) / across; look(x, b.y0 - d); look(x, b.y1 + d); }
    for (let i = 0; i <= up; i++) { const y = b.y0 + ((b.y1 - b.y0) * i) / up; look(b.x0 - d, y); look(b.x1 + d, y); }
    for (let i = 1; i < turn; i++) { const a = ((Math.PI / 2) * i) / turn, p = d * Math.cos(a), q = d * Math.sin(a); look(b.x0 - p, b.y0 - q); look(b.x0 - p, b.y1 + q); look(b.x1 + p, b.y0 - q); look(b.x1 + p, b.y1 + q); }
    if (!any) break; // the ground ends here
  }
  return { ...room, met };
}

// The highest ground the walls can meet inside the grid: a summit in a corner no wall reaches adds no benches. ground: per column, by columnAt(c) -> [x, y]
export function metTop(ground, columnAt, box, line) {
  let top = -Infinity;
  for (let c = 0; c < ground.length; c++) { const g = ground[c]; if (!(g > top)) continue; const [x, y] = columnAt(c), d = outside(box, x, y); if (d === 0 || g > line(d)) top = g; }
  return top;
}

// Does this pit reach ground left outside the grid (missed: wallRoom's met, those that did not fit)? floors: [{ x, y, z }], one per mined column
export function meetsOutside(floors, missed, line) {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }; let low = Infinity;
  for (const f of floors) { b.x0 = Math.min(b.x0, f.x); b.x1 = Math.max(b.x1, f.x); b.y0 = Math.min(b.y0, f.y); b.y1 = Math.max(b.y1, f.y); low = Math.min(low, f.z); }
  return missed.some((m) => m.g > line(outside(b, m.x, m.y), low) && floors.some((f) => m.g > line(Math.hypot(m.x - f.x, m.y - f.y), f.z)));
}
