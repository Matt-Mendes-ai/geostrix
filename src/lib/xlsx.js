// TASKS.csv #605 — Excel workbooks (.xlsx) as import sources. Real drillhole databases are often delivered as
// one workbook with a sheet per table (a BC ARIS report: DH Collar, DH Survey, Lithology, Alteration,
// Mineralization, Structure (int) / (pt), Vein, Breccia, Specific Gravity, Mag Susc, Assay Samples), and
// GeoStrix read only CSV. Each worksheet is turned into CSV text so it goes through the SAME import path as a
// dropped CSV (type detection, column guesses, the mapping dialog) — no second importer to keep in step.
// Dependency-free: the .xlsx container is read with the app's capped zip reader (shapefile.js, #351 limits)
// and the sheet XML with a few patterns (OOXML is machine-written and regular). Dates stay as Excel serial
// numbers (no drillhole field needs them); formulas give their cached value. Pure; tested in test/core.test.mjs.
import { readZipEntries } from "./shapefile.js";
import { toCsv, parseTableFile, parseTableText } from "./tabular.js";
import { stackedHeader, stackTables, isIntervalTable, holeColumnIndex } from "./stackedHeader.js"; // TASKS.csv #4146
import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { sheetDisplayName } from "./shownName.js"; // TASKS.csv #4162

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unxml = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()]);
// #4671 — a self-closed <t/> holds nothing (read as an opening tag it took the next run's markup as text)
const textOf = (xml) => { const t = []; xml.replace(/<t(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/t>)/g, (_, v = "") => { t.push(v); return ""; }); return unxml(t.join("")); };
const attrs = (s) => { const o = {}; s.replace(/([\w:]+)="([^"]*)"/g, (_, k, v) => { o[k] = v; return ""; }); return o; };
const colLetters = (i) => (i >= 26 ? colLetters(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const colIndex = (ref) => { const letters = /^[A-Z]+/i.exec(ref || "")?.[0].toUpperCase() || ""; let n = 0; for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

export const isXlsxName = (name) => /\.xlsx$/i.test(String(name || ""));

// TASKS.csv #1079 (review #1016, security) — cell addresses were trusted: one cell at AAAAAA2 in a 736-byte workbook took
// 30 s and 2.7 GB (every hole up to column 12 million filled and padded). Excel's own limits are column XFD and row
// 1,048,576; a sheet is also capped at XLSX_MAX_CELLS cells after padding.
export const XLSX_MAX_COL = 16384, XLSX_MAX_ROW = 1048576, XLSX_MAX_CELLS = 20_000_000;
const EMPTY_ROW = Object.freeze([]);
const beyondLimits = () => new Error(tr("Not a valid workbook: a cell lies beyond Excel's limits (column XFD, row 1,048,576)."));

// bytes -> [{ name, rows: string[][] }] in workbook order (hidden sheets included, flagged).
export async function readXlsxSheets(bytes) {
  const want = /^(xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/sharedStrings\.xml|xl\/worksheets\/[^/]+\.xml)$/;
  const z = await readZipEntries(bytes, want);
  const dec = (k) => (z[k] ? new TextDecoder().decode(z[k]) : null);
  const wb = dec("xl/workbook.xml");
  if (!wb) throw new Error(tr("Not an Excel workbook (no xl/workbook.xml)."));
  const rels = {};
  (dec("xl/_rels/workbook.xml.rels") || "").replace(/<Relationship\b([^>]*)\/?>/g, (_, a) => { const r = attrs(a); rels[r.Id] = r.Target; return ""; });
  const shared = [];
  // TASKS.csv #4671 (Codex audit 07) — cells name a string by its position, so every item takes a slot, empty (<si/>) or with attributes: only literal
  // <si> was counted, and each one skipped moved every later text up a place (grades on the wrong holes)
  (dec("xl/sharedStrings.xml") || "").replace(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g, (_, si = "") => { shared.push(textOf(si)); return ""; });
  const sheets = [];
  wb.replace(/<sheet\b([^>]*)\/?>/g, (_, a) => { const s = attrs(a); sheets.push({ name: unxml(s.name || "Sheet"), rid: s["r:id"], hidden: s.state && s.state !== "visible" }); return ""; });
  return sheets.map((s) => {
    let target = rels[s.rid] || "";
    target = target.replace(/^\//, "");
    if (!target.startsWith("xl/")) target = `xl/${target}`;
    const xml = dec(target) || "";
    const rows = [];
    let cells = 0;
    xml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/g, (_, ra, body) => {
      const r = Number(attrs(ra).r) - 1;
      if (r >= XLSX_MAX_ROW) throw beyondLimits();
      const row = [];
      body.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (__, ca, inner = "") => {
        const c = attrs(ca);
        const ci = c.r ? colIndex(c.r) : row.length;
        if (ci >= XLSX_MAX_COL) throw beyondLimits();
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        let val = "";
        if (c.t === "s") {
          if (v != null) val = /^\s*\d+\s*$/.test(v) ? shared[Number(v)] : undefined;
          if (val === undefined) throw new Error(tr("{sheet}, cell {cell}: its text is missing from the workbook.", { sheet: s.name, cell: c.r || `${colLetters(ci)}${Number.isFinite(r) ? r + 1 : rows.length + 1}` })); // #4671 — never a blank or another cell's text
        }
        else if (c.t === "inlineStr") val = textOf(inner);
        else if (c.t === "b") val = v === "1" ? "TRUE" : "FALSE";
        else if (c.t === "e") val = "";
        else if (v != null) val = unxml(v);
        row[ci] = val;
        return "";
      });
      for (let i = 0; i < row.length; i++) if (row[i] == null) row[i] = "";
      cells += row.length;
      if (cells > XLSX_MAX_CELLS) throw new Error(tr("This sheet is too large to read: over {n} million cells.", { n: XLSX_MAX_CELLS / 1e6 }));
      rows[Number.isFinite(r) && r >= 0 ? r : rows.length] = row;
      return "";
    });
    return { name: s.name, hidden: !!s.hidden, rows: Array.from(rows, (x) => x || EMPTY_ROW) }; // #1079 — one shared empty row for the gaps
  });
}

// One workbook -> one CSV text per non-empty sheet (header row + at least one data row).
// TASKS.csv #4146 — a sheet whose header is stacked rows (method / element / unit) is read as one header (stackedHeader.js); the hole sheets of a lab workbook
// (the same stacked columns, with hole / from / to) become ONE table, and the sheets of that kind with no hole / from / to (QAQC, statistics) are left out of it,
// named on the table's `merged.leftOut`
const SMALL_SHEET_ROWS = 30; // #4156 — a sheet of fewer data rows than this, with no hole column, beside a sheet that has one
export async function xlsxToCsvFiles(bytes, workbookName) {
  const base = String(workbookName || "workbook").replace(/\.xlsx$/i, "");
  const sheets = await readXlsxSheets(bytes);
  const parts = [];
  for (const s of sheets) {
    let rows = s.rows.filter((r) => r.some((v) => String(v).trim() !== ""));
    if (rows.length < 2) continue;
    const st = stackedHeader(rows);
    if (st) rows = [st.headers, ...rows.slice(st.dataStart)];
    // TASKS.csv #1665 (review #1646, Kodiak) — a banner row of group names over the field names (Appendix A: '', 'Lithology', '', ..., 'Alteration' ...)
    // became 'Column 1 / Lithology / Column 3'. A first row at most half filled over a row of text labels at least as wide: the labels are the header.
    if (!st) { const t = (v) => String(v ?? "").trim(), a = rows[0], b = rows[1], fa = a.filter((v) => t(v) !== "").length, tb = b.filter((v) => t(v) !== "" && !Number.isFinite(Number(t(v)))).length;
      if (rows.length >= 3 && fa >= 1 && fa <= 0.5 * Math.max(a.length, b.length) && b.length >= a.length - 1 && tb >= 0.8 * b.length) rows = rows.slice(1); }
    const width = rows.reduce((m, r) => Math.max(m, r.length), 0); // #1079 — a spread of a million rows overflows the stack
    const headers = rows[0].map((h, i) => String(h).replace(/\s+/g, " ").trim() || `Column ${i + 1}`); // #1665 — a line break typed in a header cell becomes a space ('Hole Number')
    while (headers.length < width) headers.push(`Column ${headers.length + 1}`);
    // TASKS.csv #3736 — a column with no header and no value (the sheet's range runs past the last field: 'Column 44', 'Column 45') is left out
    const keep = headers.map((_, i) => String(rows[0][i] ?? "").trim() !== "" || rows.slice(1).some((r) => String(r[i] ?? "").trim() !== ""));
    const kept = headers.filter((_, i) => keep[i]), cols = headers.map((_, i) => i).filter((i) => keep[i]);
    parts.push({ sheet: s.name, stacked: !!st, headers: kept, data: rows.slice(1).map((r) => cols.map((i) => r[i] ?? "")) });
  }
  // the lab workbook: its stacked-header sheets with hole / from / to are one table; the others of that kind are not intervals at all
  const stackedParts = parts.filter((p) => p.stacked), intervals = stackedParts.filter((p) => isIntervalTable(p.headers));
  let list = parts;
  let leftOut = [];
  if (intervals.length) {
    leftOut = stackedParts.filter((p) => !intervals.includes(p)).map((p) => p.sheet);
    const t = intervals.length === 1 ? { headers: intervals[0].headers, rows: intervals[0].data } : stackTables(intervals.map((p) => ({ headers: p.headers, rows: p.data })));
    { const h = holeColumnIndex(t.headers); if (h >= 0) t.rows = t.rows.filter((r) => String(r[h] ?? "").trim() !== ""); } // each hole sheet ends with its Mean / Max / Min rows: no hole, no interval
    const one = { sheet: intervals.map((p) => p.sheet).join(", "), stacked: true, headers: t.headers, data: t.rows, merged: { sheets: intervals.map((p) => p.sheet), leftOut: [] } };
    list = parts.filter((p) => !stackedParts.includes(p) || p === intervals[0]).map((p) => (p === intervals[0] ? one : p));
  }
  // TASKS.csv #4156 — in a workbook of hole tables, a small sheet with no hole column (a calibration check, a mineral summary) is no data to place: left out and said, not a dialog of its own
  if (list.some((p) => holeColumnIndex(p.headers) >= 0)) {
    const quiet = list.filter((p) => !p.merged && holeColumnIndex(p.headers) < 0 && p.data.length < SMALL_SHEET_ROWS);
    if (quiet.length && quiet.length < list.length) { leftOut = [...leftOut, ...quiet.map((p) => p.sheet)]; list = list.filter((p) => !quiet.includes(p)); }
  }
  if (leftOut.length && list.length) { const k = Math.max(0, list.findIndex((p) => p.merged)); list = list.map((p, i) => (i === k ? { ...p, merged: { sheets: p.merged?.sheets || [p.sheet], leftOut } } : p)); }
  return list.map((p) => {
    // and the file's own name when the sheet carries it (it read 'X - X.csv' in the dialog, the notices and every row's source file); the sheet name stays after ' - ' otherwise: the import guesses the layer from it
    const name = p.merged && p.merged.sheets.length > 1 ? `${base} - assays.csv` : p.sheet === base ? `${base}.csv` : `${base} - ${p.sheet}.csv`;
    return { name, display: sheetDisplayName(workbookName, p.merged && p.merged.sheets.length > 1 ? "assays" : p.sheet), sheet: p.sheet, rows: p.data.length, text: toCsv({ fields: p.headers, data: p.data }), ...(p.merged ? { merged: p.merged } : {}) };
  });
}

// TASKS.csv #4146 — what was done with a lab workbook's sheets, in a line: the hole sheets read as one table, the others of the kind (QAQC, statistics) left out
export const mergedNote = (m) => [m.sheets.length > 1 ? tr("{n} sheets joined.", { n: m.sheets.length }) : "", m.leftOut.length ? tr("Left out, no hole: {names}.", { names: m.leftOut.join(", ") }) : ""].filter(Boolean).join(" ");

// TASKS.csv #1671 — xlsxToCsvFiles in a worker (lib/xlsx.worker.js) when one can start; on any failure the workbook is read here, so a
// bad workbook's message is the same, in the interface language
export async function xlsxToCsvFilesAsync(bytes, workbookName) {
  if (typeof Worker === "undefined") return xlsxToCsvFiles(bytes, workbookName);
  const viaWorker = await new Promise((resolve) => {
    let w;
    try { w = new Worker(new URL("./xlsx.worker.js", import.meta.url), { type: "module" }); } catch { resolve(null); return; }
    w.onmessage = (e) => { w.terminate(); resolve(e.data.failed ? null : e.data.sheets); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); resolve(null); };
    w.postMessage({ bytes, name: workbookName });
  });
  return viaWorker || xlsxToCsvFiles(bytes, workbookName);
}

// A table file for an importer that takes ONE table (Geochem assays / surface samples): a CSV as before, or the
// best sheet of a workbook — the sheet scoring highest on scoreHeaders(headers) (e.g. its element-column count),
// the first sheet with data on a tie or zero. Same { rows, headers, note } shape as parseTableFile.
export async function parseTableOrWorkbook(file, scoreHeaders = () => 0, opts = {}) {
  if (!isXlsxName(file.name)) return parseTableFile(file, opts); // opts.columnar: #611
  const sheets = await xlsxToCsvFilesAsync(new Uint8Array(await file.arrayBuffer()), file.name); // #1671 — off the UI thread
  if (!sheets.length) return { rows: [], headers: [], note: tr("No sheet with a header row and data in this workbook."), errors: [] };
  // #1671 — each sheet's CSV parsed like a dropped CSV: in the tabular worker when it is big
  const parsed = await Promise.all(sheets.map(async (s) => ({ s, t: typeof File !== "undefined" ? await parseTableFile(new File([s.text], s.name, { type: "text/csv" }), { columnar: false }) : parseTableText(s.text) })));
  let best = parsed[0], bestScore = scoreHeaders(best.t.headers);
  for (const p of parsed.slice(1)) { const sc = scoreHeaders(p.t.headers); if (sc > bestScore) { best = p; bestScore = sc; } }
  const others = best.s.merged ? (mergedNote(best.s.merged) ? ` (${mergedNote(best.s.merged)})` : "") /* #4146 */ : sheets.length > 1 ? ` (${sheets.length} sheets with data; only this one is read here — drop the workbook in the 3D view for collars, surveys and logs)` : "";
  return { ...best.t, sheet: best.s.sheet, note: tr("Sheet \"{sheet}\"{others}.{v}", { sheet: best.s.sheet, others, v: best.t.note ? ` ${best.t.note}` : "" }) };
}
