// TASKS.csv #842 — QA/QC for surface-sample programs (soil, stream sediment, moss mat, rock chip). Matt: QC inserts are
// "variable, numerous, let user decide". The drillhole engine (qaqc.js #134 / #400 / #534) keys everything on hole_id +
// interval; surface samples have neither, and their QC arrives two ways:
//   * lab certificates (ALS-style CSVs, parsed by labCertificate.js #601). The "- QC" certificate holds the LAB's own
//     checks: "B89618-DUP" (a lab duplicate of sample B89618), "BLANK", and certified reference materials by name
//     (OXF28, G2000...). The "- Finalized" certificate holds the program's samples, and any sample id there that is
//     not a field sample in the project is one of the program's OWN inserts (standard / blank / field duplicate),
//     classified by its name (qaqc.js patterns) - or left "unclassified" for the user to decide.
//   * the sample file itself: rows whose sample-type column says STD / BLK / DUP (qaqc.js sampleTypeClass). They used
//     to be imported as soil samples (or dropped when they had no coordinates).
// QC records are kept apart from the samples (store surfaceQc), so they never reach maps, statistics or thresholds.
//
// Everything a program decides is a setting the user owns (surfaceQc.settings): how batches are formed (lab
// certificate or any sample column), the target insertion rate of each QC type ("one in N", none by default), the blank
// limit as a multiple of the detection limit, and the duplicate precision limit (RPD %) per duplicate type.
// Detection limits are read from the data (a "<x" result is stored at x / 2 with the element in sample.bdl).
import { qualifierOf } from "./assayFlags.js"; // TASKS.csv #6017
import { valueIn, parseAssayValue, convertUnit } from "./geochem.js";
import { looseId } from "./sampleIdKey.js"; // TASKS.csv #4181
import { isQcCertificate } from "./labCertificate.js";
import { sampleTypeClass, DEFAULT_QAQC_PATTERNS, controlLimits, namesABlank, blankVerdict, boundOf, provenBeyond, duplicatePair, pairVerdict } from "./qaqc.js";

export const DEFAULT_SURFACE_QC_SETTINGS = {
  batchBy: "certificate", // "certificate" | "attr:<column>"
  targets: { standard: null, blank: null, duplicate: null }, // one insert in N samples; null = no target
  blankMultiple: 5, // a blank fails above this many times the detection limit
  rpd: { field: 30, lab: 10, unknown: 20 }, // duplicate precision limits (|a - b| / mean, %)
  pairFloorMultiple: 10, // pairs whose mean is under this many times the detection limit are shown but not counted
};
export const emptySurfaceQc = () => ({ records: [], certificates: [], settings: { ...DEFAULT_SURFACE_QC_SETTINGS } });
export const qcSettings = (qc) => ({ ...DEFAULT_SURFACE_QC_SETTINGS, ...(qc?.settings || {}), targets: { ...DEFAULT_SURFACE_QC_SETTINGS.targets, ...(qc?.settings?.targets || {}) }, rpd: { ...DEFAULT_SURFACE_QC_SETTINGS.rpd, ...(qc?.settings?.rpd || {}) } });

const DUP_SUFFIX = /^(.+?)[\s_-]*(dup|dp|d|rep|re|r|fd|ld)\d*$/i;
// A lab-QC row name -> { kind, code | parent }
export function classifyLabQcName(name) {
  const s = String(name || "").trim();
  if (!s) return null;
  if (/^(blanks?|blk|bl|(method|pulp|reagent)[\s_-]*blanks?)(?![a-z])/i.test(s)) return { kind: "blank", code: s };
  const d = /^(.+?)[\s_-]+(dup|dupl|duplicate|rep|repeat|replicate)$/i.exec(s);
  if (d) return { kind: "duplicate", parent: d[1].trim() };
  return { kind: "standard", code: s };
}
// A program insert found in a Finalized certificate (a sample id that is not a field sample) -> kind or null
export function classifyInsertName(name, patterns = DEFAULT_QAQC_PATTERNS) {
  const id = String(name || "").toLowerCase();
  if (!id) return null;
  if (patterns.blank.some((p) => id.includes(p))) return "blank";
  if (patterns.duplicate.some((p) => id.includes(p))) return "duplicate";
  if (patterns.standard.some((p) => id.includes(p))) return "standard";
  return null;
}

// Certificate row -> { values (project units), bdl, over, methods } for the project's elements. Of several columns for
// one element (a multi-element package and an ore-grade or gravimetric finish), the first with an in-range result is
// used and its method recorded (so a mixed-method element can be flagged). An over-range result (">10000") is used
// only when no other column has one, and is then listed in `over` (it is a floor, not a value): found on 28151Z,
// where a lab duplicate's ore-grade Cu (1.33 %) was otherwise compared with its original's ICP ">10000" ppm.
export function certValues(row, columns, elementUnits) {
  const values = {}, bdl = [], over = [], methods = {};
  for (const pass of ["in", "over"]) {
    for (const c of columns) {
      const sym = c.symbol;
      if (!sym || !/^[A-Z][a-z]?$/.test(sym) || values[sym] != null) continue; // element symbols only ("Au Check", screen-fire fractions are not)
      const raw = row[c.header];
      if (raw == null || String(raw).trim() === "") continue;
      const isOver = /^[>≥]/.test(String(raw).trim());
      if ((pass === "in") === isOver) continue;
      const v = parseAssayValue(raw);
      if (v == null || !Number.isFinite(v)) continue;
      const target = elementUnits[sym] || (c.unit === "%" ? "%" : c.unit === "ppb" ? "ppb" : "ppm");
      const conv = convertUnit(v, c.unit || "ppm", target);
      if (conv == null) continue;
      values[sym] = conv;
      if (/^[<≤]/.test(String(raw).trim())) bdl.push(sym);
      if (isOver) over.push(sym);
      if (c.method) methods[sym] = c.method;
    }
  }
  return { values, bdl, over, methods };
}

// Parsed certificates (labCertificate.parseLabCertificate, one per file) + the project's surface samples ->
// { records, certificates, joined: { sampleId: certificate }, unclassified: [ids], counts }
// TASKS.csv #919 — the code a program insert is charted under. Only a running number after a GENERIC word is dropped
// ("STD-01", "STD 2" -> STD); otherwise the number is the reference material's identity ("OREAS 501" and "OREAS 502"
// are two CRMs with different certified values) and the full name is the code. Stripping every trailing number pooled
// them into one chart with mixed limits and one certified value (review #918).
export function standardCodeOf(id) {
  const s = String(id || "").trim();
  const m = /^(std|standard|crm|sr|ref)[\s_#-]*\d+$/i.exec(s);
  return m ? m[1].toUpperCase() : s;
}

// TASKS.csv #4715 (Codex audit 12, GS-87) — a lab duplicate's original was looked up by sample id alone, so the certificate loaded last won. Now: its own
// certificate, then the one the project sample came from, then only what every certificate holding it agrees on. certs: certificate -> original.
function addOriginal(into, v) {
  for (const [sym, x] of Object.entries(v.values)) {
    if (into.clash.has(sym)) continue;
    const isOver = v.over.includes(sym), isUnder = v.bdl.includes(sym); // isUnder: #6020
    if (sym in into.values && (into.values[sym] !== x || into.over.has(sym) !== isOver || into.bdl.has(sym) !== isUnder)) { delete into.values[sym]; into.over.delete(sym); into.bdl.delete(sym); into.clash.add(sym); continue; }
    into.values[sym] = x;
    if (isOver) into.over.add(sym);
    if (isUnder) into.bdl.add(sym);
  }
}
const emptyOriginal = () => ({ values: {}, over: new Set(), bdl: new Set(), clash: new Set() });
function originalOf(certs, own, sampleCert) {
  if (!certs) return null;
  let cert = [own, sampleCert].find((c) => certs.has(c)), o = certs.get(cert);
  if (!o) {
    o = emptyOriginal();
    const all = [...certs.keys()].sort();
    for (const c of all) { const e = certs.get(c); addOriginal(o, { values: e.values, over: [...e.over], bdl: [...e.bdl] }); e.clash.forEach((s) => { delete o.values[s]; o.clash.add(s); }); }
    cert = all[0];
  }
  return Object.keys(o.values).length ? { orig: o.values, ...(o.over.size ? { origOver: [...o.over] } : {}), ...(o.bdl.size ? { origBdl: [...o.bdl] } : {}), origCert: cert } : null;
}

export function qcFromCertificates(parsed, surfaceSamples, elementUnits) {
  const fieldIds = new Set(surfaceSamples.map((s) => String(s.sample_id || "").trim()).filter(Boolean));
  // TASKS.csv #4181 — the id as the sample table writes it, by its loose form (no spaces / hyphens / case): '600 10551' on a certificate is '60010551' in the table
  const byLoose = new Map(); for (const id of fieldIds) { const k = looseId(id); if (k && !byLoose.has(k)) byLoose.set(k, id); else if (k) byLoose.set(k, null); /* two table ids alike: no guess */ }
  let loose = 0;
  const records = [], certificates = [], joined = {}, unclassified = [], flagged = {}; // flagged: #4195 — a matched sample's '<' results, { id: { symbol: half the limit } }
  const originals = new Map(); // sample id -> certificate -> its values in a Finalized certificate (a lab duplicate's original)
  const certOf = (p) => p.meta?.certificate || p.meta?.file || "certificate";
  const certOfSample = new Map(surfaceSamples.map((s) => [String(s.sample_id || "").trim(), s.cert]));
  const isQcFile = (p) => isQcCertificate(p.meta);
  parsed.filter((p) => !isQcFile(p)).forEach((p) => p.rows.forEach((r) => {
    const id = String(r.sample_id).trim(), certs = originals.get(id) || originals.set(id, new Map()).get(id);
    addOriginal(certs.get(certOf(p)) || certs.set(certOf(p), emptyOriginal()).get(certOf(p)), certValues(r, p.columns, elementUnits));
  }));
  for (const p of parsed) {
    const cert = certOf(p);
    const qcFile = isQcFile(p);
    const entry = certificates.find((c) => c.id === cert) || (certificates.push({ id: cert, received: p.meta?.received || null, finalized: p.meta?.finalized || null, project: p.meta?.project || null, samples: 0, methods: {} }), certificates[certificates.length - 1]);
    p.columns.forEach((c) => { if (c.symbol && c.method) (entry.methods[c.symbol] ||= new Set()).add(c.method); });
    for (const r of p.rows) {
      const id = String(r.sample_id || "").trim();
      if (!id) continue;
      const v = certValues(r, p.columns, elementUnits);
      if (!Object.keys(v.values).length) continue;
      if (qcFile) {
        const c = classifyLabQcName(id);
        if (!c) continue;
        const rec = { id: `${cert}|${id}|${records.length}`, sample_id: id, kind: c.kind, source: "lab", batch: cert, ...v };
        if (c.kind === "standard") rec.code = c.code;
        if (c.kind === "duplicate") { rec.parent_id = c.parent; rec.dupType = "lab"; Object.assign(rec, originalOf(originals.get(c.parent), cert, certOfSample.get(c.parent))); } // #4715
        records.push(rec);
        continue;
      }
      entry.samples++;
      const flagsOf = (own) => { if (v.bdl.length) flagged[own] = { ...(flagged[own] || {}), ...Object.fromEntries(v.bdl.map((s) => [s, v.values[s]])) }; }; // #4195
      if (fieldIds.has(id)) { joined[id] = cert; flagsOf(id); continue; }
      { const own = byLoose.get(looseId(id)); if (own && !fieldIds.has(id)) { joined[own] = cert; flagsOf(own); loose++; continue; } } // #4181
      const kind = classifyInsertName(id);
      if (kind) {
        const rec = { id: `${cert}|${id}|${records.length}`, sample_id: id, kind, source: "inserted", batch: cert, ...v };
        if (kind === "standard") rec.code = standardCodeOf(id); // #919
        if (kind === "duplicate") {
          rec.dupType = "field"; rec.parent_id = DUP_SUFFIX.exec(id)?.[1]?.trim() || null;
          if (rec.parent_id) Object.assign(rec, originalOf(originals.get(rec.parent_id), cert, certOfSample.get(rec.parent_id))); // the field original (#4715)
        }
        records.push(rec);
      } else unclassified.push(id);
    }
  }
  certificates.forEach((c) => { c.methods = Object.fromEntries(Object.entries(c.methods).map(([k, s]) => [k, [...s]])); });
  const counts = { standard: 0, blank: 0, duplicate: 0 };
  records.forEach((r) => counts[r.kind]++);
  return { records, certificates, joined, unclassified, counts, loose, flagged }; // loose: #4181 — certificate samples matched only with spaces / hyphens ignored
}

// TASKS.csv #4715 — adding certificates again adds nothing twice, and corrects the original a stored lab duplicate holds. -> { records, fresh }
export function addCertificateRecords(held, incoming) {
  const key = (x) => `${x.batch}|${x.sample_id}|${x.kind}|${JSON.stringify(x.values)}`;
  const again = new Map(incoming.map((x) => [key(x), x])), known = new Set(held.map(key));
  const records = held.map((x) => { const n = again.get(key(x)); return n?.origCert != null ? { ...x, orig: n.orig, origOver: n.origOver, origBdl: n.origBdl, origCert: n.origCert } : x; });
  const fresh = incoming.filter((x) => !known.has(key(x)));
  return { records: [...records, ...fresh], fresh: fresh.length };
}

// Rows of a surface-sample FILE marked as QC by their sample-type value -> records (kept even without coordinates)
// TASKS.csv #1794 (review #1646, Kodiak) — a column of QC labels (REG / DUP / Control / STD / BLK ...) is a QC-type column, not the
// sample medium: Kodiak's 'Sample Type' was mapped to Sample medium, so every row's medium became the default and the QC labels were
// read off the medium column. True when at least 80 % of the non-empty values are recognised sample types (or 'control') and none
// names a medium. values: the column's cells; isMedium(v) -> the medium the value names, or null.
export function looksLikeQcTypeColumn(values, isMedium = () => null) {
  let n = 0, qc = 0;
  for (const raw of values || []) {
    const v = String(raw ?? "").trim();
    if (!v) continue;
    n++;
    if (isMedium(v.toLowerCase())) return false;
    if (sampleTypeClass(v) || /^control$/i.test(v)) qc++;
  }
  return n > 0 && qc / n >= 0.8;
}

// TASKS.csv #1794 — a re-import of the same file must not double the QC set (Kodiak: 122 duplicates became 244 and a '(blank)' batch appeared).
// TASKS.csv #4714 (Codex audit 12, GS-86) — but a control is not its id alone: a blank of the same id in another batch replaced a failed one. Each held
// record is matched once: first the same reading (a re-import, even of a renamed copy), then the same id, batch and file (a corrected file).
const fromFile = (r) => String(r.id || "").startsWith("file|");
const sorted = (o) => Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : 1));
const reading = (r) => JSON.stringify([r.batch ?? "", sorted(r.values), [...(r.bdl || [])].sort(), [...(r.over || [])].sort(), r.parent_id || "", r.type || "", sorted(r.attrs)]);
function sameReading(held, r) {
  if (fromFile(held)) return reading(held) === reading(r);
  // a certificate's record holds more elements, and a sample file may name no batch
  if ((r.batch ?? "") !== "" && String(r.batch) !== String(held.batch)) return false;
  const shared = Object.keys(r.values || {}).filter((s) => held.values?.[s] != null);
  return shared.length > 0 && shared.every((s) => Math.abs(held.values[s] - r.values[s]) <= 1e-9 * Math.max(1, Math.abs(r.values[s])));
}
// nowSamples (TASKS.csv #5850): id -> its duplicate's id, for the first halves this import brings as samples; the record an earlier import kept of one is dropped
// -> { records, replaced, added }
export function mergeQcRecords(prev, incoming, nowSamples = null) {
  const out = (prev || []).filter((r) => !(nowSamples?.size && r.kind === "duplicate" && fromFile(r) && r.parent_id && nowSamples.get(String(r.sample_id || "").trim()) === String(r.parent_id).trim())), at = new Map(), used = new Set();
  const key = (r) => `${r.kind}|${r.sample_id || ""}`;
  out.forEach((r, i) => (at.get(key(r)) || at.set(key(r), []).get(key(r))).push(i));
  const take = (r, test) => { const i = (at.get(key(r)) || []).find((j) => !used.has(j) && test(out[j])); if (i !== undefined) used.add(i); return i; };
  let replaced = 0, added = 0;
  const rest = [];
  for (const r of incoming || []) {
    const i = r.sample_id ? take(r, (h) => sameReading(h, r)) : undefined; // a record without an id is always added (#1794)
    if (i === undefined) rest.push(r);
    else if (fromFile(out[i])) { out[i] = { ...r, id: out[i].id }; replaced++; }
  }
  for (const r of rest) {
    const i = r.sample_id ? take(r, (h) => h.file === r.file && String(h.batch ?? "") === String(r.batch ?? "")) : undefined;
    if (i === undefined) { out.push(r); added++; } else { out[i] = { ...r, id: out[i].id }; replaced++; }
  }
  return { records: out, replaced, added };
}

// a parent / original-sample column pairs a field duplicate with its original (TASKS.csv #842)
export const parentColumn = (headers) => (headers || []).find((h) => /^(parent|orig(inal)?)[\s_-]*(sample)?[\s_-]*(id|no|number|#)?$|^dup(licate)?[\s_-]*of$/i.test(String(h).trim())) || null;

// TASKS.csv #5850 (Matt, 2026-12-26) — a table can label both halves of a pair Duplicate, each naming the other: read as marked, neither is a sample and
// the site has no result. The first listed stays a sample and the second is its duplicate. rowOf(row) -> { sample_id, parent_id, type, medium, placed };
// a half with no place, and an id marked twice or listed as a sample too, stay as marked. -> Map(row that stays a sample -> [its id, its duplicate's])
export function firstOfDuplicatePairs(rows, rowOf) {
  const byId = new Map(), first = new Map(), listed = new Set(), id = (v) => String(v ?? "").trim();
  for (const row of rows || []) {
    const r = rowOf(row), k = id(r?.sample_id);
    if (!k) continue;
    if (sampleTypeClass(r.type) !== "duplicate") { listed.add(k); continue; }
    if (!id(r.parent_id)) continue;
    (byId.get(k) || byId.set(k, []).get(k)).push({ ...r, row, parent: id(r.parent_id) });
  }
  const seen = new Set();
  for (const [k, list] of byId) {
    const [a] = list, others = byId.get(a.parent);
    if (list.length > 1 || listed.has(k) || listed.has(a.parent) || a.parent === k || others?.length !== 1 || others[0].parent !== k || seen.has(a.parent)) continue;
    seen.add(k);
    if (a.placed && id(a.medium).toLowerCase() === id(others[0].medium).toLowerCase()) first.set(a.row, [k, a.parent]);
  }
  return first;
}
// what the rule reads of a sample file's row, by the import's own mapping (num: the import's number reader); nothing when the file cannot name pairs
export function surfacePairRow(mapping, parentCol, typeAs, num) {
  const typeCol = mapping.qcType || mapping.medium;
  if (!typeCol || !parentCol || !mapping.sample_id) return () => null;
  return (r) => { const type = String(r[typeCol] ?? "").trim(); return { sample_id: r[mapping.sample_id], parent_id: r[parentCol], type: typeAs?.[type] || type, medium: mapping.medium ? r[mapping.medium] : null, placed: Number.isFinite(num(r[mapping.x])) && Number.isFinite(num(r[mapping.y])) }; };
}

// TASKS.csv #4713 (Codex audit 12, GS-85) — the reference material a sample-file row names in its own column ('Y' or 'STD' there is a flag, not a name)
const CRM_COLUMN = /^(crm|std|standard|reference|reference[\s_]*material)$|(standard|crm)[\s_]*(type|name|id|code)/i;
const NOT_A_NAME = /^(std|standard|crm|sr|ref|yes|no|y|n|true|false|x|0|1)$/i;
export function crmFieldOf(attrs) {
  for (const [k, v] of Object.entries(attrs || {})) { const s = String(v ?? "").trim(); if (s && CRM_COLUMN.test(k.trim()) && !NOT_A_NAME.test(s)) return s; }
  return null;
}

export function qcRecordFromFileRow({ sample_id, type, as = null, values, bdl, over, parent_id, attrs, medium = null }) {
  let kind = sampleTypeClass(as || type); // as: what the user said an unknown label is
  // TASKS.csv #1794 / #1661 — a type the rules do not know ('Control') beside a CRM name is a standard, or a blank when the name says so
  const crmName = attrs ? Object.entries(attrs).find(([k, v]) => /^(crm|std|standard|reference)|standard[\s_]*(type|name|id)|crm[\s_]*(type|name|id)/i.test(k) && String(v ?? "").trim())?.[1] : null;
  if (!kind && type && crmName) kind = namesABlank(crmName) ? "blank" : "standard";
  if (kind !== "standard" && kind !== "blank" && kind !== "duplicate") return null;
  const rec = { id: `file|${sample_id || ""}|${Math.random().toString(36).slice(2, 8)}`, sample_id: sample_id || "", ...(medium ? { medium } : {}), kind, source: "inserted", type: String(type), values, ...(bdl?.length ? { bdl } : {}), ...(over?.length ? { over } : {}), ...(attrs ? { attrs } : {}) };
  if (kind === "standard") rec.code = crmFieldOf(attrs) || crmName || String(type); // crmName: #1794
  if (kind === "duplicate") { rec.parent_id = parent_id || null; rec.dupType = /check|umpire/i.test(type) ? "check" : /lab|pulp|rep|^l[\s_-]*dup/i.test(type) ? "lab" : "field"; }
  return rec;
}

// ---------- the checks ----------
// TASKS.csv #1798 (review #1646, Kodiak) — batches by lab certificate: a sample with no certificate of its own (none imported) is
// placed by a certificate-like column of the sample file, as its QC rows already are. Every Kodiak sample sat in '(no certificate)'
// while its 122 duplicates sat in 16 certificate batches of 0 samples, so no insertion rate showed. The plain column wins over an
// element's own ('Cu ppm AuME-ST43 certificate'); a '... completed' date column is never one.
export function certificateColumns(samples) {
  const keys = new Set();
  for (const s of samples || []) { for (const k of Object.keys(s.attrs || {})) keys.add(k); if (keys.size > 400) break; }
  const ks = [...keys].filter((k) => !/complet|date|time/i.test(k));
  const plain = ks.filter((k) => /^(lab[\s_]*)?(certificate|cert|batch|job|work[\s_]*order)([\s_]*(no|number|#|id))?$/i.test(k.trim()));
  return [...plain, ...ks.filter((k) => !plain.includes(k) && /certificate|\bcert\b|\bbatch\b/i.test(k))];
}
// the first certificate-like column a sample fills (rock chips and soils of one project may name it differently: Kodiak's rocks have
// 'Certificate', its soils only 'Cu ppm AuME-ST43 certificate')
export const certificateColumn = (samples) => certificateColumns(samples)[0] || null;
export const batchKeyOf = (settings, samples = null) => {
  const by = settings.batchBy || "certificate";
  if (by.startsWith("attr:")) { const k = by.slice(5); return (s) => { const v = s.attrs?.[k]; return v == null || v === "" ? "(blank)" : v; }; }
  const cols = samples ? certificateColumns(samples) : []; // #1798
  const fromCols = (s) => { for (const c of cols) { const v = s.attrs?.[c]; if (v != null && v !== "") return String(v); } return null; };
  return (s) => s.cert || s.batch || fromCols(s) || "(no certificate)";
};

// Per batch: samples, inserts by kind (program inserts and lab checks apart), the rate "one in N", and the target check
// With certificate batches, a certificate's own sample count is used when it holds more samples than the project
// (the field samples of another file or year): `fromCertificate` says so.
export function batchSummary(samples, records, settings, certificates = []) {
  const key = batchKeyOf(settings, samples), by = new Map(); // samples: #1798
  const get = (k) => by.get(k) || (by.set(k, { batch: k, samples: 0, standard: 0, blank: 0, duplicate: 0, lab: { standard: 0, blank: 0, duplicate: 0 } }), by.get(k));
  samples.forEach((s) => get(String(key(s))).samples++);
  const byColumn = String(settings.batchBy || "").startsWith("attr:"); // #4723 — by a column, a control's certificate does not override it
  records.forEach((r) => { const b = get(String(byColumn ? key(r) : r.batch ?? key(r))); if (r.source === "lab") b.lab[r.kind]++; else b[r.kind]++; });
  if ((settings.batchBy || "certificate") === "certificate") {
    certificates.forEach((c) => {
      const b = get(String(c.id));
      const programInserts = b.standard + b.blank + b.duplicate; // a certificate's count includes the program's own inserts
      const certSamples = Math.max(0, (c.samples || 0) - programInserts);
      if (certSamples > b.samples) { b.samples = certSamples; b.fromCertificate = true; }
    });
  }
  return [...by.values()].map((b) => {
    const rate = (n) => (n > 0 && b.samples > 0 ? b.samples / n : null);
    const short = {};
    for (const k of ["standard", "blank", "duplicate"]) {
      const t = settings.targets?.[k];
      short[k] = t ? (b[k] === 0 ? b.samples >= t : b.samples / b[k] > t * 1.0001) : false; // fewer inserts than one in t
    }
    return { ...b, rate: { standard: rate(b.standard), blank: rate(b.blank), duplicate: rate(b.duplicate) }, short };
  }).sort((a, b) => String(a.batch).localeCompare(String(b.batch), undefined, { numeric: true }));
}

// Detection limit of an element from the data: the most common doubled '<' value, else the lowest positive value
export function detectionLimitOf(rows, symbol) {
  const counts = new Map();
  let minPos = Infinity;
  for (const r of rows) {
    const v = r?.values?.[symbol];
    if (!(v > 0)) continue;
    if (r.bdl?.includes(symbol)) { const dl = Math.round(v * 2 * 1e9) / 1e9; counts.set(dl, (counts.get(dl) || 0) + 1); } else if (v < minPos) minPos = v;
  }
  if (counts.size) { let best = null, n = -1; counts.forEach((c, x) => { if (c > n || (c === n && x < best)) { best = x; n = c; } }); return { limit: best, basis: "lt" }; }
  return Number.isFinite(minPos) ? { limit: minPos, basis: "min" } : { limit: null, basis: null };
}

// Standards grouped by code, each with its points (in record order), limits (certified when given) and flags
export function standardsByCode(records, symbol, elementUnits, certificates = {}) {
  const by = new Map();
  // #4713 — a program insert is charted under the CRM its own column names; #919 — with none, under a code re-derived from its sample id, so a project
  // saved with the old pooled codes ("OREAS") charts each CRM apart without re-importing; the lab's own standards keep the code the QC file gave them
  records.filter((r) => r.kind === "standard").forEach((r) => { const k = r.source === "inserted" ? crmFieldOf(r.attrs) || standardCodeOf(r.sample_id) : (r.code || r.sample_id); (by.get(k) || by.set(k, []).get(k)).push(r); });
  return [...by.entries()].map(([code, rows]) => {
    const points = rows.map((r, i) => { const value = valueIn(r, symbol, elementUnits[symbol] || "ppm", elementUnits); return { i, sample_id: r.sample_id, batch: r.batch, source: r.source, value, ...boundOf(value, r.over?.includes(symbol) ? ">" : r.bdl?.includes(symbol) ? "<" : null) }; }).filter((p) => p.value != null);
    const observed = controlLimits(points.filter((p) => !p.q).map((p) => p.value)); // exact results only
    const c = certificates?.[code]?.[symbol];
    const cert = c && Number.isFinite(c.mean) && Number.isFinite(c.sd) && c.sd > 0 ? c : null;
    const limits = cert ? { mean: cert.mean, sd: cert.sd, certified: true } : observed ? { mean: observed.mean, sd: observed.sd, certified: false } : null;
    const flagged = points.map((p) => {
      if (p.q) { const out2 = !!limits && provenBeyond(p, limits.mean, limits.sd, 2), out3 = !!limits && provenBeyond(p, limits.mean, limits.sd, 3); return { ...p, z: null, out2, out3, ...(out2 ? {} : { unresolved: true }) }; }
      const z = limits?.sd > 0 ? (p.value - limits.mean) / limits.sd : 0; return { ...p, z, out2: Math.abs(z) > 2, out3: Math.abs(z) > 3 };
    });
    return { code, n: points.length, points: flagged, limits, observed, biasPct: cert && observed && cert.mean ? ((observed.mean - cert.mean) / cert.mean) * 100 : null, fails: flagged.filter((p) => p.out3).length };
  }).filter((g) => g.n > 0).sort((a, b) => b.n - a.n);
}

export function blankResults(records, symbol, elementUnits, limit) {
  return records.filter((r) => r.kind === "blank").map((r) => ({ sample_id: r.sample_id, batch: r.batch, source: r.source, value: valueIn(r, symbol, elementUnits[symbol] || "ppm", elementUnits), bdl: !!r.bdl?.includes(symbol), above: !!r.over?.includes(symbol) }))
    .filter((r) => r.value != null).map((r) => { const v = blankVerdict(r.value, r.bdl, limit, r.above); return { ...r, fails: v === "fail", ...(v === "unresolved" ? { unresolved: true } : {}) }; }); // #4718
}

// Duplicate pairs: the original from the project's samples by id, else from the certificate (r.orig), else the duplicate it names when that
// one names it back (TASKS.csv #5850: both halves labelled Duplicate); such a pair is made once, the first listed as the original
export function duplicatePairsSurface(records, samples, symbol, elementUnits, { rpd = DEFAULT_SURFACE_QC_SETTINGS.rpd, floor = 0 } = {}) {
  const byId = new Map(); // every sample of an id: one id can be a rock and a soil
  for (const s of samples) { const k = String(s.sample_id || "").trim(); if (!byId.has(k)) byId.set(k, []); byId.get(k).push(s); }
  const medium = (m) => String(m || "").trim().toLowerCase();
  const unit = elementUnits[symbol] || "ppm";
  const out = [];
  out.ambiguous = 0; // duplicates with more than one original to choose from: not paired
  out.noPair = 0; // #5850 — duplicates with a result and no original with one
  const dups = records.filter((r) => r.kind === "duplicate"), idOf = (v) => String(v ?? "").trim(), paired = new Set(), alone = [];
  const add = (r, v1, q1, v2) => {
    const type = r.dupType || "unknown", limit = rpd[type] ?? rpd.unknown, p = duplicatePair(v1, q1, v2, qualifierOf(r, symbol), floor), said = pairVerdict(p, limit); // #6020
    out.push({ sample_id: r.sample_id, parent_id: r.parent_id, batch: r.batch, source: r.source, type, ...p, limit, counted: said === "pass" || said === "fail", fails: said === "fail", ...(said === "unresolved" ? { unresolved: true } : {}) });
    paired.add(r);
  };
  dups.forEach((r) => {
    // the project sample when it has this element, else the original's result on the certificate
    const same = (r.parent_id && byId.get(String(r.parent_id).trim())) || [];
    const cands = r.medium ? same.filter((s) => medium(s.medium) === medium(r.medium)) : same;
    const found = cands.length === 1 ? cands[0] : null;
    const sameCert = r.source === "lab" && r.orig?.[symbol] != null && r.origCert != null && r.origCert === r.batch; // #4715 — the lab's own run of it
    const parent = !sameCert && found && found.values?.[symbol] != null ? found : null;
    const v1 = parent ? valueIn(parent, symbol, unit, elementUnits) : r.orig?.[symbol] != null ? valueIn({ values: r.orig }, symbol, unit, elementUnits) : null;
    const v2 = valueIn(r, symbol, unit, elementUnits);
    if (v1 == null && v2 != null) { if (cands.length > 1) out.ambiguous++; else alone.push(r); }
    if (v1 == null || v2 == null) return;
    add(r, v1, parent ? qualifierOf(parent, symbol) : qualifierOf({ over: r.origOver, bdl: r.origBdl }, symbol), v2);
  });
  // #5850 — the ones left: two that name each other
  const byDup = new Map();
  for (const r of dups) { const k = idOf(r.sample_id); if (k) (byDup.get(k) || byDup.set(k, []).get(k)).push(r); }
  const left = new Set(alone);
  for (const r of alone) {
    if (paired.has(r)) continue;
    const back = (byDup.get(idOf(r.parent_id)) || []).filter((q) => q !== r && idOf(q.sample_id) !== idOf(r.sample_id) && idOf(q.parent_id) === idOf(r.sample_id) && medium(q.medium) === medium(r.medium));
    const q = back.length === 1 && (byDup.get(idOf(r.sample_id)) || []).length === 1 ? back[0] : null;
    if (back.length > 1) { out.ambiguous++; continue; }
    if (!q || !left.has(q) || paired.has(q)) { out.noPair++; continue; }
    paired.add(r); add(q, valueIn(r, symbol, unit, elementUnits), qualifierOf(r, symbol), valueIn(q, symbol, unit, elementUnits));
  }
  return out;
}
export function duplicateStats(pairs) {
  const used = pairs.filter((p) => p.counted), byType = {};
  used.forEach((p) => { const b = byType[p.type] || (byType[p.type] = { n: 0, within: 0, limit: p.limit }); b.n++; if (!p.fails) b.within++; });
  return { n: pairs.length, used: used.length, unresolved: pairs.filter((p) => p.unresolved).length, within: used.filter((p) => !p.fails).length, byType };
}

// Share of each element reported below detection in the samples, and the methods it was reported by.
// TASKS.csv #931 — zero: samples a public layer reported as 0 (`nd`: below detection or not analysed, the layer does not
// say). They have no value, so they are outside n and pct, and counted beside them rather than silently left out.
export function censoredShares(samples, elements) {
  return elements.map((e) => {
    const has = samples.filter((s) => s.values?.[e.symbol] != null);
    const bdl = has.filter((s) => s.bdl?.includes(e.symbol)).length;
    const zero = samples.filter((s) => s.values?.[e.symbol] == null && s.nd?.includes(e.symbol)).length;
    return { symbol: e.symbol, unit: e.unit, n: has.length, bdl, pct: has.length ? (100 * bdl) / has.length : 0, zero };
  });
}
export function methodsByElement(certificates) {
  const m = {};
  (certificates || []).forEach((c) => Object.entries(c.methods || {}).forEach(([sym, list]) => list.forEach((x) => (m[sym] ||= new Set()).add(x))));
  return Object.fromEntries(Object.entries(m).map(([k, s]) => [k, [...s]]));
}
