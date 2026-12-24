// TASKS.csv #5569 — whether the shown project's x / y are degrees (the store says). The plan distances of the underground checks and the drill lines
// are metres: in degrees every collar was within "5 m" of every other (32,000 collars: 30 s, and a surface project judged underground).
import { median } from "./arrayStats.js";

let degrees = false;
export const setPlanInDegrees = (v) => { degrees = !!v; };
export const planInDegrees = () => degrees;

// -> { rows, kx, ky }: the rows themselves when x / y are metres; copies with x / y in approximate metres (at their middle latitude) when they are
// degrees; null when that latitude is not one (outside -90..90)
export function planMetres(rows) {
  const list = rows || [];
  if (!degrees || !list.length) return { rows: list, kx: 1, ky: 1 };
  const lats = list.map((r) => r?.y).filter(Number.isFinite), lat = lats.length ? median(lats) : NaN;
  if (!(Math.abs(lat) <= 90)) return null;
  // the WGS 84 length of a degree at that latitude: a bare 111,320 m for both turns a drill line's bearing by 0.1 degrees
  const p = (lat * Math.PI) / 180, ky = 111132.954 - 559.822 * Math.cos(2 * p), kx = 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p);
  return { kx, ky, rows: list.map((r) => ({ ...r, x: Number.isFinite(r?.x) ? r.x * kx : r?.x, y: Number.isFinite(r?.y) ? r.y * ky : r?.y })) };
}
