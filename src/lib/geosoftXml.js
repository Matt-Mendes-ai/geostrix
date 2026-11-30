// TASKS.csv #2830 (GSC geophysics review) — a Geosoft grid (.grd / .gxf) carries no CRS of its own (its header's PROJ and unit fields are 0),
// but the GSC deliver a Geosoft .xml beside each one: <geosoft><dataset><georeference><projection name="NAD83 / UTM zone 19N"
// wellknown_epsg="26919">… with the same CRS as ESRI WKT. This reads it, and pairs it with its grid by name ('x.GRD.xml' or 'x.xml' for
// 'x.GRD'). Pure.
import { guessEpsgFromPrjWkt } from "./reprojectMore.js"; // TASKS.csv #3590
import { listSupportedCrs } from "./reproject.js"; // TASKS.csv #4277

// the .xml's text -> { epsg, name } | null
export function geosoftXmlCrs(text) {
  const s = String(text || "");
  if (!/<geosoft\b/i.test(s) && !/<projection\b/i.test(s)) return null;
  const proj = /<projection\b([^>]*)>/i.exec(s);
  const attr = (k) => { const m = proj && new RegExp(`\\b${k}\\s*=\\s*"([^"]*)"`, "i").exec(proj[1]); return m ? m[1] : null; };
  const name = attr("name");
  const code = Number(attr("wellknown_epsg") || attr("epsg"));
  if (Number.isInteger(code) && code > 0) return { epsg: code, name };
  // the WKT (an ESRI PROJCS / GEOGCS string) inside the projection or coordinate-system element
  const wkt = /((?:PROJCS|GEOGCS)\[[^<]+\])/i.exec(s.replace(/&quot;/g, '"'));
  const g = wkt ? guessEpsgFromPrjWkt(wkt[1]) : null;
  return g ? { epsg: Number(g), name } : null;
}
// the .xml selected with a grid, by name: 'x.GRD.xml', or 'x.xml' beside 'x.GRD'
export function sideXmlFor(file, xmls) {
  const n = String(file?.name || "").toLowerCase(), stem = n.replace(/\.[^.]+$/, "");
  return (xmls || []).find((x) => { const xn = String(x.name).toLowerCase(); return xn === `${n}.xml` || xn === `${stem}.xml`; }) || null;
}

// TASKS.csv #4277 (Kendal review) — a contractor's Geosoft grids came with a '.grd.gi' each (a binary compound file whose projection block names the CRS,
// 'WGS 84 / UTM zone 9N'), never read: the grids were taken as the project's CRS and the note said 'no readable CRS tag'. The CRS name is found among
// the file's printable text and matched to a CRS GeoStrix knows, by its full name. bytes: Uint8Array -> { epsg, name } | { epsg: null, name } (a
// name that is no known CRS) | null (no name found)
const crsKey = (n) => String(n).replace(/\s+—.*$/, "").replace(/\s+/g, " ").trim().toLowerCase();
export function geosoftGiCrs(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const runs = [];
  for (let i = 0, start = -1; i <= b.length; i++) {
    const c = i < b.length ? b[i] : 0;
    if (c >= 32 && c < 127) { if (start < 0) start = i; } else if (start >= 0) { if (i - start >= 4) runs.push(String.fromCharCode(...b.subarray(start, Math.min(i, start + 200)))); start = -1; }
  }
  const known = new Map(listSupportedCrs().map((c) => [crsKey(c.name), c.code]));
  for (const r of runs) { const code = known.get(crsKey(r)); if (code) return { epsg: code, name: r.trim() }; }
  const named = runs.find((r) => / \/ |\bUTM zone\b|\bMGA zone\b/i.test(r));
  return named ? { epsg: null, name: named.trim() } : null;
}

// TASKS.csv #4277 — the CRS a grid's side files give (a Geosoft .xml, a .prj, a Geosoft .gi, in that order), for buildRasterImport's sideCrs.
// side: { xml, prj, gi } (Files). -> { sideCrs: { epsg, from } | null, unread: the .gi's name when one was there and gave no CRS }
export async function sideFileCrs({ xml = null, prj = null, gi = null } = {}) {
  const xc = xml ? geosoftXmlCrs(await xml.text()) : null;
  if (xc) return { sideCrs: { epsg: xc.epsg, from: xml.name }, unread: null };
  const pe = prj ? guessEpsgFromPrjWkt(await prj.text()) : null;
  if (pe) return { sideCrs: { epsg: pe, from: prj.name }, unread: null };
  const g = gi ? geosoftGiCrs(new Uint8Array(await gi.arrayBuffer())) : null;
  if (g?.epsg) return { sideCrs: { epsg: g.epsg, from: gi.name }, unread: null };
  return { sideCrs: null, unread: gi ? gi.name : null };
}
