// TASKS.csv #4829 — a Sentinel-2 L2A .SAFE folder (or loose band files) read directly, after Grant Boxer, Sent2_Processing_Plugin v1.23.0
// (used with his permission, 2026-12-14): the bands found by their file names, each at its finest resolution; the processing baseline,
// BOA_ADD_OFFSET per band and the quantification value read from MTD_MSIL2A.xml rather than guessed from the pixels (#928's guess);
// the tile's grid from GRANULE/*/MTD_TL.xml; the offset applied at each band's own resolution (DN + offset, held at 1, 0 = no data,
// as the plugin does), then 20 / 60 m bands resampled bilinear onto the 10 m grid. Pure (no DOM, no decoder): the reader in
// sentinel2Read.js decodes the files and calls these.

// band_id in the product metadata (0-12) -> GeoStrix's Sentinel-2 role names (spectralIndices.js SENSORS.sentinel2)
const BAND_ID = ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8", "B8A", "B9", "B10", "B11", "B12"];
const tagText = (xml, re) => { const m = re.exec(xml); return m ? m[1].trim() : ""; };

// -> { baseline: "05.09" | "", quantification: 10000 | null, offsets: { B2: -1000, ... } } ({} before baseline 04.00)
export function parseS2Metadata(xml) {
  const s = String(xml || "");
  const baseline = tagText(s, /<(?:[\w.-]+:)?PROCESSING_BASELINE\b[^>]*>([^<]*)</);
  const q = Number(tagText(s, /<(?:[\w.-]+:)?BOA_QUANTIFICATION_VALUE\b[^>]*>([^<]*)</) || tagText(s, /<(?:[\w.-]+:)?QUANTIFICATION_VALUE\b[^>]*>([^<]*)</));
  const read = (tag) => {
    const out = {}, re = new RegExp(`<(?:[\\w.-]+:)?${tag}\\b[^>]*\\bband_id="(\\d+)"[^>]*>([^<]*)<`, "g");
    for (let m; (m = re.exec(s));) { const band = BAND_ID[Number(m[1])], v = Number(m[2].trim()); if (band && m[2].trim() !== "" && Number.isFinite(v)) out[band] = Math.round(v); }
    return out;
  };
  const boa = read("BOA_ADD_OFFSET");
  return { baseline, quantification: q > 0 ? q : null, offsets: Object.keys(boa).length ? boa : read("RADIO_ADD_OFFSET") };
}

// MTD_TL.xml -> { epsg, grids: { 10: { width, height, x0, y1, res }, 20: ..., 60: ... } } | null
export function parseTileGeocoding(xml) {
  const s = String(xml || "");
  const epsg = Number(tagText(s, /<(?:[\w.-]+:)?HORIZONTAL_CS_CODE\b[^>]*>\s*EPSG:(\d+)/));
  if (!epsg) return null;
  const sizes = {}, grids = {};
  for (const m of s.matchAll(/<(?:[\w.-]+:)?Size\b[^>]*\bresolution="(\d+)"[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?Size>/g)) sizes[m[1]] = { height: Number(tagText(m[2], /<NROWS>([^<]*)</)), width: Number(tagText(m[2], /<NCOLS>([^<]*)</)) };
  for (const m of s.matchAll(/<(?:[\w.-]+:)?Geoposition\b[^>]*\bresolution="(\d+)"[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?Geoposition>/g)) {
    const res = Number(m[1]), sz = sizes[m[1]], x0 = Number(tagText(m[2], /<ULX>([^<]*)</)), y1 = Number(tagText(m[2], /<ULY>([^<]*)</));
    if (sz && sz.width > 0 && sz.height > 0 && Number.isFinite(x0) && Number.isFinite(y1)) grids[res] = { width: sz.width, height: sz.height, x0, y1, res };
  }
  return grids[10] ? { epsg, grids } : null;
}

// a file name -> { band: "B8A", res: 20 | null } or null (TCI, AOT, SCL, WVP, metadata, other files)
export function s2BandOf(name) {
  const base = String(name || "").split(/[\\/]/).pop();
  const m = /^(.*)\.(jp2|j2k|tiff?)$/i.exec(base);
  if (!m) return null;
  const b = /(?:^|[_\-.\s])B(0?[1-9]|1[0-2]|8A)(?:_(10|20|60)m)?(?=[_\-.\s]|$)/i.exec(m[1]);
  if (!b) return null;
  const tok = b[1].toUpperCase();
  return { band: tok === "8A" ? "B8A" : `B${Number(tok)}`, res: b[2] ? Number(b[2]) : null };
}

// relative paths of a folder's files -> { bands: { B2: { path, res } }, product: MTD_MSIL2A.xml path | null, tile: MTD_TL.xml path | null }
export function discoverS2Files(paths) {
  const bands = {};
  let product = null, tile = null;
  for (const raw of paths || []) {
    const p = String(raw).replace(/\\/g, "/"), base = p.split("/").pop();
    if (/^MTD_MSIL2A\.xml$/i.test(base) || (!product && /^MTD_MSI\w*\.xml$/i.test(base))) { product = p; continue; }
    if (/^MTD_TL\.xml$/i.test(base)) { if (!tile) tile = p; continue; }
    const b = s2BandOf(base);
    if (!b) continue;
    const have = bands[b.band];
    if (!have || (b.res ?? 999) < (have.res ?? 999)) bands[b.band] = { path: p, res: b.res };
  }
  return { bands, product, tile };
}

// the window, on the finest grid (10 m), of the tile that holds `bbox` ([xmin, ymin, xmax, ymax] in the tile's CRS; null = the whole tile), its edges snapped
// outward to the `coarse` band grid (20 or 60 m) so every band's pixels line up with it; clipped to the tile -> { width, height, x0, y1, res } | null
export function s2Window(geo, bbox, coarse = 20) {
  const r0 = Object.keys(geo?.grids || {}).map(Number).reduce((m, r) => Math.min(m, r), Infinity), g = geo?.grids?.[r0]; // the finest grid (10 m in a .SAFE)
  if (!g) return null;
  const c = Math.max(r0, Number(coarse) || r0), X1 = g.x0 + g.width * r0, Y0 = g.y1 - g.height * r0;
  const b = bbox || [g.x0, Y0, X1, g.y1];
  const xa = Math.max(g.x0, g.x0 + Math.floor((b[0] - g.x0) / c) * c), xb = Math.min(X1, g.x0 + Math.ceil((b[2] - g.x0) / c) * c);
  const ya = Math.min(g.y1, g.y1 - Math.floor((g.y1 - b[3]) / c) * c), yb = Math.max(Y0, g.y1 - Math.ceil((g.y1 - b[1]) / c) * c);
  if (!(xb > xa) || !(ya > yb)) return null;
  return { width: Math.round((xb - xa) / r0), height: Math.round((ya - yb) / r0), x0: xa, y1: ya, res: r0 };
}

// TASKS.csv #5225 — the JPEG 2000 resolution level a band is decoded at: the coarsest whose pixels are no larger than the output cell (each level
// halves the pixels' size: a 10 m band for a 30 m window decodes at 20 m), at most 5 (a Sentinel-2 band's decompositions)
export const s2DecodeLevel = (bandRes, outRes, max = 5) => Math.max(0, Math.min(max, Math.floor(Math.log2(outRes / bandRes) + 1e-9)));
// MB a decode takes: the codestream twice (the file read, and its copy in the wasm heap), about 10 bytes per pixel at the level, and a margin.
// Measured 2026-12-15 on a synthetic 10980² band (109 MB file): heap 942 / 413 / 315 MB at levels 0 / 1 / 2; a 50 km read with a 20 m band peaked
// at 1,530 MB at level 0 and 770-790 MB at level 1 (Node, the reader and the wasm); the app's renderer peaked at 1,507 MB for a level-0 read
export const jp2DecodeMB = (bytes, width, height, level = 0) => Math.round((2 * bytes) / 1e6 + (10 * Math.ceil(width / 2 ** level) * Math.ceil(height / 2 ** level)) / 1e6 + 150);

// the plugin's offset step, at the band's own resolution: 0 stays 0 (no data), otherwise DN + offset held to 1..65535
export function offsetDn(data, offset = 0) {
  if (!offset) return data;
  const out = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) { const v = data[i]; out[i] = v === 0 ? 0 : Math.min(65535, Math.max(1, v + offset)); }
  return out;
}

// DN -> reflectance (DN + offset) / quantification; DN 0 = no data (NaN)
export function toReflectance(data, offset = 0, quantification = 10000) {
  const d = offsetDn(data, offset), out = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) out[i] = d[i] === 0 ? NaN : d[i] / quantification;
  return out;
}

// bilinear from a band's grid { data, width, height, x0, y1, res } onto `dst` { width, height, x0, y1, res }, at pixel centres; the source's
// edge pixels are held beyond its centres; a no-data source pixel (`nodata`, 0) is left out of the weights, and a cell with no data
// around it is `nodata` (GDAL's bilinear warp, the plugin's -r bilinear). -> Float32Array
export function bilinearOnto(src, dst, nodata = 0) {
  const { data, width: sw, height: sh } = src, out = new Float32Array(dst.width * dst.height);
  const k = dst.res / src.res, ox = (dst.x0 - src.x0) / src.res, oy = (src.y1 - dst.y1) / src.res;
  const xs = new Int32Array(dst.width * 2), wx = new Float64Array(dst.width);
  for (let i = 0; i < dst.width; i++) {
    const sx = Math.min(sw - 1, Math.max(0, ox + (i + 0.5) * k - 0.5)), a = Math.min(sw - 2, Math.floor(sx));
    if (sw === 1) { xs[2 * i] = 0; xs[2 * i + 1] = 0; wx[i] = 0; } else { xs[2 * i] = Math.max(0, a); xs[2 * i + 1] = Math.max(0, a) + 1; wx[i] = sx - Math.max(0, a); }
  }
  for (let j = 0; j < dst.height; j++) {
    const sy = Math.min(sh - 1, Math.max(0, oy + (j + 0.5) * k - 0.5));
    let r0 = Math.min(sh - 2, Math.floor(sy)), fy;
    if (sh === 1) { r0 = 0; fy = 0; } else { r0 = Math.max(0, r0); fy = sy - r0; }
    const r1 = sh === 1 ? 0 : r0 + 1, row0 = r0 * sw, row1 = r1 * sw;
    for (let i = 0; i < dst.width; i++) {
      const c0 = xs[2 * i], c1 = xs[2 * i + 1], fx = wx[i];
      let sum = 0, w = 0;
      const add = (v, wt) => { if (wt > 0 && v !== nodata && Number.isFinite(v)) { sum += v * wt; w += wt; } };
      add(data[row0 + c0], (1 - fx) * (1 - fy)); add(data[row0 + c1], fx * (1 - fy));
      add(data[row1 + c0], (1 - fx) * fy); add(data[row1 + c1], fx * fy);
      out[j * dst.width + i] = w > 1e-5 ? sum / w : nodata;
    }
  }
  return out;
}

// one band { data (Uint16 DN), width, height, x0, y1, res } onto the window `win`: the offset at its own resolution, bilinear, then
// reflectance (÷ quantification) or, `raw` (no product metadata), the values as stored; NaN = no data -> Float32Array
export function s2BandOnto(b, win, { offset = 0, quantification = 10000, raw = false } = {}) {
  const q = quantification > 0 ? quantification : 10000;
  const v = bilinearOnto({ ...b, data: raw ? b.data : offsetDn(b.data, offset) }, win);
  for (let i = 0; i < v.length; i++) v[i] = v[i] === 0 ? NaN : raw ? v[i] : v[i] / q;
  return v;
}

// bands { B4: {...}, ... } -> { out: { width, height, bands: [Float32, NaN = no data], scaleX, scaleY, x0, y1 }, mapping: { B4: 1, ... } } on `win`
export function buildS2Stack(bands, win, { offsets = {}, quantification = 10000, raw = false } = {}) {
  const mapping = {}, out = [];
  for (const [role, b] of Object.entries(bands)) { out.push(s2BandOnto(b, win, { offset: offsets[role] || 0, quantification, raw })); mapping[role] = out.length; }
  return { out: { width: win.width, height: win.height, bands: out, scaleX: win.res, scaleY: win.res, x0: win.x0, y1: win.y1 }, mapping };
}

// a JPEG 2000 file's boxes -> { codestream: the 'jp2c' contents (what a J2K decoder reads) | the bytes themselves when they are a bare
// codestream (SOC marker FF4F) | null, xml: [the text of every 'xml ' box, the GMLJP2 georeferencing among them] }
const SUPER = new Set(["asoc", "jp2h", "res ", "uinf"]);
export function jp2Boxes(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u.length >= 2 && u[0] === 0xff && u[1] === 0x4f) return { codestream: u, xml: [] };
  const out = { codestream: null, xml: [] }, dec = new TextDecoder();
  const walk = (a, b, depth) => {
    for (let p = a; p + 8 <= b;) {
      const v = new DataView(u.buffer, u.byteOffset + p, Math.min(16, b - p));
      let len = v.getUint32(0), head = 8;
      const type = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7]);
      if (len === 1) { if (p + 16 > b) return; len = Number(v.getBigUint64(8)); head = 16; } else if (len === 0) len = b - p;
      if (len < head || p + len > b) return;
      if (type === "jp2c" && !out.codestream) out.codestream = u.subarray(p + head, p + len);
      else if (type === "xml ") out.xml.push(dec.decode(u.subarray(p + head, p + len)));
      else if (SUPER.has(type) && depth < 6) walk(p + head, p + len, depth + 1);
      p += len;
    }
  };
  if (u.length >= 12 && String.fromCharCode(u[4], u[5], u[6], u[7]) === "jP  ") walk(0, u.length, 0);
  return out;
}

// GMLJP2 (a RectifiedGrid) -> { epsg, width, height, x0, y1, res } | null. The GMLJP2 rule puts the origin at the first pixel's centre;
// Sentinel-2's own files put it on the tile corner, a whole multiple of the pixel (tile corners are on a 60 m grid), so an origin on a
// whole pixel is read as the corner and one half a pixel in as the centre.
export function gmlGrid(xml) {
  const s = String(xml || "");
  const epsg = Number((/srsName="[^"]*EPSG[^"]*?(\d+)"/.exec(s) || [])[1]);
  const pos = (/<(?:\w+:)?pos>\s*([-\d.eE+]+)\s+([-\d.eE+]+)\s*</.exec(s) || []).slice(1).map(Number);
  const high = (/<(?:\w+:)?high>\s*(\d+)\s+(\d+)\s*</.exec(s) || []).slice(1).map(Number);
  const vec = [...s.matchAll(/<(?:\w+:)?offsetVector\b[^>]*>\s*([-\d.eE+]+)\s+([-\d.eE+]+)\s*</g)].map((m) => [Number(m[1]), Number(m[2])]);
  if (!epsg || pos.length !== 2 || high.length !== 2 || vec.length !== 2) return null;
  const dx = vec[0][0], dy = vec[1][1];
  if (!(dx > 0) || !(dy < 0) || vec[0][1] || vec[1][0]) return null; // north-up only
  const corner = Math.abs(pos[0] / dx - Math.round(pos[0] / dx)) < 1e-6;
  return { epsg, width: high[0] + 1, height: high[1] + 1, x0: corner ? pos[0] : pos[0] - dx / 2, y1: corner ? pos[1] : pos[1] - dy / 2, res: dx };
}
