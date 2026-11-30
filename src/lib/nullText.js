// TASKS.csv #4163 (from #4149, the Kendal SWIR log) — the words an export writes for 'no value' (NULL, NA, n/a, NaN, none, n.d., a dash). In a column of numbers they are
// blanks: 3,020 NULL cells made a numeric attribute column a text one (its 2,518 numbers stored as '0' / '1' text).
const NULL_TEXT = /^(null|na|n\/a|nan|none|n\.d\.?|nd|-)$/i;
export const isNullText = (v) => NULL_TEXT.test(String(v ?? "").trim());
