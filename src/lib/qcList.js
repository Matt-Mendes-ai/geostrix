import { t as tr } from "./i18n.js";

// TASKS.csv #5567 — a Data QC message names at most 20 on screen (one held 526,663 characters); the CSV export keeps every one (#5205):
// it writes `all` where an issue has it. The sentence stays a tr() at the call site (scripts/word-count.mjs reads it there).
export const QC_LIST_MAX = 20;
export const qcList = (items) => (items.length <= QC_LIST_MAX ? items.join(", ") : `${items.slice(0, QC_LIST_MAX).join(", ")} ${tr("+ {n} more", { n: items.length - QC_LIST_MAX })}`);
// -> the issue, with `all`: its message with every cut list written out (nothing added when none was cut)
export function withAll(issue, ...lists) {
  let all = issue.all || issue.message;
  for (const items of lists) if (items.length > QC_LIST_MAX) all = all.replace(qcList(items), () => items.join(", "));
  if (all !== issue.message) issue.all = all;
  return issue;
}
