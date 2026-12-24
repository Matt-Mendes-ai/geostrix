// a made-up GeoTIFF for the terrain tests (TASKS.csv #5513-#5515): float32, one strip, GeoKeys, a ModelTransformation, GDAL_NODATA when given.
// Nodes 10 m apart, the north-west node at (X0, YTOP); value(column from the west, row from the north).
export const X0 = 500000, YTOP = 7000100, D = 10;
export const at = (col, row) => 100 * row + col; // row 0 north, column 0 west
// a little-endian float32 TIFF, one strip: GeoKeys, a ModelTransformation, and GDAL_NODATA when given
export function tiff({ w, h, flipX = false, flipY = false, value = at, x0 = X0, yTop = YTOP, nodata = null, point = false, rotate = 0, name = "t.tif", epsg = 32755, vcs = null, vunit = null }) {
  const values = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) values.push(value(flipX ? w - 1 - c : c, flipY ? h - 1 - r : r));
  // the nodes are pixel centres (point: the tie is the first node itself)
  const half = point ? 0 : D / 2, west = x0 - half, east = x0 + (w - 1) * D + half, north = yTop + half, south = yTop - (h - 1) * D - half;
  const mt = [flipX ? -D : D, rotate, 0, flipX ? east : west, rotate, flipY ? D : -D, 0, flipY ? south : north, 0, 0, 0, 0, 0, 0, 0, 1];
  const more = [...(vcs == null ? [] : [4096, 0, 1, vcs]), ...(vunit == null ? [] : [4099, 0, 1, vunit])];
  const keys = [1, 1, 0, 3 + more.length / 4, 1024, 0, 1, 1, 1025, 0, 1, point ? 2 : 1, 3072, 0, 1, epsg, ...more];
  const nd = nodata == null ? null : new TextEncoder().encode(`${nodata}\0`);
  const n = 11 + (nd ? 1 : 0), dataAt = 8 + 2 + n * 12 + 4, mtAt = dataAt + values.length * 4, keysAt = mtAt + 128, ndAt = keysAt + keys.length * 2;
  const buf = new DataView(new ArrayBuffer(ndAt + (nd ? nd.length : 0)));
  buf.setUint16(0, 0x4949, true); buf.setUint16(2, 42, true); buf.setUint32(4, 8, true); buf.setUint16(8, n, true);
  let p = 10;
  const tag = (id, type, count, v) => { buf.setUint16(p, id, true); buf.setUint16(p + 2, type, true); buf.setUint32(p + 4, count, true); if (type === 3 && count === 1) buf.setUint16(p + 8, v, true); else buf.setUint32(p + 8, v, true); p += 12; };
  tag(256, 4, 1, w); tag(257, 4, 1, h); tag(258, 3, 1, 32); tag(262, 3, 1, 1); tag(273, 4, 1, dataAt); tag(277, 3, 1, 1); tag(278, 4, 1, h); tag(279, 4, 1, values.length * 4); tag(339, 3, 1, 3);
  tag(34264, 12, 16, mtAt); tag(34735, 3, keys.length, keysAt);
  if (nd) tag(42113, 2, nd.length, ndAt);
  values.forEach((v, i) => buf.setFloat32(dataAt + i * 4, v, true));
  mt.forEach((v, i) => buf.setFloat64(mtAt + i * 8, v, true));
  keys.forEach((v, i) => buf.setUint16(keysAt + i * 2, v, true));
  if (nd) new Uint8Array(buf.buffer, ndAt).set(nd);
  return new File([buf.buffer], name);
}
