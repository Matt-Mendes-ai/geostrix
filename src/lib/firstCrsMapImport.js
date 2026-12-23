// TASKS.csv #5461 — the first CRS of a project: the map layers kept in their own coordinates while it had none are converted into it.
// Loaded on use (the store's setEpsg), so startup +0.
import { getProj4Def, reprojectXY, isGeographicCrs } from "./reproject.js";
import { t as tr } from "./i18n.js";

// stored as the file had it, because there was no project CRS to convert into (lib/mapLayerBuild.js's note for that case)
export const isUnconverted = (l) => !!l?.sourceEpsg && /^in .*, the project's coordinate system/.test(l.crsNote || "");

const inRange = (x, y) => Math.abs(x) <= 360 && Math.abs(y) <= 90;
const cut = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const every = (l, ok) => (l.features || []).every((f) => (f.parts || []).every((p) => p.every(([x, y]) => ok(x, y))));

// -> { layers, converted, rounded, failed: [names] }. rounded (#5460): degrees saved with 2 decimals only; converted they would look right and be up to
// 1 km off, so they stay as they are and are named. failed: no definition for a CRS, or numbers it cannot hold.
export async function toFirstCrs(layers, epsg) {
  const converted = [], rounded = [], failed = [], out = [];
  const to = Number(epsg);
  for (const l of layers) {
    out.push(l);
    const from = Number(l.sourceEpsg);
    if (!isUnconverted(l) || from === to) continue;
    if (!(await getProj4Def(from)) || !(await getProj4Def(to))) { failed.push(l.name); continue; }
    if (isGeographicCrs(from)) {
      if (!every(l, inRange)) { failed.push(l.name); continue; }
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
    if (lost || !(x0 <= x1)) { failed.push(l.name); continue; }
    out[out.length - 1] = { ...l, features, bbox: [x0, y0, x1, y1], crsNote: `reprojected EPSG:${from} → EPSG:${to} with the project's first CRS` };
    converted.push(l.name);
  }
  return { layers: out, converted, rounded, failed };
}

// The converted geometry put into the layers as they are NOW: by id, and only where the geometry is still the one that was converted — a layer added,
// removed, renamed or restyled meanwhile keeps that.
export function applyConverted(current, was, out) {
  const moved = new Map();
  was.forEach((w, i) => { if (out[i] !== w) moved.set(w.id, [w.features, out[i]]); });
  return current.map((l) => {
    const [features, to] = moved.get(l.id) || [];
    return features && l.features === features ? { ...l, features: to.features, bbox: to.bbox, crsNote: to.crsNote } : l;
  });
}

// the one line the user is told ("" when there is nothing to say)
export const firstCrsLine = ({ converted, rounded, failed = [] }) => [converted.length ? tr("Converted: {names}.", { names: converted.join(", ") }) : "",
  rounded.length ? tr("Re-import: {names}.", { names: rounded.join(", ") }) : "",
  failed.length ? tr("Not converted: {names}.", { names: failed.join(", ") }) : ""].filter(Boolean).join(" ");

// read(): the project and its map layers as they are now, or null when another project is shown. write(was, out, epsg): put the converted ones in.
// -> the line to show and whether everything went well
export async function convertOnFirstCrs(read, write) {
  for (let i = 0; i < 5; i++) {
    const s = await read();
    if (!s || s.project.crsSet === false) break; // undone, or a local grid chosen instead
    const r = await toFirstCrs(s.mapLayers, s.project.epsg), now = await read();
    if (!now || now.project.crsSet === false) break;
    if (now.project.epsg !== s.project.epsg) continue; // another CRS chosen meanwhile: convert into that one
    const here = applyConverted(now.mapLayers, s.mapLayers, r.layers), done = here.filter((l, k) => l !== now.mapLayers[k]).map((l) => l.name);
    if (done.length) write(s.mapLayers, r.layers, s.project.epsg);
    return { message: firstCrsLine({ ...r, converted: done }), ok: !r.rounded.length && !r.failed.length };
  }
  return { message: "", ok: true };
}
