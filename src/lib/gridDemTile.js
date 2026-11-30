// TASKS.csv #4151 (review #4143) — a contractor's terrain grid (a Geosoft / Surfer .grd, a .gxf, an ER Mapper .ers) could not become the
// terrain: the terrain importer read GeoTIFFs only ('Invalid byte order value.'), while the raster import read the same grid. The rows the
// raster readers give (rasterRows.js gxfRows / grdRows, erMapper.js ersRows: rows south -> north, each west -> east or mirrored) become the
// tile raster.js readDemTile gives for a GeoTIFF: the node bbox, the band north row first with no-data as NaN, cropped to a window and
// thinned to readMax nodes a side (every n-th node). Pure.
export const isGridDemName = (name) => /\.(grd|gxf|ers)$/i.test(String(name || ""));

// the grid's outer nodes: [xmin, ymin, xmax, ymax]
export function rowsNodeBbox({ x0, y0, dx, dy, ncols, nrows }) {
  const x1 = x0 + dx * (ncols - 1), y1 = y0 + dy * (nrows - 1);
  return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
}
export function rowsDemTile(rows, { crop = null, readMax = 4096, epsgTag = null } = {}) {
  const { name, values, ncols, nrows, dummy = null, mirrored = false } = rows;
  const dx = Math.abs(rows.dx), dy = Math.abs(rows.dy);
  const isDummy = dummy == null ? (v) => !Number.isFinite(v) : (v) => v === dummy || !Number.isFinite(v);
  const [xmin, , , ymax] = rowsNodeBbox(rows);
  let c0 = 0, c1 = ncols - 1, r0 = 0, r1 = nrows - 1; // r: north row first
  if (crop) {
    c0 = Math.max(0, Math.floor((crop[0] - xmin) / dx)); c1 = Math.min(ncols - 1, Math.ceil((crop[2] - xmin) / dx));
    r0 = Math.max(0, Math.floor((ymax - crop[3]) / dy)); r1 = Math.min(nrows - 1, Math.ceil((ymax - crop[1]) / dy));
    if (c1 <= c0 || r1 <= r0) return null; // the grid doesn't reach the crop area
  }
  const winW = c1 - c0 + 1, winH = r1 - r0 + 1;
  const step = Math.max(1, Math.ceil((Math.max(winW, winH) - 1) / Math.max(1, readMax - 1)));
  const srcW = Math.floor((winW - 1) / step) + 1, srcH = Math.floor((winH - 1) / step) + 1;
  const band = new Float32Array(srcW * srcH);
  for (let r = 0; r < srcH; r++) {
    const srcRow = nrows - 1 - (r0 + r * step); // the rows run south -> north
    for (let c = 0; c < srcW; c++) {
      const col = c0 + c * step, v = values[srcRow * ncols + (mirrored ? ncols - 1 - col : col)];
      band[r * srcW + c] = isDummy(v) ? NaN : v;
    }
  }
  const bbox = [xmin + c0 * dx, ymax - (r0 + (srcH - 1) * step) * dy, xmin + (c0 + (srcW - 1) * step) * dx, ymax - r0 * dy];
  return { name, bbox, srcW, srcH, band, epsgTag: epsgTag ?? rows.epsgTag ?? null, geographic: false, fullW: ncols, fullH: nrows, cropped: !!crop, resampled: step > 1 };
}
