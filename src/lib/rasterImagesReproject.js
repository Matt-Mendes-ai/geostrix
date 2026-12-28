// TASKS.csv #485 — the browser half of a project CRS change: each raster's PNG drape is decoded, warped with
// reprojectImageRGBA (the same nearest-neighbour warp raster import uses) and re-encoded, with its new bbox.
// Numeric value grids were already re-gridded by projectReproject.js. Kept apart from that pure module
// because it needs a canvas.
import { getProj4DefSync } from "./reproject.js";
import { reprojectImageRGBA } from "./reprojectMore.js"; // TASKS.csv #3590
import { tieImageToLocal } from "./rasterTie.js";
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language

async function decode(dataUrl) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

function encode({ width, height, data }) {
  const c = document.createElement("canvas");
  c.width = width; c.height = height;
  c.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  return c.toDataURL("image/png");
}
// TASKS.csv #5304 — one raster's picture onto a mine grid through its tie: { bbox, dataUrl }, or null when nothing of it lands there. The longest side may grow
// (a turned picture needs a wider frame) up to 8,192 pixels, so its detail is kept
export async function tieRasterPicture(r, tie, epsg) {
  const im = await decode(r.dataUrl), [xmin, ymin, xmax, ymax] = r.bbox;
  const out = tieImageToLocal({ xmin, ymin, xmax, ymax, width: im.width, height: im.height, data: im.data }, tie, epsg, Math.min(8192, Math.max(4096, Math.ceil(1.45 * Math.max(im.width, im.height)))));
  return out && { bbox: out.bbox, dataUrl: encode(out) };
}

export async function reprojectRasterImages(rasters, fromEpsg, toEpsg, onProgress) {
  const fromDef = getProj4DefSync(fromEpsg), toDef = getProj4DefSync(toEpsg);
  if (!fromDef || !toDef) throw new Error(tr("Can't reproject rasters from EPSG:{fromEpsg} to EPSG:{toEpsg}.", { fromEpsg, toEpsg }));
  const out = [];
  for (let i = 0; i < rasters.length; i++) {
    const r = rasters[i];
    if (!r.dataUrl || !Array.isArray(r.bbox)) { out.push(r); continue; }
    const im = await decode(r.dataUrl);
    const [xmin, ymin, xmax, ymax] = r.bbox;
    const rp = reprojectImageRGBA({ xmin, ymin, xmax, ymax, width: im.width, height: im.height, data: im.data }, fromDef, toDef, im.width, im.height);
    out.push({ ...r, bbox: rp.bbox, dataUrl: encode(rp) });
    onProgress?.(i + 1, rasters.length);
    await new Promise((res) => setTimeout(res, 0)); // let the UI breathe between rasters
  }
  return out;
}
