// TASKS.csv #5461 — the first CRS of a project: the map layers kept in their own coordinates while it had none are converted into it.
// Loaded on use (the store's setEpsg), so startup +0.
import { getProj4Def, reprojectXY, isGeographicCrs } from "./reproject.js";
import { t as tr } from "./i18n.js";

// stored as the file had it, because there was no project CRS to convert into (lib/mapLayerBuild.js's note for that case)
export const isUnconverted = (l) => !!l?.sourceEpsg && /^in .*, the project's coordinate system/.test(l.crsNote || "");

const inRange = (x, y) => Math.abs(x) <= 360 && Math.abs(y) <= 90;
const cut = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const every = (l, ok) => (l.features || []).every((f) => (f.parts || []).every((p) => p.every(([x, y]) => ok(x, y))));

// -> { layers, converted: [names], rounded: [names] }. rounded (#5460): degrees saved with 2 decimals only; converted they would look right and be
// up to 1 km off, so they stay as they are and are named.
export async function toFirstCrs(layers, epsg) {
  const converted = [], rounded = [], out = [];
  const to = Number(epsg);
  for (const l of layers) {
    out.push(l);
    const from = Number(l.sourceEpsg);
    if (!isUnconverted(l) || from === to || !(await getProj4Def(from)) || !(await getProj4Def(to))) continue;
    if (isGeographicCrs(from)) {
      if (!every(l, inRange)) continue;
      if (every(l, (x, y) => cut(x) && cut(y))) { rounded.push(l.name); continue; }
    }
    const dp = isGeographicCrs(to) ? 1e7 : 100, r = (v) => Math.round(v * dp) / dp;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, lost = false;
    const features = (l.features || []).map((f) => ({ ...f, parts: (f.parts || []).map((p) => p.map(([px, py, ...rest]) => {
      const q = reprojectXY(px, py, from, to);
      if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) { lost = true; return [px, py, ...rest]; }
      const x = r(q.x), y = r(q.y);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      return [x, y, ...rest];
    })) }));
    if (lost || !(x0 <= x1)) continue; // a point the CRS cannot hold: the layer stays as it was
    out[out.length - 1] = { ...l, features, bbox: [x0, y0, x1, y1], crsNote: `reprojected EPSG:${from} → EPSG:${to} with the project's first CRS` };
    converted.push(l.name);
  }
  return { layers: out, converted, rounded };
}

// the one line the user is told ("" when there is nothing to say)
export const firstCrsLine = ({ converted, rounded }) => [converted.length ? tr("Converted: {names}.", { names: converted.join(", ") }) : "",
  rounded.length ? tr("Re-import: {names}.", { names: rounded.join(", ") }) : ""].filter(Boolean).join(" ");
