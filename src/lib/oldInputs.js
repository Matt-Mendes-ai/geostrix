// TASKS.csv #5401 — a project moved by an earlier version kept its surfaces' saved solve points in the old CRS. Told from the points being far from
// the surface they made (a change of zone or unit puts them many kilometres off; a datum shift of a few hundred metres cannot be told this way).
import { t as tr } from "./i18n.js";

const cache = new WeakMap(); // by the inputs record: a surface list is asked on every render

const boxOf = (n, x, y) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const a = x(i), b = y(i); if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
  return x0 <= x1 && y0 <= y1 ? [x0, x1, y0, y1] : null;
};

export function inputsElsewhere(surface) {
  const inputs = surface?.params?.inputs, points = inputs?.points, v = surface?.vertices || surface?.positions;
  if (!points?.length) return false;
  const was = cache.get(inputs);
  if (!v?.length) return !!was?.far; // the 3D view's own records carry no mesh: what was told from the saved one (at load) stands
  if (was?.v === v) return was.far;
  const a = boxOf(v.length / 3, (i) => v[3 * i], (i) => v[3 * i + 1]), b = boxOf(points.length, (i) => points[i][0], (i) => points[i][1]);
  const gap = a && b ? Math.hypot(Math.max(0, a[0] - b[1], b[0] - a[1]), Math.max(0, a[2] - b[3], b[2] - a[3])) : 0;
  const far = !!a && gap > Math.max(1000, 2 * Math.hypot(a[1] - a[0], a[3] - a[2]));
  cache.set(inputs, { v, far });
  return far;
}

export const oldInputsLine = () => tr("Saved points are in an old CRS: build it again.");
