// TASKS.csv #5980 — where the highest or lowest value of a 3D DC / IP model lies. Beside a current electrode that stands away from the receivers (a far return, the end of a
// line) the readings hold the ground less, and the model's strongest value can sit there: the result then says so, with the strongest value inside the receivers' area. It says
// where the value is, not that it is false: a real return carries information, and every electrode stays in the equations. Pure.
// The rule, from the survey's own spacing (the median distance from a receiver electrode to the next one): outside = more than half a spacing beyond the receivers' outline in
// plan; near = a current electrode within one spacing of the block, through the ground.
import { outline, distanceToOutline } from "./dcip3dBlock.js";
import { median } from "./arrayStats.js";

const placed = (readings, at) => [...new Map(readings.flatMap((r) => at.filter((k) => r[k] != null).map((k) => [`${r[k]}|${r[k + 1]}`, [r[k], r[k + 1], r[k + 2]]]))).values()];

// readings: the request's, [A, B, M, N] as x, y, z each -> { spacing, hull, currents } | null (fewer than two receiver electrodes)
export function receiverArea(readings) {
  const receivers = placed(readings, [6, 9]), currents = placed(readings, [0, 3]);
  if (receivers.length < 2 || !currents.length) return null;
  const next = receivers.map((p) => receivers.reduce((d, q) => { const e = Math.hypot(q[0] - p[0], q[1] - p[1]); return e > 0 && e < d ? e : d; }, Infinity));
  return { spacing: median(next), hull: outline(receivers), currents };
}

// cells: the model's blocks; those marked extrapolated take no part. low: the lowest value -> { value, electrodeM: how far the current electrode is, inside: the same extreme
// inside the receivers' area, null where no block is } | null: it lies inside the area, or no current electrode is near
export function extremeAway(cells, area, low = false) {
  if (!area) return null;
  const { spacing, hull, currents } = area, seen = cells.filter((c) => !c.unmeasured && Number.isFinite(c.value));
  const most = (list) => list.reduce((b, c) => (!b || (low ? c.value < b.value : c.value > b.value) ? c : b), null), out = (c) => distanceToOutline(c.x, c.y, hull) > spacing / 2, top = most(seen);
  if (!top || !out(top)) return null;
  const electrodeM = currents.reduce((d, p) => Math.min(d, Math.hypot(p[0] - top.x, p[1] - top.y, p[2] - top.z)), Infinity);
  if (electrodeM > spacing + top.dx / 2) return null;
  const inside = most(seen.filter((c) => !out(c)));
  if (inside && inside.value === top.value) return null; // as strong inside: a model that is zero everywhere (#5986)
  return { value: top.value, electrodeM, inside: inside ? inside.value : null };
}
