// TASKS.csv #5755 — a .zip of CSV tables (GeoStrix's own "all drillhole tables", or anyone's) was answered "Couldn't read": a .zip was only ever
// looked into for a shapefile. Its tables are now the files dropped together. Read under the .zip ceilings of readZipEntries.
import { readZipEntries, listZipNames } from "./shapefile.js";
import { PROVENANCE_HEAD } from "./ownTables.js"; // TASKS.csv #5765

const JUNK = /^__MACOSX\/|(^|\/)\._|\/$/; // a folder's own entry, and what a Mac adds
const CSV = /\.csv$/i, NOTE = /\.(txt|md)$/i; // our export adds provenance.txt
const FIELD_LIST = /^\uFEFF?"?field"?,"?meaning"?,"?type"?,"?holes_with_a_value/; // our collars_fields.csv describes the columns of collars.csv: no data
const PROVENANCE = /(^|\/)provenance\.txt$/i;
// #5765 — our provenance.txt goes with the custom layer files it names
const tag = (files, text) => { if (PROVENANCE_HEAD.test(text)) for (const f of files) if (/^custom_.*\.csv$/i.test(f.name)) f.gsProvenance = text; return files; };

// -> the CSV files inside, or null where the .zip is something else (a shapefile bundle, say): the caller reads it as before
export async function tableZipFiles(file) {
  if (!/\.zip$/i.test(file?.name || "")) return null;
  let bytes, names;
  try { bytes = await file.arrayBuffer(); names = (await listZipNames(bytes)).filter((n) => !JUNK.test(n)); } catch { return null; } // the usual reader says what is wrong with it
  if (!names.some((n) => CSV.test(n)) || !names.every((n) => CSV.test(n) || NOTE.test(n))) return null;
  const entries = await readZipEntries(bytes, /\.csv$|(^|\/)provenance\.txt$/i); // over a ceiling: it throws, and says which
  const tables = names.filter((n) => CSV.test(n) && !FIELD_LIST.test(new TextDecoder().decode(entries[n].slice(0, 80))));
  const note = names.find((n) => PROVENANCE.test(n));
  return tables.length ? tag(tables.map((n) => new File([entries[n]], n.split("/").pop(), { type: "text/csv" })), note ? new TextDecoder().decode(entries[note]) : "") : null;
}

// a drop's files with each such .zip swapped for its tables. -> { files, errors: [{ file, error }] for the .zips that were over a ceiling }
export async function expandTableZips(list) {
  const files = [], errors = [];
  for (const f of list) {
    try { files.push(...((await tableZipFiles(f)) || [f])); } catch (err) { errors.push({ file: f, error: err }); }
  }
  // #5765 — loose files: a provenance.txt dropped with our custom_ files names them, and is not a file left over
  const note = files.find((f) => /^provenance\.txt$/i.test(f.name)), text = note && files.some((f) => /^custom_.*\.csv$/i.test(f.name)) ? await note.text() : "";
  return { files: PROVENANCE_HEAD.test(text) ? tag(files.filter((f) => f !== note), text) : files, errors };
}
