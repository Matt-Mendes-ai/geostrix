// TASKS.csv #316/#317/#318 — surface mapping data: GIS map layers (GeoPackage / shapefile polygons,
// lines, points) styled by an attribute, draped onto the DTM; outcrop structural measurements; and the
// geometry needed to project mapped geology underground (unit-to-unit contact traces, dip projection).
//
// Matt's request: "we need a way to import surface mapping data and use that do project surface geology
// underground, also we should be able to drape shape files and geopackages onto the DTM/SRTM".
//
// Everything in this file is pure (no React, no three.js) so it can be checked in plain Node. The only
// canvas dependency is drawMapLayer, which is handed a 2D context by the caller.
//
// WHY A MAP IS DRAPED AS A TEXTURE, NOT AS TRIANGULATED POLYGONS. A filled polygon triangulated in plan
// and then pushed onto the terrain only follows the ground at its own vertices — a 400 m polygon edge
// with two vertices cuts straight through every ridge and valley between them, and would have to be
// re-tessellated against the terrain grid to sit on it. Rasterizing the map into an image and draping
// that image on a terrain-conforming grid (the exact path GeoTIFF rasters already take, #81) follows
// the ground everywhere at the terrain's own resolution, costs one draw call however many polygons the
// map has, and handles holes and multipart units for free via the even-odd fill rule. The cost is a
// finite texel size, chosen per layer below (~1 m/px, capped).
import { placeParts } from "./damagedParts.js"; // TASKS.csv #5425
import { graduatedClassKey } from "./graduatedClass.js"; // TASKS.csv #1600
import { lineWidthPx, DEFAULT_LINE_PX } from "./lineWidth.js"; // TASKS.csv #5230
import { isNoValue } from "./nullText.js"; // TASKS.csv #4246
import { assignCodeColours } from "./codeColour.js"; // TASKS.csv #4244
import { mapUnitMetres } from "./metreUnits.js"; // TASKS.csv #5367
import { isGeographicCrs } from "./crsDefs.js"; // roundedDegrees, #5460

// ---------- .qml (QGIS layer style) ----------

// QGIS writes colours as "r,g,b,a" optionally followed by ",rgb:..." / ",hsv:..." — the first four
// integers are always the 8-bit RGBA, whatever colour model follows.
function qmlColor(value) {
  if (!value) return null;
  const m = String(value).match(/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+))?/);
  if (!m) return null;
  const hex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0");
  return { hex: `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`, alpha: m[4] == null ? 1 : Number(m[4]) / 255 };
}

function xmlAttr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? decodeXmlEntities(m[1]) : null;
}
function decodeXmlEntities(s) {
  return s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

// Parses the categorized-symbol renderer out of a QGIS .qml. Deliberately a tolerant regex reader rather
// than DOMParser, so it runs identically in Node (for verification) and the renderer, and a .qml with
// sections this doesn't understand (labels, forms, 3D, QField config — the sample has all of these) is
// simply ignored rather than rejected. Returns null when the file has no categorized renderer (a single-
// symbol or graduated style) — the caller keeps its auto-generated colours in that case.
//
// { field, categories: [{ value, label, color, outline, visible }], opacity }
export function parseQmlStyle(text) {
  if (!text) return null;
  const rendererMatch = text.match(/<renderer-v2\b[^>]*>/);
  if (!rendererMatch) return null;
  const rendererTag = rendererMatch[0];
  if (xmlAttr(rendererTag, "type") !== "categorizedSymbol") return null;
  const field = xmlAttr(rendererTag, "attr");
  const rendererBody = text.slice(rendererMatch.index, text.indexOf("</renderer-v2>", rendererMatch.index));

  // <symbols> holds one <symbol name="N"> per category. The FIRST symbol layer's fill/line/marker colour
  // is taken; multi-layer symbols (a fill plus a hatch overlay) are reduced to that base colour.
  const symbolsStart = rendererBody.indexOf("<symbols>");
  const symbolsEnd = rendererBody.indexOf("</symbols>");
  const symbolColors = {};
  if (symbolsStart >= 0 && symbolsEnd > symbolsStart) {
    const symbolsBody = rendererBody.slice(symbolsStart, symbolsEnd);
    const re = /<symbol\b[^>]*>/g;
    let m;
    const starts = [];
    while ((m = re.exec(symbolsBody))) starts.push({ index: m.index, tag: m[0] });
    starts.forEach((s, i) => {
      const body = symbolsBody.slice(s.index, i + 1 < starts.length ? starts[i + 1].index : symbolsBody.length);
      // TASKS.csv #1065 (review #1016) — QGIS up to ~3.16 wrote symbol-layer properties as <prop k="color" v="r,g,b,a"/>
      // (3.18-3.24 wrote both forms): read either, in either attribute order. Only the <Option> form was read, so an
      // older .qml gave every category #999999 grey and replaced the good automatic colours without a word.
      const opt = (name) => {
        const om = body.match(new RegExp(`<Option[^>]*name="${name}"[^>]*value="([^"]*)"`)) || body.match(new RegExp(`<Option[^>]*value="([^"]*)"[^>]*name="${name}"`))
          || body.match(new RegExp(`<prop[^>]*k="${name}"[^>]*v="([^"]*)"`)) || body.match(new RegExp(`<prop[^>]*v="([^"]*)"[^>]*k="${name}"`));
        return om ? qmlColor(om[1]) : null;
      };
      const fill = opt("color") || opt("line_color");
      const outline = opt("outline_color");
      const symAlpha = Number(xmlAttr(s.tag, "alpha") ?? 1);
      symbolColors[xmlAttr(s.tag, "name")] = { fill, outline, alpha: Number.isFinite(symAlpha) ? symAlpha : 1 };
    });
  }

  const categories = [];
  const catRe = /<category\b[^>]*\/?>/g;
  let cm;
  while ((cm = catRe.exec(rendererBody))) {
    const tag = cm[0];
    const type = xmlAttr(tag, "type");
    const value = type === "NULL" ? null : xmlAttr(tag, "value");
    const sym = symbolColors[xmlAttr(tag, "symbol")] || {};
    const label = xmlAttr(tag, "label");
    categories.push({
      value,
      label: label || (value == null ? "(no value)" : value),
      color: sym.fill?.hex || null, // #1065 — null: the category keeps its automatic colour (was a silent #999999)
      outline: sym.outline?.hex || null,
      visible: xmlAttr(tag, "render") !== "false",
    });
  }
  const opacityMatch = text.match(/<layerOpacity>\s*([\d.]+)\s*<\/layerOpacity>/);
  const opacity = opacityMatch ? Number(opacityMatch[1]) : 1;
  return { field, categories, opacity: Number.isFinite(opacity) ? opacity : 1 };
}

// ---------- categories ----------

// Distinct values of `field`, in first-seen order, each with a colour from `colorFor(value)`.
export function autoCategories(features, field, colorFor) {
  const seen = new Map();
  features.forEach((f) => {
    const v = f.attributes?.[field];
    const key = isNoValue(v) ? null : String(v); // #4246: NULL / NA / - are the no-value class
    if (!seen.has(key)) seen.set(key, 0);
    seen.set(key, seen.get(key) + 1);
  });
  const codeColours = assignCodeColours([...seen.keys()].filter((k) => k != null)); // TASKS.csv #4244 — a code's colour comes from the code: the same as on the rock chips and the drawn polygons
  return Array.from(seen.entries()).map(([value, count]) => ({
    value, label: value == null ? "(no value)" : value, color: (value != null && codeColours.get(String(value).trim())) || colorFor(value), outline: null, visible: true, count,
  }));
}

// Applies a parsed .qml onto a layer's categories: every value the style knows takes the style's colour/
// label/visibility; values present in the data but absent from the style keep their auto colour (a
// style saved before a new unit was mapped shouldn't make that unit vanish). Values only in the style
// are dropped — they'd be legend rows with nothing on the map. QML matches on the STORED value, which is
// why "Epiclastics" (value) keeps its long label "mafic-intermediate epiclastics (...)".
export function applyQmlToCategories(categories, qml) {
  if (!qml) return categories;
  const byValue = new Map(qml.categories.map((c) => [c.value == null ? null : String(c.value), c]));
  return categories.map((c) => {
    const s = byValue.get(c.value);
    return s ? { ...c, color: s.color || c.color, outline: s.outline, label: s.label || c.label, visible: s.visible } : c; // || c.color: #1065
  });
}

// Picks the attribute most likely to be the unit/lithology column when no style says which.
export function guessStyleField(fields) {
  const prefs = [/^lith/i, /^unit/i, /^geol/i, /^rock/i, /^formation/i, /^map_?unit/i, /^code/i, /^name$/i, /^type$/i];
  for (const re of prefs) { const f = fields.find((x) => re.test(x)); if (f) return f; }
  return fields[0] || null;
}

// ---------- normalizing an imported vector layer ----------

const r2 = (v) => Math.round(v * 100) / 100, r7 = (v) => Math.round(v * 1e7) / 1e7;
const degreesRange = (x, y) => Math.abs(x) <= 360 && Math.abs(y) <= 90;
// a vertex as it is stored: metres to 1 cm, longitude / latitude to 7 decimals (#5460)
export const roundXY = (x, y) => (degreesRange(x, y) ? [r7(x), r7(y)] : [r2(x), r2(y)]);
// a layer from a file in longitude / latitude, saved while vertices were still cut to 2 decimals: every one is in range and has no third decimal,
// and some have a second one (a graticule or a box drawn in round steps has none). A file with no CRS of its own cannot be told apart: false.
export function roundedDegrees(layer) {
  if (!layer?.sourceEpsg || !isGeographicCrs(layer.sourceEpsg)) return false;
  let fine = 0;
  for (const f of layer.features || []) for (const part of f.parts || []) for (const [x, y] of part) {
    if (!degreesRange(x, y) || Math.abs(x - r2(x)) > 1e-9 || Math.abs(y - r2(y)) > 1e-9) return false;
    if (Math.abs(x * 10 - Math.round(x * 10)) > 1e-6 || Math.abs(y * 10 - Math.round(y * 10)) > 1e-6) fine++;
  }
  return fine >= 3;
}

// `layer`: parser output { name, features: [{ geometry, parts, attributes }], geomType, epsg }.
// `transform(x, y)` -> [x, y] reprojects into the project CRS (identity when the CRS already matches).
// Coordinates are stored rounded to 1 cm (same precision decision as store.jsx's generatedSurfaces) —
// hand-digitized map vertices carry 17 significant digits of noise otherwise. A vertex that reads as longitude / latitude keeps 7 decimals:
// 2 of them are about 1 km (#5447). A small local grid gets the extra digits too, which costs nothing but text.
export function normalizeMapLayer(layer, transform = (x, y) => [x, y]) {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  const features = [];
  let withZ = 0, nonZeroZ = 0; // TASKS.csv #1601 — vertices carrying their own elevation (GeoJSON [x, y, z], GPX <ele>)
  const damaged = []; // TASKS.csv #5425 — parts with a point the project's CRS cannot hold: not kept as NaN
  (layer.features || []).forEach((f, n) => {
    const srcParts = f.parts && f.parts.length ? f.parts : [f.geometry || []];
    const { pieces, bad } = placeParts(srcParts, (v, pi, vi) => { const [x, y] = transform(v[0], v[1]); return { x, y, v, pi, vi }; }, { ring: layer.geomType === "polygon", rings: f.rings });
    for (const { k, hole } of bad) damaged.push({ feature: f.ref ?? n + 1, part: f.rings?.[k]?.[1] ?? k + 1, hole: !!hole });
    const parts = pieces.map(({ pts }) => pts.map(({ x: tx, y: ty, v, pi, vi }) => {
      const z = v[2];
      if (tx < xmin) xmin = tx; if (tx > xmax) xmax = tx;
      if (ty < ymin) ymin = ty; if (ty > ymax) ymax = ty;
      const zz = Number.isFinite(z) ? z : pi === 0 && Number.isFinite(f.zs?.[vi]) ? f.zs[vi] : Number.isFinite(f.z) ? f.z : null; // GPX: f.z (waypoint), f.zs (track)
      if (zz != null) { withZ++; if (zz !== 0) nonZeroZ++; return [...roundXY(tx, ty), r2(zz)]; }
      return roundXY(tx, ty);
    }));
    if (!parts.length) return;
    features.push({ parts, attributes: f.attributes || {} });
  });
  // #1601 - every z exactly 0 is no elevation: the shapefile reader fills 0 for 2D shapes, and many 3D files carry a blank Z
  if (withZ && !nonZeroZ) { withZ = 0; features.forEach((f) => { f.parts = f.parts.map((part) => part.map((v) => (v.length > 2 ? [v[0], v[1]] : v))); }); }
  const fields = Array.from(features.reduce((s, f) => { Object.keys(f.attributes).forEach((k) => s.add(k)); return s; }, new Set()));
  return {
    name: layer.name,
    geomType: layer.geomType || "polygon",
    features,
    fields,
    bbox: features.length ? [xmin, ymin, xmax, ymax] : null,
    ...(withZ ? { hasZ: true } : {}), // #1601
    ...(damaged.length ? { damaged } : {}), // #5425
  };
}

// TASKS.csv #1600 - the category a feature is drawn in: its graduated class when the layer has breaks, else its value
export function layerCategoryValue(layer, feature) {
  return layer.styleBreaks?.length ? graduatedClassKey(feature.attributes?.[layer.styleField], layer.styleBreaks) : featureCategoryValue(feature, layer.styleField);
}
export function featureCategoryValue(feature, field) {
  const v = feature.attributes?.[field];
  return isNoValue(v) ? null : String(v); // #4246
}

// ---------- which unit the map shows at a point ----------
// TASKS.csv #5583 — drawMapLayer fills the polygons in their order, so the LAST one that holds a point covers the others. The comparisons and groupings took
// the first: two overlapping units in the other order turned 100 % agreement with a model into 0 %. A hidden category is not drawn, so it covers nothing; where
// only hidden ones lie they still answer (hiding a unit to read the map must not move samples off it).
export function unitPolygons(layer, field = layer?.styleField) {
  const cats = layer?.styleField ? new Map((layer.categories || []).map((c) => [c.value, c])) : null;
  return (layer?.features || []).map((f) => {
    const parts = f.parts || [], unit = featureCategoryValue(f, field);
    return { parts, box: ringsBbox(parts), unit, name: unit == null ? null : unit.trim().toLowerCase(), hidden: cats?.get(layerCategoryValue(layer, f))?.visible === false };
  });
}
const holds = (p, x, y) => p.box !== null && x >= p.box[0] && x <= p.box[2] && y >= p.box[1] && y <= p.box[3] && pointInRings([x, y], p.parts);
export function polygonOnTop(polys, x, y) {
  let hidden = null;
  for (let i = polys.length - 1; i >= 0; i--) {
    if (!holds(polys[i], x, y)) continue;
    if (!polys[i].hidden) return polys[i];
    hidden ||= polys[i];
  }
  return hidden;
}
// whether a shown polygon of another unit lies at the point too, under the one on top
export function otherUnitUnder(polys, x, y, top) {
  if (!top?.name || top.hidden) return false;
  for (let i = polys.indexOf(top) - 1; i >= 0; i--) { const p = polys[i]; if (!p.hidden && p.name !== null && p.name !== top.name && holds(p, x, y)) return true; } // none over the top one holds it
  return false;
}

// ---------- rasterize for draping ----------

// Texture size for a layer: ~targetMetresPerPixel, longest side capped at maxSize (GPU texture budget —
// a 4096 texture is ~64 MB with mipmaps, so a small/modest-hardware cap of 4096 is used by default) and
// floored at 512 so a tiny outcrop map isn't blurry.
export function mapTextureSize(bbox, { targetMetresPerPixel = 1, maxSize = 4096 } = {}) {
  const w = Math.max(1e-6, bbox[2] - bbox[0]), h = Math.max(1e-6, bbox[3] - bbox[1]);
  const long = Math.max(w, h);
  const longPx = Math.round(Math.min(maxSize, Math.max(512, long / targetMetresPerPixel)));
  const scale = longPx / long;
  return { width: Math.max(2, Math.round(w * scale)), height: Math.max(2, Math.round(h * scale)), metresPerPixel: 1 / scale };
}

// Draws the layer into a 2D canvas context covering `bbox` (north up). Polygons fill with the even-odd
// rule (every ring of a feature in one path, so holes and multipart units are right) and get a thin
// outline; lines stroke; points dot. Hidden categories are skipped. Returns the number of features drawn.
export function drawMapLayer(ctx, layer, bbox, width, height, { minLinePx = 1, thin = false } = {}) {
  const [xmin, ymin, xmax, ymax] = bbox;
  const sx = width / (xmax - xmin), sy = height / (ymax - ymin);
  const px = (x) => (x - xmin) * sx;
  const py = (y) => (ymax - y) * sy;
  const catByValue = new Map((layer.categories || []).map((c) => [c.value, c]));
  const fallback = { color: layer.color || "#e2a63c", outline: null, visible: true };
  const outlineOn = layer.showOutlines !== false;
  const lineWidth = Math.max(minLinePx, Math.min(4, (layer.lineWidthM || 2) * Math.min(sx, sy)));
  ctx.clearRect(0, 0, width, height);
  // thin (#5868, the smaller sizes): vertices within half a pixel of the last one kept, and dots on a pixel already dotted, add nothing to see
  const along = !thin ? (line) => line : (line) => { let a = null; return line.filter((p, i) => { if (a && i < line.length - 1 && Math.abs(p[0] - a[0]) * sx < 0.5 && Math.abs(p[1] - a[1]) * sy < 0.5) return false; a = p; return true; }); };
  const dotted = thin ? new Set() : null;
  let drawn = 0;
  const pass = (kind) => layer.features.forEach((f) => {
    const cat = layer.styleField ? (catByValue.get(layerCategoryValue(layer, f)) || fallback) : fallback; // #1600
    if (cat.visible === false) return;
    if (layer.geomType === "polygon") {
      ctx.beginPath();
      f.parts.forEach((ring) => {
        ring.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
        ctx.closePath();
      });
      if (kind === "fill") { ctx.fillStyle = cat.color; ctx.fill("evenodd"); drawn++; }
      else if (outlineOn) { ctx.strokeStyle = cat.outline || "#232323"; ctx.lineWidth = 1; ctx.stroke(); }
    } else if (layer.geomType === "polyline") {
      if (kind !== "fill") return;
      ctx.strokeStyle = cat.color; ctx.lineWidth = lineWidth; ctx.lineJoin = "round"; ctx.lineCap = "round";
      f.parts.forEach((line) => {
        ctx.beginPath();
        along(line).forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
        ctx.stroke();
      });
      drawn++;
    } else {
      if (kind !== "fill") return;
      ctx.fillStyle = cat.color;
      const r = thin ? 1 : Math.max(2, lineWidth * 1.5); // thin: 2 pixels across, or thousands of dots run together
      f.parts.forEach((part) => part.forEach(([x, y]) => { if (dotted) { const k = `${cat.color}${Math.round(px(x))},${Math.round(py(y))}`; if (dotted.has(k)) return; dotted.add(k); } ctx.beginPath(); ctx.arc(px(x), py(y), r, 0, Math.PI * 2); ctx.fill(); }));
      drawn++;
    }
  });
  pass("fill");
  if (layer.geomType === "polygon") pass("outline"); // outlines after ALL fills, so a neighbour's fill never covers a shared edge
  return drawn;
}

// TASKS.csv #5868 (Matt: a finished line was gone from the 3D view over the Blake River grid) — a line is painted a few metres wide into the layer's picture, so seen
// from far enough it is a fraction of a screen pixel, and the picture's smaller sizes (mipmaps), averaged from the full one, faded it to nothing. A line or point
// layer paints each smaller size itself, its lines as wide there as on the Maps plan (1 pixel where so many would run together: over CROWDED of the picture). The full
// size (near) is as it was, and so are polygon layers (null).
// makeCanvas(w, h) -> a canvas. -> [the full canvas, then half, quarter ... 1 x 1]
const CROWDED = 0.25;
// The box a draped layer's picture covers: its bbox plus a little, so nothing on its edge is cut in half. A line running due east or north has a box as thin as
// itself, with no room for a wider line in it: a line or point layer's box is at least 1/25 of its longer side across (the longer side, so the picture's scale, is as it was).
export function mapDrapeBox(layer) {
  const [x0, y0, x1, y1] = layer.bbox, w = x1 - x0, h = y1 - y0, pad = Math.max(w, h) / 2000 + 1;
  const least = layer.geomType === "polygon" ? 0 : Math.max(w, h) / 25;
  const px = Math.max(pad, (least - w) / 2), py = Math.max(pad, (least - h) / 2);
  return [x0 - px, y0 - py, x1 + px, y1 + py];
}
const lineLengths = (parts) => (parts || []).reduce((n, p) => { for (let i = 1; i < p.length; i++) n += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return n; }, 0);
export function mapMipCanvases(layer, bbox, full, makeCanvas) {
  if (layer.geomType === "polygon") return null;
  const out = [full], m = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]);
  const length = layer.geomType === "polyline" ? layer.features.reduce((n, f) => n + lineLengths(f.parts), 0) : 0;
  for (let w = full.width, h = full.height; w > 1 || h > 1;) {
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    const c = makeCanvas(w, h);
    const crowded = (length * DEFAULT_LINE_PX * (bbox[2] - bbox[0])) / w / m > CROWDED; // the share of the picture the lines would cover
    drawMapLayer(c.getContext("2d"), layer, bbox, w, h, { minLinePx: crowded ? 1 : DEFAULT_LINE_PX, thin: true });
    out.push(c);
  }
  return out;
}

// TASKS.csv #5230 — a line layer with a chosen width is drawn on the Maps plan as lines at that width (a texture's lines were a hairline once zoomed out): the
// features in view only, in their category colours, hidden categories skipped. X / Y map map coordinates to plan pixels; view: [xmin, ymin, xmax, ymax].
// -> the number of features drawn
export function drawMapLineLayer(ctx, layer, X, Y, view, alpha = 1) {
  const catByValue = new Map((layer.categories || []).map((c) => [c.value, c]));
  const fallback = { color: layer.color || "#e2a63c", visible: true };
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineWidth = lineWidthPx(layer); ctx.lineJoin = "round"; ctx.lineCap = "round";
  let drawn = 0;
  for (const f of layer.features || []) {
    const cat = layer.styleField ? (catByValue.get(layerCategoryValue(layer, f)) || fallback) : fallback;
    if (cat.visible === false) continue;
    let seen = false;
    ctx.strokeStyle = cat.color;
    for (const line of f.parts || []) {
      if (line.length < 2) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of line) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
      if (x1 < view[0] || x0 > view[2] || y1 < view[1] || y0 > view[3]) continue;
      ctx.beginPath();
      line.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke(); seen = true;
    }
    if (seen) drawn++;
  }
  ctx.restore();
  return drawn;
}

// A signature of everything that changes the rasterized image (not opacity/visibility/drape, which are
// material/mesh properties) — lets the renderer skip re-rasterizing on unrelated edits.
export function mapStyleSignature(layer) {
  // TASKS.csv #1152 — the vertex count too: an interpretation layer gains and loses lines after it is first drawn
  const vertices = (layer.features || []).reduce((n, f) => n + (f.parts || []).reduce((m, p) => m + p.length, 0), 0);
  return JSON.stringify([layer.styleField, layer.styleBreaks || null, layer.showOutlines, layer.color, layer.lineWidthM, vertices, (layer.categories || []).map((c) => [c.value, c.color, c.outline, c.visible])]);
}

// ---------- contacts between mapped units ----------

// Extracts the lines along which two DIFFERENT units touch — the mapped geological contacts — from a
// polygon layer.
//
// WHY PROXIMITY, NOT SHARED EDGES. The first version matched identical edges (same two vertices in two
// polygons), which only works on a vertex-topological map. Measured on Matt's real Orion geology map,
// 97.8% of polygon edges had no identical partner: QGIS snapping had put neighbouring boundaries onto
// each other's SEGMENTS (641 of 1,454 sampled vertices within 0.5 m of a neighbour, only 216 exactly
// coincident), not onto shared vertices. So each boundary is sampled every `spacing` metres and each
// sample asks "which OTHER unit's boundary is within `tolerance` of me?". The same map also draws dykes
// as polygons lying on top of their host (48 sampled vertices strictly inside another unit's polygon);
// a sample inside a different unit's polygon is therefore a contact with that unit too.
//
// Each shared boundary is seen from both sides, so a boundary sample is kept only from the side whose
// unit name sorts first; an overlap sample is always kept (the host polygon's own boundary never comes
// near the dyke, so the dyke's side is the only one that sees it). Samples near no other unit — the
// outer limit of mapping — are not contacts: projecting the edge of the mapped area underground would
// invent a boundary that isn't geology.
//
// Returns { contacts: [{ key, units: [a, b], lines: [[[x,y], ...], ...], lengthM }], diagnostics }, and tooLarge when the search was not started (contacts
// is empty then): "map" (its edges are too long or too many: a wrong coordinate, or far more than a 1:250,000 sheet) or "tolerance" (too many edges within
// reach of each point: a tolerance of kilometres, or a map in degrees). TASKS.csv #5886 — the limits, measured on Mount Raymond's map laid side by side:
// 100 copies of it (230 x 280 km) at 2, 20 and 200 m pass.
export const CONTACT_LIMITS = { cells: 20e6, samples: 20e6, compares: 2e9 };
export function extractMapContacts(layer, field, { tolerance: tol = 2, spacing: step = 5 } = {}) {
  // #5886 — a number whatever comes in: "2" was joined to a coordinate, and the grid below grew to millions of cells
  const read = (v, d, ok) => { const n = v == null || v === "" ? NaN : Number(v); return Number.isFinite(n) && ok(n) ? n : d; };
  const tolerance = read(tol, 2, (n) => n >= 0), spacing = read(step, 5, (n) => n > 0);
  const refuse = (why) => ({ contacts: [], diagnostics: { samples: 0, contactSamples: 0, overlapSamples: 0 }, tooLarge: why });
  const feats = layer.features.map((f) => ({ unit: featureCategoryValue(f, field), parts: f.parts, bbox: ringsBbox(f.parts) }));
  if (feats.every((f) => f.unit === feats[0].unit)) return { contacts: [], diagnostics: { samples: 0, contactSamples: 0, overlapSamples: 0 } }; // TASKS.csv #5925 — one unit: it meets no other
  // Uniform grid over all segments for nearest-boundary queries.
  const cell = Math.max(tolerance * 4, 25);
  const grid = new Map();
  const gkey = (i, j) => `${i},${j}`;
  const at = (v) => Math.floor(v / cell);
  // #5886 — the size first, by arithmetic: nothing is stored until it is known to fit
  let cells = 0, toSample = 0;
  for (const f of feats) for (const ring of f.parts) for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1], dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
    if (Number.isNaN(dx + dy)) continue; // no coordinate: it touches nothing
    const nx = (dx + 2 * tolerance) / cell + 2, ny = (dy + 2 * tolerance) / cell + 2;
    cells += Math.min(nx * ny, 3 * nx + 4 * ny); toSample += Math.hypot(dx, dy) / spacing + 1;
  }
  if (!(cells <= CONTACT_LIMITS.cells && toSample <= CONTACT_LIMITS.samples)) return refuse("map");
  feats.forEach((f, fi) => f.parts.forEach((ring) => {
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1], edge = [fi, a, b, Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])];
      // only the cells within reach of the edge (#5886 — the whole box around it was filled, millions of cells for one long slanting edge)
      const [l, r] = a[0] <= b[0] ? [a, b] : [b, a], slope = r[0] > l[0] ? (r[1] - l[1]) / (r[0] - l[0]) : 0, reach = tolerance + cell * 1e-6;
      for (let gi = at(l[0] - tolerance), i1 = at(r[0] + tolerance); gi <= i1; gi++) {
        let y0 = l[1], y1 = r[1];
        if (slope) { y0 += slope * (Math.max(l[0], gi * cell - reach) - l[0]); y1 = l[1] + slope * (Math.min(r[0], (gi + 1) * cell + reach) - l[0]); }
        for (let gj = at(Math.min(y0, y1) - reach), j1 = at(Math.max(y0, y1) + reach); gj <= j1; gj++) {
          const k = gkey(gi, gj), list = grid.get(k);
          if (list) list.push(edge); else grid.set(k, [edge]);
        }
      }
    }
  }));
  // how many edges the samples will be measured against
  let compares = 0;
  for (const f of feats) for (const ring of f.parts) for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i], b = ring[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / cell)), each = Math.max(1, len / spacing) / n;
    for (let s = 1; s <= n; s++) compares += each * (grid.get(gkey(at(a[0] + ((b[0] - a[0]) * (s - 0.5)) / n), at(a[1] + ((b[1] - a[1]) * (s - 0.5)) / n)))?.length || 0);
  }
  if (compares > CONTACT_LIMITS.compares) return refuse("tolerance");
  // TASKS.csv #5925 — the polygons that may hold a point, in draw order: those in its band of northings (every polygon was tried for every sample, 1,600 times on a map of 1,600)
  let y0 = Infinity, y1 = -Infinity;
  for (const f of feats) if (f.bbox) { y0 = Math.min(y0, f.bbox[1]); y1 = Math.max(y1, f.bbox[3]); }
  const bands = Array.from({ length: Math.max(1, Math.min(256, feats.length, Math.floor(4e6 / feats.length))) }, () => []);
  const bandOf = (y) => Math.max(0, Math.min(bands.length - 1, Math.floor(((y - y0) / (y1 - y0)) * bands.length) || 0));
  feats.forEach((f, i) => { if (f.bbox) for (let k = bandOf(f.bbox[1]), end = bandOf(f.bbox[3]); k <= end; k++) bands[k].push(i); });
  const neighbourUnit = (p, fi) => {
    const own = feats[fi].unit;
    let best = null, bestD = tolerance;
    for (const e of grid.get(gkey(at(p[0]), at(p[1]))) || []) {
      const gj = e[0];
      if (gj === fi || p[0] < e[3] - bestD || p[0] > e[4] + bestD || p[1] < e[5] - bestD || p[1] > e[6] + bestD || feats[gj].unit === own) continue;
      const d = pointSegDist(p, e[1], e[2]);
      if (d <= bestD) { bestD = d; best = feats[gj].unit; }
    }
    if (best !== null || bestD < tolerance) return { unit: best, overlap: false };
    // nothing beside it: the polygons that hold the point, by draw order (TASKS.csv #5583 — the first one found made a dyke on an intrusion touch the host
    // below, and ran a contact through two overlapping polygons of one unit). Its own unit on top: no change there. Else the topmost one under it is what it
    // lies against; with none under, the one over it, as before.
    let above = null;
    const near = bands[bandOf(p[1])];
    for (let n = near.length - 1; n >= 0; n--) {
      const gj = near[n], g = feats[gj];
      if (gj === fi || (gj > fi && above) || p[0] < g.bbox[0] || p[0] > g.bbox[2] || p[1] < g.bbox[1] || p[1] > g.bbox[3] || !pointInRings(p, g.parts)) continue;
      if (gj > fi) { above = g; continue; }
      return above?.unit === own || g.unit === own ? null : { unit: g.unit, overlap: true };
    }
    return above && above.unit !== own ? { unit: above.unit, overlap: true } : null;
  };

  const byPair = new Map();
  let samples = 0, contactSamples = 0, overlapSamples = 0;
  const pushRun = (units, run) => {
    if (run.length < 2) return;
    const pair = units.slice().sort((x, y) => String(x).localeCompare(String(y)));
    const key = `${pair[0]}|${pair[1]}`;
    if (!byPair.has(key)) byPair.set(key, { units: pair, lines: [] });
    byPair.get(key).lines.push(run);
  };
  feats.forEach((f, fi) => f.parts.forEach((ring) => {
    const pts = densifyLine(ring, spacing);
    let runUnit, run = [];
    const flush = () => { if (runUnit !== undefined) pushRun([f.unit, runUnit], run); run = []; runUnit = undefined; };
    pts.forEach((p) => {
      samples++;
      const nb = neighbourUnit(p, fi);
      const keep = nb && nb.unit !== f.unit && (nb.overlap || String(f.unit) < String(nb.unit));
      if (nb && nb.overlap) overlapSamples++;
      if (!keep) { flush(); return; }
      contactSamples++;
      if (runUnit !== nb.unit) { const last = run[run.length - 1]; flush(); if (last) run.push(last); runUnit = nb.unit; }
      run.push(p);
    });
    flush();
  }));

  const contacts = [];
  byPair.forEach(({ units, lines }, key) => {
    const lengthM = lines.reduce((s, l) => s + lineLength(l), 0);
    contacts.push({ key, units, lines, lengthM });
  });
  contacts.sort((a, b) => b.lengthM - a.lengthM);
  return { contacts, diagnostics: { samples, contactSamples, overlapSamples } };
}

function ringsBbox(parts) {
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  parts.forEach((r) => r.forEach(([x, y]) => { if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }));
  return Number.isFinite(xmin) ? [xmin, ymin, xmax, ymax] : null;
}
function pointSegDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
// Even-odd point-in-polygon over every ring (holes and multipart units handled by parity).
export function pointInRings(p, parts) {
  const x = p[0], y = p[1];
  let inside = false;
  for (let k = 0; k < parts.length; k++) { // plain loops: called per grid node and polygon (#5583)
    const r = parts[k];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
  }
  return inside;
}
export function lineLength(l) {
  let s = 0;
  for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
  return s;
}

// Resamples a polyline to points no more than `spacing` apart (keeps the original vertices).
export function densifyLine(line, spacing) {
  if (line.length < 2 || !(spacing > 0)) return line.slice();
  const out = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1], [x1, y1] = line[i];
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / spacing));
    for (let s = 1; s <= n; s++) out.push([x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n]);
  }
  return out;
}

// Thins a polyline so consecutive kept points are at least `spacing` apart (for feeding a model a
// reasonable number of interface points from a densely digitized trace).
export function thinLine(line, spacing) {
  if (line.length < 2) return line.slice();
  const out = [line[0]];
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    acc += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    if (acc >= spacing) { out.push(line[i]); acc = 0; }
  }
  if (out[out.length - 1] !== line[line.length - 1]) out.push(line[line.length - 1]);
  return out;
}

// ---------- surface structural measurements ----------

// Upward-pointing unit pole (E, N, Up) of a plane with dip direction/dip.
export function upwardPole(dipDirDeg, dipDeg) {
  const dd = (dipDirDeg * Math.PI) / 180, dp = (dipDeg * Math.PI) / 180;
  return [Math.sin(dd) * Math.sin(dp), Math.cos(dd) * Math.sin(dp), Math.cos(dp)];
}
export function dipFromUpwardPole([e, n, u]) {
  const len = Math.hypot(e, n, u) || 1;
  const up = u / len;
  const dip = (Math.acos(Math.max(-1, Math.min(1, Math.abs(up)))) * 180) / Math.PI;
  const s = up < 0 ? -1 : 1;
  let dipDir = (Math.atan2(s * e, s * n) * 180) / Math.PI;
  if (dipDir < 0) dipDir += 360;
  return { dip, dipDir };
}

// Local orientation at (x, y) from nearby measurements: inverse-distance-squared mean of upward poles
// within `radius` (sign-aligned so a 88° east and an 88° west dip average to vertical, not to flat).
// Returns { dip, dipDir, count, nearestM } or null when nothing is in range.
export function orientationAt(x, y, measurements, radius) {
  let se = 0, sn = 0, su = 0, count = 0, nearest = Infinity;
  measurements.forEach((m) => {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d > radius) return;
    nearest = Math.min(nearest, d);
    const w = 1 / Math.max(1, d) ** 2;
    const p = upwardPole(m.dipDir, m.dip);
    // Align sub-vertical poles to a common horizontal sense before summing.
    const ref = count ? [se, sn, su] : p;
    const sign = p[0] * ref[0] + p[1] * ref[1] + p[2] * ref[2] < 0 ? -1 : 1;
    se += sign * p[0] * w; sn += sign * p[1] * w; su += sign * p[2] * w;
    count++;
  });
  if (!count) return null;
  return { ...dipFromUpwardPole([se, sn, su]), count, nearestM: nearest };
}

// ---------- projecting a contact underground ----------

// Sweeps a draped contact trace down-dip into a ribbon surface. `line3d`: [[x, y, z], ...] on the ground.
// `orient(x, y)` -> { dip, dipDir } per vertex (lets the dip vary along strike with the nearest
// measurements). Rows are placed at equal VERTICAL depth steps below each trace vertex, displaced
// horizontally down-dip by depth / tan(dip) — so `depth` means "this far below the outcrop", which is
// how a geologist states a projection, not an along-dip length that explodes for shallow dips. Dips are
// clamped to [minDip, 90]; a sub-horizontal contact projected this way would run off the map sideways,
// which is a job for the implicit model, not a dip projection.
// Returns { vertices: [x,y,z,...] (world), indices: [...], clampedDips }.
export function projectContactRibbon(line3d, orient, { depth = 300, rows = 12, minDip = 10 } = {}) {
  const n = line3d.length;
  const vertices = [];
  const indices = [];
  let clampedDips = 0;
  if (n < 2) return { vertices, indices, clampedDips };
  const per = mapUnitMetres(); // #5367: depth is metres, x and y the project's unit
  line3d.forEach(([x, y, z]) => {
    const o = orient(x, y) || { dip: 90, dipDir: 0 };
    let dip = o.dip;
    if (dip < minDip) { dip = minDip; clampedDips++; }
    const dd = (o.dipDir * Math.PI) / 180;
    const horizPerM = dip >= 89.999 ? 0 : 1 / Math.tan((dip * Math.PI) / 180) / per;
    for (let r = 0; r <= rows; r++) {
      const d = (depth * r) / rows;
      vertices.push(x + Math.sin(dd) * horizPerM * d, y + Math.cos(dd) * horizPerM * d, z - d);
    }
  });
  const stride = rows + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let r = 0; r < rows; r++) {
      const a = i * stride + r, b = a + 1, c = a + stride, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { vertices, indices, clampedDips };
}

// Colour per structure class (#317) — the fault/bedding/foliation/contact/vein hues match
// layers.js's STRUCT_COLORS for the downhole equivalents, so a surface bedding pick and a core
// bedding pick read as the same kind of thing in one scene.
// TASKS.csv #1437 (review #1352, Silvertip) — none of these is a surface-sample medium colour (layers.js MEDIUM_COLORS): bedding
// was the stream-sediment blue, fault the rock-chip red and other the talus-fines grey, so a bedding disc seen from above was a
// stream-sediment sphere; cleavage sat next to moss mat and contact next to heavy-mineral purple. Contacts are black on a map.
export const STRUCTURE_CLASS_COLORS = {
  fault: "#b5179e", bedding: "#1d3557", foliation: "#007f7f", cleavage: "#9acd32",
  contact: "#222222", vein: "#7a5c00" /* #3844 - the pale cream did not read on the default background */, joint: "#ff7f50", breccia: "#800000" /* #2082 */, other: "#9aa5b1",
};
export const STRUCTURE_CLASS_LABELS = {
  fault: "Fault / shear", bedding: "Bedding", foliation: "Foliation", cleavage: "Cleavage",
  contact: "Contact / dyke", vein: "Vein", joint: "Joint / fracture", breccia: "Breccia" /* #2082 */, other: "Other",
};
