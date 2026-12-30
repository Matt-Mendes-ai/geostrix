// TASKS.csv #6083 — a magnetic model made before the cells beside sensors were cut at the ground can hold sensors inside its own rock (a whole cell stood above the
// ground they were read from), which moves a body and invents others. What the project keeps can prove it: the cells, and the stations it was fitted to (#328). A model
// from before #328, a gravity one (not cut, and hardly touched by it), a file's, one turned by a move to another grid, or one with cut cells: false, no claim.
import { b64ToF32 } from "./base64.js";

const EPS = 0.02; // metres: cells are kept to the centimetre, stations as 32-bit offsets. A sensor on a cell's top or at the side of a wall is not in it
const known = new WeakMap(); // stationData -> { cells, yes }
export function sensorsInRock(model) {
  const s = model?.stationData, cells = model?.cells;
  if (model?.source !== "simpeg" || model.method !== "mag" || model.cutCells > 0 || model.turnedDeg || !s?.base || !s.x || !s.y || !s.z || !cells?.length) return false;
  const had = known.get(s);
  if (had?.cells === cells) return had.yes;
  let side = 0;
  for (const c of cells) if (c.dx > side) side = c.dx; else if (c.dy > side) side = c.dy;
  const [bx, by] = s.base, key = (i, j) => `${i},${j}`, at = new Map(); // the cells over each square of the largest cell's size
  for (const c of cells) {
    const i1 = Math.floor((c.x + c.dx / 2 - bx) / side), j1 = Math.floor((c.y + c.dy / 2 - by) / side);
    for (let i = Math.floor((c.x - c.dx / 2 - bx) / side); i <= i1; i++) for (let j = Math.floor((c.y - c.dy / 2 - by) / side); j <= j1; j++) { const k = key(i, j), l = at.get(k); if (l) l.push(c); else at.set(k, [c]); }
  }
  const inside = (x, y, z) => (at.get(key(Math.floor(x / side), Math.floor(y / side))) || []).some((c) => Math.abs(x + bx - c.x) <= c.dx / 2 && Math.abs(y + by - c.y) <= c.dy / 2 && z <= c.z + c.dz / 2 - EPS && z >= c.z - c.dz / 2 - EPS);
  const X = b64ToF32(s.x), Y = b64ToF32(s.y), Z = b64ToF32(s.z);
  let yes = false;
  for (let n = 0; n < X.length && !yes; n++) yes = [-EPS, EPS].every((a) => [-EPS, EPS].every((b) => inside(X[n] + a, Y[n] + b, Z[n])));
  known.set(s, { cells, yes });
  return yes;
}
