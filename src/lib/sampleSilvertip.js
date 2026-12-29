// TASKS.csv #1346 — the parts of the Silvertip sample project (sample_data/silvertip, ARIS 42807) that are not drillhole tables:
// the drill-core assays (into Geochem) and the 2024 rock, soil and stream-sediment samples (surface samples). The drillhole CSVs
// go through the normal import queue like the other samples'. Each part is independent: one failing doesn't stop the other.
import Papa from "papaparse";
import { inferUnit, mergeAssayRows, readAssayCell, columnDetectionLimit, mergeSurfaceSamples } from "./geochem.js";
import { alignAssayUnits } from "./sampleWoodjam.js";
import { t as tr } from "./i18n.js";
import { zeroMeansMissing } from "./missingElevation.js";
import { sampleFailed } from "./describeError.js"; // TASKS.csv #5217 B4

export const SILVERTIP_EPSG = 26909; // NAD83 / UTM zone 9N — the NAD83_9N_* columns of the acQuire export
export const SILVERTIP_SURFACE = [["rocks.csv", "rock chip"], ["soils.csv", "soil"], ["streams.csv", "stream sediment"]];

// <El>_ppm | <El>_pct columns -> [{ symbol, header, unit, checked }]
// TASKS.csv #1389 (review #1352) — B, Hg, Pd and Pt are blank in every Silvertip assay row; an element with no value anywhere is
// left out of the list, so it is not offered in every Geochem tool
const withValues = (elements, rows) => elements.filter((e) => rows.some((r) => r.values?.[e.symbol] != null)).map(({ dl, ...e }) => e);
const elementsOf = (fields, data) => fields.map((h) => { const m = /^([A-Z][a-z]?)_(ppm|pct)$/.exec(h); return m ? { symbol: m[1], header: h, unit: inferUnit(h, m[1]), checked: true, dl: columnDetectionLimit(data.map((r) => r[h])) /* TASKS.csv #5851 */ } : null; }).filter(Boolean);

// values as the Geochem importer reads them (#333): a negative number is the lab's below-detection code, <= -99 not assayed
function valuesOf(r, elements) {
  const values = {}, bdl = [], qualifiers = {};
  for (const e of elements) {
    const c = readAssayCell(r[e.header], "bdl", 0, e.dl);
    if (c.kind === "neg_bdl" || c.qualifier === "<") bdl.push(e.symbol);
    const q = c.kind === "neg_bdl" ? "<" : c.qualifier;
    if (q && Number.isFinite(c.value)) qualifiers[e.symbol] = q; // #5479 — the drill rows keep '<' and '>'
    if (c.value != null && Number.isFinite(c.value)) values[e.symbol] = c.value;
  }
  return { values, bdl, qualifiers };
}

// assays.csv (hole_id, from, to, sample_id, <El>_ppm | <El>_pct ...) -> Geochem rows + element list
export function silvertipAssays(text, srcFile = "assays.csv") {
  const t = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  const elements = elementsOf(t.meta.fields, t.data);
  const rows = [];
  for (const r of t.data) {
    const from = Number(r.from), to = Number(r.to), hole = String(r.hole_id || "").trim();
    if (!hole || !Number.isFinite(from) || !Number.isFinite(to) || !(to > from)) continue;
    const { values, qualifiers } = valuesOf(r, elements);
    rows.push({ hole_id: hole, from, to, values, ...(Object.keys(qualifiers).length ? { qualifiers } : {}), source: "assay", srcFile, ...(r.sample_id ? { sample_id: String(r.sample_id).trim() } : {}) });
  }
  return { rows, elements: withValues(elements, rows) };
}

// rocks / soils / streams .csv (sample_id, x, y, z, medium, <El>_...) -> surface samples + element list
export function silvertipSurface(text, medium) {
  const t = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  const elements = elementsOf(t.meta.fields, t.data);
  const samples = [];
  for (const r of t.data) {
    const x = Number(r.x), y = Number(r.y), zs = String(r.z ?? "").trim(), z = zs === "" ? null : Number(zs);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const { values, bdl, qualifiers } = valuesOf(r, elements), over = Object.keys(qualifiers).filter((q) => qualifiers[q] === ">"); // over: #6017
    samples.push({ sample_id: String(r.sample_id || "").trim(), x, y, z: Number.isFinite(z) ? z : null, medium: String(r.medium || medium), values, ...(bdl.length ? { bdl } : {}), ...(over.length ? { over } : {}) });
  }
  return { samples, elements: withValues(elements, samples) };
}

// readFile(relPath) -> File; store: { setAssays, setAssayElements, setSurfaceSamples, setSurfaceElements }. Returns notices.
export async function loadSilvertipExtras(readFile, store, { existingElements = [], existingSurfaceElements = [] } = {}) {
  const notes = [tr("Silvertip survey: the downhole azimuths are grid azimuths (NAD83 / UTM zone 9N, as the export names it). Magnetic susceptibility is as logged; the export states no unit.")];
  try {
    const raw = silvertipAssays(await (await readFile("assays.csv")).text());
    const { rows, elements, converted } = alignAssayUnits(raw.rows, raw.elements, existingElements);
    store.setAssays((prev) => mergeAssayRows(prev || [], rows).rows);
    store.setAssayElements((prev) => { const m = new Map((prev || []).map((e) => [e.symbol, e])); elements.forEach((e) => { if (!m.has(e.symbol)) m.set(e.symbol, e); }); return Array.from(m.values()); });
    notes.push(tr("Silvertip assays: {rows} drill-core samples, {elements} elements (the database's best value per element; Pb, Zn and Cu in %) — in the Geochem tab.{v}", { rows: rows.length.toLocaleString(), elements: elements.length, v: converted.length ? tr(" Converted {list} to the units already in this project.", { list: converted.map((c) => `${c.symbol} ${c.from} → ${c.to}`).join(", ") }) : "" }));
  } catch (e) { notes.push(sampleFailed(tr("Silvertip assays didn't load."), e)); }
  try {
    const all = [], els = new Map();
    const counts = [];
    for (const [file, medium] of SILVERTIP_SURFACE) {
      const r = silvertipSurface(await (await readFile(file)).text(), medium);
      all.push(...r.samples);
      r.elements.forEach((e) => { if (!els.has(e.symbol)) els.set(e.symbol, e); });
      counts.push(`${r.samples.length} ${medium}`);
    }
    // #1394 — 57 rows across the three files say z = 0 among elevations of 1,069-2,074 m: missing, not sea level
    if (zeroMeansMissing(all.map((r) => r.z))) all.forEach((r) => { if (r.z === 0) r.z = null; });
    // an element already loaded keeps its unit (as the surface import does)
    const unitOf = new Map((existingSurfaceElements || []).map((e) => [e.symbol, e.unit]));
    store.setSurfaceSamples((prev) => mergeSurfaceSamples(prev || [], all).samples);
    store.setSurfaceElements((prev) => { const m = new Map((prev || []).map((e) => [e.symbol, e])); els.forEach((e) => { if (!m.has(e.symbol)) m.set(e.symbol, unitOf.has(e.symbol) ? { ...e, unit: unitOf.get(e.symbol) } : e); }); return Array.from(m.values()); });
    notes.push(tr("Silvertip surface samples: {list} — shown in StrixViewer and the Geochem tab.", { list: counts.join(", ") }));
  } catch (e) { notes.push(sampleFailed(tr("Silvertip surface samples didn't load."), e)); }
  return notes;
}
