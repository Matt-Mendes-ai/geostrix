// TASKS.csv #1106 (review #1016, QGIS / GIS) — GPX and GeoJSON in the Map layers and Boundaries / Claims importers.
// GeoStrix wrote GPX for the field (survey plan, follow-up reaches, rig) but could not read back what the crew walked:
// a Garmin's traverse tracks and sample waypoints. Both formats are WGS 84 longitude / latitude (GPX 1.1 always;
// GeoJSON per RFC 7946, except an old-style "crs" member naming an EPSG code, which is honoured), so the layers carry
// epsg 4326 and the importers reproject them as they do KML.
//
// Layers come out in the map-layer shape (lib/mapLayers.js normalizeMapLayer): { name, geomType: "point" | "polyline" |
// "polygon", epsg, features: [{ parts: [[[x, y], ...], ...], attributes }], skippedCount }, one layer per geometry kind
// (a map layer has one). A tolerant text reader as kml.js, so it runs in Node for the tests and in the renderer.
import { t as tr } from "./i18n.js"; // TASKS.csv #786
import { featureLabel } from "./boundaryImport.js"; // TASKS.csv #1767
import { decimal } from "./decimal.js";

const decode = (s) => String(s ?? "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
  .trim();
const tag = (name) => `(?:[\\w-]+:)?${name}`;
const firstText = (xml, name) => {
  const m = xml.match(new RegExp(`<${tag(name)}\\b[^>]*>([\\s\\S]*?)</${tag(name)}>`, "i"));
  return m ? decode(m[1]) : "";
};
// TASKS.csv #4802 (Codex audit 19, GS-164) — a blank value is missing, not 0 (Number("") is 0: a waypoint with no longitude sat on the meridian)
const attr = (open, name) => { const m = open.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i")); return m ? decimal(m[1]) : NaN; };
const okLonLat = (lon, lat) => Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;

// a GPX point element (wpt / trkpt / rtept): its lon / lat, and the child fields kept as attributes
function gpxPoint(open, body) {
  const lon = attr(open, "lon"), lat = attr(open, "lat");
  if (!okLonLat(lon, lat)) return null;
  const ele = decimal(firstText(body, "ele"));
  return { lon, lat, ele: Number.isFinite(ele) ? ele : null, name: firstText(body, "name"), desc: firstText(body, "desc") || firstText(body, "cmt"), time: firstText(body, "time"), sym: firstText(body, "sym"), type: firstText(body, "type") };
}
const ptRe = (name) => new RegExp(`(<${tag(name)}\\b[^>]*?)(?:/>|>([\\s\\S]*?)</${tag(name)}>)`, "gi");

export function parseGPX(text) {
  const src = String(text);
  if (!/<(?:[\w-]+:)?gpx\b/i.test(src)) throw new Error(tr("This file is not GPX (no <gpx> element)."));
  let skipped = 0;
  const waypoints = [];
  let m;
  const wre = ptRe("wpt");
  while ((m = wre.exec(src))) { const p = gpxPoint(m[1], m[2] || ""); if (p) waypoints.push(p); else skipped++; }
  const lines = []; // { kind: "track" | "route", name, desc, type, points }
  const collect = (outer, inner, kind) => {
    const re = new RegExp(`<${tag(outer)}\\b[^>]*>([\\s\\S]*?)</${tag(outer)}>`, "gi");
    let o;
    while ((o = re.exec(src))) {
      const body = o[1];
      // the track's own name / desc, not a point's: read from the body with the points taken out
      const head = body.replace(ptRe(inner), "");
      const segs = kind === "track" ? [...body.matchAll(new RegExp(`<${tag("trkseg")}\\b[^>]*>([\\s\\S]*?)</${tag("trkseg")}>`, "gi"))].map((s) => s[1]) : [body];
      for (const seg of segs) {
        const pts = [];
        let p; const pre = ptRe(inner);
        while ((p = pre.exec(seg))) { const q = gpxPoint(p[1], p[2] || ""); if (q) pts.push(q); else skipped++; }
        if (pts.length >= 2) lines.push({ kind, name: firstText(head, "name"), desc: firstText(head, "desc"), type: firstText(head, "type"), points: pts });
        else if (pts.length) skipped++;
      }
    }
  };
  collect("trk", "trkpt", "track");
  collect("rte", "rtept", "route");
  return { waypoints, lines, skipped };
}

// -> map layers: waypoints (points) and tracks / routes (lines), whichever the file has
export function gpxToLayers({ waypoints, lines, skipped = 0 }) {
  const layers = [];
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ""));
  if (waypoints.length) layers.push({ name: "waypoints", geomType: "point", epsg: 4326, skippedCount: skipped,
    features: waypoints.map((w) => ({ parts: [[[w.lon, w.lat]]], z: w.ele, attributes: clean({ name: w.name, desc: w.desc, ele: w.ele, time: w.time, sym: w.sym, type: w.type }) })) });
  if (lines.length) layers.push({ name: "tracks", geomType: "polyline", epsg: 4326, skippedCount: waypoints.length ? 0 : skipped,
    features: lines.map((l) => ({ parts: [l.points.map((p) => [p.lon, p.lat])], zs: l.points.map((p) => p.ele), attributes: clean({ name: l.name, desc: l.desc, type: l.type, kind: l.kind, points: l.points.length, start: l.points[0].time, end: l.points[l.points.length - 1].time }) })) });
  return layers;
}

// TASKS.csv #5417 (Codex review 2, A2-012) — the EPSG code in a CRS name, with or without the registry's version before it: EPSG:32610,
// urn:ogc:def:crs:EPSG::32610, urn:ogc:def:crs:EPSG:6.6:32610, EPSG:0:32610, http://www.opengis.net/def/crs/EPSG/0/32610. The version was
// read as the code (6, 0). A compound name gives its first, horizontal part. null: no EPSG code in it.
export function epsgOfCrsName(name) {
  const m = /EPSG(?:::|[:/](?:[\d.]+[:/])?|\.xml#)(\d+)(?![\d.])/i.exec(String(name ?? ""));
  return m ? Number(m[1]) || null : null;
}

// GeoJSON: a FeatureCollection, a Feature or a bare geometry; Multi* and GeometryCollection are split into parts of
// one feature. -> map layers, one per geometry kind present
export function parseGeoJSON(text) {
  let doc;
  try { doc = typeof text === "string" ? JSON.parse(text) : text; } catch { throw new Error(tr("This file is not valid GeoJSON (it does not parse as JSON).")); }
  if (!doc || typeof doc !== "object") throw new Error(tr("This file is not GeoJSON."));
  // RFC 7946 is WGS 84; the 2008 spec's "crs" member (still written by some tools) may name another EPSG code
  const crsName = doc.crs?.properties?.name || "";
  const named = epsgOfCrsName(crsName);
  const epsg = named ? named : /CRS84/i.test(crsName) || !crsName ? 4326 : null;
  // TASKS.csv #4799 (Codex audit 19, GS-161) — a name GeoStrix cannot resolve (LOCAL_GRID) is kept, so no importer takes the file as WGS 84
  const crsUnknown = epsg == null ? String(crsName) : null;
  const feats = doc.type === "FeatureCollection" ? doc.features || [] : doc.type === "Feature" ? [doc] : doc.type ? [{ type: "Feature", geometry: doc, properties: {} }] : [];
  const by = { point: [], polyline: [], polygon: [] };
  let skipped = 0, empty = 0; // empty (#5418): the skipped ones that are not damage (no geometry, or a kind GeoStrix does not read)
  // TASKS.csv #4800 — { feature (its id, else its number), part (1-based), hole, why: "gap" (a line split) | "short" (a line of one point) | "ring" (a ring dropped) | "point" }
  const damaged = [];
  const num = (c) => Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]);
  // TASKS.csv #1601 (review #1497, Lawyers) — a third coordinate (elevation) is kept: 1,278 rock stations with lidar Z were drawn on one plane
  const v = (p) => (Number.isFinite(p[2]) ? [p[0], p[1], p[2]] : [p[0], p[1]]);
  // TASKS.csv #4800 (Codex audit 19, GS-162) — a bad vertex was filtered out and the line drawn straight across the gap ([1,2], null, [4,5] as one
  // segment, nothing skipped), and a two-vertex ring was kept. A line is split at a bad vertex; a ring needs every vertex and three distinct ones.
  const pieces = (line) => { const out = []; let cur = [], gap = false; for (const p of line || []) { if (num(p)) cur.push(v(p)); else { gap = true; if (cur.length) out.push(cur); cur = []; } } if (cur.length) out.push(cur); return { out, gap }; };
  const ringOk = (r) => Array.isArray(r) && r.length >= 3 && r.every(num) && new Set(r.map((p) => `${p[0]},${p[1]}`)).size >= 3;
  const add = (g, attributes, fref) => {
    if (!g) { skipped++; empty++; return; }
    const t = g.type, c = g.coordinates;
    if (t === "GeometryCollection") { (g.geometries || []).forEach((x) => add(x, attributes, fref)); return; }
    let kind, parts, dropped = 0, rings = null; // rings (#5418): each ring's outer ring (its index in parts) and its number in the file
    if (t === "Point" && num(c)) { kind = "point"; parts = [[v(c)]]; }
    else if (t === "Point" && Array.isArray(c) && c.length) { damaged.push({ feature: fref, part: 1, hole: false, why: "point" }); skipped++; return; } // #5418
    else if (t === "MultiPoint" && Array.isArray(c)) { c.forEach((p, i) => { if (num(p)) by.point.push({ parts: [[v(p)]], attributes }); else { damaged.push({ feature: fref, part: i + 1, hole: false, why: "point" }); skipped++; } }); return; }
    else if ((t === "LineString" || t === "MultiLineString") && Array.isArray(c)) {
      kind = "polyline"; parts = [];
      (t === "LineString" ? [c] : c).forEach((l, i) => {
        const { out, gap } = pieces(l);
        if (gap || (out.length && out[0].length < 2)) damaged.push({ feature: fref, part: i + 1, hole: false, why: gap ? "gap" : "short" });
        for (const piece of out) { if (piece.length >= 2) parts.push(piece); else dropped++; }
      });
    } else if ((t === "Polygon" || t === "MultiPolygon") && Array.isArray(c)) {
      kind = "polygon"; parts = []; rings = []; let k = 0;
      for (const poly of t === "Polygon" ? [c] : c) {
        const list = Array.isArray(poly) ? poly : [], outer = parts.length;
        list.forEach((r, i) => {
          k++;
          if (i > 0 && !ringOk(list[0])) return; // its outer ring went: its holes go with it (said once, for the outer ring)
          if (ringOk(r)) { rings.push([outer, k]); parts.push(r.map(v)); return; }
          damaged.push({ feature: fref, part: k, hole: i > 0, why: "ring" }); dropped++;
        });
      }
    }
    else { skipped++; empty++; return; }
    if (!parts.length) { skipped++; if (!dropped) empty++; return; }
    skipped += dropped; // a part dropped from a feature that is kept is counted too
    by[kind].push({ parts, attributes, ref: fref, ...(rings?.length > 1 ? { rings } : {}) });
  };
  feats.forEach((f, i) => {
    const props = f?.properties && typeof f.properties === "object" ? f.properties : {};
    const attributes = Object.fromEntries(Object.entries(props).filter(([, v]) => v == null || typeof v !== "object").map(([k, v]) => [k, v ?? ""]));
    if (f?.id != null && attributes.id == null) attributes.id = f.id;
    add(f?.geometry, attributes, f?.id ?? i + 1);
  });
  // TASKS.csv #1757 (review #1645, Copley) — RFC 7946 says longitude / latitude, but a GeoJSON written in UTM with no "crs" member was read as
  // degrees and placed ~15,000 km away, with "Imported" said. Coordinates outside +-180 / +-90 cannot be degrees: such a file is taken as the
  // project CRS (notDegrees), which the importers then say.
  let notDegrees = false;
  if (epsg === 4326 && !crsName) {
    outer: for (const list of Object.values(by)) for (const f of list) for (const part of f.parts) for (const [x, y] of part) if (Math.abs(x) > 180 || Math.abs(y) > 90) { notDegrees = true; break outer; }
  }
  const epsgOut = notDegrees ? null : epsg;
  const names = { point: "points", polyline: "lines", polygon: "polygons" };
  const layers = Object.entries(by).filter(([, l]) => l.length).map(([geomType, features], i) => ({ name: names[geomType], geomType, epsg: epsgOut, ...(notDegrees ? { notDegrees } : {}), ...(crsUnknown ? { crsUnknown } : {}), features, skippedCount: i === 0 ? skipped : 0 }));
  return { layers, epsg: epsgOut, skipped, empty, damaged, crsNamed: crsName || null, crsUnknown, notDegrees };
}

// TASKS.csv #5418 (Codex review 2, A2-014 / A2-015 / A2-013) — what was damaged in the file and left out, in one line, with each part behind More: a hole
// dropped filled its boundary, a line was split and points went, without a word. -> { text, more } or null
export function damagedSaid(damaged) {
  if (!damaged?.length) return null;
  const names = [...new Set(damaged.map((d) => String(d.feature)))];
  return {
    text: tr("{n} damaged part(s) left out: features {list}", { n: damaged.length.toLocaleString(), list: names.slice(0, 5).join(", ") + (names.length > 5 ? ", …" : "") }),
    more: damaged.slice(0, 200).map((d) => (d.hole ? tr("Feature {f}, part {p} (hole)", { f: d.feature, p: d.part }) : tr("Feature {f}, part {p}", { f: d.feature, p: d.part }))).join("\n") + (damaged.length > 200 ? "\n…" : ""),
  };
}

// TASKS.csv #4800 (follow-up) — the map import's layers from a GeoJSON file, with what the file held that is not on them: skippedCount on the
// first layer (no geometry, or a kind not read) and the damaged parts (#5418), for the import's result line
export function geojsonImportLayers(text) {
  const { layers, empty, damaged } = parseGeoJSON(text);
  return Object.assign(layers.map((l, i) => (i === 0 ? { ...l, skippedCount: empty } : l)), { damaged });
}

// lines and polygon rings of map layers as boundary polylines [{x, y}] in the project CRS. reproject(x, y, from, to)
// -> {x, y} | null is passed in (lib/reproject.js reprojectXY) so this file stays dependency-free.
// TASKS.csv #1760 (review #1645, Copley) — closedFlags: a polygon ring is closed, a line (a road, a GPX track) is open; without them every
// line was drawn back to its start
// toLocal (TASKS.csv #2587): (x, y, fromEpsg) -> { x, y } | null, a tied local grid's way in (lib/localGridTie.js fileToLocal); every
// point that states a CRS goes through it (a 'not degrees' file is already in the grid's numbers)
// partNames (TASKS.csv #1767): each part's feature name (a name / label property), '' when none
// featureOf / attributes (TASKS.csv #2742): the feature each polyline came from, and each feature's attributes, so a claims file gives one
// claim per feature with its tenure number, status and expiry (lib/boundaryImport.js claimsFromVector), as a shapefile does (#1970)
export function layersToBoundaryPolylines(layers, epsg, reproject, toLocal = null) {
  const polylines = [], closedFlags = [], partNames = [], featureOf = [], attributes = [], damaged = []; // damaged: #5418
  let failed = 0;
  for (const l of layers) {
    if (l.geomType === "point") continue;
    const from = l.notDegrees ? Number(epsg) : l.epsg || (l.crsUnknown ? null : 4326); // #1757 — not degrees: already in the project CRS
    for (const f of l.features) {
      let fi = -1;
      const lost = new Set(), ring = l.geomType === "polygon"; // lost: the outer rings that could not be used
      f.parts.forEach((part, k) => {
      const outer = f.rings?.[k]?.[0] ?? k;
      if (lost.has(outer)) return; // a hole goes with its outer ring
      if (from == null) { failed += part.length; return; } // #4799 — a CRS named but unknown: never read as degrees (the importer asks for its Source CRS)
      let pts = [], gap = false;
      const pieces = [pts];
      for (const [x, y] of part) {
        const p = toLocal ? (l.notDegrees ? { x, y } : toLocal(x, y, from)) : epsg && from !== Number(epsg) ? reproject(x, y, from, Number(epsg)) : { x, y };
        // #5418 — a point the target CRS cannot hold (latitude 90 in Web Mercator) came through as NaN and was drawn: a line is split there, a ring goes
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { failed++; gap = true; if (pts.length) pieces.push((pts = [])); continue; }
        pts.push({ x: p.x, y: p.y });
      }
      if (gap) damaged.push({ feature: f.ref ?? (featureLabel(f.attributes) || l.features.indexOf(f) + 1), part: f.rings?.[k]?.[1] ?? k + 1, hole: outer !== k, why: "crs" });
      if (gap && ring) { if (outer === k) lost.add(k); return; }
      for (const pts of pieces) if (pts.length >= 2) {
        if (fi < 0) { fi = attributes.length; attributes.push(f.attributes || {}); }
        polylines.push(pts); closedFlags.push(l.geomType === "polygon"); partNames.push(featureLabel(f.attributes)); featureOf.push(fi);
      }
      });
    }
  }
  return { polylines, closedFlags, failed, featureOf, attributes, damaged, ...(partNames.some(Boolean) ? { partNames } : {}) };
}
