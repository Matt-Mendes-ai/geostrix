// TASKS.csv #127 — generic WMS/WFS layer consumption ("many exploration geologists pull government
// geological/geophysical WMS layers — provincial bedrock geology, airborne mag WMS, claim-tenure WFS —
// directly in QGIS"). Deliberately targets the WMS 1.1.1 / WFS 2.0 dialects rather than trying to
// negotiate the "best" version per server: WMS 1.3.0 flips EPSG:4326's axis order to (lat,lon) instead
// of (lon,lat), a well-known interoperability trap real GIS tools spend real code working around —
// 1.1.1's SRS=EPSG:4326 keeps the simple, unambiguous (lon,lat) order every other CRS already uses in
// this app, at the cost of not supporting a hypothetical WMS-1.3.0-only server (in practice extremely
// rare; every major government WMS this was checked against — DataBC, GeoBC, NRCan — serves 1.1.1
// fine). WFS 2.0's outputFormat=application/json (GeoJSON) is likewise the broadly-supported modern
// default rather than parsing GML, which every mainstream WFS server built in the last decade offers.
//
// WMS layers come back as a single rendered image for a chosen area (imported as a `rasters` drape,
// same shape manual GeoTIFF import already produces) since that's what a WMS server actually renders
// server-side — there's no vector geometry to recover from a GetMap response. WFS layers come back as
// real vector features (imported as a `boundaries` polylines layer) since that's exactly what GetFeature
// returns.
import { fetchWebLayerUrl, cancelledError, isCancelledError } from "./desktop.js"; // cancelledError: TASKS.csv #3963
import { reprojectXY, getProj4Def, getProj4DefSync, isGeographicCrs } from "./reproject.js";
import { reprojectImageRGBA } from "./reprojectMore.js"; // TASKS.csv #3590
import { arrMin, arrMax } from "./arrayStats.js"; // TASKS.csv #371 — no Math.min/max(...spread)
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language

// TASKS.csv #6069 — the address as it was typed. What it holds after the "?" used to be dropped, so a MapServer (…/mapserv?map=/maps/geology.map) answered with an error or
// another map, and a server that wants a key refused. Now it all stays, character for character, but for the settings of a WMS / WFS request (every one GeoStrix sends is in this list): it sends its own, and what is
// left of a request pasted from a browser (an old bbox, a style, exceptions as a picture, a start index) would spoil them. "#…" is never sent; "&amp;" is an address copied out of XML.
const REQUEST_SETTINGS = new Set(("service request version wmtver updatesequence sections acceptversions acceptformats exceptions layers styles srs crs bbox width height format transparent bgcolor sld sld_body "
  + "typename typenames namespace namespaces srsname outputformat count maxfeatures startindex resulttype propertyname sortby filter featureid resourceid storedquery_id").split(" "));
const plain = (s) => { try { return decodeURIComponent(s.replace(/\+/g, " ")); } catch { return s; } };
function readAddress(url) {
  const [whole] = String(url).split("#"), q = whole.indexOf("?");
  const pairs = q < 0 ? [] : whole.slice(q + 1).replace(/&amp;/gi, "&").split("&").filter(Boolean).map((raw) => { const i = raw.indexOf("="); return { raw, name: plain(i < 0 ? raw : raw.slice(0, i)).trim().toLowerCase(), value: i < 0 ? raw : raw.slice(i + 1) }; });
  return { base: q < 0 ? whole : whole.slice(0, q), kept: pairs.filter((p) => !REQUEST_SETTINGS.has(p.name)) };
}
function buildQuery(baseUrl, params) {
  const { base, kept } = readAddress(baseUrl);
  const qs = [...kept.map((p) => p.raw), ...Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)].join("&");
  return `${base}?${qs}`;
}
// #6069 — a failure's own words can repeat the address (the server's page, the fetch itself), and the address can hold a key or a login. Of an address only the server's name stays in a
// message, and none of the values typed after its "?", but for those that say which map or features were asked for.
const TELLING = /^(map|time|cql_filter|viewparams|env|lang(uage)?)$/;
function withoutAddress(message, baseUrl) {
  const { base, kept } = readAddress(baseUrl);
  let host = "", out = String(message);
  try { host = new URL(base).host; } catch { /* not an address: nothing of it to look for */ }
  out = out.replace(/\b(https?:\/\/)(?:[^\s\/?#"'<>]*@)?([^\s\/?#"'<>]+)([^\s?#"'<>]*)([?#][^\s"'<>]*)?/gi, (_, scheme, h, path, rest) => scheme + h + (h.toLowerCase() === host ? "/…" : path + (rest ? "?…" : "")));
  const secret = [...kept.filter((p) => !TELLING.test(p.name)).map((p) => p.value), ...base.split("/").slice(3).filter((s) => s.length >= 16 && /\d/.test(s))]; // a key can be part of the path too
  for (const v of secret.flatMap((s) => [s, plain(s), encodeURIComponent(plain(s))]).filter((s) => s.length >= 4).sort((a, b) => b.length - a.length)) out = out.split(v).join("…");
  return out;
}
// a server's page as text: no tags
const pageText = (s) => String(s || "").replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[a-z!?\/][^>]*>/gi, " ").replace(/\s+/g, " ").trim();
const shortened = (s) => (s.length > 300 ? `${s.slice(0, 300).replace(/\s+\S*$/, "")}…` : s); // #6072 — after the keys are out: half a key is not one that is found
// a request and the reading of its answer; what fails says so without the address. `refused` ({ where, words }): the server read the request and would not do it (#6071)
async function asking(baseUrl, params, read, opts) {
  try { return await read(await fetchWebLayerUrl(buildQuery(baseUrl, params), opts)); } catch (e) {
    if (isCancelledError(e)) throw e;
    let err = e;
    if (e?.body) { // #6071 — a refusal that came with an HTTP error: its report is read as any other
      const words = pageText(e.body);
      err = Object.assign(new Error(`${e.message.replace(/\.$/, "")}${words ? `: ${words}` : "."}`), e.status === 400 ? { refused: { where: "", words } } : {});
      if (/ExceptionReport/.test(e.body)) try { parseXml(e.body); } catch (said) { if (said.refused) err = [401, 403, 429, 503].includes(e.status) ? new Error(said.message) : said; }
    }
    throw Object.assign(new Error(shortened(withoutAddress(err?.message ?? err, baseUrl))), err?.refused ? { refused: err.refused } : {});
  }
}
const fetchXml = (baseUrl, params) => asking(baseUrl, params, ({ arrayBuffer }) => parseXml(new TextDecoder("utf-8").decode(arrayBuffer)));

function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  const errEl = doc.querySelector("parsererror");
  if (errEl) throw new Error(tr("Server response wasn't valid XML — check the URL points at a real WMS/WFS service."));
  // OGC services return HTTP 200 with a ServiceExceptionReport/ExceptionReport body as the WHOLE
  // document (not embedded inside a real one) on a bad request (wrong VERSION, unknown layer, etc) —
  // checked via the document's own ROOT element name, not a query for an <Exception> tag ANYWHERE in
  // the document: a real WMS 1.1.1 GetCapabilities response legitimately contains its own
  // <Capability><Exception><Format>...</Format></Exception></Capability> section (declaring which
  // exception MIME types the server supports), which is a normal capability declaration, not an
  // error — an earlier version of this function matched that element by mistake and reported every
  // successful capabilities fetch as a rejected request.
  const rootName = doc.documentElement?.tagName || doc.documentElement?.nodeName || "";
  if (/ServiceExceptionReport|ExceptionReport/i.test(rootName)) {
    const exc = doc.querySelector("ServiceException, Exception, ExceptionText");
    const msg = pageText(exc?.textContent);
    throw Object.assign(new Error(msg ? tr("Server rejected the request: {msg}", { msg }) : tr("Server rejected the request.")), { refused: { where: exc?.getAttribute?.("locator") || "", words: msg } });
  }
  return doc;
}

function text(el, selector) {
  const found = el.querySelector(selector);
  return found ? found.textContent.trim() : null;
}
function num(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : null; }

// ---------------- WMS ----------------

// Returns [{ name, title, abstract, bboxLonLat: [w,s,e,n] | null }] — one entry per <Layer> that has
// its own <Name> (a pure grouping/container Layer with no Name isn't individually requestable via
// GetMap, so it's skipped, matching how a real WMS client's layer tree works).
export async function fetchWmsLayers(baseUrl) {
  const doc = await fetchXml(baseUrl, { SERVICE: "WMS", REQUEST: "GetCapabilities", VERSION: "1.1.1" });
  // TASKS.csv #840 — the largest GetMap image the server will draw (WMS 1.1.1 <Service><MaxWidth>/<MaxHeight>,
  // optional; most servers that omit it still cap a request somewhere around 2048-4096 px)
  const maxWidth = num(text(doc, "Service > MaxWidth")), maxHeight = num(text(doc, "Service > MaxHeight"));
  const layerEls = Array.from(doc.querySelectorAll("Layer")).filter((el) => text(el, ":scope > Name"));
  return layerEls.map((el) => {
    const name = text(el, ":scope > Name");
    const title = text(el, ":scope > Title") || name;
    const abstract = text(el, ":scope > Abstract");
    // WMS 1.1.1's own <LatLonBoundingBox minx=".." miny=".." maxx=".." maxy=".."/> is a plain-attribute
    // element (no child text nodes), and — unlike most extent-carrying Layers below it — is often only
    // declared on an ANCESTOR Layer, not repeated on every leaf, so this walks up the tree to the
        // nearest one that has it, same as a real WMS client's inherited-property resolution.

    let bboxEl = el.querySelector(":scope > LatLonBoundingBox");
    let cur = el;
    while (!bboxEl && cur.parentElement && cur.parentElement.tagName === "Layer") {
      cur = cur.parentElement;
      bboxEl = cur.querySelector(":scope > LatLonBoundingBox");
    }
    const bboxLonLat = bboxEl
      ? [num(bboxEl.getAttribute("minx")), num(bboxEl.getAttribute("miny")), num(bboxEl.getAttribute("maxx")), num(bboxEl.getAttribute("maxy"))]
      : null;
    return { name, title, abstract, bboxLonLat: bboxLonLat && bboxLonLat.every((v) => v != null) ? bboxLonLat : null, maxWidth, maxHeight };
  });
}

// Fetches one GetMap image for a lon/lat bbox and returns it as a raster ready for store.addRaster —
// { name, bbox (project EPSG), dataUrl }. `projectEpsg` is used only to reproject the 4 corners of the
// requested lon/lat box into the project's own CRS for positioning the drape plane; the image itself is
// requested from the server in EPSG:4326 (WMS 1.1.1, so lon/lat axis order is unambiguous) and then
// warped pixel by pixel into the project CRS (TASKS.csv #418 — see below).
// TASKS.csv #543 — GetMap size from the area's real proportions. A square 1024 x 1024 over a lon/lat box stretched
// the image: at 56.5N a degree of longitude is only 0.55 of a degree of latitude, so a "square" request over a
// square-looking project box squeezed east-west detail into half the pixels it needed. Long side = `longPx`.
export function wmsImageSize(bboxLonLat, longPx = 1024) {
  const [lonMin, latMin, lonMax, latMax] = bboxLonLat;
  const midLat = ((latMin + latMax) / 2) * Math.PI / 180;
  const w = Math.max(1e-9, (lonMax - lonMin) * Math.cos(midLat)), h = Math.max(1e-9, latMax - latMin);
  const s = longPx / Math.max(w, h);
  return { width: Math.max(64, Math.round(w * s)), height: Math.max(64, Math.round(h * s)) };
}
// TASKS.csv #840 — Matt: "Bigger WMS requests for orthophoto services a user has rights to ... Today a WMS layer comes
// in at 1,024 px; stitching several requests would allow metre-scale." The detail level is the longest side of the
// imported image; a request larger than the server draws in one go is split into a grid of GetMap tiles, each at most
// `maxRequest` px, and stitched. In EPSG:4326 a WMS 1.1.1 image is linear in lon / lat with the BBOX edges on pixel
// edges, so tiles cut on whole pixels of the full image meet exactly. 4,096 px is the top: a 64 MB canvas (and as much
// again while it is warped into the project CRS), and the largest texture every GPU GeoStrix targets can hold.
export const WMS_DETAIL = {
  standard: { label: "Standard", longPx: 1024 },
  high: { label: "High", longPx: 2048 },
  veryhigh: { label: "Very high", longPx: 4096 },
};
export const WMS_DEFAULT_MAX_REQUEST = 2048; // when the server states no MaxWidth / MaxHeight
// Ground size of one pixel (metres, the longer of the two directions) for an area at a long side of `longPx`
export function wmsPixelMetres(bboxLonLat, longPx = 1024) {
  const [lonMin, latMin, lonMax, latMax] = bboxLonLat;
  const midLat = ((latMin + latMax) / 2) * Math.PI / 180;
  const wM = (lonMax - lonMin) * Math.cos(midLat) * 111320, hM = (latMax - latMin) * 110574;
  const { width, height } = wmsImageSize(bboxLonLat, longPx);
  return Math.max(wM / width, hM / height);
}
// The GetMap tiles for a width x height image: [{ x0, y0, w, h }] in its pixels, row by row, none over maxW x maxH
export function wmsTilePlan(width, height, maxW = WMS_DEFAULT_MAX_REQUEST, maxH = maxW) {
  const nx = Math.ceil(width / Math.max(64, maxW)), ny = Math.ceil(height / Math.max(64, maxH));
  const cut = (n, size) => Array.from({ length: n + 1 }, (_, i) => Math.round((i * size) / n));
  const xs = cut(nx, width), ys = cut(ny, height), out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ x0: xs[i], y0: ys[j], w: xs[i + 1] - xs[i], h: ys[j + 1] - ys[j] });
  return out;
}
// A tile's own lon / lat BBOX inside the full request (row 0 = north)
export function wmsTileBbox([lonMin, latMin, lonMax, latMax], width, height, { x0, y0, w, h }) {
  const dx = (lonMax - lonMin) / width, dy = (latMax - latMin) / height;
  return [lonMin + x0 * dx, latMax - (y0 + h) * dy, lonMin + (x0 + w) * dx, latMax - y0 * dy];
}

// TASKS.csv #543 — which area a WMS import starts with: the project's own area when there is one (a provincial
// layer's declared extent is all of BC, ~1.5-2 km a pixel at 1024 px), the layer's extent only without a project.
export function defaultWmsArea(layerBboxLonLat, projectBboxLonLat) {
  return projectBboxLonLat || layerBboxLonLat || null;
}
async function getMapTile(baseUrl, layerName, [lonMin, latMin, lonMax, latMax], width, height, transparent, format, signal) { // signal: #3963
  return asking(baseUrl, {
    SERVICE: "WMS", REQUEST: "GetMap", VERSION: "1.1.1",
    LAYERS: layerName, STYLES: "", SRS: "EPSG:4326",
    BBOX: `${lonMin},${latMin},${lonMax},${latMax}`,
    WIDTH: width, HEIGHT: height, FORMAT: format, TRANSPARENT: transparent ? "TRUE" : "FALSE",
  }, ({ contentType, arrayBuffer }) => {
    if (contentType.includes("xml") || contentType.includes("text")) {
      // A GetMap failure comes back as an XML exception with an image content-type NOT set — same
      // exception shape GetCapabilities uses, so the same parser/message extraction applies.
      const bodyText = new TextDecoder("utf-8").decode(arrayBuffer);
      // TASKS.csv #6072 — with the server's own reason, which the catch here used to swallow
      let msg = pageText(bodyText);
      try { parseXml(bodyText); } catch (err) { if (err.refused) msg = err.refused.words; }
      throw new Error(msg ? tr("Server rejected the request: {msg}", { msg }) : tr("Server rejected the map request — check the layer name and area."));
    }
    return createImageBitmap(new Blob([arrayBuffer], { type: contentType || format }));
  }, { signal });
}

export async function fetchWmsMapAsRaster({ baseUrl, layerName, bboxLonLat, projectEpsg, width, height, longPx = 1024, maxRequest = null, transparent = true, format = "image/png", onProgress, signal }) { // signal: TASKS.csv #3963 — a cancelled job stops its tile reads
  const [lonMin, latMin, lonMax, latMax] = bboxLonLat;
  if (!width || !height) ({ width, height } = wmsImageSize(bboxLonLat, longPx)); // #543 / #840
  const maxW = Math.min(4096, maxRequest?.width || WMS_DEFAULT_MAX_REQUEST), maxH = Math.min(4096, maxRequest?.height || maxRequest?.width || WMS_DEFAULT_MAX_REQUEST);
  const tiles = wmsTilePlan(width, height, maxW, maxH);
  // TASKS.csv #418 — WARP the pixels into the project CRS. The image used to be stretched over the
  // projected bounding box of its four corners, which is only right at the corners: a lon/lat grid is
  // curved and rotated in UTM, so the interior was measured 148 m off over a 10 km area at -130.1 and
  // 1,005 m off over 25 km (EPSG:3156, 56.5N). Same per-pixel warp raster.js already uses for GeoTIFF
  // drapes (#287), fast since the converter caching in #416. Pixels outside the source footprint stay
  // transparent.
  const fromDef = getProj4DefSync(4326), toDef = getProj4DefSync(projectEpsg);
  if (!fromDef || !toDef) throw new Error(tr("Can't reproject WGS84 into the project's EPSG:{projectEpsg} — unrecognized target CRS.", { projectEpsg }));
  // #840 — the tiles, two at a time (polite to a government server), each drawn at its place in the full image; a
  // tile that fails stays transparent and is counted, and if every tile fails the server's own message is thrown
  const src = document.createElement("canvas");
  src.width = width; src.height = height;
  const sctx = src.getContext("2d");
  const failed = [];
  let done = 0, next = 0;
  onProgress?.(0, tiles.length);
  const worker = async () => {
    while (next < tiles.length) {
      if (signal && signal.aborted) throw cancelledError(); // #3963
      const t = tiles[next++];
      try {
        const bmp = await getMapTile(baseUrl, layerName, wmsTileBbox(bboxLonLat, width, height, t), t.w, t.h, transparent, format, signal);
        sctx.drawImage(bmp, t.x0, t.y0, t.w, t.h);
        bmp.close?.();
      } catch (err) {
        if (isCancelledError(err)) throw err; // #3963
        failed.push(err);
      }
      onProgress?.(++done, tiles.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(2, tiles.length) }, worker));
  if (failed.length === tiles.length) throw failed[0];
  const pixels = sctx.getImageData(0, 0, width, height).data;
  const rp = reprojectImageRGBA({ xmin: lonMin, ymin: latMin, xmax: lonMax, ymax: latMax, width, height, data: pixels }, fromDef, toDef, width, height);
  const out = document.createElement("canvas");
  out.width = rp.width; out.height = rp.height;
  out.getContext("2d").putImageData(new ImageData(rp.data, rp.width, rp.height), 0, 0);
  // #840 — PNG as before up to 1,024 px (map layers keep crisp colours); larger images are stored as WebP (an orthophoto
  // as PNG at 4,096 px would add tens of MB to every autosave), which keeps the transparent edges of the warp
  const dataUrl = Math.max(width, height) > 1024 ? (() => { const w = out.toDataURL("image/webp", 0.9); return w.startsWith("data:image/webp") ? w : out.toDataURL("image/png"); })() : out.toDataURL("image/png");
  return { name: layerName, bbox: rp.bbox, dataUrl, width, height, tiles: tiles.length, failedTiles: failed.length, pixelM: wmsPixelMetres(bboxLonLat, Math.max(width, height)) };
}

// ---------------- WFS ----------------

// Returns [{ name, title }] — one per <FeatureType>. WFS 2.0's capabilities XML namespaces
// FeatureType/Name/Title under wfs:, but querySelector's implicit namespace-agnostic matching (both
// Chromium's XML parser and this app's other DOMParser-based parsers, e.g. shapefile .prj handling,
// already rely on this) finds them without needing an explicit namespace resolver.
export async function fetchWfsFeatureTypes(baseUrl) {
  const doc = await fetchXml(baseUrl, { SERVICE: "WFS", REQUEST: "GetCapabilities", VERSION: "2.0.0" });
  return Array.from(doc.querySelectorAll("FeatureType")).map((el) => ({
    name: text(el, "Name"),
    title: text(el, "Title") || text(el, "Name"),
  })).filter((f) => f.name);
}

// Walks a GeoJSON geometry (Point/LineString/Polygon and their Multi* variants) into this app's
// `polylines: {x,y}[][]` shape, reprojecting every vertex from WGS84 into the project's own CRS. A
// bare Point becomes a single-vertex "loop" — degenerate as a polyline, but round-trips through the
// existing boundary renderer as a dot rather than being silently dropped, which matters for point
// features like a claim-post or a drillhole-collar-style WFS layer.
function geometryToPolylines(geom, projectEpsg, fromEpsg = 4326, turned = false /* #6071: the second number is the easting */) {
  if (!geom) return [];
  const put = Number(fromEpsg) === Number(projectEpsg)
    ? (x, y) => (Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null)
    : (x, y) => { const p = reprojectXY(x, y, fromEpsg, projectEpsg); return p ? { x: p.x, y: p.y } : null; };
  const proj = turned ? ([y, x]) => put(x, y) : ([x, y]) => put(x, y);
  const ring = (coords) => coords.map(proj).filter(Boolean);
  switch (geom.type) {
    case "Point": return [ring([geom.coordinates])];
    case "MultiPoint": return geom.coordinates.map((c) => ring([c]));
    case "LineString": return [ring(geom.coordinates)];
    case "MultiLineString": return geom.coordinates.map(ring);
    case "Polygon": return geom.coordinates.map(ring); // each ring (outer + holes) as its own loop
    case "MultiPolygon": return geom.coordinates.flatMap((poly) => poly.map(ring));
    default: return [];
  }
}

// Fetches up to `maxFeatures` features from one WFS layer and returns them as one `boundaries`-ready
// entry: { name, polylines }. No server-side spatial filter is applied (WFS servers vary too much in
// BBOX-filter syntax/CRS handling to do this reliably across arbitrary servers) — if `clipBboxLonLat`
// is given, features are filtered CLIENT-SIDE after fetching by discarding any whose own vertices fall
// entirely outside that box, which is exactly right for "don't clutter my view with the whole
// province's claims" without depending on the server understanding a spatial filter at all.
// TASKS.csv #417 — the request used to name no CRS and no area, and then treated every coordinate as
// lon/lat. DataBC's WFS (the MTO tenure layers #127 was built for) answers in BC Albers (EPSG:3005)
// metres by default, so claims were projected as if metres were degrees; and COUNT with no BBOX returned
// the first N features in the PROVINCE, which the client-side clip then usually threw away entirely.
// Now: ask for the project's own CRS (a projected CRS has no axis-order ambiguity) and a BBOX of the
// area in that CRS; read the CRS the server says it used (GeoJSON `crs`) and reproject from it. If the
// server refuses those parameters, fall back to the plain request and refuse coordinates that are
// clearly not lon/lat when the server doesn't say what they are, instead of drawing them wrong.
// #6071 — the last number: "EPSG:3005", "urn:ogc:def:crs:EPSG::3005", with a version before it ("EPSG:6.9:3005", "EPSG/0/3005"), "epsg.xml#3005"
function epsgFromCrsName(name) {
  const m = /EPSG.*?(\d+)\s*$/i.exec(String(name || ""));
  return m ? Number(m[1]) : null;
}
// #6071 — the box of each feature as the server wrote it: [first min, second min, first max, second max]
const writtenBoxes = (features) => features.map((f) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => { if (typeof c?.[0] === "number") { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else if (Array.isArray(c)) c.forEach(walk); };
  walk(f.geometry?.coordinates);
  return b;
}).filter((b) => b.every(Number.isFinite));
const turnBox = ([a, b, c, d]) => [b, a, d, c], meet = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const inDegrees = (boxes) => boxes.filter(([a, b, c, d]) => a >= -180.5 && c <= 180.5 && b >= -90.5 && d <= 90.5).length * 2 >= boxes.length; // most of them: one broken feature decides nothing
// #6071 — servers disagree on which axis comes first. Turned round only when nothing else fits: a "latitude" past 90, or an answer that meets the project's area that way and not as written.
function axesTurned(boxes, epsg, areaLonLat) {
  if (isGeographicCrs(epsg) && !inDegrees(boxes)) return true;
  if (!areaLonLat) return false;
  const [w, s, e, n] = areaLonLat, pts = [[w, s], [e, s], [e, n], [w, n]].map(([x, y]) => reprojectXY(x, y, 4326, epsg));
  if (!pts.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))) return false;
  const area = [arrMin(pts.map((p) => p.x)), arrMin(pts.map((p) => p.y)), arrMax(pts.map((p) => p.x)), arrMax(pts.map((p) => p.y))];
  return !boxes.some((b) => meet(b, area)) && boxes.some((b) => meet(turnBox(b), area));
}
// #6071 — the plain request is for a server that would not take our coordinate system or area; a layer it does not have is refused the same way twice
const worthAskingPlainly = ({ where, words }) => !/type_?name|layer/i.test(where) && (/srs|crs|bbox/i.test(where) || !(/feature ?type|type ?name|layer/i.test(words) && /unknown|exist|not found|no such|could ?n.t find|could not find/i.test(words)));
async function wfsGetFeature(baseUrl, params, signal) { // signal: #3963
  return asking(baseUrl, params, ({ contentType, arrayBuffer }) => {
    const bodyText = new TextDecoder("utf-8").decode(arrayBuffer);
    if (contentType.includes("xml")) parseXml(bodyText); // a refusal is thrown with the server's words; GML is no GeoJSON
    try { return JSON.parse(bodyText); } catch { throw new Error(tr("Try another layer: the server did not return valid GeoJSON. It may not support OUTPUTFORMAT=application/json, or it may need GML, which GeoStrix does not read.")); }
  }, { signal });
}
const WFS_NORTHING_FIRST = new Set([2193]); // projected CRSs in this app whose EPSG axis order is northing, easting
export async function fetchWfsFeaturesAsBoundary({ baseUrl, typeName, projectEpsg, maxFeatures = 2000, clipBboxLonLat = null, areaBboxLonLat = clipBboxLonLat /* #6071: where the project is, clipped to or not */, signal }) { // signal: TASKS.csv #3963
  const base = { SERVICE: "WFS", REQUEST: "GetFeature", VERSION: "2.0.0", TYPENAMES: typeName, OUTPUTFORMAT: "application/json", COUNT: maxFeatures };
  let areaProj = null;
  const ownFilter = readAddress(baseUrl).kept.some((p) => p.name === "cql_filter"); // #6069 — a server takes a filter or a BBOX, not both: the area is then cut below
  if (clipBboxLonLat && !ownFilter && projectEpsg && ![4326, 4269, 4617, 4258, 4283].includes(Number(projectEpsg))) {
    const [cxMin, cyMin, cxMax, cyMax] = clipBboxLonLat;
    const pts = [[cxMin, cyMin], [cxMax, cyMin], [cxMax, cyMax], [cxMin, cyMax]].map(([x, y]) => reprojectXY(x, y, 4326, projectEpsg));
    if (pts.every(Boolean)) areaProj = [arrMin(pts.map((q) => q.x)), arrMin(pts.map((q) => q.y)), arrMax(pts.map((q) => q.x)), arrMax(pts.map((q) => q.y))];
  }
  let geojson, askedEpsg = null, usedServerFilter = false;
  // Geographic project CRSs are skipped here: WFS 2.0 puts their axes lat/lon, which servers disagree on.
  const projected = projectEpsg && ![4326, 4269, 4617, 4258, 4283].includes(Number(projectEpsg));
  if (projected) {
    try {
      // TASKS.csv #727 — the urn form makes a server honour the EPSG axis order, which for NZTM (2193) is northing
      // first: the BBOX would select nothing and the features come back swapped. For such a CRS the plain
      // "EPSG:n" form (easting, northing, as servers have always read it) is asked for instead.
      const crs = WFS_NORTHING_FIRST.has(Number(projectEpsg)) ? `EPSG:${projectEpsg}` : `urn:ogc:def:crs:EPSG::${projectEpsg}`;
      geojson = await wfsGetFeature(baseUrl, {
        ...base, SRSNAME: crs,
        ...(areaProj ? { BBOX: `${areaProj.join(",")},${crs}` } : {}),
      }, signal);
      askedEpsg = Number(projectEpsg); usedServerFilter = !!areaProj;
    } catch (err) {
      if (!err.refused || !worthAskingPlainly(err.refused)) throw err;
      geojson = null; // server doesn't accept SRSNAME/BBOX — plain request below
    }
  }
  const plainly = !geojson;
  if (!geojson) geojson = await wfsGetFeature(baseUrl, base, signal);
  const features = geojson.features || [];
  if (!features.length) throw new Error(usedServerFilter ? tr("No features of this layer fall inside the project area.") : tr("No features returned for this layer."));
  // Which CRS are these coordinates in? The server's own statement wins, then what we asked for, then
  // WGS84 only if the numbers actually look like degrees.
  const crsSaid = geojson.crs?.properties, fromEpsg = epsgFromCrsName(crsSaid?.name) || (/^epsg$/i.test(geojson.crs?.type) && Number(crsSaid?.code)) || askedEpsg || 4326;
  if (!(await getProj4Def(fromEpsg))) throw new Error(tr("This layer is in EPSG:{code}, which GeoStrix doesn't read. Try another layer.", { code: fromEpsg })); // #6071 — a registry code loads on demand
  let turned = false;
  if (plainly) { // #6071
    const boxes = writtenBoxes(features);
    if (isGeographicCrs(fromEpsg) && !inDegrees(boxes) && !inDegrees(boxes.map(turnBox))) throw new Error(tr("This server returned projected coordinates (metres) without saying which coordinate system they are in, so they can't be placed correctly. Try another layer or server."));
    turned = axesTurned(boxes, fromEpsg, areaBboxLonLat);
  }
  // TASKS.csv #544 — keep each feature's attributes (tenure number, owner, good-to date...) with its parts, so the
  // layer can come in as a Map layer that is labelled, coloured and queried by them. `polylines` stays for the
  // boundary-line import; `owner[i]` is the feature index of polylines[i] so the clip below can drop both together.
  let polylines = [], owner = [];
  features.forEach((f, fi) => { for (const pl of geometryToPolylines(f.geometry, projectEpsg, fromEpsg, turned)) { polylines.push(pl); owner.push(fi); } });
  let clippedCount = 0;
  // #417 — when the server already filtered by BBOX, its answer is "features that intersect the area";
  // re-clipping by "has a vertex inside" threw away big claims that cross the area (31 of 192 in a live
  // DataBC test). Without a server filter, clip by bounding-box OVERLAP for the same reason.
  if (clipBboxLonLat && !usedServerFilter) {
    const [cxMin, cyMin, cxMax, cyMax] = clipBboxLonLat;
    const corner = reprojectXY(cxMin, cyMin, 4326, projectEpsg), corner2 = reprojectXY(cxMax, cyMax, 4326, projectEpsg);
    if (corner && corner2) {
      const xmin = Math.min(corner.x, corner2.x), xmax = Math.max(corner.x, corner2.x);
      const ymin = Math.min(corner.y, corner2.y), ymax = Math.max(corner.y, corner2.y);
      const before = polylines.length;
      const keep = polylines.map((loop) => {
        let lx0 = Infinity, ly0 = Infinity, lx1 = -Infinity, ly1 = -Infinity;
        for (const p of loop) { if (p.x < lx0) lx0 = p.x; if (p.x > lx1) lx1 = p.x; if (p.y < ly0) ly0 = p.y; if (p.y > ly1) ly1 = p.y; }
        return lx1 >= xmin && lx0 <= xmax && ly1 >= ymin && ly0 <= ymax;
      });
      polylines = polylines.filter((_, k) => keep[k]); owner = owner.filter((_, k) => keep[k]);
      clippedCount = before - polylines.length;
    }
  }
  if (!polylines.length) throw new Error(tr("Every feature fell outside the current project area after clipping — try without clipping, or check this is really the right layer."));
  // #544 — one map-layer feature per source feature, with its properties as attributes (flat values only:
  // a nested object becomes its JSON text so it still shows up rather than as "[object Object]")
  const partsByFeature = new Map();
  polylines.forEach((pl, k) => { if (!partsByFeature.has(owner[k])) partsByFeature.set(owner[k], []); partsByFeature.get(owner[k]).push(pl.map((q) => [q.x, q.y])); });
  const flat = (props) => Object.fromEntries(Object.entries(props || {}).map(([k, v]) => [k, v != null && typeof v === "object" ? JSON.stringify(v) : v]));
  const mapFeatures = [...partsByFeature].map(([fi, parts]) => ({ parts, attributes: flat(features[fi].properties) }));
  const kinds = new Set(features.map((f) => f.geometry?.type).filter(Boolean));
  const geomType = [...kinds].every((t) => /Polygon$/.test(t)) ? "polygon" : [...kinds].every((t) => /LineString$/.test(t)) ? "polyline" : null;
  // #544 — exactly COUNT back means the server stopped at our cap: the layer may well have more in the area
  const truncated = features.length >= maxFeatures;
  return { name: typeName, polylines, totalFeatures: features.length, clippedCount, mapFeatures, geomType, truncated, maxFeatures };
}

// TASKS.csv #544 — which attribute to colour a WFS Map layer by. guessStyleField falls back to the first field, and on
// a WFS layer that is its id (DataBC tenure: TENURE_NUMBER_ID, one colour per claim). Keep the guess unless it is an
// id (a different value on every feature) or has too many values to read; then prefer an owner / status field, then
// a type / description, then whatever splits the layer into the fewest groups (2..30).
export function pickWfsStyleField(features, fields, current) {
  const n = features.length;
  const distinct = (f) => new Set(features.map((ft) => { const v = ft.attributes?.[f]; return v == null || v === "" ? null : String(v); })).size;
  if (current && n > 0) { const d = distinct(current); if (d <= 30 && !(n > 3 && d === n)) return current; }
  const usable = fields.map((f) => [f, distinct(f)]).filter(([f, d]) => d > 1 && d <= 30 && !(n > 3 && d === n) && !/(^|_)(id|objectid|fid|gid)$|timestamp|userid|_date$|area|length|count/i.test(f));
  for (const re of [/owner|holder|client_name|operator|company/i, /status/i, /desc|type|class|unit|lith/i]) {
    const hit = usable.find(([f]) => re.test(f));
    if (hit) return hit[0];
  }
  usable.sort((a, b) => a[1] - b[1]);
  return usable[0]?.[0] || current;
}

// TASKS.csv #544 — "the server's first 2,000 features — there may be more" for the import notice ("" when complete)
export function wfsTruncationText({ truncated, maxFeatures }) {
  return truncated ? tr("Tick \"Limit to the current project area\", or work in a smaller area, to get them all: this is only the server's first {v} features, and the layer may have more here.", { v: Number(maxFeatures).toLocaleString("en-US") }) : "";
}
