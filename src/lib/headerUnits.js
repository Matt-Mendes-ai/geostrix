// TASKS.csv #5400 — the unit a column says it is in. Depths and elevations under "_ft" headers were imported as metres with nothing said, so an
// import now reads the unit from the header, or from a row of units under it. Pure; what an import does with it is unitPlan.
import { TARGET_SCHEMAS, guessColumn } from "./layersImport.js";
import { FEET } from "./localGrid.js";
import { t as tr } from "./i18n.js";
import { askChoice, askConfirm } from "./confirmDialog.js";

export const FT_US = 1200 / 3937; // the US survey foot, for elevations that say so
const FOOT_WORDS = new Set(["ft", "feet", "foot", "usft", "ftus", "ftrl", "fasl", "ftasl", "famsl", "pies", "pieds"]);
const US_WORDS = new Set(["usft", "ftus"]);
const METRE_WORDS = new Set(["m", "metre", "metres", "meter", "meters", "mts", "mrl", "masl", "mamsl", "metros", "mètres"]);
const LENGTH_WORD = /^[ _.\-]+(depth|from|to|elev|elevation|rl|z|length|md|eoh|td)(?![\p{L}])/u; // "ft_depth"

// "ft" | "usft" | "m" | null. A unit is a whole word of the name (split on anything but letters, and on camelCase), never letters inside one:
// left, shaft and draft_no say nothing. A word touching "/", "^" or a digit is part of a compound unit (cps/ft, lb/ft3). Both units: null.
export function headerUnit(header) {
  const s = String(header ?? "").replace(/([a-z])(Ft|FT|Feet|Metres|Meters)(?![a-z])/g, "$1_$2").toLowerCase()
    .replace(/(?<![\p{L}])us[ ._-]?(?:survey[ ._-]?)?(?:ft|feet|foot)(?![\p{L}])/gu, "usft")
    .replace(/(?<![\p{L}])survey[ ._-](?:feet|foot|ft)(?![\p{L}])/gu, "usft");
  const found = new Set();
  let us = false;
  for (const t of s.matchAll(/\p{L}+/gu)) {
    const w = t[0], head = s.slice(0, t.index), tail = s.slice(t.index + w.length);
    const before = head.slice(-1), after = tail.charAt(0);
    if (before === "/" || after === "/" || /[\d^²³]/.test(before) || /[\d^²³]/.test(after)) continue;
    const foot = FOOT_WORDS.has(w), metre = METRE_WORDS.has(w);
    if (!foot && !metre) continue;
    // a lone "m" or "ft" is a unit only where a unit goes: in brackets, last, or between separators ("ft_depth" too)
    const placed = /[([][^)\]]*$/.test(head) || (t.index > 0 && !/\p{L}/u.test(tail)) || (/[ _.\-]/.test(before) && /[ _.\-]/.test(after));
    if (foot && (w !== "ft" || placed || (t.index === 0 && LENGTH_WORD.test(tail)))) { found.add("ft"); us ||= US_WORDS.has(w); }
    else if (metre && (w !== "m" || placed)) found.add("m");
  }
  if (/\(\s*'\s*\)/.test(s)) found.add("ft");
  if (found.size !== 1) return null;
  return found.has("ft") ? (us ? "usft" : "ft") : "m";
}

const UNIT_CELLS = new Set(["m", "ft", "feet", "foot", "metre", "metres", "meter", "meters", "usft", "ftus", "us ft", "mm", "cm", "km", "masl",
  "mrl", "deg", "degree", "degrees", "°", "%", "pct", "ppm", "ppb", "ppt", "g/t", "gpt", "oz/t", "opt", "kg/t", "g/cm3", "g/cc", "t/m3", "si", "cps"]);
const NUMBER_CELL = /^[<>≤≥]?=?\s*[+-]?(?:\d[\d.,]*|\.\d+)(?:e[+-]?\d+)?\s*%?$/i;
const cellWord = (v) => String(v ?? "").trim().replace(/^[([]\s*|\s*[)\]]$/g, "").toLowerCase();
const LENGTH_FIELDS = ["depth", "from", "to", "length", "z"];
// the columns a depth or elevation would be read from, by any layer's own names for them
function lengthColumns(headers) {
  const out = new Set();
  for (const schema of Object.values(TARGET_SCHEMAS)) for (const f of schema.fields) if (LENGTH_FIELDS.includes(f.key)) { const c = guessColumn(headers, f.aliases); if (c) out.add(c); }
  return out;
}
// A first data row that only names units: no filled cell is a number, the hole column names no hole, and every filled cell under a depth or elevation column is a unit word, at
// least one of them. A log's other columns name units of every kind (api, ohm.m, us/ft), so they are not listed; a row with no depth to read
// is no data row, so a real first row cannot go. -> { rows (without it), units: { column: "ft" | "usft" | "m" } } | null
export function readUnitRow(headers, rows) {
  const first = rows?.[0];
  if (!first) return null;
  const filled = headers.filter((h) => cellWord(first[h]) !== "");
  if (!filled.length || filled.some((h) => NUMBER_CELL.test(cellWord(first[h])))) return null;
  const hole = guessColumn(headers, TARGET_SCHEMAS.collars.fields.find((f) => f.key === "hole_id").aliases);
  if (hole && filled.includes(hole) && !UNIT_CELLS.has(cellWord(first[hole]))) return null;
  const lengths = lengthColumns(headers), under = filled.filter((h) => lengths.has(h));
  if (!under.length || !under.every((h) => UNIT_CELLS.has(cellWord(first[h])))) return null;
  const units = {};
  for (const h of filled) { if (!UNIT_CELLS.has(cellWord(first[h]))) continue; const u = headerUnit(`(${cellWord(first[h])})`); if (u) units[h] = u; }
  return { rows: rows.slice(1), units };
}

export const DEPTH_FIELDS = ["depth", "from", "to", "length"];
const foot = (u) => u === "ft" || u === "usft";
// What an import does with each mapped depth / length / elevation column.
// mapping: field -> column; choice: the person's ("m" | "ft" | "headers" | undefined); crsFeet: the coordinates are in feet;
// rowUnits: from readUnitRow; hint: depthUnitHint.js, dropUnits: what was answered for an earlier file of the same drop (#5771). -> { mode: "m" | "ft" | "headers" | "ask", units: { field: "m" | "ft" | "usft" }, ask: [field],
// unsaid: [field] (no unit of its own), saysFeet: a header or unit row states feet }
export function unitPlan(mapping, { choice, crsFeet = false, rowUnits = null, hint = null, dropUnits = null } = {}) {
  const fields = [...DEPTH_FIELDS, "z"].filter((f) => mapping?.[f]);
  const stated = {};
  for (const f of fields) {
    const a = headerUnit(mapping[f]), b = rowUnits?.[mapping[f]] || null;
    stated[f] = a && b && a !== b ? null : a || b;
  }
  const units = {}, ask = [];
  const unsaid = fields.filter((f) => !stated[f]);
  const saysFeet = fields.some((f) => foot(stated[f]));
  if (choice === "m" || choice === "ft") {
    for (const f of fields) units[f] = choice === "ft" && stated[f] === "usft" ? "usft" : choice;
    return { mode: choice, units, ask, unsaid, saysFeet };
  }
  // a column with no unit follows the file only within its own group: the depths follow each other, the elevation follows nothing
  const depthSays = new Set(DEPTH_FIELDS.filter((f) => stated[f]).map((f) => (foot(stated[f]) ? "ft" : "m")));
  const depthUnit = depthSays.size === 1 ? [...depthSays][0] : null;
  for (const f of fields) {
    const u = stated[f] || (f === "z" ? null : depthUnit);
    if (u) units[f] = u;
    else if (hint?.kind === "feet" && f !== "z" && choice !== "headers") { if (dropUnits) units[f] = dropUnits; else ask.push(f); } // #5771: depths near 3.28 times the holes are never taken as metres unasked
    else if (crsFeet && choice !== "headers") ask.push(f);
    else units[f] = "m";
  }
  const kinds = new Set(Object.values(units).map((u) => (foot(u) ? "ft" : "m")));
  const mode = ask.length ? "ask" : kinds.size > 1 ? "headers" : kinds.has("ft") ? "ft" : "m";
  return { mode, units, ask, unsaid, saysFeet };
}
// the plan for an import dialog's choices: only the columns its target reads
export function importUnitPlan(data, crsFeet) {
  const keys = new Set((TARGET_SCHEMAS[data?.target]?.fields || []).map((f) => f.key));
  const mapping = Object.fromEntries([...DEPTH_FIELDS, "z"].filter((k) => keys.has(k)).map((k) => [k, data.mapping?.[k]]));
  return unitPlan(mapping, { choice: data.units, crsFeet, rowUnits: data.rowUnits, hint: data.depthUnitHint, dropUnits: data.dropUnits });
}
const fieldName = (f) => (f === "depth" ? tr("Depth") : f === "from" ? tr("From") : f === "to" ? tr("To") : f === "length" ? tr("Length") : tr("Elevation"));
export const feetNames = (plan) => Object.keys(plan.units).filter((f) => foot(plan.units[f])).map(fieldName).join(", ");
// said from more than one place, each written once
export const convertedNote = (fields) => tr("{fields}: converted from feet.", { fields });
export const askLine = (plan) => tr("{fields}: feet or metres?", { fields: plan.ask.map(fieldName).join(", ") });
export const unitRowNote = (fileName) => tr("{fileName}: units row read.", { fileName });
// The dialog's line, with the whole account as its tooltip. The line names only what is not plain metres: the question, the columns read as
// feet, and beside them one with no unit that stays metres. Both "" where nothing says feet (a metre file looks as it did).
export function unitLine(plan, choice) {
  const nothing = { line: "", tip: "" };
  if (plan.mode === "ask") { const ask = askLine(plan); return { line: ask, tip: ask }; }
  if (!hasFeet(plan) && !plan.saysFeet) return nothing;
  const own = choice === "m" || choice === "ft" ? [] : plan.unsaid;
  const marked = (f) => (own.includes(f) ? tr("{field} (no unit)", { field: fieldName(f) }) : fieldName(f));
  const feet = Object.keys(plan.units).filter((f) => foot(plan.units[f])), metres = Object.keys(plan.units).filter((f) => !foot(plan.units[f]));
  const say = (ft, m, name) => [ft.length ? tr("Feet: {fields}.", { fields: ft.map(name).join(", ") }) : "", m.length ? tr("Metres: {fields}.", { fields: m.map(name).join(", ") }) : ""].filter(Boolean).join(" ");
  // every metre column is named when the choice or the file leaves nothing in feet; beside feet ones only those that said nothing
  const shown = feet.length ? metres.filter((f) => own.includes(f)) : metres;
  return { line: say(feet, shown, (f) => (feet.includes(f) ? fieldName(f) : marked(f))), tip: say(feet, metres, marked) };
}
// coordinates are never converted from a header (the two feet differ there): a feet x / y under a metre CRS is only said
export function coordinateLine(mapping, rowUnits, crsFeet) {
  if (crsFeet) return "";
  const cols = [mapping?.x, mapping?.y].filter((c) => c && foot(headerUnit(c) || rowUnits?.[c]));
  return cols.length ? tr("{cols} in feet: check Source CRS.", { cols: cols.join(", ") }) : "";
}
// an assay table's two depth columns, with the dialog's choice; the CRS is the open project's
export const assayUnitPlan = (modal, crsFeet, hint = null) => unitPlan({ from: modal.mapping?.from, to: modal.mapping?.to }, { choice: modal.units, crsFeet, rowUnits: modal.rowUnits, hint, dropUnits: modal.dropUnits });
// a terrain whose file says nothing about its elevations, on a feet CRS -> "ft" | "m" | null (dismissed: nothing is imported)
export const askElevationUnit = (fileName) => askChoice(tr("{fileName}: elevations in feet?", { fileName }), unitChoices(false).map(([value, label]) => ({ label, value })));
// the units a person can choose, [value, label]: the two dialogs and the terrain question
export const unitChoices = (perHeader) => [["m", tr("Metres")], ["ft", tr("Feet")], ...(perHeader ? [["headers", tr("Per header")]] : [])];
export const elevationNote = () => convertedNote(fieldName("z"));
// TASKS.csv #5514, #5515 — what an imported terrain's heights were made of, and the question about tiles on different references
export const terrainHeightNote = (parsed) => { const depthNote = parsed.fromDepth ? tr("Depths became negative heights.") : ""; return [parsed.fromFeet ? elevationNote() : "", depthNote, parsed.verticalNote || ""].filter(Boolean).join(" "); };
export const askMergeHeights = (names) => { const mergeWarning = tr("Different height references ({names}). Merge anyway?", { names }); return askConfirm(mergeWarning); };
// TASKS.csv #5938 — the unit a mapped column is read in, for its label: " (m)" | " (ft)" | "" (not mapped, or still asked)
export const unitMark = (plan, field) => (!plan.units[field] ? "" : foot(plan.units[field]) ? " (ft)" : " (m)");
export const hasFeet = (plan) => Object.values(plan.units).some(foot);
// metres per the column's unit; a US survey foot only matters for elevations
export const unitFactor = (field, unit) => (unit === "usft" && field === "z" ? FT_US : foot(unit) ? FEET : 1);
