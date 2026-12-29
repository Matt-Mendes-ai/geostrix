// TASKS.csv #1993 (export step) — File > Export Project as Geoscience ANALYST (.geoh5): the project's point surveys and surface samples (with their values),
// lines (imported OMF / geoh5 lines; boundaries and map-layer lines draped on the terrain), surfaces (the model surfaces, imported surfaces, the terrain),
// block models and the drillholes (collars, surveys, path, interval and point data), written by lib/geoh5Write.js. Loaded on demand from App.jsx (h5wasm with it). The coordinates are the project's
// (a .geoh5 has no coordinate system: the message says which they are).
import { omfVolumeToGeoh5, needsText, COLLARS } from "./geoh5Write.js";
import { isIdentifierHeader } from "./idHeader.js"; // TASKS.csv #5682
import { writeGeoh5Async } from "./geoh5WriteClient.js"; // the writer in a worker: a project of 559 holes took ~45 s
import { volumeElementFromModel } from "./omfWriter.js";
import { surfaceMesh, terrainMesh } from "./kmzModels.js";
import { terrainFillAt } from "./viewer/geomath.js";
import { rowCount, fieldOf, rowAt } from "./layerColumns.js";
import { desurveyHole, pointOnTrace, normalizeDesurveyMethod } from "./desurvey.js"; // the drillhole step
import { LAYER_META } from "./layers.js";
import { saveFile, safeFileName, EXPORT_RESULT_EVENT } from "./desktop.js";
import { t as tr } from "./i18n.js";
import { inFeet } from "./metreUnits.js"; // TASKS.csv #5692
import { assayExportRows, convertUnit, inferUnit } from "./geochem.js"; import { oxideOfHeader, oxideBasisUnit, unitBasis } from "./geochemColumns.js"; import { toExportCsv } from "./tabular.js"; // TASKS.csv #6028
import { limitText, LIMIT } from "./detectionLimit.js"; // TASKS.csv #6027
import { fieldColumns } from "./exportFields.js"; import { collarAttrPairs } from "./collarAttrExport.js"; // TASKS.csv #6029
import { DIP_MARK_COL } from "./dipSign.js";

const fin = Number.isFinite;
// TASKS.csv #6027 — beside an element's numbers, a column of text with the limits the lab reported ("<0.5", ">100"): the number stays what GeoStrix keeps, half of a "<" limit, and a file with only
// that number read as measured. Only for an element that has one: named after its column, "Cu_% limit"
// TASKS.csv #6029 — an element's column: Cu_ppm, and one kept as its oxide is named for the oxide, SiO2_%: "Si_% SiO2" was read as the element, by our own import too (50 % SiO2 came back as 50 % Si)
const oxideOf = (e) => { const b = unitBasis(e.unit); return b.oxide && b.symbol === e.symbol ? b : null; };
const elementColumn = (e) => { const b = oxideOf(e); return b ? `${b.oxide}_${b.base}` : e.unit ? `${e.symbol}_${e.unit}` : e.symbol; };
const limited = (rows, els) => els.filter((e) => rows.some((r) => limitText(r, e.symbol)));

// the terrain's height at (x, y) (bilinear over its grid, row 0 north), or null outside it / over no-data (its filled nodes too, #4692)
export function terrainZ(t, x, y) {
  const W = t?.gridW | 0, H = t?.gridH | 0, el = t?.elevations, b = t?.bbox;
  if (W < 2 || H < 2 || !el || !Array.isArray(b)) return null;
  const fx = ((x - b[0]) / (b[2] - b[0])) * (W - 1), fy = ((b[3] - y) / (b[3] - b[1])) * (H - 1);
  if (!(fx >= 0 && fy >= 0 && fx <= W - 1 && fy <= H - 1) || terrainFillAt(t, x, y)) return null;
  const i = Math.min(W - 2, Math.floor(fx)), j = Math.min(H - 2, Math.floor(fy)), a = fx - i, c = fy - j;
  const z00 = el[j * W + i], z10 = el[j * W + i + 1], z01 = el[(j + 1) * W + i], z11 = el[(j + 1) * W + i + 1];
  if (![z00, z10, z01, z11].every(fin)) return null;
  return z00 * (1 - a) * (1 - c) + z10 * a * (1 - c) + z01 * (1 - a) * c + z11 * a * c;
}

// a polyline of [x, y, z?] / {x, y, z?} -> [x, y, z] with z its own, else the terrain's; null when a vertex has neither
function placeLine(pts, terrain, counts) {
  const out = [];
  for (const p of pts || []) {
    const x = Array.isArray(p) ? p[0] : p?.x, y = Array.isArray(p) ? p[1] : p?.y, z0 = Array.isArray(p) ? p[2] : p?.z;
    if (!fin(x) || !fin(y)) continue;
    const z = fin(z0) ? z0 : terrainZ(terrain, x, y);
    if (z == null) { counts.noZ++; return null; }
    if (!fin(z0)) counts.draped++;
    out.push([x, y, z]);
  }
  return out.length >= 2 ? out : null;
}
// lines -> one curve element (a cell per segment). lines: [points, or null for one left out]; owner: each line's row in `fields` (lib/exportFields.js), whose values go on every segment of
// the line (TASKS.csv #6029: they were not written, and nothing said so)
function curveOf(name, lines, owner, fields) {
  const vertices = [], cells = [], from = [];
  lines.forEach((l, i) => { if (!l) return; const base = vertices.length / 3; l.forEach((p) => vertices.push(p[0], p[1], p[2])); for (let k = 0; k + 1 < l.length; k++) { cells.push(base + k, base + k + 1); from.push(owner[i]); } });
  const data = fields.map((d) => ({ ...d, values: from.map((i) => d.values[i]), association: "cell", ...(d.text ? { budget: `${name} / ${d.name}` } : {}) })).filter((d) => d.values.some((v) => v !== ""));
  return cells.length ? { kind: "curve", name, vertices, cells, data } : null;
}
// a boundary's lines: the attributes of the feature each came from, a contour's level, and a claim's own fields, as its KMZ has them (lib/overlayExport.js)
function boundaryFields(b) {
  const pls = b.polylines || [], of = Array.isArray(b.featureOf) && b.featureOf.length === pls.length ? b.featureOf : null;
  const claim = b.kind === "claim" ? { tenure_number: b.tenureNumber, status: b.status, expiry_date: b.expiryDate } : {};
  return fieldColumns(pls, (_, i) => ({ ...claim, ...(b.contourLevels?.[i] != null ? { level: b.contourLevels[i] } : {}), ...(of ? b.attributes?.[of[i]] : {}) }));
}

// ---- the drillhole step: the project's holes as geoh5 Drillhole objects ----
// Each collar with x / y / z is one Drillhole: its Collar, its survey stations (dip written negative down, as geoh5 has it; GeoStrix keeps it positive down), its
// path (the project's desurvey method, carried to the end of the hole), and its data along the path: every interval layer that has rows on the hole (the
// built-in logs, the custom interval layers, the assays) is one set of cells with its own FROM / TO ('FROM', 'TO'; then 'FROM (1)', 'TO (1)' ...), its value
// named after the layer and its other fields by their own names; the readings at one depth are vertices with their DEPTH. TASKS.csv #6025 — each ROW goes by its own
// depths, whatever its layer: the layer decided, so a mineralization or mag. susc. log with from / to was dropped, and so was the smaller part of a custom layer
// that has both kinds. lib/geoh5.js reads these back (its drillhole reader pairs the FROM / TO sets).
const INTERVAL_KEYS = ["litho", "alt", "vein", "breccia", "weath", "formation", "structzone", "geotech", "recovery", "sg", "litho_gc", "alt_gc"];
export const DEEPEST = "deepest_data_m"; // TASKS.csv #6030
const SAMPLE_COLS = ["sample_type", "parent_id"]; // TASKS.csv #6028 — beside the sample id: which row is a duplicate or a standard, and of which sample
const POINT_KEYS = ["mnlgy", "magsusc", "structure"];
const SKIP_FIELDS = new Set(["hole_id", "from", "to", "depth", "value", "values", "codes", "all_codes", "color", "colour", "tip", "id", "x", "y", "z"]);
const blank = (v) => v == null || v === "" || Number.isNaN(v);
const plain = (v) => typeof v === "number" || typeof v === "string" || typeof v === "boolean";
// a row's own fields beyond the layer's value (the import's extra fields: method, comment ...)
function extraFields(row) {
  const out = [];
  for (const [k, v] of Object.entries(row || {})) if (!SKIP_FIELDS.has(k) && !k.startsWith("_") && plain(v) && !blank(v)) out.push([k, v]);
  return out;
}
const byHole = (rows) => {
  const m = new Map(), n = rowCount(rows);
  for (let i = 0; i < n; i++) { const r = rowAt(rows, i); if (r?.hole_id == null) continue; const k = String(r.hole_id); (m.get(k) || m.set(k, []).get(k)).push(r); }
  return m;
};
// TASKS.csv #6025 — a layer's rows by hole, the intervals and the readings apart: { iv, pt } (Map hole -> [row] / [{ r, md }]). key: the built-in layer's; a structure is at its depth first, and
// in the layers of POINT_KEYS from = to is a reading (how the import keeps one, #605). A row on a hole that is not written, or with no depth, is counted in lost.n
function byGeometry(rows, key, known, lost) {
  const iv = new Map(), pt = new Map(), n = rowCount(rows), points = POINT_KEYS.includes(key);
  const add = (m, k, x) => (m.get(k) || m.set(k, []).get(k)).push(x);
  for (let i = 0; i < n; i++) {
    const r = rowAt(rows, i);
    if (r?.hole_id == null) continue;
    const k = String(r.hole_id), span = fin(r.from) && fin(r.to);
    const md = fin(r.depth) && (key === "structure" || !span) ? r.depth : points && span && r.from === r.to ? r.from : null;
    if (!known.has(k) || (md == null && !span)) lost.n++;
    else if (md != null) add(pt, k, { r, md });
    else add(iv, k, r);
  }
  return { iv, pt };
}

export function drillholeElements(store) {
  const collars = (store.collars || []).filter((c) => c?.hole_id != null && fin(c.x) && fin(c.y) && fin(c.z));
  const left = [];
  const noXYZ = (store.collars || []).length - collars.length;
  if (noXYZ > 0) left.push(tr("{n} collar(s) without coordinates.", { n: noXYZ.toLocaleString() }));
  if (!collars.length) return { elements: [], left, noPlace: [] };
  const method = normalizeDesurveyMethod(store.project?.desurveyMethod);
  const survey = byHole(store.survey || []), known = new Set(collars.map((c) => String(c.hole_id))), lost = { n: 0 };
  // the interval sources: { name (the value's column), by hole, value(row), extras(row) -> [[name, value]], units? }
  const sources = [], points = [], custom = []; // custom: the custom layers' readings, written after the others'
  const addLayer = (key, name, rows, coded) => {
    if (!rowCount(rows)) return;
    const { iv, pt } = byGeometry(rows, key, known, lost);
    if (iv.size) sources.push({ name, by: iv, value: (r) => r.value, extras: extraFields, coded });
    if (pt.size) (key ? points : custom).push({ name, by: pt, coded });
  };
  const builtIn = (keys) => { for (const k of keys) addLayer(k, LAYER_META[k]?.label || k, store.layers?.[k], LAYER_META[k]?.numeric === false); };
  builtIn(INTERVAL_KEYS);
  for (const l of store.customLayers || []) if (rowCount(l?.rows) && !rowAt(l.rows, 0)?.modelled) addLayer(null, String(l.name || "Custom layer"), l.rows);
  const assays = store.assays || [];
  let more = []; // the assays' other columns
  // TASKS.csv #6028 — an assay with no from / to (a standard or a blank, as a rule), or on a hole that is not written: never given a depth, kept for the table beside the file
  const noPlace = assays.filter((r) => !(fin(r?.from) && fin(r?.to)) || !known.has(String(r.hole_id)));
  if (assays.length) {
    const els = (store.assayElements || []).filter((e) => e?.symbol), col = elementColumn, lim = limited(assays, els);
    // TASKS.csv #6029 — and every other column of the sample; none takes the name of a log, which is how the file tells them apart
    const names = ["sample_id", ...SAMPLE_COLS, ...els.flatMap((e) => [col(e), col(e) + LIMIT]), "from", "to", "depth", "past_eoh", "reading_past_eoh", DEEPEST, ...[...sources, ...points, ...custom].map((s) => s.name), ...POINT_KEYS.map((k) => LAYER_META[k]?.label || k)], methods = methodFields(assays, els, names);
    more = [...methods, ...assayFields(assays, [...names, ...methods.map((d) => d.name)])];
    const at = new Map(more.length ? assays.map((r, i) => [r, i]) : []);
    sources.push({ name: null, by: byHole(assays), value: null, extras: (r) => [...["sample_id", ...SAMPLE_COLS].map((k) => [k, r[k]]), ...els.map((e) => [col(e), r.values?.[e.symbol]]), ...lim.map((e) => [col(e) + LIMIT, limitText(r, e.symbol)]), ...more.map((d) => [d.name, d.values[at.get(r)]])], units: new Map([...els.map((e) => [col(e), e.unit || undefined]), ...lim.map((e) => [col(e) + LIMIT, e.unit || undefined]), ...methods.map((d) => [d.name, d.units])]) });
  }
  builtIn(POINT_KEYS); // after the others: their FROM / TO pairs keep their numbers
  points.push(...custom);
  if (lost.n) left.push(tr("Log rows with no depth or collar: {n}.", { n: lost.n.toLocaleString() }));

  const elements = [];
  for (const c of collars) {
    const id = String(c.hole_id), st = (survey.get(id) || []).filter((s) => fin(s.depth) && s.depth >= 0 /* #5560 */ && fin(s.azimuth) && fin(s.dip)).sort((a, b) => a.depth - b.depth);
    // TASKS.csv #3712 — each source keeps its own column suffix (its index in `sources`): the suffix was the position among the sets THIS hole has, so a hole with assays and no
    // density wrote its assay depths in the density's FROM / TO pair while the others wrote them in 'FROM (1)' / 'TO (1)'
    const sets = sources.map((s, si) => ({ s, si, rows: (s.by.get(id) || []).filter((r) => fin(r.from) && fin(r.to)) })).filter((x) => x.rows.length);
    const pts = points.map((p) => ({ p, rows: p.by.get(id) || [] })).filter((x) => x.rows.length);
    // the deepest station, interval or reading. TASKS.csv #6030 — the end of the hole is its recorded length, and with none recorded it is not given: the deepest data was written in its place
    // where it passed it. The path still goes down to the data, and the deepest data has its own column (below)
    let deepest = 0;
    for (const s of st) deepest = Math.max(deepest, s.depth);
    for (const { rows } of sets) for (const r of rows) deepest = Math.max(deepest, r.to, r.from);
    for (const { rows } of pts) for (const { md } of rows) deepest = Math.max(deepest, md);
    const recorded = fin(c.length) && c.length > 0 ? c.length : undefined, reach = Math.max(recorded || 0, deepest) || null;
    // TASKS.csv #4668 — deeper than the hole's recorded length: written (on the last attitude carried on), and flagged for the program that reads it
    const pastEoh = (md) => recorded != null && md > recorded + 0.01;
    let trace = desurveyHole({ ...c, length: reach ?? c.length }, st, method);
    if (trace.length < 2) trace = [{ md: 0, x: c.x, y: c.y, z: c.z }, { md: reach || 1, x: c.x, y: c.y, z: c.z - (reach || 1) }];
    const vertices = [], depth = [], cells = [];
    const vertex = (md) => { const p = pointOnTrace(trace, md) || c; vertices.push(p.x, p.y, p.z); depth.push(md); return depth.length - 1; };
    // the point readings first (their own vertices), then each interval set's ends
    const pointCols = new Map(); // name -> values by vertex
    for (const { p, rows } of pts) for (const { r, md } of rows) {
      const v = vertex(md);
      const put = (k, x) => { if (!pointCols.has(k)) pointCols.set(k, []); pointCols.get(k)[v] = x; };
      if (!blank(r.value)) put(p.name, r.value);
      if (pastEoh(md)) put("reading_past_eoh", "yes");
      for (const [k, x] of extraFields(r)) put(k, x);
    }
    const readings = depth.length; // TASKS.csv #6026 — the first vertices are the readings, the rest the intervals' ends
    const cellCols = new Map(), units = new Map(); // name -> values by cell
    sets.forEach(({ s, si, rows }) => {
      const suffix = si ? ` (${si})` : "";
      for (const r of rows) {
        const a = vertex(r.from), b = vertex(r.to), cell = cells.length / 2;
        cells.push(a, b);
        const put = (name, x) => { if (!cellCols.has(name)) cellCols.set(name, []); cellCols.get(name)[cell] = x; };
        put(`FROM${suffix}`, r.from); put(`TO${suffix}`, r.to);
        if (pastEoh(r.to)) put("past_eoh", "yes");
        if (s.value && s.name) { const v = s.value(r); if (!blank(v)) put(s.name, v); }
        for (const [n, x] of s.extras(r)) if (!blank(x)) put(n, x);
      }
      if (s.units) for (const [n, u] of s.units) if (u) units.set(n, u);
    });
    const nV = depth.length, nC = cells.length / 2, full = (arr, n) => Array.from({ length: n }, (_, i) => arr[i]);
    const data = [];
    if (nV) data.push({ name: "DEPTH", values: depth, association: "vertex", units: "m" });
    for (const [n, arr] of pointCols) data.push({ name: n, values: full(arr, nV), association: "vertex" });
    for (const [n, arr] of cellCols) data.push({ name: n, values: full(arr, nC), association: "cell", ...(units.get(n) ? { units: units.get(n) } : /^(FROM|TO)\b/.test(n) ? { units: "m" } : {}) });
    // stations as geoh5 has them (dip negative down); a hole with none: its collar's attitude, when it has one
    const surveys = st.length ? st.map((s) => [s.depth, s.azimuth, -s.dip]) : fin(c.azimuth) && fin(c.dip) ? [[0, c.azimuth, -c.dip]] : [];
    elements.push({ kind: "drillhole", name: id, collar: [c.x, c.y, c.z], endOfHole: recorded, deepest: deepest || undefined, pastEnd: deepest > 0 && (recorded == null || pastEoh(deepest)), surveys, trace: trace.map((p) => [p.x, p.y, p.z]), vertices, cells, data, readings, intervalSources: sources.map((s) => s.name) /* #3712: null = the assays */ });
  }
  // #6030 — said for every hole with data, once a hole's data pass its recorded length or have none beside them
  if (elements.some((e) => e.pastEnd)) for (const e of elements) if (e.deepest) e.data.push({ name: DEEPEST, values: [e.deepest], association: "object", units: "m" });
  // TASKS.csv #5682 — an identifier or a code is text in every hole ('0001' came back as 1, and one hole's numbers were a number column beside the others' text)
  const text = new Set([...SAMPLE_COLS, ...sources, ...points].filter((s) => s.coded).map((s) => s.name)), others = new Set(more.map((d) => d.name));
  for (const d of more) if (d.text) text.add(d.name);
  for (const el of elements) for (const d of el.data) if (isIdentifierHeader(d.name) || needsText(d.values)) text.add(d.name);
  for (const el of elements) for (const d of el.data) if (text.has(d.name)) { d.text = true; if (others.has(d.name) && d.association === "cell") d.budget = `${tr("Assays")} / ${d.name}`; }
  return { elements, left, noPlace };
}

// TASKS.csv #6029 — what an assay row holds beside its place, its id, its grades and their limits: the elements not detected, a result that is no number as the lab wrote it, the standard's name, the
// certificate ..., then the other columns of its file. What the app notes for itself (the file, the column each value came from) stays out; source (assay, pXRF) is given when it tells rows apart
const ASSAY_KNOWN = new Set(["hole_id", "from", "to", "id", "sample_id", ...SAMPLE_COLS, "values", "bdl", "over", "qualifiers", "attrs", "nd", "notRead", "source", "srcFile", "srcUnrecorded", "valueSources", "methodValues", "cleared"]);
const resultNotes = (s) => ({ not_detected: (s.nd || []).join(" "), not_read: Object.entries(s.notRead || {}).map(([e, v]) => `${e}: ${v}`).join("; ") });
// an element's results by another method (methodValues, #2629), one column a method: named as in the person's file and in the unit that name says, as they are kept in the element's own. One kept under the
// element's bare symbol (a column called U, or the results "Use this method instead" replaced) says neither: U_other_ppm
function methodFields(rows, els, taken) {
  const out = [], used = [...taken];
  for (const e of els) {
    const unit = e.unit || "ppm", simple = /^(%|ppm|ppb)$/.test(unitBasis(unit).oxide ? unitBasis(unit).base : unit);
    for (const h of new Set(rows.flatMap((r) => Object.keys(r.methodValues?.[e.symbol] || {})))) {
      const basis = oxideOf(e), own = h.trim() === e.symbol || (!!basis && h.trim() === basis.oxide), ox = oxideOfHeader(h)?.oxide, said = inferUnit(h, e.symbol), to = own || !simple ? unit : ox ? oxideBasisUnit(said, ox) : said, units = unitBasis(to).oxide ? unitBasis(to).base : to;
      const value = (v) => (fin(v) ? +convertUnit(v, unit, to).toPrecision(12) : v);
      for (const { name, values } of fieldColumns(rows, (r) => ({ [own ? (basis ? `${basis.oxide}_other_${basis.base}` : `${e.symbol}_other_${unit}`) : h]: value(r.methodValues?.[e.symbol]?.[h]) }), used)) {
        out.push({ name, values, units });
        used.push(name, `${name}_${units}`, ...(name.endsWith(`_${units}`) ? [name.slice(0, -units.length - 1)] : [])); // U_103 and U_103_ppm are one name where the unit is written after it
      }
    }
  }
  return out;
}
function assayFields(rows, taken) {
  const mixed = rows.some((r) => r.source !== rows[0].source);
  const own = fieldColumns(rows, (r) => ({ ...resultNotes(r), ...(mixed ? { source: r.source } : {}), ...Object.fromEntries(Object.entries(r).filter(([k]) => !ASSAY_KNOWN.has(k) && !k.startsWith("_"))) }), taken);
  return [...own, ...fieldColumns(rows, (r) => r.attrs, [...taken, ...own.map((d) => d.name)])];
}

// TASKS.csv #6029 — the collars' own columns (hole type, year, property ...), one value a hole of `ids`; own: the names the export writes itself
export function collarFields(store, ids, own) {
  const by = new Map((store.collars || []).map((c) => [String(c?.hole_id), c]));
  return fieldColumns(ids.map((id) => by.get(id)), (c) => Object.fromEntries(collarAttrPairs(c, own)), own);
}
// in a geoh5 a point object, "Collars": a hole's own data there is one entry of the file each, so 20 columns on 2,775 holes would be 55,500 entries (over 100 MB). lib/geoh5Import.js gives them
// back to the collars
const COLLAR_OWN = ["hole_id", "hole", "x", "y", "z", "length", "azimuth", "dip", "depth", DIP_MARK_COL, "end_of_hole_m" /* only an OMF's Collars has it: the import tells the two apart by it */];

// TASKS.csv #6029 — what a surface sample holds beside its place, its grades and their limits: the medium, the elements not detected, a result that is no number as the lab wrote it, the certificate, and
// anything else the app kept on it (the columns of its file are in attrs)
const SAMPLE_KNOWN = new Set(["sample_id", "x", "y", "z", "values", "bdl", "over", "qualifiers", "attrs", "medium", "nd", "notRead", "cert"]);
const sampleFields = (s) => ({ medium: s.medium, ...resultNotes(s), certificate: s.cert, ...Object.fromEntries(Object.entries(s).filter(([k]) => !SAMPLE_KNOWN.has(k) && !k.startsWith("_"))) });

// the store -> { elements, left: [sentences] } (what is written, and what was left out and why)
export function projectGeoh5Elements(store) {
  const elements = [], left = [], terrain = store.terrain || null;
  const dh = drillholeElements(store); // the drillhole step
  elements.push(...dh.elements); left.push(...dh.left);
  const fields = collarFields(store, dh.elements.map((e) => e.name), COLLAR_OWN);
  if (fields.length) elements.push({ kind: "points", name: COLLARS, collars: true, vertices: dh.elements.flatMap((e) => e.collar), data: [{ name: "hole", values: dh.elements.map((e) => e.name), text: true }, ...fields] });
  // point surveys, one Points object each, the survey's value as its data (a positions-only survey has none, #3447)
  const gp = store.layers?.geophys_pts, n = rowCount(gp);
  if (n) {
    const X = fieldOf(gp, "x"), Y = fieldOf(gp, "y"), Z = fieldOf(gp, "z"), V = fieldOf(gp, "value"), S = fieldOf(gp, "_src");
    const by = new Map();
    let noZ = 0;
    for (let i = 0; i < n; i++) {
      const x = X(i), y = Y(i), z = Z(i);
      if (!fin(x) || !fin(y)) continue;
      if (!fin(z)) { noZ++; continue; }
      const k = S(i) || "(unnamed import)";
      (by.get(k) || by.set(k, { v: [], d: [] }).get(k)).v.push(x, y, z);
      by.get(k).d.push(V(i));
    }
    for (const [k, s] of by) {
      const meta = store.geophysSurveys?.[k] || {};
      elements.push({ kind: "points", name: k, vertices: s.v, data: meta.positionsOnly ? [] : [{ name: meta.method || "value", values: s.d, units: meta.units || undefined }] });
    }
    if (noZ) left.push(tr("{n} survey point(s) with no elevation.", { n: noZ.toLocaleString() }));
  }
  // surface samples, one Points object, a column per element (and the sample id), z its own or the terrain's, and every other field of the sample (#6029)
  const ss = store.surfaceSamples || [];
  if (ss.length) {
    const els = (store.surfaceElements || []).map((e) => e.symbol), v = [], kept = [], cols = els.map(() => []), lim = limited(ss, store.surfaceElements || []), limits = lim.map(() => []);
    let noZ = 0;
    for (const s of ss) {
      if (!fin(s?.x) || !fin(s?.y)) continue;
      const z = fin(s.z) ? s.z : terrainZ(terrain, s.x, s.y);
      if (z == null) { noZ++; continue; }
      v.push(s.x, s.y, z); kept.push(s);
      els.forEach((e, k) => cols[k].push(s.values?.[e]));
      lim.forEach((e, k) => limits[k].push(limitText(s, e.symbol)));
    }
    if (v.length) {
      const units = new Map((store.surfaceElements || []).map((e) => [e.symbol, e.unit])), named = (e) => elementColumn({ symbol: e, unit: units.get(e) });
      const data = [{ name: "sample_id", values: kept.map((s) => String(s.sample_id ?? "")), text: true }, ...els.map((e, k) => ({ name: named(e), values: cols[k], units: units.get(e) || undefined })), ...lim.map((e, k) => ({ name: named(e.symbol) + LIMIT, values: limits[k], units: e.unit || undefined, text: true })).filter((d) => d.values.some(Boolean))];
      // the app's own fields first, so a column of the file with the same name is the one renamed
      const own = fieldColumns(kept, sampleFields, data.map((d) => d.name));
      elements.push({ kind: "points", name: "Surface samples", vertices: v, data: [...data, ...own, ...fieldColumns(kept, (s) => s.attrs, [...data, ...own].map((d) => d.name))] });
    }
    if (noZ) left.push(tr("{n} surface sample(s) with no elevation or terrain.", { n: noZ.toLocaleString() }));
  }
  // imported objects (OMF / geoh5): points, lines and surfaces with their attributes, at their own origin
  for (const o of store.omfObjects || []) {
    const org = o.origin || [0, 0, 0], v = Array.from(o.vertices || [], (x, i) => x + (org[i % 3] || 0));
    const data = (o.attributes || []).filter((a) => a.location === "vertices" || a.location === "segments" || a.location === "faces")
      .map((a) => ({ name: a.name, values: Array.from(a.values || []), association: a.location === "vertices" ? "vertex" : "cell", ...(a.units ? { units: a.units } : {}) /* #5688 */, ...(a.kind === "string" || a.kind === "category" /* #6029: an OMF's text */ ? { text: true } : {}) }));
    if (o.kind === "points") elements.push({ kind: "points", name: o.name, vertices: v, data });
    else if (o.kind === "lines") elements.push({ kind: "curve", name: o.name, vertices: v, cells: Array.from(o.segments || []), data });
    else if (o.kind === "surface") elements.push({ kind: "surface", name: o.name, vertices: v, cells: Array.from(o.triangles || []), data });
  }
  // boundaries and map-layer lines: their own z, else draped on the terrain; with neither, left out
  const counts = { noZ: 0, draped: 0 }, noTerrain = [];
  // #4692 — a layer is named when any of its lines had no height, not only when all of them
  for (const b of store.boundaries || []) {
    const had = counts.noZ, lines = (b.polylines || []).map((pl) => placeLine(pl, terrain, counts));
    const c = curveOf(b.name || "Boundary", lines, lines.map((_, i) => i), boundaryFields(b));
    if (c) elements.push(c);
    if (counts.noZ > had || (!c && (b.polylines || []).length)) noTerrain.push(b.name || "Boundary");
  }
  for (const l of store.mapLayers || []) {
    if (/point/i.test(String(l.geomType || ""))) { // TASKS.csv #6029: they were left out with no word
      const all = (l.features || []).flatMap((f) => (f.parts || [f.geometry]).flatMap((pts) => (pts || []).map((p) => ({ f, p })))).filter(({ p }) => fin(p[0]) && fin(p[1]));
      const at = all.map(({ f, p }) => ({ f, xyz: [p[0], p[1], fin(p[2]) ? p[2] : terrainZ(terrain, p[0], p[1])] })).filter(({ xyz }) => xyz[2] != null), name = l.name || "Map layer";
      if (at.length) elements.push({ kind: "points", name, vertices: at.flatMap((o) => o.xyz), data: fieldColumns(at, ({ f }) => f.attributes).map((d) => ({ ...d, ...(d.text ? { budget: `${name} / ${d.name}` } : {}) })) });
      if (at.length < all.length) noTerrain.push(name);
      continue;
    }
    if (!/line|polygon/i.test(String(l.geomType || ""))) continue;
    const had = counts.noZ, parts = (l.features || []).flatMap((f, i) => (f.parts || []).map((pl) => [pl, i])), lines = parts.map(([pl]) => placeLine(pl, terrain, counts));
    const c = curveOf(l.name || "Map layer", lines, parts.map(([, i]) => i), fieldColumns(l.features || [], (f) => f.attributes));
    if (c) elements.push(c);
    if (counts.noZ > had || (!c && (l.features || []).length)) noTerrain.push(l.name || "Map layer");
  }
  if (noTerrain.length) left.push(tr("No elevation or terrain: {list}.", { list: noTerrain.join(", ") }));
  // model surfaces (implicit / explicit / generated: world coordinates in the record) and the terrain
  for (const s of store.generatedSurfaces || []) {
    const m = surfaceMesh(s);
    if (m) elements.push({ kind: "surface", name: s.name || "Surface", vertices: Array.from(m.xyz), cells: Array.from(m.indices) });
    else left.push(tr("The surface \"{name}\" has no mesh.", { name: s.name || "?" }));
  }
  if (terrain) { const m = terrainMesh(terrain); if (m) elements.push({ kind: "surface", name: terrain.name ? `Terrain: ${terrain.name}` : "Terrain", vertices: Array.from(m.xyz), cells: Array.from(m.indices) }); }
  // block models on one regular grid (the OMF writer's own tensor), their value and per-block fields
  for (const vm of store.voxelModels || []) {
    const r = volumeElementFromModel(vm);
    if (r.error) { left.push(notWritten(vm.name || "?", String(r.error).replace(/\.$/, ""))); continue; }
    elements.push(omfVolumeToGeoh5(r.element, r.shape));
  }
  return { elements, left, noPlace: dh.noPlace };
}

// TASKS.csv #6028 — the samples with no place on a hole, as the assay CSV has them (its limits, sample types, parents, standards' names): saved beside the export, and said
export const notWritten = (name, why) => tr("Not written: {name} ({why}).", { name, why });
// a field with more or fewer values than its places (#6029)
export const countWhy = (got, want) => (got > want && got % want === 0 ? tr("{n} values each", { n: got / want }) : `${got} / ${want}`);
// TASKS.csv #6029 — and a surface program's duplicates, standards and blanks, which have no place on the map, in a table of their own. -> [{ end, content, n }], empty when there are none
const surfaceQcRows = (records, elements) => {
  const rows = assayExportRows(records.map((r) => ({ ...r, sample_type: r.type || r.kind, qc_code: r.code })), elements).map(({ hole_id, from, to, ...row }, i) => ({ ...row, medium: records[i].medium ?? "", batch: records[i].batch ?? "" }));
  for (const c of fieldColumns(records, (r) => r.attrs, Object.keys(rows[0] || {}))) c.values.forEach((v, i) => { rows[i][c.name] = v; });
  return rows;
};
// the assay CSV's table and the samples' other columns (#6029); a result that is no number is in its own cell there
const assayTable = (samples, elements) => {
  const rows = assayExportRows(samples, elements), methods = methodFields(samples, (elements || []).filter((e) => e?.symbol), Object.keys(rows[0] || {}));
  for (const c of methods) c.values.forEach((v, i) => { rows[i][c.name] = v; });
  for (const c of assayFields(samples.map(({ qc_code, source, ...s }) => s) /* the table has these two */, Object.keys(rows[0] || {}))) if (c.name !== "not_read") c.values.forEach((v, i) => { rows[i][c.name] = v; });
  return rows;
};
export function samplesBeside(store, rows) {
  const qc = store.surfaceQc?.records || [], out = [];
  if (rows?.length) out.push({ end: "_samples_no_depth.csv", content: toExportCsv(assayTable(rows, store.assayElements)), n: rows.length });
  if (qc.length) out.push({ end: "_surface_qc.csv", content: toExportCsv(surfaceQcRows(qc, store.surfaceElements)), n: qc.length });
  return out;
}
// what saveFile is given: nothing, one table or the list
export const besideArg = (tables) => { const t = tables.map(({ end, content }) => ({ end, content })); return t.length > 1 ? t : t[0]; };
export const besideNote = (tables, res) => tables.map(({ end, n }, i) => {
  const r = Array.isArray(res?.beside) ? res.beside[i] : res, file = String(r?.beside || "").split(/[\\/]/).pop();
  return file ? tr("Samples with no depth or collar: {n}, in {file}.", { n: n.toLocaleString(), file }) : notWritten(end, r?.besideError || "?");
});

// TASKS.csv #5692 — a .geoh5 has one unit, feet or metres: a project in feet says feet, as its easting and northing are (the message adds the elevations)
export const geoh5Units = (project) => (inFeet(project) ? { distanceUnit: "feet" } : {});
// File > Export Project as Geoscience ANALYST: written, saved, and said (the window's export-result toast)
export async function exportProjectGeoh5(store) {
  const say = (detail) => { try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail })); } catch { /* no window */ } };
  const { elements, left, noPlace } = projectGeoh5Elements(store);
  if (!elements.length) { say({ ok: false, name: "geoh5", error: tr("Nothing to write: no drillholes, points, lines, surfaces or block models.") }); return { ok: false }; }
  const { bytes, written, skipped } = await writeGeoh5Async(elements, geoh5Units(store.project || {}));
  const project = store.project || {}, tables = samplesBeside(store, noPlace);
  const res = await saveFile({ quiet: true, suggestedName: `${safeFileName(project.name, "project")}.geoh5`, threeD: true, filters: [{ name: "Geoscience ANALYST (geoh5)", extensions: ["geoh5"] }], content: bytes, beside: besideArg(tables) });
  if (res?.ok) {
    const file = String(res.filePath || "").split(/[\\/]/).pop() || "project.geoh5";
    const count = (k) => written.filter((w) => w.kind === k).length;
    const crs = project.crsSet !== false && project.epsg ? `EPSG:${project.epsg}` : tr("not set");
    const message = [
      tr("Saved {file}: {d} drillhole(s), {p} point object(s), {c} curve(s), {s} surface(s), {b} block model(s).", { file, d: count("drillhole"), p: count("points"), c: count("curve"), s: count("surface"), b: count("blockmodel") }),
      tr("The file names no coordinate system; it is {crs}.", { crs }),
      ...(inFeet(project) ? [tr("Elevations and depths: metres.")] : []), // #5692
      ...besideNote(tables, res), ...left, ...skipped.map((s) => notWritten(s.name, s.reason ?? (s.megabytes ? `${s.megabytes.toLocaleString()} MB` : countWhy(s.got, s.want)))),
    ].join(" ");
    say({ ok: true, filePath: res.filePath || null, message, sticky: !!(tables.length || left.length || skipped.length) }); // #6028 — what is not in the file stays on screen until dismissed (a message fades in 3.5 s)
  } else if (res?.error) say({ ok: false, error: res.error, name: "geoh5" });
  return { ...res, written, skipped, left };
}
