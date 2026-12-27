import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { isElementColumn, columnDetectionLimit, isLoiHeader, oxideOfHeader, isAllNinesCode, readAssayCell, isBlankAssayCell, parseAssayValue, BDL_TEXT, NOT_ASSAYED_TEXT } from "./geochem.js"; // TASKS.csv #2943; isAllNinesCode: the long-format -999 (after #3196)
import { headerUnit, splitAssay } from "./assayCells.js"; // TASKS.csv #4753
import { qcColumns } from "./assayQcColumns.js"; // TASKS.csv #5353 — the Sample ID column, named as the import dialog names it
// TASKS.csv #623 — LONG-format assay exports: one row per sample per element (analyte + value + units, often a
// method / analysis_code and a flag), as a database query gives them. Matt's Treaty Creek export (SELECT … FROM
// analysis_geochem JOIN …, 62,518 rows: hole_id, from, to, sample_id, analysis_code, samp_type, analyte, units,
// concentration, flag …) was not recognised: the value column is "concentration", and the old long path kept ONE
// method, while this file measures each element by different methods in different batches (Ag/Cu/Pb/Zn by
// IMS-230 or ICP-130, Au by CPA-Au1 or FAS-111) — one method would have dropped most of the samples.
//
// pivotLongAssays turns such a file into ONE ROW PER SAMPLE INTERVAL with one column per element ("Au_ppm"), so
// the normal wide import (units, '<' / '>' qualifiers, QC tagging by sample id / type, merging) runs unchanged.
// Per sample and element, with several results (the same rule for a file the dialog maps by hand, #5370):
//  * an over-range result (flag UDL / OVER / '>', or a value written '>x') is replaced by another method's
//    result for the same sample — the ore-grade re-assay (ICF-6Zn, FAS-415 …), converted to the element's unit;
//    with none, it stays '>limit' (over-range, read at its ceiling);
//  * a lab RE-RUN (method named …rerun / repeat / RR) never replaces the original result (counted: they are
//    lab repeats, a QC check, not a better number);
//  * otherwise the first result in the file is kept, and the conflict is counted.
// Only a measured number is a re-assay (#5412): '>10' beside '<0.01' is kept as '>10' and counted as a conflict.
// Below detection: flag LDL / BDL / '<', or a negative value (the database convention: -0.005 = '<0.005').
const VALUE_ALIASES = ["concentration", "conc", "value", "result", "abundance", "assay_value", "result_value", "grade"];
const ANALYTE_ALIASES = ["analyte", "element", "analyte_code", "element_code"];
const UNIT_ALIASES = ["units", "unit", "uom", "unit_code", "units_code", "uom_code", "result_unit", "result_units", "value_unit", "assay_unit", "assay_units", "analyte_unit", "conc_unit", "concentration_unit", "unit_of_measure"]; // #4753
const norm = (h) => String(h ?? "").trim().toLowerCase().replace(/[\s.\-/]+/g, "_");
const pick = (headers, aliases) => headers.find((h) => aliases.includes(norm(h))) || null;

// which columns make a file long-format; null when it isn't
export function detectLongAssay(headers) {
  const analyte = pick(headers, ANALYTE_ALIASES), value = pick(headers, VALUE_ALIASES);
  if (!analyte || !value) return null;
  return {
    analyte, value,
    units: pick(headers, UNIT_ALIASES),
    method: pick(headers, ["analysis_code", "method", "method_code", "lab_method", "analytical_method", "procedure"]),
    flag: pick(headers, ["flag", "qualifier", "result_flag", "detection_flag", "remark_code"]),
    hole: pick(headers, ["hole_id", "holeid", "bhid", "dhid", "hole", "hole_name"]),
    from: pick(headers, ["from", "from_m", "depth_from", "from_depth", "fromdepth", "depthfrom", "sample_from", "sampfrom", "samp_from", "mfrom", "m_from", "dfrom", "start_depth", "startdepth"]), // #2149
    to: pick(headers, ["to", "to_m", "depth_to", "to_depth", "todepth", "depthto", "sample_to", "sampto", "samp_to", "mto", "m_to", "dto", "end_depth", "enddepth"]), // #2149
    sample: qcColumns(headers).sample_id || null, // #5353
  };
}

// TASKS.csv #5353 — a long file's rows make one sample per interval AND sample ID: two samples on one interval stay two (the import says the
// interval repeats), and a row with no ID joins the interval's sample when it holds only one. -> (row) => { key, id }
export function sampleGroups(rows, intervalOf, idCol) {
  const idOf = (r) => (idCol ? String(r[idCol] ?? "").trim() : "");
  const only = new Map(); // interval -> its one ID, or "" when it holds several
  for (const r of rows) {
    const id = idOf(r);
    if (!id) continue;
    const at = intervalOf(r);
    if (!only.has(at)) only.set(at, id); else if (only.get(at) !== id) only.set(at, "");
  }
  return (r) => { const at = intervalOf(r), id = idOf(r) || only.get(at) || ""; return { key: JSON.stringify([at, id]), id }; }; // #5414 — names may hold any character
}

// TASKS.csv #4753 — the unit a row states, read as a header's is (#4673). -> { unit }, { unknown: as written } for a unit GeoStrix does not read
// (never taken as the column's: Cu 4000 µg/g was stored as 4000 %), or null when the row states none
const rowUnit = (cell) => {
  const s = String(cell ?? "").trim();
  if (!s || /^(-+|none|null|n\/?a)$/i.test(s)) return null;
  if (/^gt$/i.test(s)) return { unit: "ppm" }; // g/t without the slash
  const u = headerUnit(`_${s}`); // headerUnit reads a column name: a unit follows something
  return u?.unit ? { unit: u.unit } : { unknown: s.toLowerCase() };
};
// each element's one unit: what most of its rows state (none on a tie, so the element's usual unit, not the order of the file, decides what a
// row with no unit is in); `ask`: an element stated only in a unit that is not read, which the dialog asks about
function columnUnits(rows, c, symOf) {
  const read = new Map(), odd = new Map();
  const vote = (m, sym, u) => { const v = m.get(sym) || new Map(); v.set(u, (v.get(u) || 0) + 1); m.set(sym, v); };
  for (const r of rows) {
    const u = c.units ? rowUnit(r[c.units]) : null;
    const sym = u && symOf(r);
    if (sym) vote(u.unit ? read : odd, sym, u.unit || u.unknown);
  }
  const ranked = (v) => [...v.entries()].sort((a, b) => b[1] - a[1]);
  const unit = new Map(), ask = new Map();
  for (const [sym, v] of read) { const [a, b] = ranked(v); if (!b || a[1] > b[1]) unit.set(sym, a[0]); }
  for (const [sym, v] of odd) { const u = ranked(v)[0][0]; if (!read.has(sym) && headerUnit(`_${u}`)?.unknown) ask.set(sym, u); }
  return { unit, ask };
}
const toUnit = (v, from, to) => {
  if (from === to || from == null) return v;
  const ppm = from === "%" ? v * 10000 : from === "ppb" ? v / 1000 : v;
  return to === "%" ? ppm / 10000 : to === "ppb" ? ppm * 1000 : ppm;
};
const isRerun = (m) => /re-?run|repeat|(^|[_\-\s])rr($|[_\-\s])|re-?assay/i.test(String(m || ""));
const isOverFlag = (f) => /^(udl|over|ovr|>|gt|above)$/i.test(String(f || "").trim());
const isUnderFlag = (f) => /^(ldl|bdl|udl_low|<|lt|below|nd)$/i.test(String(f || "").trim());
// the sign a result carries: its flag's, or the one typed in the cell
const signOf = (flag, text) => (isOverFlag(flag) || /^[>≥]/.test(text) ? ">" : isUnderFlag(flag) || /^[<≤]/.test(text) ? "<" : null);
// TASKS.csv #5370 — several results for one sample and element, one rule on both routes: a lab re-run never replaces the original, an over-range
// result gives way to an in-range one (the ore-grade re-assay), else the first in the file is used. list: { qual, rerun }; counted into rep
function pickResult(list, rep) {
  const originals = list.filter((x) => !x.rerun);
  rep.reruns += list.length - originals.length;
  const pool = originals.length ? originals : list;
  const over = pool.filter((x) => x.qual === ">"), measured = pool.filter((x) => !x.qual);
  if (over.length && !measured.length) { rep.overKept++; if (over.length < pool.length) rep.conflicts++; return over[0]; } // #5412
  const inRange = over.length ? measured : pool;
  if (over.length) rep.overReplaced++;
  if (inRange.length > 1 || (over.length && over.length + measured.length < pool.length)) rep.conflicts++;
  return inRange[0];
}
// TASKS.csv #2943 (split from #2734, which read LOI in wide files) — a loss-on-ignition analyte (LOI, LOI1000, 'LOI 1000', LOI_TOTAL) is kept as
// its own column (LOI_pct, LOI1000_pct) in weight per cent, so the wide import takes it as the LOI field (several: the total, then LOI1000, then
// plain LOI is the main one) instead of skipping it as "not an element"
const oxideSymbol = (a) => { const t = String(a ?? "").replace(/\(.*?\)/g, " ").trim(); return oxideOfHeader(t) ? t.replace(/[\s-]+/g, "_").replace(/_?(pct|%|wt%?)$/i, "") : null; };
const loiSymbol = (a) => { const t = String(a ?? "").replace(/\(.*?\)/g, " ").trim(); return isLoiHeader(t) ? t.replace(/[\s-]+/g, "_").replace(/_?(pct|%|wt)$/i, "").toUpperCase() : null; };

export function pivotLongAssays(rows, headers, unitOfSymbol = () => "ppm", symbolOf = (a) => a) {
  const c = detectLongAssay(headers);
  if (!c || !c.hole || !c.from || !c.to) return null;
  // #2943 — an oxide analyte (SiO2) keeps its oxide name: the column became Si_pct, and SiO2 55 % was then read as 55 % silicon. As
  // SiO2_pct the wide import converts it to the element (or keeps the oxide) as for a wide file
  const symOf = (r) => loiSymbol(r[c.analyte]) || oxideSymbol(r[c.analyte]) || symbolOf(String(r[c.analyte] ?? "").trim()); // LOI: #2943
  const { unit: stated, ask } = columnUnits(rows, c, symOf); // #4753
  const extra = headers.filter((h) => ![c.analyte, c.value, c.units, c.method, c.flag].includes(h));
  const idCol = qcColumns(headers, rows).sample_id; // #5353: 'samp_id' was not in the key, and the second sample's results were dropped
  const groupOf = sampleGroups(rows, (r) => JSON.stringify([String(r[c.hole]), String(r[c.from]), String(r[c.to])]), idCol);
  const samples = new Map(); // interval and sample ID -> { base, results: Map(symbol -> [results]) }
  const report = { rows: rows.length, unknownAnalyte: 0, overReplaced: 0, overKept: 0, reruns: 0, conflicts: 0, belowDetection: 0, noData: 0, methods: new Map(), units: new Map() };
  for (const r of rows) {
    const sym = symOf(r);
    if (!sym) { report.unknownAnalyte++; continue; }
    const { key, id } = groupOf(r);
    let s = samples.get(key);
    if (!s) { s = { base: Object.fromEntries(extra.map((h) => [h, r[h]])), results: new Map() }; if (id) s.base[idCol] = id; samples.set(key, s); }
    const u = c.units ? rowUnit(r[c.units]) : null;
    const unit = u?.unit || null, odd = u?.unknown && u.unknown !== ask.get(sym) ? String(r[c.units]).trim() : null; // #4753
    const raw = r[c.value];
    const method = c.method ? String(r[c.method] ?? "").trim() : "";
    if (method) { const m = report.methods.get(sym) || new Map(); m.set(method, (m.get(method) || 0) + 1); report.methods.set(sym, m); }
    const flag = c.flag ? r[c.flag] : "";
    const text = String(raw ?? "").trim() || (isUnderFlag(flag) ? "BDL" : ""); // #5373: flagged below detection, with no number
    // #5412 — a number only as the wide reader reads one, the whole cell ('<=0.05' yes; '12abc', '1.00-1.25', '2.5 ppb' no). What is no
    // number is written through, so the wide import reads it as it reads a wide file's: BDL, not assayed (clears) or unreadable (listed)
    const cell = typeof raw === "number" ? (Number.isFinite(raw) ? { v: raw } : null) : splitAssay(text);
    const add = (x) => { if (!s.results.has(sym)) s.results.set(sym, []); s.results.get(sym).push({ num: NaN, qual: null, unit, method, rerun: isRerun(method), ...x }); };
    // an all-nines value (-99, -999, -9999) is a no-data sentinel, not '<999' (#3196's rule on this route): kept aside, never chosen over a result
    if (cell && isAllNinesCode(cell.v)) { add({ sentinel: cell.v }); continue; }
    // #4753 — in a unit that is not the column's and not one read: kept as written, so the import lists it as not read
    if (odd && text && !NOT_ASSAYED_TEXT.test(text)) { add({ unread: `${text} ${odd}` }); continue; }
    if (!cell) { add(BDL_TEXT.test(text) ? { bdl: text } : NOT_ASSAYED_TEXT.test(text) ? { na: text } : text ? { unread: text } : {}); continue; }
    let num = cell.v, qual = signOf(flag, text);
    if (num < 0) { num = Math.abs(num); qual = "<"; } // the database's below-detection sign
    add({ num, qual });
  }
  const symbols = new Set();
  const unitFor = (sym) => stated.get(sym) || ask.get(sym) || (/^LOI/.test(sym) ? "%" : unitOfSymbol(sym)); // #2943 — LOI is a weight per cent
  const headerFor = (sym) => `${sym}_${unitFor(sym) === "%" ? "pct" : unitFor(sym)}`;
  // TASKS.csv #5414 — a column of the file's own named as an element's (Au_ppm) was written over by the results: it is kept as file_Au_ppm
  const made = new Set([...samples.values()].flatMap((s) => [...s.results.keys()].map(headerFor)));
  const kept = new Map(extra.map((h) => { let name = h; while (made.has(name) || (name !== h && extra.includes(name))) name = `file_${name}`; return [h, name]; }));
  const out = [];
  for (const { base, results } of samples.values()) {
    const row = Object.fromEntries(Object.entries(base).map(([h, v]) => [kept.get(h) || h, v]));
    for (const [sym, list] of results) {
      symbols.add(sym);
      const colUnit = unitFor(sym);
      const usable = list.filter((x) => Number.isFinite(x.num));
      // only no-data codes for this element: the code is written through, so the wide import reads it as not assayed (said in its dialog; a re-import
      // clears an earlier value), as it does for a wide file
      if (!usable.length) {
        const ur = list.find((x) => x.unread), bd = list.find((x) => x.bdl), sn = list.find((x) => x.sentinel != null), na = list.find((x) => x.na);
        // #5373 — "<LOD" / BDL is written through too: the wide import reads it at half the column's limit, or says the column states none
        if (ur || bd || sn || na) { row[`${sym}_${colUnit === "%" ? "pct" : colUnit}`] = ur ? ur.unread : bd ? bd.bdl : sn ? String(sn.sentinel) : na.na; if (!ur && !bd && sn) report.noData++; report.units.set(sym, colUnit); }
        continue;
      }
      const chosen = pickResult(usable, report);
      const v = toUnit(chosen.num, chosen.unit || colUnit, colUnit);
      if (chosen.qual === "<") report.belowDetection++;
      row[`${sym}_${colUnit === "%" ? "pct" : colUnit}`] = chosen.qual ? `${chosen.qual}${+v.toPrecision(10)}` : +v.toPrecision(10);
      report.units.set(sym, colUnit);
    }
    out.push(row);
  }
  const unitOf = (sym) => report.units.get(sym) || (/^LOI/.test(sym) ? "%" : unitOfSymbol(sym)); // #2943
  const elementHeaders = [...symbols].map((sym) => `${sym}_${unitOf(sym) === "%" ? "pct" : unitOf(sym)}`);
  return { headers: [...extra.map((h) => kept.get(h)), ...elementHeaders], rows: out, columns: c, report: { ...report, samples: out.length } };
}

// TASKS.csv #4753 — a long file the dialog maps by hand (hole / from / to under other names) is not pivoted: its values are brought to each
// element's one unit here. -> { rows, unitOf: symbol -> unit }; rows and values are unchanged when no unit column says otherwise
export function longRowsInOneUnit(rows, headers, symbolOf = (a) => a, unitOfSymbol = () => "ppm") {
  const c = detectLongAssay(headers);
  if (!c?.units) return { rows, unitOf: new Map() };
  const symOf = (r) => symbolOf(String(r[c.analyte] ?? "").trim());
  const { unit } = columnUnits(rows, c, symOf);
  // TASKS.csv #5372 — a large file's rows are column views (#611): '{ ...r }' copied none of their fields, and the row was then dropped unsaid
  const withValue = (r, v) => { const o = {}; for (const h of headers) o[h] = r[h]; o[c.value] = v; return o; };
  const out = rows.map((r) => {
    const u = rowUnit(r[c.units]), sym = u && symOf(r);
    if (!sym) return r;
    const cell = splitAssay(r[c.value]);
    if (!cell || isAllNinesCode(cell.v)) return r;
    // this dialog has no column name to ask about: a unit that is not read is always left as text
    if (u.unknown) return withValue(r, `${String(r[c.value]).trim()} ${String(r[c.units]).trim()}`);
    const to = unit.get(sym) || unitOfSymbol(sym);
    if (u.unit === to) return r;
    const v = +toUnit(cell.v, u.unit, to).toPrecision(10);
    return withValue(r, cell.q ? `${cell.q}${v}` : v);
  });
  return { rows: out, unitOf: unit };
}

// the cell to read for a hand-mapped row: a flagged result written as the pivot writes it ('<x' / '>x', without a database's minus sign), and
// a blank one flagged below detection as "BDL" (#5373)
function flaggedCell(r, cols) {
  const raw = r[cols.value], flag = cols.flag ? r[cols.flag] : "";
  if (isBlankAssayCell(raw)) return isUnderFlag(flag) ? "BDL" : raw;
  if (!isOverFlag(flag) && !isUnderFlag(flag)) return raw;
  const cell = splitAssay(raw);
  return cell && !isAllNinesCode(cell.v) ? `${signOf(flag, String(raw).trim())}${Math.abs(cell.v)}` : raw;
}

// TASKS.csv #5373 — a hand-mapped long file has no column per element, so its limits (a '<x', the largest value, the smallest reading) were looked
// up under the analyte's name, where there is nothing, or across every element at once. This is each element's column. symOf: row -> its symbol,
// null when not imported. -> Map(symbol -> [{ [cols.value]: cell }])
export function longElementCells(rows, cols, symOf) {
  const out = new Map();
  for (const r of rows) {
    const sym = symOf(r);
    if (!sym) continue;
    if (!out.has(sym)) out.set(sym, []);
    out.get(sym).push({ [cols.value]: flaggedCell(r, cols) });
  }
  return out;
}

// TASKS.csv #5851 — the -1 cells of each element of such a file and its own limit, for the dialog: over the rows and columns the import reads.
// m: the dialog's mapping; symbols: the ticked ones. -> [{ symbol, n, dl }]
export function longMinusOnes(rows, headers, m, method, symbols) {
  const want = new Set(symbols), flag = m.flag ?? detectLongAssay(headers || [])?.flag;
  const symOf = (r) => { const s = m.method && r[m.method] !== method ? null : isElementColumn(String(r[m.analyte] ?? "")); return want.has(s) ? s : null; };
  return [...longElementCells(rows, { value: m.value, flag }, symOf)].map(([symbol, list]) => {
    const cells = list.map((c) => c[m.value]), n = cells.filter((c) => parseAssayValue(c) === -1).length;
    return { symbol, n, dl: n ? columnDetectionLimit(cells) : null };
  });
}

// TASKS.csv #5370 — the hand-mapped route, whose rows are not pivoted: which row gives each sample its result for an element, and the cell to read
// for it. It kept the last row, left an earlier row's '<' on a later value, and never read the flag column. cols: { value, flag, method } column
// names; keyOf: row -> its sample and element, null when the row is not imported; negativeMode: the dialog's; minusOneIsCodeOf(row): #5851. -> { cells: Map(row -> cell), report }
export function pickLongCells(rows, cols, keyOf, negativeMode = "bdl", posMaxOf = () => 0, minusOneIsCodeOf = () => false) {
  const groups = new Map();
  for (const r of rows) {
    const k = keyOf(r);
    if (k == null) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const cells = new Map(), report = { overReplaced: 0, overKept: 0, reruns: 0, conflicts: 0 };
  for (const group of groups.values()) {
    const results = [], codes = [];
    for (const r of group) {
      const raw = r[cols.value];
      if (readAssayCell(raw, negativeMode, 0, null, posMaxOf(r), minusOneIsCodeOf(r) ? "missing" : null).value == null) { codes.push(r); continue; }
      const text = String(raw).trim(), flag = cols.flag ? r[cols.flag] : "";
      results.push({ r, cell: flaggedCell(r, cols), qual: signOf(flag, text), rerun: isRerun(cols.method ? r[cols.method] : "") });
    }
    if (results.length) { const best = pickResult(results, report); cells.set(best.r, best.cell); continue; }
    // no result: a cell that says why (BDL, an unread unit), else a no-data code, else the blank
    const said = (r) => !isBlankAssayCell(flaggedCell(r, cols));
    const r = codes.find((x) => said(x) && !isAllNinesCode(parseAssayValue(x[cols.value]))) || codes.find(said) || codes[0];
    cells.set(r, flaggedCell(r, cols));
  }
  return { cells, report };
}

// what the rule above left out or replaced, for the import notice
export const pickNotes = (rep) => [
  rep.overReplaced ? tr("{overReplaced} over-range result(s) replaced by the sample's ore-grade re-assay.", { overReplaced: rep.overReplaced }) : null,
  rep.overKept ? tr("{overKept} over-range result(s) with no re-assay kept as '>limit'.", { overKept: rep.overKept }) : null,
  rep.reruns ? tr("{reruns} lab re-run(s) not used (the original result is kept; re-runs are a QC check).", { reruns: rep.reruns }) : null,
  rep.conflicts ? tr("{conflicts} sample(s) with two results for one element: the first in the file is used.", { conflicts: rep.conflicts }) : null,
  rep.unknownAnalyte ? tr("{unknownAnalyte} row(s) with an analyte that is not an element were skipped.", { unknownAnalyte: rep.unknownAnalyte }) : null, // both routes (#5372)
];

// the import notice's sentence for a pivoted file
export function longAssayNote(rep) {
  const methods = [...rep.methods.entries()].map(([sym, m]) => `${sym} ${[...m.keys()].join(" / ")}`).join("; ");
  return [
    tr("Long format (one row per element): {rows} rows → {samples} samples.", { rows: rep.rows.toLocaleString(), samples: rep.samples.toLocaleString() }),
    methods ? tr("Methods: {methods}; every sample is kept, whichever method measured it.", { methods }) : null,
    ...pickNotes(rep),
    rep.noData ? tr("{n} result(s) are no-data codes (-99 / -999 / -9999): read as not assayed.", { n: rep.noData }) : null,
  ].filter(Boolean).join(" ");
}
