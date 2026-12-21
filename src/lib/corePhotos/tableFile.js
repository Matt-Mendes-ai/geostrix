// TASKS.csv #5296 — a table that gives the photos' depths, read from a CSV / TSV / XLSX file the person chose: { headers, rows } with rows as arrays of text.
// A CSV goes through the shared reader (lib/tabular.js: comma decimals, Windows-1252, the export stamp); an XLSX through lib/xlsx.js (the first visible sheet).
import { t as tr } from "../i18n.js";

export async function readPhotoTable(file) {
  if (!file) throw new Error(tr("Choose a table file."));
  if (/\.xlsx$/i.test(file.name)) {
    const { readXlsxSheets } = await import("../xlsx.js");
    const sheets = await readXlsxSheets(new Uint8Array(await file.arrayBuffer()));
    const sh = sheets.find((s) => !s.hidden && s.rows.length) || sheets[0];
    if (!sh || !sh.rows.length) throw new Error(tr("This workbook has no rows."));
    const headers = sh.rows[0].map((h) => String(h ?? "").trim());
    return { headers, rows: sh.rows.slice(1).filter((r) => r.some((c) => String(c ?? "").trim() !== "")).map((r) => headers.map((_, i) => String(r[i] ?? "").trim())), sheet: sh.name };
  }
  const m = await import("../tabular.js");
  const t = await m.parseTableFile(file, { sizeChecked: true });
  const headers = (t.headers || Object.keys(t.rows?.[0] || {})).map((h) => String(h));
  return { headers, rows: (t.rows || []).map((r) => headers.map((h) => (r[h] == null ? "" : String(r[h]).trim()))), note: t.note || "" };
}
