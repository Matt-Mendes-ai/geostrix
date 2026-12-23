import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
import { isIdentifierHeader } from "./idHeader.js"; // TASKS.csv #5427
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

// TASKS.csv #5427 — in a ';' or tab file the comma separates nothing, so whole numbers are no evidence against it: From / To 0, 1, 2, 3 and '10,5' stayed
// text and the import lost those rows. There (open: true) a column of numbers and single commas is decimal when one of them is no thousands group
// ('10,5'), or when another column of the file settles it. A column with words, or with a cell of two commas ('1,234,567', '10,12,14'), one headed
// as codes, and hole / sample ids keep the rule above (an id is never converted).
const NO_VALUE = /^(?:[<>≤≥].*|-+|na|n\/a|n\.a\.?|nd|n\.d\.?|ns|n\/s|nr|null|nan|x|bdl|lns|is|nss)$/i;
const CODE_HEADER = /(?:^|[^a-z])(?:cod(?:e|es|igos?)?|códigos?|lith\w*|lito\w*|rock\w*|units?|types?|tipos?|class\w*|zones?|zonas?|flags?|lists?|groups?|batch\w*|comments?|notes?|remarks?|obs|observa\w*|desc\w*)(?![a-z])/i;
const LIST_HEADER = /(?:^|[^a-z])(?:cod(?:e|es|igos?)?|códigos?|lists?)(?![a-z])/i;
const MEASURE_HEADER = /depth|prof|from|desde|hasta|east|north|elev|azi|dip|(?:^|[^a-z])(?:to|de|a|até|ate)$/i; // 'Lith_From', 'Zone depth' are measures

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
// comma-decimal numeric column. Pure: does not modify `rows`. open: the file's separator is not the comma (#5427).
// Returns { convert: [{column, count, sample}], ambiguous: [{column, count, sample}] }.
export function detectCommaDecimalColumns(rows, opts) {
  const tally = commaColumns(opts);
  // Papa with header:true gives every row the same keys, but a ragged file can still vary — union the
  // keys over a bounded sample rather than trusting row 0 alone.
  const keys = new Set();
  for (let i = 0; i < Math.min(rows?.length || 0, 50); i++) Object.keys(rows[i] || {}).forEach((k) => keys.add(k));
  for (const key of keys) {
    if (!rows.some((r) => { const v = r?.[key]; return typeof v === "string" && v.includes(","); })) continue; // #5427 — no comma, nothing to judge
    for (const r of rows) tally.cell(key, r?.[key]);
  }
  return tally.found();
}

// TASKS.csv #5424 — the same judgement over rows that are not kept (the composite on import reads a table row by row, and needs its columns
// settled first): cell(column, value) for each, then found() -> { convert, ambiguous }
export function commaColumns({ open = false } = {}) {
  const cols = new Map();
  const cell = (key, v) => {
    if (v == null || v === "") return;
    let c = cols.get(key);
    if (!c) cols.set(key, (c = { commas: 0, numbers: 0, unambiguous: 0, proof: false, sample: null, points: 0, words: 0, lists: 0 }));
    if (typeof v === "number") { c.numbers++; if (v % 1) c.points++; return; }
    if (typeof v !== "string") return;
    if (!v.includes(",")) { if (open && (v.length > 12 || (v.trim() && !NO_VALUE.test(v.trim())))) c.words++; return; }
    const t = v.trim(), [sign, n] = parts(t);
    if (!COMMA_DECIMAL.test(n)) { if (/^[+-]?\d+(?:,\s*\d+){2,}$/.test(n)) c.lists++; else c.words++; return; }
    c.commas++;
    if (c.sample === null) c.sample = t;
    const zero = /^[+-]?0,/.test(n); // #4672 — nothing is grouped after a lone 0: '0,005' is a decimal
    if (fractionDigits(n) !== 3 || zero) { c.unambiguous++; if (sign || zero) c.proof = true; }
  };
  const found = () => {
    const convert = [], ambiguous = [], cand = [...cols].filter(([column, c]) => c.commas && !isIdentifierHeader(column));
    // "near-zero matching plain decimal": if Papa already turned most of this column into real
    // numbers, the commas are far more likely to be thousands separators in an otherwise-US file
    // than a locale convention, so leave it alone.
    // (#4672 — except beside '<0,05' or '0,5': no thousands separator looks like that, and whole numbers around it left the limit unread)
    const usual = (c) => c.commas >= c.numbers || c.proof;
    const numeric = (column, c) => open && !c.lists && c.words * 10 <= c.commas + c.numbers && (!CODE_HEADER.test(column) || MEASURE_HEADER.test(column)); // #5427
    // codes as text: more words than numbers, a list of three, or a code / list column ('10,12' is two codes)
    const text = (column, c) => open && !c.proof && !MEASURE_HEADER.test(column) && (c.words > c.commas + c.numbers || c.lists > 0 || LIST_HEADER.test(column));
    const settled = open && cand.some(([column, c]) => c.unambiguous > 0 && !text(column, c) && (usual(c) || numeric(column, c))); // the file writes a decimal comma
    for (const [column, c] of cand) {
      const num = numeric(column, c);
      if ((!usual(c) && !num) || text(column, c)) continue;
      (c.unambiguous > 0 || (num && settled && !c.points) ? convert : ambiguous).push({ column, count: c.commas, sample: c.sample });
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
export function normalizeCommaDecimals(rows, opts) {
  const { convert, ambiguous } = detectCommaDecimalColumns(rows, opts);
  if (!convert.length && !ambiguous.length) return { rows, note: "", converted: [], ambiguous: [] };

  const c = commaConverter({ convert, ambiguous });
  for (const r of rows) c.row(r);
  return { rows, note: c.note(), converted: convert, ambiguous };
}
