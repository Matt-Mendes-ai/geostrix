import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
// TASKS.csv #284 (Micromine-specialist review) — comma-decimal (European-locale) CSV values silently
// became NaN and their whole row was dropped, with nothing telling the user why the row count came
// back short.
//
// Root cause: every CSV import here runs Papa Parse with `dynamicTyping: true`. Papa converts a value
// to a number only when it parses as one in the C/US convention, so "1,5" is left as the literal
// STRING "1,5" — and `Number("1,5")` is NaN, so every numeric-import filter downstream
// (`!isNaN(r.x)`, `!isNaN(r.from)`, …) quietly threw that row away. GeoStrix's own Golden
// Triangle/VMS audience routinely receives files from overseas labs, JV partners and contractors on a
// comma-decimal locale (an Excel export on a European Windows locale produces exactly this), which
// makes it one of the most common "why did half my rows disappear" failures in exploration-database
// tooling generally.
//
// This module does the detection and the conversion as pure, column-wise logic so it can be
// hand-verified in plain Node (see the repo's verification discipline) before any UI wiring.
//
// THE AMBIGUITY, and why it's handled the way it is: "1,234" is 1234 in the US convention and 1.234
// in the European one, and nothing about that single value can tell you which. So a column is only
// converted when it contains at least one comma value whose fractional part is NOT exactly 3 digits
// long ("1,5", "12,45", "0,8123") — that pattern is impossible to read as a thousands separator, and
// it PROVES the file's convention for the whole column. A column whose comma values are ALL
// exactly-3-digit ("1,234", "12,500") stays untouched and is reported as ambiguous instead, so the
// user is told rather than having a number silently scaled by 1000 — which would be a far worse bug
// than the one being fixed.

// "1,5" / "-0,84" / "1.234,56" / "12.345.678,9" — a decimal comma, optionally with dot thousands
// separators in front of it.
const COMMA_DECIMAL = /^[+-]?\d{1,3}(?:\.\d{3})*,\d+$|^[+-]?\d+,\d+$/;

// TASKS.csv #4672 (Codex audit 07) — a lab's limit sign or footnote mark is set aside before the comma is read: '<0,05' matched nothing, stayed text,
// and was then read up to the comma (0; '>1,25' was 1). -> [sign, number, mark]
const QUALIFIED = /^((?:[<>]=?|[≤≥])?)\s*(.*?)\s*((?:%|\*+)?)$/s;
const parts = (s) => QUALIFIED.exec(s.trim()).slice(1);

// Splits out the fractional digits after the comma, for the 3-digit ambiguity test above.
function fractionDigits(s) {
  const i = s.indexOf(",");
  return i < 0 ? 0 : s.length - i - 1;
}

// "1.234,56" -> 1234.56 ; "1,5" -> 1.5. Only ever called on a value that already matched
// COMMA_DECIMAL, so the dot-stripping can't eat a genuine decimal point.
export function parseCommaDecimal(s) {
  return Number(String(s).replace(/\./g, "").replace(",", "."));
}

// Inspects a flat array of Papa-Parse row objects and reports, per column, whether it looks like a
// comma-decimal numeric column. Pure: does not modify `rows`.
// Returns { convert: [{column, count, sample}], ambiguous: [{column, count, sample}] }.
export function detectCommaDecimalColumns(rows) {
  const tally = commaColumns();
  // Papa with header:true gives every row the same keys, but a ragged file can still vary — union the
  // keys over a bounded sample rather than trusting row 0 alone.
  const keys = new Set();
  for (let i = 0; i < Math.min(rows?.length || 0, 50); i++) Object.keys(rows[i] || {}).forEach((k) => keys.add(k));
  for (const key of keys) for (const r of rows) tally.cell(key, r?.[key]);
  return tally.found();
}

// TASKS.csv #5424 — the same judgement over rows that are not kept (the composite on import reads a table row by row, and needs its columns
// settled first): cell(column, value) for each, then found() -> { convert, ambiguous }
export function commaColumns() {
  const cols = new Map();
  const cell = (key, v) => {
    if (v == null || v === "") return;
    let c = cols.get(key);
    if (!c) cols.set(key, (c = { commas: 0, numbers: 0, unambiguous: 0, proof: false, sample: null }));
    if (typeof v === "number") { c.numbers++; return; }
    if (typeof v !== "string" || !v.includes(",")) return;
    const t = v.trim(), [sign, n] = parts(t);
    if (!COMMA_DECIMAL.test(n)) return;
    c.commas++;
    if (c.sample === null) c.sample = t;
    const zero = /^[+-]?0,/.test(n); // #4672 — nothing is grouped after a lone 0: '0,005' is a decimal
    if (fractionDigits(n) !== 3 || zero) { c.unambiguous++; if (sign || zero) c.proof = true; }
  };
  const found = () => {
    const convert = [], ambiguous = [];
    for (const [column, c] of cols) {
      if (!c.commas) continue;
      // "near-zero matching plain decimal": if Papa already turned most of this column into real
      // numbers, the commas are far more likely to be thousands separators in an otherwise-US file
      // than a locale convention, so leave it alone.
      // (#4672 — except beside '<0,05' or '0,5': no thousands separator looks like that, and whole numbers around it left the limit unread)
      if (c.commas < c.numbers && !c.proof) continue;
      (c.unambiguous > 0 ? convert : ambiguous).push({ column, count: c.commas, sample: c.sample });
    }
    return { convert, ambiguous };
  };
  return { cell, found };
}

// #5424 — found columns -> { row(r): its comma cells converted in place, note(): what was done, for the notice }
export function commaConverter({ convert, ambiguous }) {
  let changed = 0;
  const row = (r) => {
    for (const { column } of convert) {
      const v = r?.[column];
      if (typeof v !== "string") continue;
      const [sign, n, mark] = parts(v);
      if (COMMA_DECIMAL.test(n)) { r[column] = sign || mark ? `${sign}${parseCommaDecimal(n)}${mark}` : parseCommaDecimal(n); changed++; }
    }
  };
  const note = () => {
    let note = "";
    if (convert.length) {
      note += tr(" Comma decimals detected (European number format, e.g. \"{sample}\") — {changed} value(s) across {convert} column(s) ({v}) were converted to {v2} so those rows import instead of being dropped as non-numeric.", { sample: convert[0].sample, changed, convert: convert.length, v: convert.map((c) => c.column).join(", "), v2: convert.length === 1 ? tr("a decimal point") : tr("decimal points") });
    }
    if (ambiguous.length) {
      note += tr(ambiguous.length === 1 ? " Re-export {v} with a decimal point if it should be numeric: values like \"{sample}\" could be a decimal comma ({v3}) or a thousands separator ({v4}), so they were left as they are." : " Re-export {v} with decimal points if they should be numeric: values like \"{sample}\" could be a decimal comma ({v3}) or a thousands separator ({v4}), so they were left as they are.", { v: ambiguous.map((c) => `"${c.column}"`).join(", "), sample: ambiguous[0].sample, v3: parseCommaDecimal(parts(ambiguous[0].sample)[1]), v4: Number(parts(ambiguous[0].sample)[1].replace(/[.,]/g, "")) });
    }
    return note;
  };
  return { row, note };
}

// The wiring point every CSV import calls right after Papa Parse. Converts the columns that are
// provably comma-decimal, in place on freshly-parsed rows (they're never shared at this point), and
// returns a human-readable note for the importer's existing notice/toast channel — the other half of
// the finding was that the user got NO explanation at all, so a silent auto-fix would only be half
// the job.
export function normalizeCommaDecimals(rows) {
  const { convert, ambiguous } = detectCommaDecimalColumns(rows);
  if (!convert.length && !ambiguous.length) return { rows, note: "", converted: [], ambiguous: [] };

  const c = commaConverter({ convert, ambiguous });
  for (const r of rows) c.row(r);
  return { rows, note: c.note(), converted: convert, ambiguous };
}
