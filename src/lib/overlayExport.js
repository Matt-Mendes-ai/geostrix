// TASKS.csv #1025 (review #1016: QGIS / GIS, Micromine user, exploration geologist, structural geologist) — the map data
// that had no way out of GeoStrix: map layers (geology polygons, contacts, points from SHP / GPKG / TAB / MIF / KML /
// WFS), boundaries and claims, surface samples with their assay values, and outcrop structural measurements. Each is
// turned into the { features, geomType } shape the existing writers take (buildGeoPackage, buildShapefileZip), plus a
// KML writer (reprojected to WGS84 longitude / latitude) and CSV rows. Loaded on demand (ViewerModule /
// SurfaceMappingPanel), like the writers.
import { pctColumn } from "./oxideColumn.js"; // TASKS.csv #6037
import { qualifierOf } from "./assayFlags.js"; // TASKS.csv #5479, #6017
import { reportedLimit } from "./detectionLimit.js";
import { polygonsFromRings } from "./polygonRings.js";
import { splitRings } from "./ringSplit.js"; // TASKS.csv #3126 — a polygon ring crossing itself as written, split into simple loops (Google Earth leaves it unfilled)
import { getProj4Def, pointTransform } from "./reproject.js";
import { azimuthToGridOffset, wrap360 } from "./azimuthRef.js";

const num = (v) => (typeof v === "number" ? v : v == null || v === "" ? NaN : Number(v));
const r8 = (v) => Math.round(v * 1e8) / 1e8; // TASKS.csv #1251 — about a millimetre; 6 decimals put a surveyor's pin up to 11 cm off at 52 N

// ---------- map layers ----------
// a multi-point feature becomes one point per part (the writers take one point per feature)
export function mapLayerFeatures(layer) {
  const geomType = layer.geomType === "point" ? "point" : layer.geomType === "polyline" ? "polyline" : "polygon";
  const z = layer.drapeMode === "flat" && Number.isFinite(num(layer.elevation)) ? num(layer.elevation) : 0;
  const pt = ([x, y]) => [x, y, z];
  const features = [];
  let hasZ = false; // TASKS.csv #3972 — a line drawn on a level keeps its RL on each vertex (DXF 3D, PolyLineZ, LineStringZ, KML absolute)
  // TASKS.csv #4792 (Codex audit 19, GS-154) — a vertex's own height (GeoJSON [x, y, z], GPX <ele>: normalizeMapLayer keeps it, #1601) is the data:
  // it was replaced by the drape elevation or 0 unless the feature had a level. Its own height first, then the level, then the flat drape (or 0).
  (layer.features || []).forEach((f) => {
    const lv = typeof f.attributes?.level_rl === "number" && Number.isFinite(f.attributes.level_rl) ? f.attributes.level_rl : null;
    if (lv != null) hasZ = true;
    const parts = (f.parts || []).filter((p) => p?.length).map((p) => p.map((v) => {
      if (Number.isFinite(v[2])) { hasZ = true; return [v[0], v[1], v[2]]; }
      return lv != null ? [v[0], v[1], lv] : pt(v);
    }));
    if (!parts.length) return;
    const attributes = { ...(f.attributes || {}) };
    if (geomType === "point") parts.forEach((p) => features.push({ geometry: [p[0]], attributes }));
    else features.push({ geometry: parts[0], parts, attributes });
  });
  // #1060 — the DXF layer: the feature's category (its style field), else the map layer's name
  const dxfLayerOf = (f) => (layer.styleField && f.attributes?.[layer.styleField] != null ? `${layer.styleField}_${f.attributes[layer.styleField]}` : layer.name || "MAP");
  return { features, geomType, dxfLayerOf, flat: z === 0 && !hasZ }; // #1246; hasZ: #3972
}

// ---------- boundaries / claims ----------
// closed loops (the default for a boundary: Geosoft .ply, claims) go out as one polygon with every ring; open lines
// (closedFlags false: a DXF / shapefile line) as one multi-part line. A boundary mixing both is written as lines.
export function boundaryFeatures(b) {
  // TASKS.csv #1621 (review #1497, Lawyers) — contours exported as ONE polygon at z = 0 with no level: every line flagged closed made a
  // multi-ring polygon and boundaryFeatures used b.elevation for every vertex. A boundary with per-vertex heights or contour levels exports
  // one polyline feature per line, its vertices at their own z and a level attribute, as QGIS and CAD expect contours.
  if (b.useVertexZ || (b.contourLevels || []).length) {
    const feats = (b.polylines || []).map((pl, i) => {
      const level = Number.isFinite(Number(b.contourLevels?.[i])) ? Number(b.contourLevels[i]) : null;
      const line = pl.map((p) => [num(p.x), num(p.y), Number.isFinite(num(p.z)) ? num(p.z) : level ?? (num(b.elevation) || 0)]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
      return line.length >= 2 ? { geometry: line, parts: [line], attributes: { name: b.name || "", kind: b.kind === "boundary" || !b.kind ? "contour" : b.kind, level: level ?? (Number.isFinite(line[0][2]) ? line[0][2] : null) } } : null;
    }).filter(Boolean);
    return { features: feats, geomType: "polyline", dxfLayerOf: (f) => `${b.name || "CONTOUR"}${f?.attributes?.level != null ? `_${f.attributes.level}` : ""}` };
  }
  const lines = (b.polylines || []).map((pl) => pl.map((p) => [num(p.x), num(p.y), num(b.elevation) || 0]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).filter((p) => p.length >= 2);
  if (!lines.length) return { features: [], geomType: "polygon" };
  // TASKS.csv #4294 (12) — a CAD polyline that comes back to its first vertex but carries no 'closed' bit (a block drawn with its last segment on the first point)
  // was written as a LineString: a line of 4 or more vertices that ends where it starts is a ring. The flags are indexed against b.polylines, so the lines kept here are matched through it.
  const keptIdx = (b.polylines || []).map((pl, i) => [pl.map((p) => [num(p.x), num(p.y)]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), i]).filter(([l]) => l.length >= 2);
  const ringed = (l) => l.length >= 4 && l[0][0] === l[l.length - 1][0] && l[0][1] === l[l.length - 1][1];
  const closed = (b.closedFlags || []).length ? lines.every((l, k) => b.closedFlags[keptIdx[k]?.[1] ?? k] !== false || ringed(lines[k])) : true;
  const attributes = { name: b.name || "", kind: b.kind || "boundary" };
  const dxfLayerOf = () => b.name || "BOUNDARY"; // #1060
  if (closed && lines.every((l) => l.length >= 3)) return { features: [{ geometry: lines[0], parts: lines, attributes }], geomType: "polygon", dxfLayerOf };
  return { features: [{ geometry: lines[0], parts: lines, attributes }], geomType: "polyline", dxfLayerOf };
}

// TASKS.csv #3883 (#3836) — the project KMZ's placemarks for a boundary: one per feature of the file it came from (featureOf / attributes, kept since #3478),
// each carrying that feature's own attributes (a tenure file's columns, a district's name); a claim also carries its tenure number, status, good-to date and
// area (hectares, holes taken away, given by the caller: a projected metric CRS only). A boundary without per-feature attributes, or a contour set, is one
// placemark as before (boundaryFeatures), with the claim's fields. -> { features: [{ parts, attributes, name }], geomType, description(f) }
export function boundaryPlacemarkFeatures(b, { areaHa = null } = {}) {
  const built = boundaryFeatures(b);
  const claim = b.kind === "claim" ? { tenure_number: b.tenureNumber || "", status: b.status || "", expiry_date: b.expiryDate || "", ...(Number.isFinite(areaHa) ? { area_ha: Math.round(areaHa * 100) / 100 } : {}) } : {};
  const keep = (a) => Object.fromEntries(Object.entries(a || {}).filter(([k, v]) => k && v != null && v !== "" && (typeof v !== "object" || v instanceof Date)).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : v]));
  const description = (f) => (b.kind === "claim"
    ? [f.attributes.tenure_number ? `Tenure ${f.attributes.tenure_number}` : "", f.attributes.status ? `status ${f.attributes.status}` : "", f.attributes.expiry_date ? `good to ${f.attributes.expiry_date}` : "", Number.isFinite(f.attributes.area_ha) ? `${f.attributes.area_ha.toLocaleString("en-US")} ha` : ""].filter(Boolean).join(" · ")
    : "");
  const fo = b.featureOf, at = b.attributes, pls = b.polylines || [];
  const perFeature = built.geomType !== "polyline" || !(b.useVertexZ || (b.contourLevels || []).length);
  if (!perFeature || !Array.isArray(fo) || fo.length !== pls.length || !Array.isArray(at) || !at.length) {
    return { ...built, features: built.features.map((f) => ({ ...f, name: f.attributes?.level != null ? String(f.attributes.level) : b.name || "", attributes: { ...f.attributes, ...claim } })), description };
  }
  const groups = new Map();
  pls.forEach((pl, i) => {
    const line = (pl || []).map((p) => [num(p.x), num(p.y), num(b.elevation) || 0]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    if (line.length < 2) return;
    if (!groups.has(fo[i])) groups.set(fo[i], { parts: [], first: i });
    groups.get(fo[i]).parts.push(line);
  });
  const features = [...groups].map(([fi, g]) => ({ geometry: g.parts[0], parts: g.parts, name: b.partNames?.[g.first] || b.name || "",
    attributes: { ...keep(at[fi]), name: b.name || "", kind: b.kind || "boundary", ...claim } }));
  const geomType = built.geomType === "polygon" && features.every((f) => f.parts.every((p) => p.length >= 3)) ? "polygon" : "polyline";
  return { features, geomType, dxfLayerOf: built.dxfLayerOf, description };
}

// ---------- surface samples ----------
// samples: store.surfaceSamples ({ sample_id, x, y, z, medium, values: { sym: value in its unit }, bdl, nd, attrs });
// elements: store.surfaceElements ([{ symbol, unit }]); anomaly (optional): { result, drawn } from the 3D view, so each
// sample also carries its class. Columns: sample_id, medium, z, then <symbol>_<unit> for every element, the below-
// detection / not-detected lists, then the sample's own extra columns (domain, project, ...).
// limits: a below-detection value written '<' and the limit, for the CSV (#5479: it wrote half the limit, and the import does not read
// below_detection); the map formats keep a number
export function surfaceSampleRows(samples, elements, anomaly = null, { limits = true } = {}) {
  const unitCol = (e) => pctColumn(e.symbol, e.unit);
  // keyed by id / medium / position: a sample draped on the terrain is a copy in the drawn list (#606)
  const keyOf = (s) => `${s.sample_id ?? ""}|${s.medium ?? ""}|${s.x}|${s.y}`;
  const cls = new Map();
  if (anomaly?.result && anomaly.drawn) anomaly.drawn.forEach((s, i) => {
    const c = anomaly.result.classOf[i];
    cls.set(keyOf(s), { class: c >= 0 ? anomaly.result.classes[c].label : "no value", anomalous: c >= anomaly.result.anomalousFrom ? "yes" : "" });
  });
  const anyOver = (samples || []).some((s) => (elements || []).some((e) => qualifierOf(s, e.symbol) === ">"));
  return (samples || []).filter((s) => Number.isFinite(s.x) && Number.isFinite(s.y)).map((s) => {
    const row = { sample_id: s.sample_id ?? "", medium: s.medium ?? "", x: s.x, y: s.y, z: Number.isFinite(s.z) ? s.z : "" };
    (elements || []).forEach((e) => { const v = s.values?.[e.symbol]; const q = limits ? qualifierOf(s, e.symbol) : null; row[unitCol(e)] = v == null || !Number.isFinite(v) ? "" : q === "<" ? `<${reportedLimit(v, 12)}` : q === ">" ? `>${+Number(v).toPrecision(12)}` : v; }); // '>': #6017
    row.below_detection = (s.bdl || []).join(" ");
    row.not_detected = (s.nd || []).join(" ");
    if (anyOver) row.over_range = (elements || []).filter((e) => qualifierOf(s, e.symbol) === ">").map((e) => e.symbol).join(" "); // #6017 — the map formats hold a number
    Object.entries(s.attrs || {}).forEach(([k, v]) => { if (!(k in row)) row[k] = v; });
    const c = cls.get(keyOf(s));
    if (c) { row.anomaly_class = c.class; row.anomalous = c.anomalous; }
    return row;
  });
}
export function surfaceSampleFeatures(samples, elements, anomaly = null) {
  const rows = surfaceSampleRows(samples, elements, anomaly, { limits: false });
  // TASKS.csv #2090 (review #2013) — an unknown elevation is NaN in the geometry, not 0 m: the GeoPackage's POINT Z carries NaN (QGIS shows
  // it as no value) and the KML writes lon,lat only; the CSV leaves the cell blank as before
  return { features: rows.map(({ x, y, z, ...attributes }) => ({ geometry: [[x, y, z === "" ? NaN : z]], attributes })), geomType: "point" };
}

// ---------- outcrop structures ----------
// set.rows: { x, y, z|null, dip, dipDir (grid, #547), strike, type, cls, comment }. dipdir_true / strike_true use the
// grid convergence at each point (null when the project CRS cannot give it).
// zAt(x, y) -> the terrain's elevation: TASKS.csv #1206 — a set sitting on the terrain exports the z it is drawn at, not its file's z (often none)
export function surfaceStructureRows(set, epsg, zAt = null) {
  return (set.rows || []).filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y)).map((r) => {
    const dd = num(r.dipDir), dip = num(r.dip);
    const off = Number.isFinite(dd) && epsg ? azimuthToGridOffset("true", r.x, r.y, epsg) : null;
    const ddTrue = off ? wrap360(dd - off.offset) : null;
    const zT = zAt && set.snapToTerrain !== false ? zAt(r.x, r.y) : null;
    return {
      station: r.station ?? "", // #1442
      x: r.x, y: r.y, z: Number.isFinite(zT) ? Math.round(zT * 100) / 100 : Number.isFinite(r.z) ? r.z : "",
      cls: r.cls ?? "", type: r.type ?? "",
      dip: Number.isFinite(dip) ? dip : "",
      dipdir_grid: Number.isFinite(dd) ? dd : "",
      strike_rhr_grid: Number.isFinite(dd) ? wrap360(dd - 90) : "",
      dipdir_true: ddTrue != null ? Math.round(ddTrue * 10) / 10 : "",
      strike_rhr_true: ddTrue != null ? Math.round(wrap360(ddTrue - 90) * 10) / 10 : "",
      comment: r.comment ?? "",
    };
  });
}
export function surfaceStructureFeatures(set, epsg, zAt = null) {
  return { features: surfaceStructureRows(set, epsg, zAt).map(({ x, y, z, ...attributes }) => ({ geometry: [[x, y, z === "" ? NaN : z]], attributes })), geomType: "point" }; // NaN: #2090
}

// ---------- KML (WGS84) ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// "#rrggbb" -> KML aabbggrr
export function kmlColor(hex, alpha = 1) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  const h = m ? m[1] : "e2a63c";
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, "0");
  return `${a}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toLowerCase(); // TASKS.csv #3068 follow-up — lowercase, as Google's KML reference writes colours ("#E69F00" gave "99009FE6")
}
export async function lonLatTransform(epsg) {
  const e = Number(epsg);
  if (!e) return null;
  if (e === 4326) return (x, y) => [x, y];
  await Promise.all([getProj4Def(e), getProj4Def(4326)]);
  return pointTransform(e, 4326);
}
// { features, geomType } in project coordinates -> KML text. opts: { name, toLonLat, colorOf(f) -> "#rrggbb", nameOf(f),
// headingOf(f) (point icon rotation: a strike symbol), lineColor, fillAlpha, iconHref (TASKS.csv #2681: the points' icon, e.g. the strike
// symbol packed beside the KML in a .kmz, lib/strikeIcon.js; without it Google Earth draws its pushpin); iconOf(f) (TASKS.csv #3066: each
// point its own icon, e.g. its USGS structure symbol; falls back to iconHref) }
export function featuresToKml({ features, geomType }, { name = "GeoStrix export", toLonLat, colorOf = () => "#e2a63c", nameOf = () => "", headingOf = null, fillAlpha = 0.35, iconHref = null, iconOf = null } = {}) {
  const icon = iconHref ? `<Icon><href>${esc(iconHref)}</href></Icon>` : ""; // #2681
  if (!toLonLat) throw new Error("featuresToKml needs a coordinate transform to WGS84");
  const ll = ([x, y, z]) => { const [lon, lat] = toLonLat(x, y); return Number.isFinite(z) ? `${r8(lon)},${r8(lat)},${Math.round(z * 100) / 100}` : `${r8(lon)},${r8(lat)}`; }; // no altitude when none is known: #2090
  const coords = (ring) => ring.map(ll).join(" ");
  const styles = new Map();
  const styleFor = (hex) => {
    const k = String(hex || "#e2a63c").toLowerCase();
    if (!styles.has(k)) styles.set(k, `s${styles.size}`);
    return styles.get(k);
  };
  const data = (attrs) => {
    const e = Object.entries(attrs || {}).filter(([, v]) => v !== "" && v != null);
    return e.length ? `<ExtendedData>${e.map(([k, v]) => `<Data name="${esc(k)}"><value>${esc(v)}</value></Data>`).join("")}</ExtendedData>` : "";
  };
  const placemarks = features.map((f) => {
    let geom;
    if (geomType === "point") geom = `<Point><coordinates>${ll(f.geometry[0])}</coordinates></Point>`;
    else if (geomType === "polyline") {
      const parts = (f.parts?.length ? f.parts : [f.geometry]).filter((p) => p.length >= 2);
      const atLevel = typeof f.attributes?.level_rl === "number" && Number.isFinite(f.attributes.level_rl); // TASKS.csv #3972 — at its RL, not on the ground
      const one = (p) => (atLevel ? `<LineString><altitudeMode>absolute</altitudeMode><coordinates>${coords(p)}</coordinates></LineString>` : `<LineString><tessellate>1</tessellate><coordinates>${coords(p)}</coordinates></LineString>`);
      geom = parts.length === 1 ? one(parts[0]) : `<MultiGeometry>${parts.map(one).join("")}</MultiGeometry>`;
    } else {
      // the rings as written (longitude / latitude at 8 decimals, z kept), each split where it crosses itself, then grouped into polygons
      const llRings = (f.parts?.length ? f.parts : [f.geometry]).filter((r) => r?.length >= 3).map((r) => r.map(([x, y, z]) => { const [lon, lat] = toLonLat(x, y); return [r8(lon), r8(lat), z]; }));
      const polys = polygonsFromRings(splitRings(llRings)).map((rs) => rs.map((r) => (r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r : [...r, r[0]])));
      const llc = (ring) => ring.map(([lon, lat, z]) => (Number.isFinite(z) ? `${lon},${lat},${Math.round(z * 100) / 100}` : `${lon},${lat}`)).join(" ");
      const one = ([outer, ...holes]) => `<Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${llc(outer)}</coordinates></LinearRing></outerBoundaryIs>${holes.map((h) => `<innerBoundaryIs><LinearRing><coordinates>${llc(h)}</coordinates></LinearRing></innerBoundaryIs>`).join("")}</Polygon>`;
      geom = polys.length === 1 ? one(polys[0]) : `<MultiGeometry>${polys.map(one).join("")}</MultiGeometry>`;
    }
    const heading = headingOf ? headingOf(f) : null;
    // #2681 — an inline IconStyle replaces the shared one: it carries the colour and the icon too, not the heading alone
    const own = iconOf ? iconOf(f) : null, fIcon = own ? `<Icon><href>${esc(own)}</href></Icon>` : icon; // #3066 — a symbol per point
    const inline = Number.isFinite(heading) ? `<Style><IconStyle>${iconHref || own ? `<color>${kmlColor(colorOf(f))}</color>` : ""}<heading>${Math.round(heading * 10) / 10}</heading>${fIcon}</IconStyle></Style>` : "";
    return `    <Placemark><name>${esc(nameOf(f))}</name><styleUrl>#${styleFor(colorOf(f))}</styleUrl>${inline}${data(f.attributes)}${geom}</Placemark>`;
  });
  const styleXml = [...styles].map(([hex, id]) => `    <Style id="${id}"><LineStyle><color>${kmlColor(hex)}</color><width>2</width></LineStyle><PolyStyle><color>${kmlColor(hex, fillAlpha)}</color></PolyStyle><IconStyle><color>${kmlColor(hex)}</color>${icon}</IconStyle></Style>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>${esc(name)}</name>\n${styleXml.join("\n")}\n${placemarks.join("\n")}\n  </Document>\n</kml>\n`;
}

// TASKS.csv #2759 (split from #2130) — map layers and boundaries left as KML (Google Earth) for WGS 84 only; a GIS wants GeoJSON. RFC 7946: a
// FeatureCollection in WGS 84 longitude / latitude (8 decimals; the elevation as a third coordinate when known), the attributes as properties,
// lines as LineString / MultiLineString, polygons as Polygon / MultiPolygon with the same ring split and grouping as the KML (outer rings
// counter-clockwise, holes clockwise, the right-hand rule).
export function featuresToGeoJson({ features, geomType }, { toLonLat, name = "GeoStrix export" } = {}) {
  if (!toLonLat) throw new Error("featuresToGeoJson needs a coordinate transform to WGS84");
  const pt = ([x, y, z]) => { const [lon, lat] = toLonLat(x, y); return Number.isFinite(z) ? [r8(lon), r8(lat), Math.round(z * 100) / 100] : [r8(lon), r8(lat)]; };
  const area2 = (r) => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a; };
  const orient = (r, ccw) => ((area2(r) > 0) === ccw ? r : r.slice().reverse());
  const out = [];
  for (const f of features || []) {
    let geometry = null;
    if (geomType === "point") geometry = { type: "Point", coordinates: pt(f.geometry[0]) };
    else if (geomType === "polyline") {
      const parts = (f.parts?.length ? f.parts : [f.geometry]).filter((p) => p?.length >= 2).map((p) => p.map(pt));
      geometry = parts.length === 1 ? { type: "LineString", coordinates: parts[0] } : parts.length ? { type: "MultiLineString", coordinates: parts } : null;
    } else {
      const llRings = (f.parts?.length ? f.parts : [f.geometry]).filter((r) => r?.length >= 3).map((r) => r.map(pt));
      const polys = polygonsFromRings(splitRings(llRings)).map((rs) => rs.map((r) => (r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r : [...r, r[0]])).map((r, i) => orient(r, i === 0)));
      geometry = polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : polys.length ? { type: "MultiPolygon", coordinates: polys } : null;
    }
    if (!geometry) continue;
    const properties = {};
    for (const [k, v] of Object.entries(f.attributes || {})) if (v !== "" && v != null) properties[k] = v;
    out.push({ type: "Feature", properties, geometry });
  }
  return JSON.stringify({ type: "FeatureCollection", name, features: out });
}

// a map layer's category colour for a feature (its style field), else the layer colour
export function mapLayerColorOf(layer) {
  const byValue = new Map((layer.categories || []).map((c) => [String(c.value), c.color]));
  return (f) => (layer.styleField ? byValue.get(String(f.attributes?.[layer.styleField] ?? "")) : null) || layer.color || "#e2a63c";
}

// DXF takes one vertex list per feature: every part (ring or line piece) becomes its own entity
export function explodeParts({ features, geomType, ...rest }) {
  return { ...rest, geomType, features: features.flatMap((f) => (f.parts?.length > 1 ? f.parts.map((p) => ({ ...f, geometry: p, parts: [p] })) : [f])) };
}
