// TASKS.csv #4829 — the files of a Sentinel-2 .SAFE folder (or loose band files: JP2 or GeoTIFF) read into one 10 m stack over the area,
// after Grant Boxer, Sent2_Processing_Plugin v1.23.0 (used with his permission): the maths is in sentinel2Safe.js, this file opens the
// files. A JPEG 2000 band is decoded whole by `decodeJ2k` (the openjpeg wasm, loaded on demand) one band at a time, and only the area's
// window of it is kept; a GeoTIFF band is read as the window alone. With the product's metadata the stack is reflectance (the offset and
// quantification read, not guessed); without it, the values as stored and the spectral index's usual encoding choice.
import { discoverS2Files, parseS2Metadata, parseTileGeocoding, s2Window, s2BandOnto, jp2Boxes, gmlGrid } from "./sentinel2Safe.js";
import { windowGrid } from "./imageryFetch.js"; // the area's box in the tile's CRS, as a fetch takes it
import { cancelledError } from "./desktop.js";
import { t as tr } from "./i18n.js";

const pathOf = (f) => String(f.webkitRelativePath || f.name || "").replace(/\\/g, "/");
const isJp2 = (p) => /\.(jp2|j2k)$/i.test(p);
// a file Windows cannot open for the app: its full path past 260 characters (a .SAFE folder's bands sit five folders down) shows 0 bytes and
// its read fails with NotFoundError; said with the way out, here and when the folder is picked (SpectralIndexModal)
export const pathTooLong = (f) => new Error(tr("{name} could not be read: {error}", { name: f.name, error: tr("use a shorter folder path") }));
const read = (f, how) => Promise.resolve().then(how).catch((e) => { throw e?.name === "NotFoundError" ? pathTooLong(f) : e; });

// files: File objects (a folder's, with webkitRelativePath, or loose ones); roles: the bands wanted ("B4", "B8A", ...).
// box: the area in the tile's CRS, or bboxLonLat; maxPx: the longest side kept (the window is coarsened past it).
// -> { out: { width, height, bands, epsg, scaleX, scaleY, x0, y1 }, mapping, encoding: "reflectance" | null, baseline, note }
export async function readS2Files(files, roles, { box = null, bboxLonLat = null, maxPx = 4000, decodeJ2k = null, openTiff = null, onProgress, signal } = {}) {
  const byPath = new Map((files || []).map((f) => [pathOf(f), f]));
  const d = discoverS2Files([...byPath.keys()]);
  const missing = roles.filter((r) => !d.bands[r]);
  if (missing.length) throw new Error(tr("No {bands} band.", { bands: missing.join(", ") }));
  const meta = d.product ? parseS2Metadata(await byPath.get(d.product).text()) : null;
  const tile = d.tile ? parseTileGeocoding(await byPath.get(d.tile).text()) : null;
  const openRaw = openTiff || (async (f) => (await import("geotiff")).fromBlob(f)), open = (f) => read(f, () => openRaw(f));

  // each band's grid, before any pixels are read
  const heads = {};
  for (const r of roles) {
    const { path, res } = d.bands[r], f = byPath.get(path);
    if (isJp2(path)) {
      const g = tile && (tile.grids[res] || null);
      if (g) { heads[r] = { f, jp2: true, grid: g, epsg: tile.epsg }; continue; }
      const gml = jp2Boxes(new Uint8Array(await read(f, () => f.slice(0, 1 << 20).arrayBuffer()))).xml.map(gmlGrid).find(Boolean);
      if (!gml) throw new Error(tr("{name}: no georeferencing.", { name: f.name })); // a loose JP2 needs its GML box, or its .SAFE folder's MTD_TL.xml
      heads[r] = { f, jp2: true, grid: gml, epsg: gml.epsg };
    } else {
      const img = await (await open(f)).getImage(), [ox, oy] = img.getOrigin(), [rx] = img.getResolution(), k = img.getGeoKeys() || {};
      heads[r] = { f, img, grid: { width: img.getWidth(), height: img.getHeight(), x0: ox, y1: oy, res: Math.abs(rx) }, epsg: tile?.epsg || k.ProjectedCSTypeGeoKey || null };
    }
  }
  const epsg = tile?.epsg || heads[roles[0]].epsg;
  if (!epsg || roles.some((r) => heads[r].epsg && heads[r].epsg !== epsg)) throw new Error(tr("Mixed CRSs."));

  const grids = { ...(tile?.grids || {}) };
  for (const r of roles) grids[heads[r].grid.res] ||= heads[r].grid;
  const coarse = roles.reduce((m, r) => Math.max(m, heads[r].grid.res), 0);
  const area = box || (bboxLonLat ? windowGrid(bboxLonLat, epsg, 10, 1e9).box : null);
  let win = s2Window({ grids }, area, coarse);
  if (!win) throw new Error(tr("Area off the tile."));
  const f = Math.ceil(Math.max(win.width, win.height) / maxPx);
  if (f > 1) win = { width: Math.ceil(win.width / f), height: Math.ceil(win.height / f), x0: win.x0, y1: win.y1, res: win.res * f };

  const bands = [], mapping = {};
  let release = null;
  try {
  for (const r of roles) {
    if (signal?.aborted) throw cancelledError();
    const h = heads[r], g = h.grid;
    // the window and a pixel around it (bilinear reads the neighbours), in this band's pixels
    const c0 = Math.max(0, Math.floor((win.x0 - g.x0) / g.res) - 1), r0 = Math.max(0, Math.floor((g.y1 - win.y1) / g.res) - 1);
    const c1 = Math.min(g.width, Math.ceil((win.x0 + win.width * win.res - g.x0) / g.res) + 1), r1 = Math.min(g.height, Math.ceil((g.y1 - (win.y1 - win.height * win.res)) / g.res) + 1);
    const part = (data) => ({ data, width: c1 - c0, height: r1 - r0, x0: g.x0 + c0 * g.res, y1: g.y1 - r0 * g.res, res: g.res });
    let src;
    if (h.jp2) {
      const cs = jp2Boxes(new Uint8Array(await read(h.f, () => h.f.arrayBuffer()))).codestream;
      if (!cs) throw new Error(tr("{name}: not JPEG 2000.", { name: h.f.name }));
      if (!decodeJ2k) { const m = await import("./jp2Decode.js"); decodeJ2k = await m.loadJ2k(); release = m.releaseJ2k; } // the wasm, on the first JPEG 2000 band
      const px = await Promise.resolve().then(() => decodeJ2k(cs, [c0, r0, c1, r1])).catch(() => { throw new Error(tr("{name}: not JPEG 2000.", { name: h.f.name })); }); // the wasm throws a bare number
      if (px.width !== g.width || px.height !== g.height) throw new Error(tr("{name}: {w} × {h} px, not {w2} × {h2}.", { name: h.f.name, w: px.width, h: px.height, w2: g.width, h2: g.height }));
      src = px.crop ? part(px.data) : { ...g, data: px.data }; // a decoder that hands back the whole frame is read whole
    } else {
      const [data] = await read(h.f, () => h.img.readRasters({ window: [c0, r0, c1, r1], samples: [0], signal }));
      src = part(data);
    }
    bands.push(s2BandOnto(src, win, { offset: meta?.offsets?.[r] || 0, quantification: meta?.quantification || 10000, raw: !meta }));
    mapping[r] = bands.length;
    onProgress?.(bands.length, roles.length);
  }
  } finally { release?.(); }
  const offs = [...new Set(roles.map((r) => meta?.offsets?.[r] || 0))];
  const note = meta ? tr(" Offset {o}, ÷ {q}, baseline {b}.", { o: offs.join(" / "), q: meta.quantification || 10000, b: meta.baseline || "?" }) : "";
  return { out: { width: win.width, height: win.height, bands, epsg, scaleX: win.res, scaleY: win.res, x0: win.x0, y1: win.y1 }, mapping, encoding: meta ? "reflectance" : null, baseline: meta?.baseline || "", note };
}
