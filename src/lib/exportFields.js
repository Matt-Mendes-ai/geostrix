// TASKS.csv #6029 — the fields a person imported with a surface sample, a map line or a collar, as columns of the project exports (OMF, geoh5): one rule for the three. A number is a number,
// a word or a code ('0012', an id) is text, a date is year-month-day. Pure.
import { isIdentifierHeader } from "./idHeader.js";
import { needsText } from "./geoh5Write.js";
import { attrText } from "./geochemColumns.js";

const NUMBER = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/, CODE = /^\s*\d+[eE]\d+\s*$/; // '1E3' is a code, '1.2E-05' a number
// a value as it is written: "" for none; a list or an object as JSON
export const fieldValue = (v) => (v == null || (typeof v === "number" && !Number.isFinite(v)) ? "" : typeof v === "number" ? v : typeof v === "string" ? (v.trim() ? v : "") : v instanceof Date ? attrText(v) : typeof v === "object" ? JSON.stringify(v) : String(v));
export const isTextField = (name, values) => isIdentifierHeader(name) || needsText(values) || values.some((v) => typeof v === "string" && v !== "" && (!NUMBER.test(v) || CODE.test(v)));
// rows, fieldsOf(row, i) -> { field: value } => [{ name, values (one a row, "" = none), text? }] in first-seen order; a field with no value on any row gives none.
// taken: the names the export writes itself: a field with one of them, in any case, is written as <name>_file, as in the other exports
export function fieldColumns(rows, fieldsOf, taken = []) {
  const used = new Set(taken.map((k) => String(k).toLowerCase())), by = new Map();
  rows.forEach((r, i) => {
    for (const [k, v] of Object.entries(fieldsOf(r, i) || {})) {
      const x = fieldValue(v);
      if (x !== "") (by.get(k) || by.set(k, new Array(rows.length).fill("")).get(k))[i] = x;
    }
  });
  return [...by].map(([k, values]) => {
    const own = k.trim() || "field";
    let name = own;
    for (let n = 1; used.has(name.toLowerCase()); n++) name = `${own}_file${n > 1 ? n : ""}`;
    used.add(name.toLowerCase());
    return { name, values, ...(isTextField(k, values) ? { text: true } : {}) };
  });
}
