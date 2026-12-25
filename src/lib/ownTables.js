// TASKS.csv #5765 — the custom layers of the app's own "all drillhole tables" export come back as custom layers. A file is ours by its name (custom_*.csv)
// and its columns (hole_id, value, and from / to or depth). provenance.txt beside it names the layer (v0.2.43 exports too) and, in newer ones, holds its settings.
import { isNumericLayer } from "./domainLayers.js";

const SETTINGS = ["unit", "notes", "binM", "validRange", "despikeM", "defaultRampScale"];
const MARK = "GeoStrix layer ";
export const PROVENANCE_HEAD = /^\uFEFF?GeoStrix drillhole tables/;

// the line the export writes for one custom layer's file
export const settingsLine = (fileName, layer) => `${MARK}${fileName}: ${JSON.stringify(Object.fromEntries(["name", ...SETTINGS].filter((k) => layer[k] !== undefined).map((k) => [k, layer[k]])))}`;

// each setting is read from a text file a person can edit: taken only with the type and a value the app writes, else left out
const above0 = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
const words = (v) => typeof v === "string" && v !== "";
const VALID = {
  name: (v) => typeof v === "string" && v.trim() !== "",
  unit: words,
  notes: words,
  binM: (v) => v === "assay" || above0(v),
  validRange: (v) => Array.isArray(v) && v.length === 2 && v.every((x) => x === null || Number.isFinite(x)) && v.some((x) => x !== null),
  despikeM: above0,
  defaultRampScale: (v) => v === "linear" || v === "log",
};
const checked = (o) => Object.fromEntries(Object.keys(VALID).filter((k) => o?.[k] !== undefined && VALID[k](o[k])).map((k) => [k, o[k]]));

// what provenance.txt says of one file -> { named: it names the file, name?, ...settings }
function said(text, fileName) {
  const lines = String(text || "").split(/\r?\n/);
  const line = lines.find((l) => l.startsWith(`${MARK}${fileName}: `));
  const note = lines.find((l) => l.startsWith(`${fileName}: custom layer `));
  let settings = {};
  if (line) { try { settings = checked(JSON.parse(line.slice(MARK.length + fileName.length + 2))); } catch { /* edited by hand: the note line still names it */ } }
  return { named: Boolean(line || note), ...checked({ name: note?.slice(fileName.length + ": custom layer ".length).trim() }), ...settings };
}

// a number written as the export writes numbers: '001' and '1.50' stay text
const plainNumber = (v) => typeof v === "number" || (typeof v === "string" && v !== "" && String(Number(v)) === v);

// -> { named, name, settings, mapping, rows, customFields } for a file with one of our custom layers' name and columns, or null. Only a file
// provenance.txt names is taken as it is: any other opens the import window with these filled in, so its questions are still asked.
export function ownLayerPlan(file, headers, data) {
  const fileName = file?.name || "", has = (k) => headers.includes(k);
  if (!/^custom_.*\.csv$/i.test(fileName) || !has("hole_id") || !has("value") || !(has("depth") || (has("from") && has("to")))) return null;
  const { named, name, ...settings } = said(file.gsProvenance, fileName);
  const mapping = { hole_id: "hole_id", value: "value", from: has("from") ? "from" : "", to: has("to") ? "to" : "", depth: has("depth") ? "depth" : "" };
  const customFields = headers.filter((h) => !["hole_id", "from", "to", "depth", "value"].includes(h)).map((h) => ({ column: h, name: h, type: data.every((r) => r[h] === "" || r[h] == null || plainNumber(r[h])) ? "number" : undefined }));
  const numeric = isNumericLayer(data);
  const rows = numeric ? data.map((r) => (plainNumber(r.value) ? { ...r, value: Number(r.value) } : r)) : data;
  return { named, name: name || fileName.replace(/^custom_|\.csv$/gi, "").replace(/_+/g, " ").trim() || fileName, settings, mapping, rows, customFields };
}
