// TASKS.csv #3107 — the Western Australian open-file samples added after the BC ones could no longer be bundled (#3100): each is one
// report of the State's WAMEX mineral drillhole database (DEMIRS, CC BY 4.0), re-shaped into tidy CSVs by its own script in
// scripts/samples/. Their collar, survey and interval tables go through the normal import queue (viewer/useImportPipeline.js SAMPLES);
// this module loads the parts that are not drillhole tables: the assays (into Geochem, read with the assay importer's own column
// detection, so oxides stay oxides and LOI stays LOI), surface samples, downhole logs (one numeric layer per channel, as a log import
// makes them) and a grid. Each part is independent: one failing does not stop the others.
import Papa from "papaparse";
import { pickElementColumns, importStoreUnit, readAssayCell, readLoiCell, columnDetectionLimit, mergeAssayRows, mergeSurfaceSamples, LOI } from "./geochem.js";
import { alignAssayUnits } from "./sampleWoodjam.js";
import { qcRecordFromFileRow, mergeQcRecords, emptySurfaceQc, firstOfDuplicatePairs } from "./surfaceQaqc.js"; // TASKS.csv #5849; firstOfDuplicatePairs: #5850
import { notice } from "./notices.js";
import { t as tr } from "./i18n.js";
import { SAMPLE_CREDITS } from "./sampleCreditLines.js"; // TASKS.csv #5706 — one source
// TASKS.csv #3539 (Fireweed rehearsal) — the extras load beside the import queue (one status-bar slot: the queue's label wins while it
// runs): their own label is set again before each step and kept until the main thread is quiet (lib/busyUntilQuiet.js), and the
// assays step yields between its parse, its unit alignment and its commit (three tasks, not one).
import { whenQuiet, showBusy } from "./busyUntilQuiet.js";
import { sampleFailed } from "./describeError.js"; // TASKS.csv #5217 B4
import { newCustomLayerId } from "./customLayerId.js"; // TASKS.csv #5777
const nextTask = () => new Promise((r) => setTimeout(r, 0));

// which -> what its folder holds beside the drillhole tables. label: the sample's short name in notices (project data, English).
// #5712 — every source a sample's sheets must name, in its README's words: lib/sampleCreditLines.js
export const WA_SAMPLES = {
  wa_iron: {
    dir: "wa_iron", epsg: 28350, label: "WA bedded iron", credit: SAMPLE_CREDITS.wa_iron, // #5712
    assays: "assays.csv",
    logs: { file: "logs.csv", channels: [["density", "Density (g/cm3)", "g/cm3"], ["gamma", "Natural gamma", ""], ["susceptibility", "Magnetic susceptibility", ""]] },
    grid: { file: "tmi_80m.tif", name: "Total magnetic intensity (Geoscience Australia, 80 m)", method: "mag", units: "nT", source: "Geoscience Australia, Total Magnetic Intensity Grid of Australia 2019, seventh edition, 80 m" },
  },
  wa_lead_zinc: { dir: "wa_lead_zinc", epsg: 28352, label: "WA lead-silver-zinc", assays: "assays.csv", credit: SAMPLE_CREDITS.wa_lead_zinc },
  wa_zinc_copper: { dir: "wa_zinc_copper", epsg: 28350, label: "WA zinc-copper", assays: "assays.csv", credit: SAMPLE_CREDITS.wa_zinc_copper, surface: [["soils.csv", "soil"], ["streams.csv", "stream sediment"]] },
  wa_gold: { dir: "wa_gold", epsg: 28351, label: "WA lode gold", assays: "assays.csv", credit: SAMPLE_CREDITS.wa_gold },
  // TASKS.csv #5457 — the underground sample: gold only
  wa_wallaby: { dir: "wa_wallaby", epsg: 28351, label: "Wallaby", assays: "assays.csv", credit: SAMPLE_CREDITS.wa_wallaby },
  // TASKS.csv #2006 — GeoMet (CC BY 4.0): a local grid, no CRS; only its assays are loaded here (the collars and the reconstructed survey go through the import queue)
  geomet: { dir: "geomet", epsg: null, label: "GeoMet", assays: "assays.csv", credit: SAMPLE_CREDITS.geomet },
  // TASKS.csv #3496 — Fireweed Metals' Macpass drilling, used with their permission: Ag in ppm, Pb and Zn in %; the credit is kept with the project (Layout prints it)
  yk_macpass: { dir: "yk_macpass", epsg: 26909, label: "Macpass", assays: "assays.csv", credit: SAMPLE_CREDITS.yk_macpass, showFirst: "Zn" /* #3588 (1) */ },
  // Century (Geological Survey of Queensland, CC BY 4.0): the same parts as a WA sample, from Queensland's database
  // TASKS.csv #4056 / #4094 — the Geoscience Queensland samples (CC BY 4.0): their geophysics and mapping files stay in the folder for the user to open. Black Mountain writes below detection as 0 (README): read as "<" at half the column's smallest reading
  gsq_cloncurry: { dir: "gsq_cloncurry", epsg: 28354, label: "Cloncurry", credit: SAMPLE_CREDITS.gsq_cloncurry, assays: "assays.csv", surface: [["soils.csv", "soil"], ["rocks.csv", "rock chip"]] },
  gsq_carbo_creek: { dir: "gsq_carbo_creek", epsg: 28354, label: "Carbo Creek", credit: SAMPLE_CREDITS.gsq_carbo_creek, assays: "assays.csv" },
  gsq_altia_south: { dir: "gsq_altia_south", epsg: 28354, label: "Altia South", credit: SAMPLE_CREDITS.gsq_altia_south, assays: "assays.csv", surface: [["rocks.csv", "rock chip"]] },
  gsq_black_mountain: { dir: "gsq_black_mountain", epsg: 20255, label: "Black Mountain", credit: SAMPLE_CREDITS.gsq_black_mountain, assays: "assays.csv", zeroBdl: true },
  gsq_edinburgh_park: { dir: "gsq_edinburgh_park", epsg: 28355, label: "Edinburgh Park", credit: SAMPLE_CREDITS.gsq_edinburgh_park, assays: "assays.csv", surface: [["soils.csv", "soil"], ["rocks.csv", "rock chip"], ["streams.csv", "stream sediment"]] },
  qld_century: {
    dir: "qld_century", epsg: 7854, label: "Century", credit: SAMPLE_CREDITS.qld_century, assays: "assays.csv", surface: [["soils.csv", "soil"]],
    grid: { file: "tmi_80m.tif", name: "Total magnetic intensity (Geoscience Australia, 80 m)", method: "mag", units: "nT", source: "Geoscience Australia, Total Magnetic Intensity Grid of Australia 2019, seventh edition, 80 m" },
  },
};

const cellOf = (e, raw) => (e.symbol === LOI ? readLoiCell(raw) : readAssayCell(raw, "bdl", 0, e.dl ?? null));
// the element columns of a table, as the assay import dialog would offer them with every default taken. The tables' own fixed columns are
// left out first: a surface table's "y" (northing) reads as yttrium by its name, and took the place of the real Y_ppm column.
const FIXED = new Set(["hole_id", "from", "to", "sample_id", "x", "y", "z", "medium"]);
function elementsOf(fields, data) {
  return pickElementColumns(fields.filter((f) => !FIXED.has(f)), data).map((e) => ({ symbol: e.symbol, header: e.header, unit: importStoreUnit(e), checked: true, dl: e.symbol === LOI ? null : columnDetectionLimit(data.map((r) => r[e.header])) })); // dl: the column's own limit, for its -1 cells (TASKS.csv #5851)
}
function valuesOf(r, elements, zl = null) {
  const values = {}, qualifiers = {};
  for (const e of elements) {
    const L = zl?.get(e.header);
    const c = L > 0 && e.symbol !== LOI && String(r[e.header] ?? "").trim() !== "" && Number(r[e.header]) === 0 ? readAssayCell(`<${L}`) : cellOf(e, r[e.header]); // zl: a 0 is below detection
    if (c.value == null || !Number.isFinite(c.value)) continue;
    values[e.symbol] = c.value;
    if (c.qualifier) qualifiers[e.symbol] = c.qualifier;
  }
  return { values, qualifiers };
}
const withValues = (elements, rows) => elements.filter((e) => rows.some((r) => r.values?.[e.symbol] != null)).map(({ dl, ...e }) => e);

// assays.csv (hole_id, from, to, sample_id, <El>_ppm | <El>_pct | <Oxide>_pct | LOI_pct ...) -> Geochem rows + element list
// TASKS.csv #3649 — the rows of a parsed table are built by assayRowsOf, which waAssays does in one go and waAssaysSliced in slices.
// TASKS.csv #4107 — a table's own QC marks (the GSQ samples' sample_type: Standard / Duplicate, and a generic "QC" for lab duplicates or standards inserted with a depth) are kept, as the assay import keeps
// them: the row is a QC record (not a drill sample in grades, intercepts and compositing), a duplicate names its original (duplicate_of -> parent_id) and a standard its certified one (standard_id -> qc_code);
// a marked row needs no depth (from / to null, as the import has it). Without this a sample's duplicates sat on their originals' intervals as drill samples and its standards were dropped.
const QC_SAMPLE_TYPE = { standard: "standard", duplicate: "duplicate", blank: "blank", qc: "standard" };
function assayRowsOf(data, elements, srcFile, rows, a, b, zl = null) {
  for (let i = a; i < b; i++) {
    const r = data[i];
    let from = Number(r.from), to = Number(r.to);
    const hole = String(r.hole_id || "").trim(), qc = QC_SAMPLE_TYPE[String(r.sample_type ?? "").trim().toLowerCase()] || null;
    if (!hole) continue;
    if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from)) { if (!qc) continue; from = null; to = null; }
    const { values, qualifiers } = valuesOf(r, elements, zl);
    rows.push({ hole_id: hole, from, to, values, source: "assay", srcFile, ...(Object.keys(qualifiers).length ? { qualifiers } : {}), ...(r.sample_id ? { sample_id: String(r.sample_id).trim() } : {}),
      ...(qc ? { sample_type: qc, ...(qc === "duplicate" && r.duplicate_of ? { parent_id: String(r.duplicate_of).trim() } : {}), ...(qc === "standard" && r.standard_id ? { qc_code: String(r.standard_id).trim() } : {}) } : {}) });
  }
}
export function waAssays(text, srcFile = "assays.csv") {
  const t = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  const elements = elementsOf(t.meta.fields, t.data);
  const rows = [];
  assayRowsOf(t.data, elements, srcFile, rows, 0, t.data.length);
  return { rows, elements: withValues(elements, rows) };
}
// TASKS.csv #3649 — the same result as waAssays, in slices: the CSV is parsed ~PARSE_CHUNK characters at a time (Papa's chunk mode, paused
// and resumed after a task break) and the rows are built ROW_SLICE at a time, so the sample load's longest main-thread task is a slice, not the
// whole ~1 MB table (~280 ms measured on Macpass). yieldTask() is the break (a setTimeout 0 by default).
export const PARSE_CHUNK = 128 * 1024, ROW_SLICE = 1500;
// a column's smallest positive reading: the detection limit given to its zeros when a sample writes "below detection" as 0 (zeroBdl)
const zeroLimits = (data, elements) => new Map(elements.map((e) => { let L = Infinity; for (const r of data) { const x = Number(String(r[e.header] ?? "").trim() === "" ? NaN : r[e.header]); if (x > 0 && x < L) L = x; } return [e.header, L]; }).filter(([, L]) => Number.isFinite(L)));
export async function waAssaysSliced(text, srcFile = "assays.csv", yieldTask = nextTask, { zeroBdl = false } = {}) {
  const data = []; let fields = null;
  await new Promise((resolve, reject) => {
    Papa.parse(text, {
      header: true, skipEmptyLines: true, dynamicTyping: false, chunkSize: PARSE_CHUNK,
      chunk: (res, parser) => {
        if (!fields) fields = res.meta.fields;
        for (const r of res.data) data.push(r);
        parser.pause();
        yieldTask().then(() => parser.resume(), reject);
      },
      complete: () => resolve(),
      error: reject,
    });
  });
  const elements = elementsOf(fields || [], data);
  const zl = zeroBdl ? zeroLimits(data, elements) : null;
  await yieldTask();
  const rows = [];
  for (let a = 0; a < data.length; a += ROW_SLICE) {
    assayRowsOf(data, elements, srcFile, rows, a, Math.min(data.length, a + ROW_SLICE), zl);
    await yieldTask();
  }
  return { rows, elements: withValues(elements, rows) };
}

// a surface table (sample_id, x, y, z, medium, <El>_...) -> surface samples + element list, and the rows its qc_type column marks as a
// standard, blank or duplicate as QC records, with or without coordinates, as the surface import keeps them (TASKS.csv #5849)
export function waSurface(text, medium, file = "") {
  const t = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  const elements = elementsOf(t.meta.fields, t.data);
  const samples = [], qc = [], placed = (r) => ["x", "y"].every((k) => String(r[k] ?? "").trim() !== "" && Number.isFinite(Number(r[k])));
  const first = firstOfDuplicatePairs(t.data, (r) => ({ sample_id: r.sample_id, parent_id: r.duplicate_of, type: r.qc_type, medium: r.medium, placed: placed(r) })); // TASKS.csv #5850
  for (const r of t.data) {
    const x = Number(r.x), y = Number(r.y), zs = String(r.z ?? "").trim(), z = zs === "" ? null : Number(zs);
    const type = String(r.qc_type ?? "").trim();
    if (type && !first.has(r)) {
      const { values, qualifiers } = valuesOf(r, elements), at = (k) => String(r[k] ?? "").trim();
      const attrs = Object.fromEntries(["standard_id", "batch", "mesh"].map((k) => [k, at(k)]).filter(([, v]) => v));
      const rec = qcRecordFromFileRow({ sample_id: at("sample_id"), type, medium: String(r.medium || medium), values, bdl: Object.keys(qualifiers).filter((s) => qualifiers[s] === "<"), over: Object.keys(qualifiers).filter((s) => qualifiers[s] === ">"), parent_id: at("duplicate_of") || null, attrs });
      if (rec) { qc.push({ ...rec, batch: attrs.batch ?? null, ...(file ? { file } : {}) }); continue; }
    }
    if (!placed(r)) continue; // a blank coordinate is not 0 (#4094: Edinburgh Park's 43 standards have none and landed at 0, 0, millions of metres away)
    const { values, qualifiers } = valuesOf(r, elements);
    const [bdl, over] = ["<", ">"].map((q) => Object.keys(qualifiers).filter((s) => qualifiers[s] === q)); // over: #6017
    // TASKS.csv #4332 — a lab batch or sieve mesh column stays on the sample, so Level surveys can tell two batches apart (Edinburgh Park's stream sediments came in two)
    const attrs = {}; for (const k of ["batch", "mesh"]) { const v = String(r[k] ?? "").trim(); if (v) attrs[k] = v; }
    samples.push({ sample_id: String(r.sample_id || "").trim(), x, y, z: Number.isFinite(z) ? z : null, medium: String(r.medium || medium), values, ...(bdl.length ? { bdl } : {}), ...(over.length ? { over } : {}), ...(Object.keys(attrs).length ? { attrs } : {}) });
  }
  return { samples, elements: withValues(elements, samples), qc, first: new Map(first.values()) };
}

// logs.csv (hole_id, depth, <channel> ...) -> the point rows { hole_id, depth, value } of one channel; blank cells left out
export function waLog(text, channel) {
  const t = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  const rows = [];
  for (const r of t.data) {
    const hole = String(r.hole_id || "").trim(), depth = Number(r.depth), cell = String(r[channel] ?? "").trim(), value = cell === "" ? NaN : Number(cell);
    if (!hole || !Number.isFinite(depth) || !Number.isFinite(value)) continue;
    rows.push({ hole_id: hole, depth, value });
  }
  return rows;
}

const mergeElements = (prev, elements, unitOf = null) => { const m = new Map((prev || []).map((e) => [e.symbol, e])); elements.forEach((e) => { if (!m.has(e.symbol)) m.set(e.symbol, unitOf?.has(e.symbol) ? { ...e, unit: unitOf.get(e.symbol) } : e); }); return Array.from(m.values()); };

// readFile(relPath) -> File; store: { setAssays, setAssayElements, setSurfaceSamples, setSurfaceElements, addCustomLayer, addRaster };
// project: the open project ({ epsg, crsSet }). -> notices
export async function loadWaSampleExtras(which, readFile, store, { existingElements = [], existingSurfaceElements = [], project = null } = {}) {
  const S = WA_SAMPLES[which], notes = [];
  if (!S) return notes;
  const label = tr("Loading the {name} sample's assays and extras…", { name: S.label }); // #3539
  showBusy(store.setTaskProgress, label);
  try {
  if (S.credit && typeof store.setProjectDataCredit === "function") store.setProjectDataCredit(S.credit); // #3496 — saved with the project; Layout's {credits} prints it
  if (S.assays) {
    try {
      const text = await (await readFile(S.assays)).text();
      showBusy(store.setTaskProgress, label); // #3539 — again: the queue's label may have replaced it
      const raw = S.zeroBdl ? await waAssaysSliced(text, S.assays, nextTask, { zeroBdl: true }) : await waAssaysSliced(text, S.assays); // #3649 — in slices; zeroBdl: #4094
      const { rows, elements, converted } = alignAssayUnits(raw.rows, raw.elements, existingElements);
      await nextTask(); // #3539
      store.setAssays((prev) => mergeAssayRows(prev || [], rows).rows);
      store.setAssayElements((prev) => mergeElements(prev, elements));
      notes.push(notice("{name} assays: {rows} samples, {elements} columns ({list}) — in the Geochem tab.{v}", { name: S.label, rows: rows.length.toLocaleString(), elements: elements.length, list: elements.slice(0, 8).map((e) => `${e.symbol} ${e.unit}`).join(", ") + (elements.length > 8 ? " …" : ""),
        v: converted.length ? tr(" Converted {list} to the units already in this project.", { list: converted.map((c) => `${c.symbol} ${c.from} → ${c.to}`).join(", ") }) : "" }));
    } catch (e) { notes.push(sampleFailed(tr("The {name} assays didn't load.", { name: S.label }), e)); }
  }
  if (S.surface) {
    try {
      const all = [], els = new Map(), counts = [], qc = [], first = new Map();
      for (const [file, medium] of S.surface) {
        const r = waSurface(await (await readFile(file)).text(), medium, file);
        all.push(...r.samples); qc.push(...r.qc); r.first.forEach((dup, id) => first.set(id, dup));
        r.elements.forEach((e) => { if (!els.has(e.symbol)) els.set(e.symbol, e); });
        counts.push(`${r.samples.length} ${medium}`);
      }
      if (qc.length) { counts.push(`${qc.length} QC`); store.setSurfaceQc((prev) => ({ ...(prev || emptySurfaceQc()), records: mergeQcRecords(prev?.records || [], qc, first).records })); } // #5849
      const unitOf = new Map((existingSurfaceElements || []).map((e) => [e.symbol, e.unit]));
      store.setSurfaceSamples((prev) => mergeSurfaceSamples(prev || [], all).samples);
      store.setSurfaceElements((prev) => mergeElements(prev, [...els.values()], unitOf));
      notes.push(notice("{name} surface samples: {list} — shown in StrixViewer and the Geochem tab.", { name: S.label, list: counts.join(", ") }));
    } catch (e) { notes.push(sampleFailed(tr("The {name} surface samples didn't load.", { name: S.label }), e)); }
  }
  if (S.logs) {
    try {
      const text = await (await readFile(S.logs.file)).text(), made = [];
      for (const [channel, name, unit] of S.logs.channels) {
        const rows = waLog(text, channel);
        if (!rows.length) continue;
        store.addCustomLayer({ id: newCustomLayerId(`custom_${which}_${channel}_`), name, rows, ...(unit ? { unit } : {}) });
        made.push(`${name} (${rows.length.toLocaleString()})`);
      }
      notes.push(notice("{name} downhole logs: {list} — along the holes in StrixViewer, in Geophysics > Downhole logs and among the modelling tools' numeric sources.", { name: S.label, list: made.join(", ") }));
    } catch (e) { notes.push(sampleFailed(tr("The {name} downhole logs didn't load.", { name: S.label }), e)); }
  }
  if (S.grid) {
    try {
      const projectEpsg = !project || project.crsSet === false || !project.epsg ? S.epsg : Number(project.epsg);
      const { buildRasterImport } = await import("./raster.js");
      const { raster } = await buildRasterImport(await readFile(S.grid.file), { epsg: projectEpsg, sourceEpsg: S.epsg, name: S.grid.name });
      store.addRaster({ ...raster, surveyMethod: S.grid.method, units: S.grid.units, drapeMode: "flat", provenance: { tool: "Bundled sample", source: S.grid.source } });
      notes.push(notice("{name} grid: {grid} — in Maps, and in Geophysics for filters and an inversion against the holes.", { name: S.label, grid: S.grid.name }));
    } catch (e) { notes.push(sampleFailed(tr("The {name} grid didn't load.", { name: S.label }), e)); }
  }
  } finally {
    showBusy(store.setTaskProgress, label); // #3539 — shown while the builds these commits start run
    await whenQuiet(); // then it goes (only ours: a later task's label stays)
    store.setTaskProgress?.((cur) => (cur && cur.label === label ? null : cur));
  }
  return notes;
}
