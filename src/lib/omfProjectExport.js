// TASKS.csv #3617 (Fireweed rehearsal) — File > Export Project as OMF: one Open Mining Format file with the drillholes, the grade shells and surfaces, the block models and the points, which is
// how a Leapfrog, Micromine or Datamine user moves a project in one step. The elements are the ones the .geoh5 export collects (lib/geoh5Export.js projectGeoh5Elements: the same project, the same
// rules, the project's coordinates) turned into OMF's: a drillhole is two line sets, its path (one polyline per hole, with the depth at each vertex) and its intervals (a segment per logged
// interval, carrying the assay elements, the density, the codes and the other fields of that interval, blank where the interval has no value). TASKS.csv #6026 — the readings at one depth (structures, mag. susc. points ...) are a point
// set, "Drillholes (readings)": the hole, the depth and their fields; they never reached the file. Pure but for the save.
import { projectGeoh5Elements, samplesBeside, besideNote, notWritten, DEEPEST } from "./geoh5Export.js"; import { LIMIT } from "./detectionLimit.js"; // TASKS.csv #6027
 import { inFeet } from "./metreUnits.js"; // TASKS.csv #5692
import { needsText } from "./geoh5Write.js"; import { isIdentifierHeader } from "./idHeader.js"; // TASKS.csv #5682
import { writeOMF } from "./omfWriter.js";
import { collarAttrNames, collarAttrPairs } from "./collarAttrExport.js"; // TASKS.csv #3712
import { gradeUnitLabel } from "./geochemColumns.js";
import { saveFile, safeFileName, EXPORT_RESULT_EVENT } from "./desktop.js";
import { t as tr } from "./i18n.js";
import { localDate } from "./localDate.js"; // TASKS.csv #5871

const f8 = (a) => Float64Array.from(a);
// geoh5's block order k + i·nZ + j·nU·nZ -> OMF's (i·nV + j)·nW + k (w fastest, then v, then u)
function volumeFromBlockModel(el) {
  const nu = el.u.length, nv = el.v.length, nw = el.z.length;
  const data = (el.data || []).map((d) => {
    const out = new Float64Array(nu * nv * nw);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (let k = 0; k < nw; k++) { const v = Number(d.values[k + i * nw + j * nu * nw]); out[(i * nv + j) * nw + k] = Number.isFinite(v) ? v : NaN; }
    return { name: d.name, values: out };
  });
  return { type: "volume", name: el.name, origin: el.origin, tensor: { u: el.u, v: el.v, w: el.z }, data };
}
const numericColumn = (d, n) => { const out = new Float64Array(n); for (let i = 0; i < n; i++) { const v = d.values[i]; const x = typeof v === "number" ? v : v === "" || v == null ? NaN : Number(v); out[i] = Number.isFinite(x) ? x : NaN; } return out; };
const isNumeric = (d) => !d.text && d.values.some((v) => v !== "" && v != null) && d.values.every((v) => v === "" || v == null || Number.isFinite(Number(v)));
// the holes' columns joined, one column per name: parts = [{ at (its first row), n, columns: [{ name, units?, text?, values }] }] -> OMF data (a text column where any hole has text)
function joinColumns(parts, total, location) {
  const by = new Map();
  for (const p of parts) for (const d of p.columns) { const c = by.get(d.name) || { numeric: true, list: [] }; by.set(d.name, c); c.list.push({ p, d }); if (!isNumeric(d)) c.numeric = false; }
  const of = (name, c) => {
    if (c.numeric) { const a = new Float64Array(total).fill(NaN); for (const { p, d } of c.list) a.set(numericColumn(d, p.n), p.at); return { name, values: a, location }; }
    const a = new Array(total).fill("");
    for (const { p, d } of c.list) for (let i = 0; i < p.n; i++) if (d.values[i] != null) a[p.at + i] = String(d.values[i]);
    return { name, strings: a, location };
  };
  const all = [...by].map(([name, c]) => of(name, c));
  return [...all.filter((d) => d.values), ...all.filter((d) => d.strings)];
}
// TASKS.csv #6029 — a point set's, line set's or surface's fields as OMF data, at its vertices, segments or faces (lines and surfaces were written with none, and a point set lost its text):
// a number or text, blanks kept, the unit in the name when the name does not say it ('TMI (nT)'). One value per place: anything else (a vector, a colour) is named in `left`
const saysUnit = (name, u) => name.split(/[\s_()[\]]+/).includes(u) || `${name} `.includes(`_${u} `);
function fieldsOf(e, left) {
  const cells = { curve: ["segments", 2], surface: ["faces", 3] }[e.kind], out = [];
  for (const d of e.data || []) {
    const [location, n] = d.association === "cell" && cells ? [cells[0], e.cells.length / cells[1]] : ["vertices", e.vertices.length / 3];
    if (d.values.length !== n) { const each = d.values.length / n; left.push(notWritten(`${e.name} / ${d.name}`, each > 1 && Number.isInteger(each) ? tr("{n} values each", { n: each }) : `${d.values.length} / ${n}`)); continue; }
    const name = d.units && !saysUnit(String(d.name), d.units) ? `${d.name} (${d.units})` : d.name, given = Array.from(d.values, (v) => (v == null || Number.isNaN(v) ? "" : v));
    out.push(d.text || (given.some((v) => v !== "") && !isNumeric({ values: given })) ? { name, strings: given.map(String), location } : { name, values: numericColumn(d, n), location });
  }
  return out;
}
const fieldList = (data) => data.map((d) => d.name).filter((k) => !/^(hole|depth_m)$|: (from|to) \(m\)$/.test(k)).slice(0, 12).join(", ");

// TASKS.csv #3712 — a column named for what it holds: 'Ag (g/t)' and 'Pb (%)' (the geoh5 name carried the unit twice, 'Ag_ppm (ppm)', and silver in ppm reads g/t as everywhere else, #3698),
// the interval depths 'Assays: from (m)' / 'Specific gravity: to (m)' by their source (the 'FROM (1)' pair is the second source's)
export function omfColumnName(name, units, sources = []) {
  const m = /^(FROM|TO)(?: \((\d+)\))?$/.exec(String(name));
  if (m) { const src = (sources || [])[m[2] ? Number(m[2]) : 0]; return `${src || (src === null ? "Assays" : "Interval")}: ${m[1].toLowerCase()} (m)`; }
  if (!units) return String(name);
  if (String(name).endsWith(LIMIT)) return omfColumnName(String(name).slice(0, -LIMIT.length), units) + LIMIT; // #6027 — 'Cu (%) limit'
  const suffix = `_${units}`, base = String(name).endsWith(suffix) ? String(name).slice(0, -suffix.length) : String(name);
  const u = gradeUnitLabel(base, units);
  return `${base} (${u})`;
}

// -> { elements: [OMF elements], left: [sentences] }
export function omfElementsFromProject(store) {
  const { elements: geo, left, noPlace } = projectGeoh5Elements(store);
  const out = [], notes = [...left];
  const holes = geo.filter((e) => e.kind === "drillhole");
  if (holes.length) {
    // TASKS.csv #3712 (Fireweed rehearsal, round 3) — a hole is its NAME: the hole id as OMF mapped data (a legend of the ids) on every element, so a click on a trace reads it
    // and a filter by hole works; the number-to-id key in a description stopped after 46 of 559 holes (.slice(0, 600)) and is gone. Text columns go the same way (a hole's
    // density method, a lithology code), the collar's own fields (hole type, year, property, prospect) are on the Collars element, and the columns are named for what they hold.
    const ids = holes.map((h) => String(h.name));
    // the paths: one line set, a polyline per hole, its distance along it at each vertex
    const pv = [], ps = [], depth = [], holeAt = [];
    holes.forEach((h, hi) => {
      const base = pv.length / 3; let md = 0;
      h.trace.forEach((p, k) => { pv.push(p[0], p[1], p[2]); if (k) { const q = h.trace[k - 1]; md += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); ps.push(base + k - 1, base + k); } depth.push(md); holeAt.push(ids[hi]); });
    });
    out.push({ type: "lines", name: "Drillholes (paths)", description: `${holes.length} holes; hole = the hole id, depth_m = metres along the path`, vertices: f8(pv), segments: Uint32Array.from(ps), data: [{ name: "hole", strings: holeAt, location: "vertices" }, { name: "depth_m", values: f8(depth), location: "vertices" }] });
    // the intervals: a segment per logged interval of every hole, with the numbers and the text of that interval
    const iv = [], is = [], parts = [];
    let total = 0;
    holes.forEach((h, hi) => {
      const nC = h.cells.length / 2;
      if (!nC) return;
      const base = iv.length / 3;
      for (let v = 0; v < h.vertices.length / 3; v++) iv.push(h.vertices[v * 3], h.vertices[v * 3 + 1], h.vertices[v * 3 + 2]);
      for (let c = 0; c < nC; c++) is.push(base + h.cells[c * 2], base + h.cells[c * 2 + 1]);
      parts.push({ hole: ids[hi], at: total, n: nC, columns: h.data.filter((d) => d.association === "cell").map((d) => ({ ...d, name: omfColumnName(d.name, d.units, h.intervalSources) })) });
      total += nC;
    });
    if (total) {
      const data = [{ name: "hole", strings: parts.flatMap((p) => Array(p.n).fill(p.hole)), location: "segments" }, ...joinColumns(parts, total, "segments")];
      out.push({ type: "lines", name: "Drillholes (intervals)", description: `A segment per logged interval: ${fieldList(data)}; NaN or blank where an interval has no value`, vertices: f8(iv), segments: Uint32Array.from(is), data });
    }
    // TASKS.csv #6026 — the readings: a point per reading of every hole (two at one depth are two points), with the hole, the depth and its fields
    const rv = [], rparts = [];
    let nr = 0;
    holes.forEach((h, hi) => {
      const n = h.readings;
      if (!n) return;
      for (let i = 0; i < n * 3; i++) rv.push(h.vertices[i]);
      rparts.push({ hole: ids[hi], at: nr, n, columns: h.data.filter((d) => d.association === "vertex").map((d) => ({ ...d, name: d.name === "DEPTH" ? "depth_m" : omfColumnName(d.name, d.units), values: d.values.slice(0, n) })) });
      nr += n;
    });
    if (nr) {
      const data = [{ name: "hole", strings: rparts.flatMap((p) => Array(p.n).fill(p.hole)), location: "vertices" }, ...joinColumns(rparts, nr, "vertices")];
      out.push({ type: "points", name: "Drillholes (readings)", description: `A point per reading at one depth: ${fieldList(data)}; NaN or blank where a reading has no value`, vertices: f8(rv), data });
    }
    // the collars: the hole id, its end, and its own fields (collarAttrExport's: hole type, year, property, prospect ...) as numbers or mapped text
    const byId = new Map((store.collars || []).map((c) => [String(c?.hole_id), c]));
    const collars = holes.map((h) => byId.get(String(h.name)) || null);
    const own = ["hole_id", "x", "y", "z", "end_of_hole_m", DEEPEST, "hole", "length"], attrNames = collarAttrNames(store.collars || [], own);
    const collarData = [{ name: "hole", strings: ids, location: "vertices" }, { name: "end_of_hole_m", values: f8(holes.map((h) => h.endOfHole ?? NaN)), location: "vertices" }, // the recorded length; none: blank (#6030)
      ...(holes.some((h) => h.pastEnd) ? [{ name: DEEPEST, values: f8(holes.map((h) => h.deepest ?? NaN)), location: "vertices" }] : [])];
    for (const n of attrNames) {
      const raw = collars.map((c) => (c ? collarAttrPairs(c, own).find(([k]) => k === n)?.[1] : undefined));
      const numeric = !isIdentifierHeader(n) && !needsText(raw) /* #5682 */ && raw.some((v) => v !== "" && v != null) && raw.every((v) => v === "" || v == null || (typeof v !== "boolean" && Number.isFinite(Number(v))));
      collarData.push(numeric ? { name: n, values: f8(raw.map((v) => (v === "" || v == null ? NaN : Number(v)))), location: "vertices" } : { name: n, strings: raw.map((v) => (v == null ? "" : String(v))), location: "vertices" });
    }
    out.push({ type: "points", name: "Collars", description: `${holes.length} collars with their own fields`, vertices: f8(holes.flatMap((h) => h.collar)), data: collarData });
  }
  for (const e of geo) {
    if (e.kind === "points") out.push({ type: "points", name: e.name, vertices: f8(e.vertices), data: fieldsOf(e, notes) });
    else if (e.kind === "curve") out.push({ type: "lines", name: e.name, vertices: f8(e.vertices), segments: Uint32Array.from(e.cells), data: fieldsOf(e, notes) });
    else if (e.kind === "surface") out.push({ type: "surface", name: e.name, vertices: f8(e.vertices), triangles: Uint32Array.from(e.cells), data: fieldsOf(e, notes) });
    else if (e.kind === "blockmodel") out.push(volumeFromBlockModel(e));
  }
  return { elements: out, left: notes, noPlace };
}

// TASKS.csv #3712 / #3717 — what the file says of itself: the date, the coordinates' system (an OMF v1 project has no field for it) and the data owner's credit
export function omfProjectDescription(project = {}, date = localDate()) {
  const crs = project.crsSet !== false && project.epsg ? `EPSG:${project.epsg}` : "not set (the project's local grid)";
  return `Exported from GeoStrix ${date}; coordinates are the project's (CRS: ${crs}; an OMF file holds none).${project.dataCredit ? ` Data credit: ${String(project.dataCredit).replace(/\s+/g, " ")}` : ""}`;
}

export async function exportProjectOmf(store) {
  const say = (detail) => { try { window.dispatchEvent(new CustomEvent(EXPORT_RESULT_EVENT, { detail })); } catch { /* no window */ } };
  const { elements, left, noPlace } = omfElementsFromProject(store);
  if (!elements.length) { say({ ok: false, name: "OMF", error: tr("Nothing to write: no drillholes, points, lines, surfaces or block models.") }); return { ok: false }; }
  const project = store.project || {};
  const bytes = await writeOMF({ name: project.name || "GeoStrix project", description: omfProjectDescription(project), elements });
  const res = await saveFile({ quiet: true, suggestedName: `${safeFileName(project.name, "project")}.omf`, threeD: true, filters: [{ name: "Open Mining Format (OMF)", extensions: ["omf"] }], content: bytes, beside: samplesBeside(store, noPlace) });
  if (res?.ok) {
    const file = String(res.filePath || "").split(/[\\/]/).pop() || "project.omf";
    const crs = project.crsSet !== false && project.epsg ? `EPSG:${project.epsg}` : tr("not set");
    const count = (t) => elements.filter((e) => e.type === t).length;
    const holes = (elements.find((e) => e.name === "Collars")?.vertices.length || 0) / 3;
    say({ ok: true, filePath: res.filePath || null, sticky: !!(noPlace.length || left.length) /* #6028 */, message: [tr("Saved {file}: {h} drillhole(s), {l} line set(s), {p} point set(s), {s} surface(s), {b} block model(s).", { file, h: holes, l: count("lines"), p: count("points"), s: count("surface"), b: count("volume") }), tr("The file names no coordinate system; it is {crs}.", { crs }), ...(inFeet(project) ? [tr("Elevations and depths: metres.")] : []), ...besideNote(noPlace, res), ...left].join(" ") });
  } else if (res?.error) say({ ok: false, error: res.error, name: "OMF" });
  return res;
}
